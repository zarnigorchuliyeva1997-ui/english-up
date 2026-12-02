
"use strict";

const { pool } = require("../config/database");

// =========================================
// GET ALL COURSES
// =========================================

async function getAllCourses({
  level,
  isPublished,
  isActive
} = {}) {
  const conditions = [];
  const values = [];

  if (level) {
    values.push(level);
    conditions.push(`c.level = $${values.length}`);
  }

  const activeFilter =
    typeof isActive === "boolean"
      ? isActive
      : isPublished;

  if (typeof activeFilter === "boolean") {
    values.push(activeFilter);
    conditions.push(`c.is_active = $${values.length}`);
  }

  const where = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const result = await pool.query(
    `SELECT
       c.*,
       COUNT(l.id)::INTEGER AS lesson_count
     FROM courses c
     LEFT JOIN lessons l
       ON l.course_id = c.id
     ${where}
     GROUP BY c.id
     ORDER BY c.created_at ASC, c.id ASC`,
    values
  );

  return result.rows;
}

// =========================================
// GET COURSE BY ID
// =========================================

async function getCourseById(courseId) {
  const result = await pool.query(
    `SELECT
       c.*,
       COUNT(l.id)::INTEGER AS lesson_count
     FROM courses c
     LEFT JOIN lessons l
       ON l.course_id = c.id
     WHERE c.id = $1
     GROUP BY c.id`,
    [courseId]
  );

  if (result.rows.length === 0) {
    throw new Error("Course not found");
  }

  return result.rows[0];
}

// =========================================
// CREATE COURSE
// =========================================

async function createCourse({
  title,
  description = "",
  level,
  isActive = false,
  isPublished
}) {
  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 200
  ) {
    throw new Error("Invalid course title");
  }

  if (
    typeof level !== "string" ||
    !level.trim() ||
    level.trim().length > 50
  ) {
    throw new Error("Invalid course level");
  }

  if (
    typeof description !== "string" ||
    description.length > 10000
  ) {
    throw new Error("Invalid course description");
  }

  const active =
    typeof isPublished === "boolean"
      ? isPublished
      : isActive;

  if (typeof active !== "boolean") {
    throw new Error("Invalid course status");
  }

  const result = await pool.query(
    `INSERT INTO courses (
       title,
       description,
       level,
       is_active
     )
     VALUES ($1, $2, $3, $4)
     RETURNING *,
       0::INTEGER AS lesson_count`,
    [
      title.trim(),
      description.trim(),
      level.trim(),
      active
    ]
  );

  return result.rows[0];
}

// =========================================
// UPDATE COURSE
// =========================================

async function updateCourse(courseId, data = {}) {
  const allowedFields = {
    title: "title",
    description: "description",
    level: "level",
    isActive: "is_active",
    isPublished: "is_active"
  };

  const fields = [];
  const values = [];
  const processedColumns = new Set();

  for (const [key, column] of Object.entries(allowedFields)) {
    if (
      data[key] === undefined ||
      processedColumns.has(column)
    ) {
      continue;
    }

    const value = data[key];

    if (key === "title") {
      if (
        typeof value !== "string" ||
        !value.trim() ||
        value.trim().length > 200
      ) {
        throw new Error("Invalid course title");
      }
    }

    if (key === "level") {
      if (
        typeof value !== "string" ||
        !value.trim() ||
        value.trim().length > 50
      ) {
        throw new Error("Invalid course level");
      }
    }

    if (key === "description") {
      if (
        typeof value !== "string" ||
        value.length > 10000
      ) {
        throw new Error("Invalid course description");
      }
    }

    if (
      key === "isActive" ||
      key === "isPublished"
    ) {
      if (typeof value !== "boolean") {
        throw new Error("Invalid course status");
      }
    }

    values.push(
      typeof value === "string"
        ? value.trim()
        : value
    );

    fields.push(
      `${column} = $${values.length}`
    );

    processedColumns.add(column);
  }

  if (fields.length === 0) {
    throw new Error("No course fields provided");
  }

  values.push(courseId);

  const result = await pool.query(
    `UPDATE courses
     SET
       ${fields.join(", ")},
       updated_at = NOW()
     WHERE id = $${values.length}
     RETURNING *`,
    values
  );

  if (result.rows.length === 0) {
    throw new Error("Course not found");
  }

  return getCourseById(courseId);
}

// =========================================
// DELETE COURSE
// =========================================

async function deleteCourse(courseId) {
  const result = await pool.query(
    `DELETE FROM courses
     WHERE id = $1
     RETURNING id, title`,
    [courseId]
  );

  if (result.rows.length === 0) {
    throw new Error("Course not found");
  }

  return {
    success: true,
    id: result.rows[0].id,
    title: result.rows[0].title
  };
}

// =========================================
// EXPORTS
// =========================================

module.exports = {
  getAllCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse
};
