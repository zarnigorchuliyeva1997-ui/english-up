
"use strict";

const express = require("express");
const router = express.Router();

const { pool } = require("../config/database");
const authenticateToken = require("../middleware/auth");
const requireAdmin = require("../middleware/admin");

const META_PREFIX = "__ENGLISH_UP_WRITING_META__:";

const VALID_LEVELS = new Set([
  "beginner",
  "elementary",
  "preintermediate",
  "intermediate",
  "upperintermediate",
  "ielts"
]);

const VALID_TYPES = new Set([
  "sentence",
  "paragraph",
  "essay",
  "email",
  "ielts-task-1",
  "ielts-task-2",
  "translation",
  "other"
]);

const VALID_ACCESS = new Set([
  "free",
  "subscription"
]);

const VALID_STATUSES = new Set([
  "active",
  "draft",
  "archived"
]);

// =========================================
// HELPERS
// =========================================

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0;
}

function isObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function optionalText(value) {
  return value === undefined ||
    value === null ||
    typeof value === "string";
}

function parseNumber(value, defaultValue = 0) {
  if (
    value === undefined ||
    value === null ||
    value === ""
  ) {
    return defaultValue;
  }

  const number = Number(value);

  return Number.isInteger(number)
    ? number
    : NaN;
}

// =========================================
// DESCRIPTION METADATA
// =========================================

function encodeDescription(metadata) {
  return META_PREFIX + JSON.stringify(metadata);
}

function decodeDescription(description) {
  if (
    typeof description !== "string" ||
    !description.startsWith(META_PREFIX)
  ) {
    return {
      prompt: description || "",
      category: "",
      time: 30,
      minWords: 0,
      maxWords: 0,
      usefulWords: "",
      example: "",
      access: "free",
      status: "draft"
    };
  }

  try {
    const metadata = JSON.parse(
      description.slice(META_PREFIX.length)
    );

    return {
      prompt: metadata.prompt || "",
      category: metadata.category || "",
      time: Number(metadata.time) || 30,
      minWords: Number(metadata.minWords) || 0,
      maxWords: Number(metadata.maxWords) || 0,
      usefulWords: metadata.usefulWords || "",
      example: metadata.example || "",
      access: VALID_ACCESS.has(metadata.access)
        ? metadata.access
        : "free",
      status: VALID_STATUSES.has(metadata.status)
        ? metadata.status
        : "draft"
    };
  } catch {
    return {
      prompt: "",
      category: "",
      time: 30,
      minWords: 0,
      maxWords: 0,
      usefulWords: "",
      example: "",
      access: "free",
      status: "draft"
    };
  }
}

function mapTask(row) {
  const metadata = decodeDescription(row.description);

  return {
    id: row.id,
    courseId: row.course_id,
    lessonId: row.lesson_id,

    title: row.title,
    level: row.level,
    type: row.task_type,

    category: metadata.category,
    time: metadata.time,
    minWords: metadata.minWords,
    maxWords: metadata.maxWords,

    prompt: metadata.prompt,
    description: metadata.prompt,
    instructions: row.instructions || "",
    usefulWords: metadata.usefulWords,
    example: metadata.example,

    access: metadata.access,
    status: metadata.status,

    wordLimit: row.word_limit,
    isActive: row.is_active,

    submissions: Number(row.submission_count || 0),

    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function validateTask(body) {
  if (!isObject(body)) {
    return "Invalid task data";
  }

  const title = body.title;
  const level = body.level;
  const type = body.type;
  const prompt = body.prompt;

  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 180
  ) {
    return "Invalid task title";
  }

  if (!VALID_LEVELS.has(level)) {
    return "Invalid task level";
  }

  if (!VALID_TYPES.has(type)) {
    return "Invalid task type";
  }

  if (
    typeof prompt !== "string" ||
    !prompt.trim()
  ) {
    return "Writing prompt is required";
  }

  const textFields = [
    "category",
    "instructions",
    "usefulWords",
    "example"
  ];

  for (const field of textFields) {
    if (!optionalText(body[field])) {
      return `Invalid ${field}`;
    }
  }

  if (
    body.category &&
    body.category.length > 100
  ) {
    return "Invalid category";
  }

  const time = parseNumber(body.time, 30);
  const minWords = parseNumber(body.minWords, 0);
  const maxWords = parseNumber(body.maxWords, 0);

  if (
    !Number.isInteger(time) ||
    time < 1 ||
    time > 600
  ) {
    return "Invalid suggested time";
  }

  if (
    !Number.isInteger(minWords) ||
    minWords < 0 ||
    minWords > 10000
  ) {
    return "Invalid minimum word count";
  }

  if (
    !Number.isInteger(maxWords) ||
    maxWords < 0 ||
    maxWords > 10000
  ) {
    return "Invalid maximum word count";
  }

  if (maxWords > 0 && minWords > maxWords) {
    return "Minimum words cannot exceed maximum words";
  }

  if (!VALID_ACCESS.has(body.access)) {
    return "Invalid task access";
  }

  if (!VALID_STATUSES.has(body.status)) {
    return "Invalid task status";
  }

  return null;
}

function buildTaskValues(body) {
  const metadata = {
    prompt: body.prompt.trim(),
    category: (body.category || "").trim(),
    time: parseNumber(body.time, 30),
    minWords: parseNumber(body.minWords, 0),
    maxWords: parseNumber(body.maxWords, 0),
    usefulWords: (body.usefulWords || "").trim(),
    example: (body.example || "").trim(),
    access: body.access,
    status: body.status
  };

  const isActive = body.status === "active";

  return {
    title: body.title.trim(),
    description: encodeDescription(metadata),
    taskType: body.type,
    level: body.level,
    instructions: (body.instructions || "").trim(),
    wordLimit: metadata.maxWords || 0,
    isActive
  };
}

function sendValidationError(res, message) {
  return res.status(400).json({
    success: false,
    message
  });
}

// =========================================
// STUDENT: GET ACTIVE WRITING TASKS
// GET /api/writing
// =========================================

router.get(
  "/",
  authenticateToken,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT
           id,
           course_id,
           lesson_id,
           title,
           description,
           task_type,
           level,
           instructions,
           word_limit,
           is_active,
           created_at,
           updated_at
         FROM writing_tasks
         WHERE is_active = TRUE
         ORDER BY created_at DESC, id DESC`
      );

      const tasks = result.rows.map(row => {
        const task = mapTask(row);

        return {
          id: task.id,
          title: task.title,
          description: task.prompt,
          prompt: task.prompt,
          task_type: task.type,
          type: task.type,
          level: task.level,
          instructions: task.instructions,
          word_limit: task.wordLimit,
          minWords: task.minWords,
          maxWords: task.maxWords,
          time: task.time,
          usefulWords: task.usefulWords,
          example: task.example
        };
      });

      return res.json({
        success: true,
        tasks
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// ADMIN: GET ALL WRITING TASKS
// GET /api/writing/admin/all
// =========================================

router.get(
  "/admin/all",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT
           wt.*,
           COUNT(ws.id)::INTEGER AS submission_count
         FROM writing_tasks wt
         LEFT JOIN writing_submissions ws
           ON ws.task_id = wt.id
         GROUP BY wt.id
         ORDER BY wt.created_at DESC, wt.id DESC`
      );

      return res.json({
        success: true,
        tasks: result.rows.map(mapTask),
        total: result.rows.length
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// STUDENT: GET ONE ACTIVE TASK
// GET /api/writing/:id
// =========================================

router.get(
  "/:id",
  authenticateToken,
  async (req, res, next) => {
    try {
      if (!validId(req.params.id)) {
        return sendValidationError(
          res,
          "Invalid writing task ID"
        );
      }

      const result = await pool.query(
        `SELECT *
         FROM writing_tasks
         WHERE id = $1
           AND is_active = TRUE`,
        [Number(req.params.id)]
      );

      if (!result.rows.length) {
        return res.status(404).json({
          success: false,
          message: "Writing topshirig‘i topilmadi."
        });
      }

      const task = mapTask(result.rows[0]);

      if (
        task.access === "subscription" &&
        req.user.role !== "admin"
      ) {
        return res.status(404).json({
          success: false,
          message: "Writing topshirig‘i topilmadi."
        });
      }

      return res.json({
        success: true,
        task
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// ADMIN: CREATE TASK
// POST /api/writing
// =========================================

router.post(
  "/",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      const validationError = validateTask(req.body);

      if (validationError) {
        return sendValidationError(
          res,
          validationError
        );
      }

      const task = buildTaskValues(req.body);

      const result = await pool.query(
        `INSERT INTO writing_tasks (
           title,
           description,
           task_type,
           level,
           instructions,
           word_limit,
           is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          task.title,
          task.description,
          task.taskType,
          task.level,
          task.instructions,
          task.wordLimit,
          task.isActive
        ]
      );

      return res.status(201).json({
        success: true,
        task: mapTask(result.rows[0])
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// ADMIN: UPDATE TASK
// PATCH /api/writing/:id
// =========================================

router.patch(
  "/:id",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      if (!validId(req.params.id)) {
        return sendValidationError(
          res,
          "Invalid writing task ID"
        );
      }

      const validationError = validateTask(req.body);

      if (validationError) {
        return sendValidationError(
          res,
          validationError
        );
      }

      const task = buildTaskValues(req.body);

      const result = await pool.query(
        `UPDATE writing_tasks
         SET title = $1,
             description = $2,
             task_type = $3,
             level = $4,
             instructions = $5,
             word_limit = $6,
             is_active = $7,
             updated_at = NOW()
         WHERE id = $8
         RETURNING *`,
        [
          task.title,
          task.description,
          task.taskType,
          task.level,
          task.instructions,
          task.wordLimit,
          task.isActive,
          Number(req.params.id)
        ]
      );

      if (!result.rows.length) {
        return res.status(404).json({
          success: false,
          message: "Writing topshirig‘i topilmadi."
        });
      }

      return res.json({
        success: true,
        task: mapTask(result.rows[0])
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// ADMIN: DELETE TASK
// DELETE /api/writing/:id
// =========================================

router.delete(
  "/:id",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      if (!validId(req.params.id)) {
        return sendValidationError(
          res,
          "Invalid writing task ID"
        );
      }

      const result = await pool.query(
        `DELETE FROM writing_tasks
         WHERE id = $1
         RETURNING id`,
        [Number(req.params.id)]
      );

      if (!result.rows.length) {
        return res.status(404).json({
          success: false,
          message: "Writing topshirig‘i topilmadi."
        });
      }

      return res.json({
        success: true,
        deletedId: result.rows[0].id
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// STUDENT: SUBMIT WRITING
// POST /api/writing/:id/submit
// =========================================

router.post(
  "/:id/submit",
  authenticateToken,
  async (req, res, next) => {
    try {
      const taskId = Number(req.params.id);

      if (
        !validId(taskId) ||
        !isObject(req.body) ||
        typeof req.body.content !== "string" ||
        !req.body.content.trim()
      ) {
        return sendValidationError(
          res,
          "Topshiriq yoki yozilgan matn noto‘g‘ri."
        );
      }

      const content = req.body.content.trim();

      if (content.length > 30000) {
        return sendValidationError(
          res,
          "Matn 30 000 belgidan oshmasligi kerak."
        );
      }

      const taskResult = await pool.query(
        `SELECT id, word_limit
         FROM writing_tasks
         WHERE id = $1
           AND is_active = TRUE`,
        [taskId]
      );

      if (!taskResult.rows.length) {
        return res.status(404).json({
          success: false,
          message: "Writing topshirig‘i topilmadi."
        });
      }

      const wordCount = content.split(/\s+/).length;
      const wordLimit = Number(
        taskResult.rows[0].word_limit || 0
      );

      if (wordLimit > 0 && wordCount > wordLimit) {
        return sendValidationError(
          res,
          `Matn ${wordLimit} ta so‘zdan oshmasligi kerak.`
        );
      }

      const result = await pool.query(
        `INSERT INTO writing_submissions (
           user_id,
           task_id,
           content,
           word_count
         )
         VALUES ($1, $2, $3, $4)
         RETURNING
           id,
           task_id,
           content,
           word_count,
           status,
           created_at`,
        [
          req.user.id,
          taskId,
          content,
          wordCount
        ]
      );

      return res.status(201).json({
        success: true,
        message: "Writing topshirig‘i yuborildi.",
        submission: result.rows[0]
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// STUDENT: GET MY SUBMISSIONS
// GET /api/writing/my/submissions
// =========================================

router.get(
  "/my/submissions",
  authenticateToken,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT
           s.id,
           s.task_id,
           t.title,
           s.content,
           s.word_count,
           s.status,
           s.score,
           s.feedback,
           s.created_at,
           s.reviewed_at
         FROM writing_submissions s
         JOIN writing_tasks t
           ON t.id = s.task_id
         WHERE s.user_id = $1
         ORDER BY s.created_at DESC, s.id DESC`,
        [req.user.id]
      );

      return res.json({
        success: true,
        submissions: result.rows
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// ADMIN: GET ALL SUBMISSIONS
// GET /api/writing/admin/submissions
// =========================================

router.get(
  "/admin/submissions",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT
           s.id,
           s.user_id,
           u.name,
           u.email,
           s.task_id,
           t.title,
           s.content,
           s.word_count,
           s.status,
           s.score,
           s.feedback,
           s.reviewed_by,
           s.reviewed_at,
           s.created_at
         FROM writing_submissions s
         JOIN users u
           ON u.id = s.user_id
         JOIN writing_tasks t
           ON t.id = s.task_id
         ORDER BY s.created_at DESC, s.id DESC`
      );

      return res.json({
        success: true,
        submissions: result.rows
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// ADMIN: REVIEW SUBMISSION
// PATCH /api/writing/admin/submissions/:id
// =========================================

router.patch(
  "/admin/submissions/:id",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);

      if (
        !validId(id) ||
        !isObject(req.body)
      ) {
        return sendValidationError(
          res,
          "Javob ID yoki yuborilgan ma’lumot noto‘g‘ri."
        );
      }

      const score = Number(req.body.score);
      const feedback = req.body.feedback;

      if (
        req.body.score === undefined ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > 100 ||
        typeof feedback !== "string" ||
        !feedback.trim()
      ) {
        return sendValidationError(
          res,
          "Baho 0–100 oralig‘ida va izoh bo‘sh bo‘lmasligi kerak."
        );
      }

      const result = await pool.query(
        `UPDATE writing_submissions
         SET score = $1,
             feedback = $2,
             status = 'reviewed',
             reviewed_by = $3,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = $4
         RETURNING
           id,
           score,
           feedback,
           status,
           reviewed_by,
           reviewed_at`,
        [
          score,
          feedback.trim(),
          req.user.id,
          id
        ]
      );

      if (!result.rows.length) {
        return res.status(404).json({
          success: false,
          message: "Topshiriq javobi topilmadi."
        });
      }

      return res.json({
        success: true,
        submission: result.rows[0]
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
