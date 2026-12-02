
"use strict";

const { pool } = require("../config/database");

const BOOK_TYPES = ["pdf", "ebook", "audio", "complete"];
const ACCESS_TYPES = ["free", "subscription"];
const BOOK_STATUSES = ["active", "draft", "archived"];

function validateId(value) {
  const id = Number(value);

  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new Error("Invalid ID");
  }

  return id;
}

function validateBook(data, partial = false) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid book data");
  }

  if (!partial || data.title !== undefined) {
    if (
      typeof data.title !== "string" ||
      !data.title.trim() ||
      data.title.trim().length > 200
    ) {
      throw new Error("Invalid book title");
    }
  }

  if (data.author !== undefined &&
      data.author !== null &&
      (typeof data.author !== "string" || data.author.length > 200)) {
    throw new Error("Invalid author");
  }

  if (data.level !== undefined &&
      (typeof data.level !== "string" ||
       !data.level.trim() ||
       data.level.length > 50)) {
    throw new Error("Invalid book level");
  }

  if (data.category !== undefined &&
      data.category !== null &&
      typeof data.category !== "string") {
    throw new Error("Invalid category");
  }

  if (data.type !== undefined &&
      !BOOK_TYPES.includes(data.type)) {
    throw new Error("Invalid book type");
  }

  if (data.pages !== undefined &&
      data.pages !== null &&
      data.pages !== "") {
    const pages = Number(data.pages);

    if (!Number.isSafeInteger(pages) || pages < 0) {
      throw new Error("Invalid page count");
    }
  }

  if (data.description !== undefined &&
      data.description !== null &&
      typeof data.description !== "string") {
    throw new Error("Invalid description");
  }

  if (data.content !== undefined &&
      data.content !== null &&
      typeof data.content !== "string") {
    throw new Error("Invalid book content");
  }

  if (data.audioUrl !== undefined &&
      data.audioUrl !== null &&
      typeof data.audioUrl !== "string") {
    throw new Error("Invalid audio URL");
  }

  if (data.access !== undefined &&
      !ACCESS_TYPES.includes(data.access)) {
    throw new Error("Invalid access type");
  }

  if (data.status !== undefined &&
      !BOOK_STATUSES.includes(data.status)) {
    throw new Error("Invalid book status");
  }
}

function validateQuestion(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Invalid question data");
  }

  if (
    typeof data.text !== "string" ||
    !data.text.trim()
  ) {
    throw new Error("Question text is required");
  }

  if (
    !data.options ||
    typeof data.options !== "object" ||
    Array.isArray(data.options)
  ) {
    throw new Error("Invalid question options");
  }

  for (const option of ["A", "B", "C", "D"]) {
    if (
      typeof data.options[option] !== "string" ||
      !data.options[option].trim()
    ) {
      throw new Error("All four answer options are required");
    }
  }

  if (!["A", "B", "C", "D"].includes(data.correct)) {
    throw new Error("Invalid correct answer");
  }

  const points = data.points === undefined
    ? 1
    : Number(data.points);

  if (!Number.isFinite(points) || points <= 0) {
    throw new Error("Invalid question points");
  }

  if (
    data.explanation !== undefined &&
    data.explanation !== null &&
    typeof data.explanation !== "string"
  ) {
    throw new Error("Invalid question explanation");
  }
}

function normalizeBook(row) {
  return {
    ...row,
    id: String(row.id),
    type: row.book_type,
    access: row.access_type,
    audioUrl: row.audio_url,
    coverName: row.cover_name,
    pdfName: row.pdf_name,
    audioName: row.audio_name,
    coverKey: row.cover_key,
    pdfKey: row.pdf_key,
    audioKey: row.audio_key,
    pages: row.pages === null ? "" : row.pages
  };
}

function normalizeQuestion(row) {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    text: row.question,
    options: row.options,
    correct: row.correct_answer,
    points: Number(row.points),
    explanation: row.explanation || "",
    sortOrder: row.question_order
  };
}

// =========================================
// GET ALL BOOKS
// =========================================

async function getAllBooks(filters = {}) {
  const conditions = [];
  const values = [];

  if (filters.level) {
    values.push(filters.level);
    conditions.push(`level = $${values.length}`);
  }

  if (filters.type) {
    values.push(filters.type);
    conditions.push(`book_type = $${values.length}`);
  }

  if (filters.access) {
    values.push(filters.access);
    conditions.push(`access_type = $${values.length}`);
  }

  if (filters.status) {
    values.push(filters.status);
    conditions.push(`status = $${values.length}`);
  }

  if (filters.search) {
    values.push(`%${String(filters.search).trim()}%`);
    conditions.push(
      `(title ILIKE $${values.length} OR author ILIKE $${values.length})`
    );
  }

  const where = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const result = await pool.query(
    `SELECT
       b.*,
       COUNT(q.id)::INTEGER AS questions_count
     FROM reading_library_books b
     LEFT JOIN reading_library_questions q
       ON q.book_id = b.id
     ${where}
     GROUP BY b.id
     ORDER BY b.created_at DESC, b.id DESC`,
    values
  );

  return result.rows.map(normalizeBook);
}

// =========================================
// GET BOOK BY ID
// =========================================

async function getBookById(bookId) {
  const id = validateId(bookId);

  const bookResult = await pool.query(
    `SELECT *
     FROM reading_library_books
     WHERE id = $1`,
    [id]
  );

  if (!bookResult.rows.length) {
    throw new Error("Book not found");
  }

  const questionsResult = await pool.query(
    `SELECT *
     FROM reading_library_questions
     WHERE book_id = $1
     ORDER BY question_order ASC, id ASC`,
    [id]
  );

  return {
    ...normalizeBook(bookResult.rows[0]),
    questions: questionsResult.rows.map(normalizeQuestion)
  };
}

// =========================================
// CREATE BOOK
// =========================================

async function createBook(data, adminId) {
  validateBook(data);

  const result = await pool.query(
    `INSERT INTO reading_library_books (
       title,
       author,
       level,
       category,
       book_type,
       pages,
       description,
       content,
       audio_url,
       access_type,
       status,
       created_by
     )
     VALUES (
       $1, $2, $3, $4, $5, $6,
       $7, $8, $9, $10, $11, $12
     )
     RETURNING *`,
    [
      data.title.trim(),
      data.author?.trim() || null,
      data.level || "beginner",
      data.category?.trim() || null,
      data.type || "pdf",
      data.pages === "" || data.pages === undefined
        ? null
        : data.pages,
      data.description || null,
      data.content || null,
      data.audioUrl || null,
      data.access || "free",
      data.status || "draft",
      adminId ? validateId(adminId) : null
    ]
  );

  return normalizeBook(result.rows[0]);
}

// =========================================
// UPDATE BOOK
// =========================================

async function updateBook(bookId, data) {
  const id = validateId(bookId);

  validateBook(data, true);

  const fieldMap = {
    title: "title",
    author: "author",
    level: "level",
    category: "category",
    type: "book_type",
    pages: "pages",
    description: "description",
    content: "content",
    audioUrl: "audio_url",
    access: "access_type",
    status: "status",
    coverKey: "cover_key",
    pdfKey: "pdf_key",
    audioKey: "audio_key",
    coverName: "cover_name",
    pdfName: "pdf_name",
    audioName: "audio_name"
  };

  const fields = [];
  const values = [];

  for (const [key, column] of Object.entries(fieldMap)) {
    if (data[key] === undefined) continue;

    let value = data[key];

    if (typeof value === "string") {
      value = value.trim();
    }

    if (key === "pages" && value === "") {
      value = null;
    }

    values.push(value);
    fields.push(`${column} = $${values.length}`);
  }

  if (!fields.length) {
    throw new Error("No book fields provided");
  }

  values.push(id);

  const result = await pool.query(
    `UPDATE reading_library_books
     SET ${fields.join(", ")}
     WHERE id = $${values.length}
     RETURNING *`,
    values
  );

  if (!result.rows.length) {
    throw new Error("Book not found");
  }

  return normalizeBook(result.rows[0]);
}

// =========================================
// DELETE BOOK
// =========================================

async function deleteBook(bookId) {
  const id = validateId(bookId);

  const result = await pool.query(
    `DELETE FROM reading_library_books
     WHERE id = $1
     RETURNING id, title`,
    [id]
  );

  if (!result.rows.length) {
    throw new Error("Book not found");
  }

  return {
    success: true,
    id: String(result.rows[0].id),
    title: result.rows[0].title
  };
}

// =========================================
// ADD QUESTION
// =========================================

async function addQuestion(bookId, data) {
  const id = validateId(bookId);

  validateQuestion(data);

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const book = await client.query(
      `SELECT id
       FROM reading_library_books
       WHERE id = $1
       FOR UPDATE`,
      [id]
    );

    if (!book.rows.length) {
      throw new Error("Book not found");
    }

    const orderResult = await client.query(
      `SELECT COALESCE(MAX(question_order), 0) + 1 AS next_order
       FROM reading_library_questions
       WHERE book_id = $1`,
      [id]
    );

    const questionOrder = orderResult.rows[0].next_order;

    const result = await client.query(
      `INSERT INTO reading_library_questions (
         book_id,
         question,
         options,
         correct_answer,
         points,
         explanation,
         question_order
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        id,
        data.text.trim(),
        JSON.stringify(data.options),
        data.correct,
        data.points === undefined ? 1 : Number(data.points),
        data.explanation?.trim() || null,
        questionOrder
      ]
    );

    await client.query("COMMIT");

    return normalizeQuestion(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

// =========================================
// UPDATE QUESTION
// =========================================

async function updateQuestion(bookId, questionId, data) {
  const id = validateId(bookId);
  const qId = validateId(questionId);

  validateQuestion(data);

  const result = await pool.query(
    `UPDATE reading_library_questions
     SET
       question = $1,
       options = $2,
       correct_answer = $3,
       points = $4,
       explanation = $5
     WHERE id = $6 AND book_id = $7
     RETURNING *`,
    [
      data.text.trim(),
      JSON.stringify(data.options),
      data.correct,
      data.points === undefined ? 1 : Number(data.points),
      data.explanation?.trim() || null,
      qId,
      id
    ]
  );

  if (!result.rows.length) {
    throw new Error("Question not found");
  }

  return normalizeQuestion(result.rows[0]);
}

// =========================================
// DELETE QUESTION
// =========================================

async function deleteQuestion(bookId, questionId) {
  const id = validateId(bookId);
  const qId = validateId(questionId);

  const result = await pool.query(
    `DELETE FROM reading_library_questions
     WHERE id = $1 AND book_id = $2
     RETURNING id`,
    [qId, id]
  );

  if (!result.rows.length) {
    throw new Error("Question not found");
  }

  return {
    success: true,
    id: String(result.rows[0].id)
  };
}

// =========================================
// EXPORTS
// =========================================

module.exports = {
  getAllBooks,
  getBookById,
  createBook,
  updateBook,
  deleteBook,
  addQuestion,
  updateQuestion,
  deleteQuestion
};
