
"use strict";

const express = require("express");

const router = express.Router();

const authenticateToken = require("../middleware/auth");
const requireAdmin = require("../middleware/admin");

const readingService = require("../services/readingLibraryService");

// =========================================
// HELPERS
// =========================================

function validId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0;
}

function handleError(error, res, next) {
  const notFound = [
    "Book not found",
    "Question not found"
  ];

  const badRequest = [
    "Invalid ID",
    "Invalid book data",
    "Invalid question data",
    "Invalid book title",
    "Invalid author",
    "Invalid book level",
    "Invalid category",
    "Invalid book type",
    "Invalid page count",
    "Invalid description",
    "Invalid book content",
    "Invalid audio URL",
    "Invalid access type",
    "Invalid book status",
    "Question text is required",
    "Invalid question options",
    "All four answer options are required",
    "Invalid correct answer",
    "Invalid question points",
    "Invalid question explanation",
    "No book fields provided"
  ];

  if (notFound.includes(error.message)) {
    return res.status(404).json({
      success: false,
      message: error.message
    });
  }

  if (badRequest.includes(error.message)) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  return next(error);
}

// =========================================
// GET ACTIVE BOOKS
// GET /api/reading-library
// =========================================

router.get("/", authenticateToken, async (req, res, next) => {
  try {
    const books = await readingService.getAllBooks({
      status: "active"
    });

    const visibleBooks = books.filter(
      book =>
        book.access === "free" ||
        req.user.role === "admin"
    );

    return res.json({
      success: true,
      books: visibleBooks
    });
  } catch (error) {
    next(error);
  }
});

// =========================================
// ADMIN: GET ALL BOOKS
// GET /api/reading-library/admin/all
// =========================================

router.get(
  "/admin/all",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      const books = await readingService.getAllBooks(
        req.query
      );

      return res.json({
        success: true,
        books
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// GET ONE ACTIVE BOOK
// GET /api/reading-library/:id
// =========================================

router.get(
  "/:id",
  authenticateToken,
  async (req, res, next) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid book ID"
        });
      }

      const book = await readingService.getBookById(
        req.params.id
      );

      if (
        book.status !== "active" ||
        (
          book.access === "subscription" &&
          req.user.role !== "admin"
        )
      ) {
        return res.status(404).json({
          success: false,
          message: "Book not found"
        });
      }

      if (req.user.role !== "admin") {
        book.questions = (book.questions || []).map(
          question => ({
            id: question.id,
            bookId: question.bookId,
            text: question.text,
            options: question.options,
            points: question.points,
            sortOrder: question.sortOrder
          })
        );
      }

      return res.json({
        success: true,
        book
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  }
);

// =========================================
// ADMIN: CREATE BOOK
// POST /api/reading-library
// =========================================

router.post(
  "/",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      const book = await readingService.createBook(
        req.body,
        req.admin.id
      );

      return res.status(201).json({
        success: true,
        book
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  }
);

// =========================================
// ADMIN: UPDATE BOOK
// PATCH /api/reading-library/:id
// =========================================

router.patch(
  "/:id",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid book ID"
        });
      }

      const book = await readingService.updateBook(
        req.params.id,
        req.body
      );

      return res.json({
        success: true,
        book
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  }
);

// =========================================
// ADMIN: DELETE BOOK
// DELETE /api/reading-library/:id
// =========================================

router.delete(
  "/:id",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid book ID"
        });
      }

      const result = await readingService.deleteBook(
        req.params.id
      );

      return res.json({
        success: true,
        result
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  }
);

// =========================================
// ADMIN: ADD QUESTION
// POST /api/reading-library/:id/questions
// =========================================

router.post(
  "/:id/questions",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      if (!validId(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid book ID"
        });
      }

      const question = await readingService.addQuestion(
        req.params.id,
        req.body
      );

      return res.status(201).json({
        success: true,
        question
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  }
);

// =========================================
// ADMIN: UPDATE QUESTION
// PUT /api/reading-library/:id/questions/:questionId
// =========================================

router.put(
  "/:id/questions/:questionId",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      if (
        !validId(req.params.id) ||
        !validId(req.params.questionId)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid ID"
        });
      }

      const question = await readingService.updateQuestion(
        req.params.id,
        req.params.questionId,
        req.body
      );

      return res.json({
        success: true,
        question
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  }
);

// =========================================
// ADMIN: DELETE QUESTION
// DELETE /api/reading-library/:id/questions/:questionId
// =========================================

router.delete(
  "/:id/questions/:questionId",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      if (
        !validId(req.params.id) ||
        !validId(req.params.questionId)
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid ID"
        });
      }

      const result = await readingService.deleteQuestion(
        req.params.id,
        req.params.questionId
      );

      return res.json({
        success: true,
        result
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  }
);

module.exports = router;
