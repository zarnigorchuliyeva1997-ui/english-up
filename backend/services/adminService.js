
"use strict";

const { pool } = require("../config/database");

// Xavfsiz sahifalash
function normalizePagination(page = 1, limit = 20) {
  const safePage = Math.min(
    Math.max(Math.floor(Number(page) || 1), 1),
    1000000
  );

  const safeLimit = Math.min(
    Math.max(Math.floor(Number(limit) || 20), 1),
    100
  );

  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit
  };
}

// Admin dashboard statistikasi
async function getAdminDashboard() {
  const result = await pool.query(
    `SELECT
       (SELECT COUNT(*) FROM users
        WHERE role = 'student')::int AS total_students,

       (SELECT COUNT(*) FROM users
        WHERE role = 'student'
          AND is_active = TRUE)::int AS active_students,

       (SELECT COUNT(*) FROM subscriptions
        WHERE status = 'active'
          AND end_date >= CURRENT_DATE)::int
          AS active_subscriptions,

       (SELECT COUNT(*) FROM activation_codes
        WHERE used_at IS NULL
          AND revoked_at IS NULL
          AND (expires_at IS NULL OR expires_at > NOW()))::int
          AS unused_codes,

       (SELECT COUNT(*) FROM courses)::int AS total_courses,

       (SELECT COUNT(*) FROM lessons)::int AS total_lessons,

       (SELECT COUNT(*) FROM tests)::int AS total_tests,

       (SELECT COUNT(*) FROM test_attempts)::int
          AS total_test_attempts,

       (SELECT COUNT(*) FROM writing_submissions
        WHERE status = 'pending')::int
          AS pending_writing_reviews,

       (SELECT COUNT(*) FROM speaking_submissions
        WHERE status = 'pending')::int
          AS pending_speaking_reviews`
  );

  return result.rows[0];
}

// O'quvchilar ro'yxati
async function getStudents({
  page = 1,
  limit = 20,
  search = null,
  level = null,
  status = null,
  subscriptionStatus = null
} = {}) {
  const pagination = normalizePagination(page, limit);

  const conditions = ["u.role = 'student'"];
  const values = [];

  if (typeof search === "string" && search.trim()) {
    values.push(`%${search.trim()}%`);

    conditions.push(
      `(u.name ILIKE $${values.length}
        OR u.email ILIKE $${values.length})`
    );
  }

  if (typeof level === "string" && level.trim()) {
    values.push(level.trim());
    conditions.push(`u.level = $${values.length}`);
  }

  if (status === "active") {
    conditions.push("u.is_active = TRUE");
  } else if (status === "inactive") {
    conditions.push("u.is_active = FALSE");
  }

  if (subscriptionStatus === "active") {
    conditions.push(`
      latest_sub.id IS NOT NULL
      AND latest_sub.status = 'active'
      AND latest_sub.end_date >= CURRENT_DATE
    `);
  } else if (subscriptionStatus === "expired") {
    conditions.push(`
      latest_sub.id IS NOT NULL
      AND (
        latest_sub.status <> 'active'
        OR latest_sub.end_date IS NULL
        OR latest_sub.end_date < CURRENT_DATE
      )
    `);
  } else if (subscriptionStatus === "none") {
    conditions.push("latest_sub.id IS NULL");
  }

  const where = `WHERE ${conditions.join(" AND ")}`;

  const latestSubscriptionJoin = `
    LEFT JOIN LATERAL (
      SELECT
        s.id,
        s.plan,
        s.status,
        s.start_date,
        s.end_date
      FROM subscriptions s
      WHERE s.user_id = u.id
      ORDER BY s.created_at DESC, s.id DESC
      LIMIT 1
    ) latest_sub ON TRUE
  `;

  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM users u
     ${latestSubscriptionJoin}
     ${where}`,
    values
  );

  const queryValues = [
    ...values,
    pagination.limit,
    pagination.offset
  ];

  const result = await pool.query(
    `SELECT
       u.id,
       u.name,
       u.email,
       u.level,
       u.is_active,
       u.created_at AS "createdAt",

       CASE
         WHEN latest_sub.id IS NULL THEN NULL
         ELSE jsonb_build_object(
           'id', latest_sub.id,
           'plan', latest_sub.plan,
           'status', latest_sub.status,
           'startDate', latest_sub.start_date,
           'endDate', latest_sub.end_date
         )
       END AS subscription

     FROM users u

     ${latestSubscriptionJoin}

     ${where}

     ORDER BY u.created_at DESC, u.id DESC

     LIMIT $${values.length + 1}
     OFFSET $${values.length + 2}`,
    queryValues
  );

  const total = countResult.rows[0].total;

  return {
    items: result.rows,
    total,
    page: pagination.page,
    limit: pagination.limit,
    totalPages: Math.ceil(total / pagination.limit)
  };
}

// Bitta o'quvchi haqida to'liq ma'lumot
async function getStudentDetails(studentId) {
  const studentResult = await pool.query(
    `SELECT
       id,
       name,
       email,
       level,
       is_active,
       created_at
     FROM users
     WHERE id = $1
       AND role = 'student'
     LIMIT 1`,
    [studentId]
  );

  if (!studentResult.rows.length) {
    return null;
  }

  const subscriptionResult = await pool.query(
    `SELECT
       id,
       plan,
       status,
       start_date,
       end_date
     FROM subscriptions
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT 1`,
    [studentId]
  );

  const progressResult = await pool.query(
    `SELECT
       COUNT(*)::int AS lessons_started,

       COUNT(*) FILTER (
         WHERE completed = TRUE
       )::int AS lessons_completed

     FROM learning_progress
     WHERE user_id = $1`,
    [studentId]
  );

  return {
    student: studentResult.rows[0],
    subscription: subscriptionResult.rows[0] || null,
    progress: progressResult.rows[0]
  };
}

module.exports = {
  getAdminDashboard,
  getStudents,
  getStudentDetails
};
