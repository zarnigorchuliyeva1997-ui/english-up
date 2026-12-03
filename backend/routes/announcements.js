
"use strict";

const express = require("express");
const router = express.Router();

const { pool } = require("../config/database");
const auth = require("../middleware/auth");
const admin = require("../middleware/admin");

const META_PREFIX = "__ENGLISH_UP_ANNOUNCEMENT_META__:";

const CATEGORIES = [
  "general",
  "course",
  "lesson",
  "exam",
  "maintenance",
  "important"
];

const AUDIENCES = [
  "all",
  "beginner",
  "elementary",
  "pre-intermediate",
  "intermediate",
  "upper-intermediate",
  "ielts",
  "subscribers"
];

const PRIORITIES = ["normal", "important", "urgent"];
const STATUSES = ["draft", "active", "archived"];

function parseStoredMessage(value) {
  const message = String(value || "");

  if (!message.startsWith(META_PREFIX)) {
    return {
      content: message,
      category: "general",
      audience: "all",
      priority: "normal",
      status: "active",
      start: null,
      end: null
    };
  }

  try {
    const data = JSON.parse(message.slice(META_PREFIX.length));

    return {
      content: String(data.content || ""),
      category: data.category || "general",
      audience: data.audience || "all",
      priority: data.priority || "normal",
      status: data.status || "draft",
      start: data.start || null,
      end: data.end || null
    };
  } catch {
    return {
      content: message,
      category: "general",
      audience: "all",
      priority: "normal",
      status: "active",
      start: null,
      end: null
    };
  }
}

function createStoredMessage(data) {
  return META_PREFIX + JSON.stringify({
    content: data.content,
    category: data.category,
    audience: data.audience,
    priority: data.priority,
    status: data.status,
    start: data.start,
    end: data.end
  });
}

function formatAnnouncement(row) {
  const meta = parseStoredMessage(row.message);

  return {
    id: row.id,
    title: row.title,
    message: meta.content,
    content: meta.content,
    category: meta.category,
    audience: meta.audience,
    priority: meta.priority,
    status: meta.status,
    start: meta.start,
    end: meta.end,
    is_active: row.is_active,
    publish_at: row.publish_at,
    created_by: row.created_by,
    created_at: row.created_at,
    updated_at: row.updated_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function validDate(value) {
  if (value === null || value === undefined || value === "") {
    return true;
  }

  return typeof value === "string" &&
    !Number.isNaN(Date.parse(value));
}

function validateAnnouncement(data) {
  if (
    typeof data.title !== "string" ||
    !data.title.trim() ||
    data.title.trim().length > 200
  ) {
    return "Sarlavha 1–200 belgi bo‘lishi kerak.";
  }

  if (
    typeof data.content !== "string" ||
    !data.content.trim() ||
    data.content.trim().length > 10000
  ) {
    return "E’lon matni 1–10000 belgi bo‘lishi kerak.";
  }

  if (!CATEGORIES.includes(data.category)) {
    return "E’lon kategoriyasi noto‘g‘ri.";
  }

  if (!AUDIENCES.includes(data.audience)) {
    return "E’lon auditoriyasi noto‘g‘ri.";
  }

  if (!PRIORITIES.includes(data.priority)) {
    return "E’lon muhimlik darajasi noto‘g‘ri.";
  }

  if (!STATUSES.includes(data.status)) {
    return "E’lon holati noto‘g‘ri.";
  }

  if (!validDate(data.start) || !validDate(data.end)) {
    return "E’lon sanasi noto‘g‘ri.";
  }

  if (data.start && data.end) {
    if (new Date(data.end) <= new Date(data.start)) {
      return "Tugash sanasi boshlanish sanasidan keyin bo‘lishi kerak.";
    }
  }

  return null;
}

function normalizeLevel(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

// O‘quvchilar uchun faol vaqti kelgan e’lonlar
router.get("/", auth, async (req, res, next) => {
  try {
    const userResult = await pool.query(
      `SELECT level
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [req.user.id]
    );

    if (!userResult.rows.length) {
      return res.status(404).json({
        success: false,
        message: "Foydalanuvchi topilmadi."
      });
    }

    const userLevel = normalizeLevel(userResult.rows[0].level);

    const subscriptionResult = await pool.query(
      `SELECT EXISTS (
         SELECT 1
         FROM subscriptions
         WHERE user_id = $1
           AND status = 'active'
           AND end_date > NOW()
       ) AS has_subscription`,
      [req.user.id]
    );

    const hasSubscription =
      subscriptionResult.rows[0].has_subscription;

    const result = await pool.query(
      `SELECT *
       FROM announcements
       WHERE is_active = TRUE
         AND (publish_at IS NULL OR publish_at <= NOW())
       ORDER BY created_at DESC`
    );

    const announcements = result.rows
      .map(formatAnnouncement)
      .filter((item) => {
        if (item.end && new Date(item.end) <= new Date()) {
          return false;
        }

        if (item.audience === "all") return true;

        if (item.audience === "subscribers") {
          return hasSubscription;
        }

        return normalizeLevel(item.audience) === userLevel;
      });

    res.json({
      success: true,
      announcements
    });
  } catch (error) {
    next(error);
  }
});

// Admin uchun barcha e’lonlar
router.get("/admin/all", auth, admin, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT *
       FROM announcements
       ORDER BY created_at DESC`
    );

    res.json({
      success: true,
      announcements: result.rows.map(formatAnnouncement)
    });
  } catch (error) {
    next(error);
  }
});

// Yangi e’lon yaratish
router.post("/", auth, admin, async (req, res, next) => {
  try {
    const data = {
      title: req.body?.title,
      content: req.body?.content ?? req.body?.message,
      category: req.body?.category,
      audience: req.body?.audience,
      priority: req.body?.priority,
      status: req.body?.status,
      start: req.body?.start || null,
      end: req.body?.end || null
    };

    const validationError = validateAnnouncement(data);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError
      });
    }

    const isActive = data.status === "active";

    const result = await pool.query(
      `INSERT INTO announcements
        (title, message, is_active, publish_at, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        data.title.trim(),
        createStoredMessage(data),
        isActive,
        data.start,
        req.user.id
      ]
    );

    res.status(201).json({
      success: true,
      message: "E’lon yaratildi.",
      announcement: formatAnnouncement(result.rows[0])
    });
  } catch (error) {
    next(error);
  }
});

// E’lonni tahrirlash
router.patch("/:id", auth, admin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "E’lon ID noto‘g‘ri."
      });
    }

    const currentResult = await pool.query(
      `SELECT *
       FROM announcements
       WHERE id = $1`,
      [id]
    );

    if (!currentResult.rows.length) {
      return res.status(404).json({
        success: false,
        message: "E’lon topilmadi."
      });
    }

    const oldRow = currentResult.rows[0];
    const oldData = formatAnnouncement(oldRow);

    const data = {
      title: req.body?.title ?? oldData.title,
      content:
        req.body?.content ??
        req.body?.message ??
        oldData.content,
      category: req.body?.category ?? oldData.category,
      audience: req.body?.audience ?? oldData.audience,
      priority: req.body?.priority ?? oldData.priority,
      status: req.body?.status ?? oldData.status,
      start:
        req.body?.start !== undefined
          ? req.body.start || null
          : oldData.start,
      end:
        req.body?.end !== undefined
          ? req.body.end || null
          : oldData.end
    };

    const validationError = validateAnnouncement(data);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError
      });
    }

    const result = await pool.query(
      `UPDATE announcements
       SET title = $1,
           message = $2,
           is_active = $3,
           publish_at = $4,
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
      [
        data.title.trim(),
        createStoredMessage(data),
        data.status === "active",
        data.start,
        id
      ]
    );

    res.json({
      success: true,
      message: "E’lon yangilandi.",
      announcement: formatAnnouncement(result.rows[0])
    });
  } catch (error) {
    next(error);
  }
});

// E’lonni o‘chirish
router.delete("/:id", auth, admin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "E’lon ID noto‘g‘ri."
      });
    }

    const result = await pool.query(
      `DELETE FROM announcements
       WHERE id = $1
       RETURNING id`
      ,
      [id]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        success: false,
        message: "E’lon topilmadi."
      });
    }

    res.json({
      success: true,
      message: "E’lon o‘chirildi."
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
