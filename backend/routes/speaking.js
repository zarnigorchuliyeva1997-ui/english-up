const express = require("express");
const { pool } = require("../config/database");
const auth = require("../middleware/auth");
const admin = require("../middleware/admin");
const { getFileUrl } = require("../services/fileService");

const router = express.Router();

const TASK_META_PREFIX = "__ENGLISH_UP_SPEAKING_META__:";
const QUESTION_META_PREFIX = "__ENGLISH_UP_SPEAKING_QUESTION__:";

const VALID_LEVELS = [
  "beginner",
  "elementary",
  "preintermediate",
  "intermediate",
  "upperintermediate",
  "ielts"
];

const VALID_TYPES = [
  "personal",
  "dialogue",
  "monologue",
  "picture",
  "discussion",
  "ielts-part-1",
  "ielts-part-2",
  "ielts-part-3"
];

function parseJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function readTaskMeta(description) {
  if (
    typeof description !== "string" ||
    !description.startsWith(TASK_META_PREFIX)
  ) {
    return {
      description: description || "",
      type: "personal",
      category: "",
      preparation: 30,
      duration: 60,
      attempts: 3,
      sample: "",
      access: "free",
      status: "draft"
    };
  }

  const metadata = parseJson(
    description.slice(TASK_META_PREFIX.length)
  );

  if (!metadata || typeof metadata !== "object") {
    return {
      description: "",
      type: "personal",
      category: "",
      preparation: 30,
      duration: 60,
      attempts: 3,
      sample: "",
      access: "free",
      status: "draft"
    };
  }

  return {
    description: metadata.description || "",
    type: metadata.type || "personal",
    category: metadata.category || "",
    preparation: Number(metadata.preparation ?? 30),
    duration: Number(metadata.duration ?? 60),
    attempts: Number(metadata.attempts ?? 3),
    sample: metadata.sample || "",
    access: metadata.access || "free",
    status: metadata.status || "draft"
  };
}

function saveTaskMeta(data) {
  return TASK_META_PREFIX + JSON.stringify({
    description: data.description || "",
    type: data.type || "personal",
    category: data.category || "",
    preparation: Number(data.preparation ?? 30),
    duration: Number(data.duration ?? 60),
    attempts: Number(data.attempts ?? 3),
    sample: data.sample || "",
    access: data.access || "free",
    status: data.status || "draft"
  });
}

function mapTask(row) {
  const meta = readTaskMeta(row.description);

  return {
    id: row.id,
    courseId: row.course_id,
    lessonId: row.lesson_id,
    title: row.title,
    description: meta.description,
    level: row.level || "beginner",
    type: meta.type,
    category: meta.category,
    preparation: meta.preparation,
    duration: meta.duration,
    attempts: meta.attempts,
    instructions: row.instructions || "",
    sample: meta.sample,
    access: meta.access,
    status: row.is_active ? "active" : meta.status,
    isActive: row.is_active,
    timeLimit: row.time_limit,
    questionCount: Number(row.question_count || 0),
    submissionCount: Number(row.submission_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function readQuestionMeta(question) {
  if (
    typeof question !== "string" ||
    !question.startsWith(QUESTION_META_PREFIX)
  ) {
    return {
      text: question || "",
      hint: "",
      sample: ""
    };
  }

  const metadata = parseJson(
    question.slice(QUESTION_META_PREFIX.length)
  );

  if (!metadata || typeof metadata !== "object") {
    return {
      text: "",
      hint: "",
      sample: ""
    };
  }

  return {
    text: metadata.text || "",
    hint: metadata.hint || "",
    sample: metadata.sample || ""
  };
}

function saveQuestionMeta(data) {
  return QUESTION_META_PREFIX + JSON.stringify({
    text: data.text || "",
    hint: data.hint || "",
    sample: data.sample || ""
  });
}

function mapQuestion(row) {
  const meta = readQuestionMeta(row.question);

  return {
    id: row.id,
    taskId: row.speaking_task_id,
    text: meta.text,
    hint: meta.hint,
    sample: meta.sample,
    preparation: Number(row.preparation_seconds ?? 0),
    time: Number(row.speaking_seconds ?? 60),
    order: Number(row.question_order || 1),
    createdAt: row.created_at
  };
}

function validateTask(body) {
  const title =
    typeof body.title === "string" ? body.title.trim() : "";

  const instructions =
    typeof body.instructions === "string"
      ? body.instructions.trim()
      : "";

  const level = body.level || "beginner";
  const type = body.type || "personal";

  const preparation = Number(body.preparation ?? 30);
  const duration = Number(body.duration ?? 60);
  const attempts = Number(body.attempts ?? 3);

  if (!title || title.length > 180) {
    return "Sarlavha 1–180 belgi oralig‘ida bo‘lishi kerak.";
  }

  if (!VALID_LEVELS.includes(level)) {
    return "English darajasi noto‘g‘ri.";
  }

  if (!VALID_TYPES.includes(type)) {
    return "Speaking turi noto‘g‘ri.";
  }

  if (
    !Number.isInteger(preparation) ||
    preparation < 0 ||
    preparation > 3600
  ) {
    return "Tayyorgarlik vaqti noto‘g‘ri.";
  }

  if (
    !Number.isInteger(duration) ||
    duration < 10 ||
    duration > 3600
  ) {
    return "Speaking vaqti 10–3600 soniya oralig‘ida bo‘lishi kerak.";
  }

  if (
    !Number.isInteger(attempts) ||
    ![0, 1, 2, 3, 5].includes(attempts)
  ) {
    return "Urinishlar soni noto‘g‘ri.";
  }

  if (
    body.access !== undefined &&
    !["free", "subscription"].includes(body.access)
  ) {
    return "Kirish turi noto‘g‘ri.";
  }

  if (
    body.status !== undefined &&
    !["draft", "active", "archived"].includes(body.status)
  ) {
    return "Topshiriq holati noto‘g‘ri.";
  }

  if (
    body.category !== undefined &&
    typeof body.category !== "string"
  ) {
    return "Kategoriya noto‘g‘ri.";
  }

  if (
    body.description !== undefined &&
    typeof body.description !== "string"
  ) {
    return "Tavsif noto‘g‘ri.";
  }

  if (
    body.sample !== undefined &&
    typeof body.sample !== "string"
  ) {
    return "Namuna javob noto‘g‘ri.";
  }

  if (
    body.instructions !== undefined &&
    typeof body.instructions !== "string"
  ) {
    return "Ko‘rsatmalar noto‘g‘ri.";
  }

  return null;
}

function validateOptionalId(value) {
  return (
    value === undefined ||
    value === null ||
    (Number.isInteger(Number(value)) && Number(value) > 0)
  );
}

async function getAdminTaskById(id) {
  const result = await pool.query(
    `SELECT
       t.*,
       (
         SELECT COUNT(*)::INTEGER
         FROM speaking_questions q
         WHERE q.speaking_task_id = t.id
       ) AS question_count,
       (
         SELECT COUNT(*)::INTEGER
         FROM speaking_submissions s
         WHERE s.task_id = t.id
       ) AS submission_count
     FROM speaking_tasks t
     WHERE t.id = $1`,
    [id]
  );

  return result.rows[0] || null;
}

// =========================================
// ADMIN: GET ALL SPEAKING TASKS
// GET /api/speaking/admin/all
// =========================================

router.get(
  "/admin/all",
  auth,
  admin,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT
           t.*,
           (
             SELECT COUNT(*)::INTEGER
             FROM speaking_questions q
             WHERE q.speaking_task_id = t.id
           ) AS question_count,
           (
             SELECT COUNT(*)::INTEGER
             FROM speaking_submissions s
             WHERE s.task_id = t.id
           ) AS submission_count
         FROM speaking_tasks t
         ORDER BY t.created_at DESC, t.id DESC`
      );

      res.json({
        success: true,
        tasks: result.rows.map(mapTask)
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// ADMIN: GET ONE TASK WITH QUESTIONS
// GET /api/speaking/admin/:id
// =========================================

router.get(
  "/admin/:id",
  auth,
  admin,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "Speaking ID noto‘g‘ri."
        });
      }

      const task = await getAdminTaskById(id);

      if (!task) {
        return res.status(404).json({
          success: false,
          message: "Speaking topshirig‘i topilmadi."
        });
      }

      const questions = await pool.query(
        `SELECT *
         FROM speaking_questions
         WHERE speaking_task_id = $1
         ORDER BY question_order, id`,
        [id]
      );

      res.json({
        success: true,
        task: mapTask(task),
        questions: questions.rows.map(mapQuestion)
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// STUDENT: GET ACTIVE TASKS
// GET /api/speaking
// =========================================

router.get("/", auth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT
         t.*,
         (
           SELECT COUNT(*)::INTEGER
           FROM speaking_questions q
           WHERE q.speaking_task_id = t.id
         ) AS question_count
       FROM speaking_tasks t
       WHERE t.is_active = TRUE
       ORDER BY t.level NULLS LAST, t.created_at, t.id`
    );

    res.json({
      success: true,
      tasks: result.rows.map(mapTask)
    });
  } catch (error) {
    next(error);
  }
});

// =========================================
// STUDENT: GET ONE ACTIVE TASK
// GET /api/speaking/:id
// =========================================

router.get("/:id", auth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: "Speaking ID noto‘g‘ri."
      });
    }

    const task = await pool.query(
      `SELECT *
       FROM speaking_tasks
       WHERE id = $1 AND is_active = TRUE`,
      [id]
    );

    if (task.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Speaking topshirig‘i topilmadi."
      });
    }

    const questions = await pool.query(
      `SELECT *
       FROM speaking_questions
       WHERE speaking_task_id = $1
       ORDER BY question_order, id`,
      [id]
    );

    res.json({
      success: true,
      task: mapTask(task.rows[0]),
      questions: questions.rows.map(mapQuestion)
    });
  } catch (error) {
    next(error);
  }
});

// =========================================
// ADMIN: CREATE TASK
// POST /api/speaking
// =========================================

router.post("/", auth, admin, async (req, res, next) => {
  try {
    const validationError = validateTask(req.body);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError
      });
    }

    const {
      courseId,
      lessonId,
      title,
      description,
      level,
      instructions,
      type,
      category,
      preparation,
      duration,
      attempts,
      sample,
      access,
      status
    } = req.body;

    if (
      !validateOptionalId(courseId) ||
      !validateOptionalId(lessonId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Course ID yoki Lesson ID noto‘g‘ri."
      });
    }

    const taskStatus = status || "draft";
    const isActive = taskStatus === "active";

    const metadata = saveTaskMeta({
      description,
      type,
      category,
      preparation,
      duration,
      attempts,
      sample,
      access,
      status: taskStatus
    });

    const result = await pool.query(
      `INSERT INTO speaking_tasks
       (
         course_id,
         lesson_id,
         title,
         description,
         level,
         instructions,
         time_limit,
         is_active
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        courseId || null,
        lessonId || null,
        title.trim(),
        metadata,
        level || "beginner",
        instructions || "",
        Number(duration ?? 60),
        isActive
      ]
    );

    res.status(201).json({
      success: true,
      task: mapTask(result.rows[0])
    });
  } catch (error) {
    next(error);
  }
});

// =========================================
// ADMIN: UPDATE TASK
// PATCH /api/speaking/:id
// =========================================

router.patch("/:id", auth, admin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: "Speaking ID noto‘g‘ri."
      });
    }

    const existing = await getAdminTaskById(id);

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Speaking topshirig‘i topilmadi."
      });
    }

    const currentMeta = readTaskMeta(existing.description);

    const merged = {
      title: req.body.title ?? existing.title,
      description: req.body.description ?? currentMeta.description,
      level: req.body.level ?? existing.level,
      instructions: req.body.instructions ?? existing.instructions,
      type: req.body.type ?? currentMeta.type,
      category: req.body.category ?? currentMeta.category,
      preparation: req.body.preparation ?? currentMeta.preparation,
      duration: req.body.duration ?? currentMeta.duration,
      attempts: req.body.attempts ?? currentMeta.attempts,
      sample: req.body.sample ?? currentMeta.sample,
      access: req.body.access ?? currentMeta.access,
      status: req.body.status ??
        (existing.is_active ? "active" : currentMeta.status)
    };

    const validationError = validateTask(merged);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError
      });
    }

    const metadata = saveTaskMeta(merged);
    const isActive = merged.status === "active";

    const result = await pool.query(
      `UPDATE speaking_tasks
       SET title = $1,
           description = $2,
           level = $3,
           instructions = $4,
           time_limit = $5,
           is_active = $6,
           updated_at = NOW()
       WHERE id = $7
       RETURNING *`,
      [
        merged.title.trim(),
        metadata,
        merged.level,
        merged.instructions || "",
        Number(merged.duration),
        isActive,
        id
      ]
    );

    res.json({
      success: true,
      task: mapTask(result.rows[0])
    });
  } catch (error) {
    next(error);
  }
});

// =========================================
// ADMIN: DELETE TASK
// DELETE /api/speaking/:id
// =========================================

router.delete("/:id", auth, admin, async (req, res, next) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: "Speaking ID noto‘g‘ri."
      });
    }

    const result = await pool.query(
      `DELETE FROM speaking_tasks
       WHERE id = $1
       RETURNING id`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Speaking topshirig‘i topilmadi."
      });
    }

    res.json({
      success: true,
      message: "Speaking topshirig‘i o‘chirildi."
    });
  } catch (error) {
    next(error);
  }
});

// =========================================
// ADMIN: ADD QUESTION
// POST /api/speaking/:id/questions
// =========================================

router.post(
  "/:id/questions",
  auth,
  admin,
  async (req, res, next) => {
    try {
      const taskId = Number(req.params.id);

      const text =
        typeof req.body.text === "string"
          ? req.body.text.trim()
          : typeof req.body.question === "string"
            ? req.body.question.trim()
            : "";

      const hint = req.body.hint || "";
      const sample = req.body.sample || "";
      const preparation = Number(req.body.preparation ?? 0);
      const time = Number(req.body.time ?? req.body.speakingSeconds ?? 60);
      const order = Number(req.body.order ?? req.body.questionOrder ?? 1);

      if (
        !Number.isInteger(taskId) ||
        taskId < 1 ||
        !text
      ) {
        return res.status(400).json({
          success: false,
          message: "Savol matni yoki topshiriq ID noto‘g‘ri."
        });
      }

      if (
        typeof hint !== "string" ||
        typeof sample !== "string" ||
        !Number.isInteger(preparation) ||
        preparation < 0 ||
        preparation > 3600 ||
        !Number.isInteger(time) ||
        time < 10 ||
        time > 3600 ||
        !Number.isInteger(order) ||
        order < 1
      ) {
        return res.status(400).json({
          success: false,
          message: "Savol ma’lumotlari yoki vaqt qiymatlari noto‘g‘ri."
        });
      }

      const task = await pool.query(
        "SELECT id FROM speaking_tasks WHERE id = $1",
        [taskId]
      );

      if (task.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Speaking topshirig‘i topilmadi."
        });
      }

      const questionValue = saveQuestionMeta({
        text,
        hint,
        sample
      });

      const result = await pool.query(
        `INSERT INTO speaking_questions
         (
           speaking_task_id,
           question,
           preparation_seconds,
           speaking_seconds,
           question_order
         )
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
          taskId,
          questionValue,
          preparation,
          time,
          order
        ]
      );

      res.status(201).json({
        success: true,
        question: mapQuestion(result.rows[0])
      });
    } catch (error) {
      if (error.code === "23505") {
        return res.status(409).json({
          success: false,
          message: "Bu tartib raqami allaqachon ishlatilgan."
        });
      }

      next(error);
    }
  }
);

// =========================================
// ADMIN: UPDATE QUESTION
// PATCH /api/speaking/:id/questions/:questionId
// =========================================

router.patch(
  "/:id/questions/:questionId",
  auth,
  admin,
  async (req, res, next) => {
    try {
      const taskId = Number(req.params.id);
      const questionId = Number(req.params.questionId);

      if (
        !Number.isInteger(taskId) ||
        taskId < 1 ||
        !Number.isInteger(questionId) ||
        questionId < 1
      ) {
        return res.status(400).json({
          success: false,
          message: "Topshiriq yoki savol ID noto‘g‘ri."
        });
      }

      const existing = await pool.query(
        `SELECT *
         FROM speaking_questions
         WHERE id = $1 AND speaking_task_id = $2`,
        [questionId, taskId]
      );

      if (existing.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Savol topilmadi."
        });
      }

      const oldRow = existing.rows[0];
      const oldMeta = readQuestionMeta(oldRow.question);

      const text =
        req.body.text ??
        req.body.question ??
        oldMeta.text;

      const hint = req.body.hint ?? oldMeta.hint;
      const sample = req.body.sample ?? oldMeta.sample;
      const preparation = Number(
        req.body.preparation ?? oldRow.preparation_seconds ?? 0
      );
      const time = Number(
        req.body.time ??
        req.body.speakingSeconds ??
        oldRow.speaking_seconds ??
        60
      );
      const order = Number(
        req.body.order ??
        req.body.questionOrder ??
        oldRow.question_order
      );

      if (
        typeof text !== "string" ||
        !text.trim() ||
        typeof hint !== "string" ||
        typeof sample !== "string" ||
        !Number.isInteger(preparation) ||
        preparation < 0 ||
        preparation > 3600 ||
        !Number.isInteger(time) ||
        time < 10 ||
        time > 3600 ||
        !Number.isInteger(order) ||
        order < 1
      ) {
        return res.status(400).json({
          success: false,
          message: "Savol ma’lumotlari noto‘g‘ri."
        });
      }

      const result = await pool.query(
        `UPDATE speaking_questions
         SET question = $1,
             preparation_seconds = $2,
             speaking_seconds = $3,
             question_order = $4
         WHERE id = $5 AND speaking_task_id = $6
         RETURNING *`,
        [
          saveQuestionMeta({
            text: text.trim(),
            hint,
            sample
          }),
          preparation,
          time,
          order,
          questionId,
          taskId
        ]
      );

      res.json({
        success: true,
        question: mapQuestion(result.rows[0])
      });
    } catch (error) {
      if (error.code === "23505") {
        return res.status(409).json({
          success: false,
          message: "Bu tartib raqami allaqachon ishlatilgan."
        });
      }

      next(error);
    }
  }
);

// =========================================
// ADMIN: DELETE QUESTION
// DELETE /api/speaking/:id/questions/:questionId
// =========================================

router.delete(
  "/:id/questions/:questionId",
  auth,
  admin,
  async (req, res, next) => {
    try {
      const taskId = Number(req.params.id);
      const questionId = Number(req.params.questionId);

      if (
        !Number.isInteger(taskId) ||
        taskId < 1 ||
        !Number.isInteger(questionId) ||
        questionId < 1
      ) {
        return res.status(400).json({
          success: false,
          message: "Topshiriq yoki savol ID noto‘g‘ri."
        });
      }

      const result = await pool.query(
        `DELETE FROM speaking_questions
         WHERE id = $1 AND speaking_task_id = $2
         RETURNING id`,
        [questionId, taskId]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Savol topilmadi."
        });
      }

      res.json({
        success: true,
        message: "Savol o‘chirildi."
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// STUDENT: SUBMIT SPEAKING AUDIO
// POST /api/speaking/:id/submit
// =========================================

router.post("/:id/submit", auth, async (req, res, next) => {
  try {
    const taskId = Number(req.params.id);
    const { audioKey, durationSeconds } = req.body;

    if (
      !Number.isInteger(taskId) ||
      taskId < 1 ||
      typeof audioKey !== "string" ||
      !audioKey.startsWith("english-up/speaking/") ||
      audioKey.includes("..") ||
      audioKey.includes("\\")
    ) {
      return res.status(400).json({
        success: false,
        message: "Speaking audio fayli yoki ID noto‘g‘ri."
      });
    }

    const duration = Number(durationSeconds);

    if (
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 900
    ) {
      return res.status(400).json({
        success: false,
        message: "Audio davomiyligi 1–900 soniya oralig‘ida bo‘lishi kerak."
      });
    }

    const task = await pool.query(
      `SELECT id
       FROM speaking_tasks
       WHERE id = $1 AND is_active = TRUE`,
      [taskId]
    );

    if (task.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Speaking topshirig‘i topilmadi yoki faol emas."
      });
    }

    const result = await pool.query(
      `INSERT INTO speaking_submissions
       (user_id, task_id, audio_key, duration_seconds)
       VALUES ($1, $2, $3, $4)
       RETURNING
         id,
         task_id,
         duration_seconds,
         status,
         created_at`,
      [req.user.id, taskId, audioKey, duration]
    );

    res.status(201).json({
      success: true,
      message: "Speaking javobi yuborildi.",
      submission: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

// =========================================
// STUDENT: GET MY SUBMISSIONS
// GET /api/speaking/my/submissions
// =========================================

router.get(
  "/my/submissions",
  auth,
  async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT
           s.id,
           s.task_id,
           t.title,
           s.duration_seconds,
           s.status,
           s.score,
           s.feedback,
           s.created_at,
           s.reviewed_at
         FROM speaking_submissions s
         JOIN speaking_tasks t ON t.id = s.task_id
         WHERE s.user_id = $1
         ORDER BY s.created_at DESC, s.id DESC`,
        [req.user.id]
      );

      res.json({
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
// GET /api/speaking/admin/submissions
// =========================================

router.get(
  "/admin/submissions",
  auth,
  admin,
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
           s.audio_key,
           s.duration_seconds,
           s.transcript,
           s.status,
           s.score,
           s.feedback,
           s.reviewed_by,
           s.reviewed_at,
           s.created_at
         FROM speaking_submissions s
         JOIN users u ON u.id = s.user_id
         JOIN speaking_tasks t ON t.id = s.task_id
         ORDER BY s.created_at DESC, s.id DESC`
      );

      res.json({
        success: true,
        submissions: result.rows
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// ADMIN: GET SUBMISSION AUDIO URL
// GET /api/speaking/admin/submissions/:id/audio
// =========================================

router.get(
  "/admin/submissions/:id/audio",
  auth,
  admin,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);

      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({
          success: false,
          message: "Javob ID noto‘g‘ri."
        });
      }

      const result = await pool.query(
        `SELECT audio_key
         FROM speaking_submissions
         WHERE id = $1`,
        [id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Audio javob topilmadi."
        });
      }

      const audioUrl = await getFileUrl(result.rows[0].audio_key);

      res.json({
        success: true,
        audioUrl
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// ADMIN: REVIEW SUBMISSION
// PATCH /api/speaking/admin/submissions/:id
// =========================================

router.patch(
  "/admin/submissions/:id",
  auth,
  admin,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const score = Number(req.body.score);
      const { feedback } = req.body;

      if (
        !Number.isInteger(id) ||
        id < 1 ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > 100 ||
        typeof feedback !== "string" ||
        !feedback.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Baho yoki izoh noto‘g‘ri."
        });
      }

      const result = await pool.query(
        `UPDATE speaking_submissions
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
        [score, feedback.trim(), req.user.id, id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Speaking javobi topilmadi."
        });
      }

      res.json({
        success: true,
        submission: result.rows[0]
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// ADMIN: ACTIVATE / DEACTIVATE TASK
// PATCH /api/speaking/:id/status
// =========================================

router.patch(
  "/:id/status",
  auth,
  admin,
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const { isActive } = req.body;

      if (
        !Number.isInteger(id) ||
        id < 1 ||
        typeof isActive !== "boolean"
      ) {
        return res.status(400).json({
          success: false,
          message: "ID yoki holat noto‘g‘ri."
        });
      }

      const result = await pool.query(
        `UPDATE speaking_tasks
         SET is_active = $1,
             updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
        [isActive, id]
      );

      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "Speaking topshirig‘i topilmadi."
        });
      }

      res.json({
        success: true,
        task: mapTask(result.rows[0])
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
