
"use strict";

const express = require("express");
const router = express.Router();

const authenticateToken = require("../middleware/auth");
const requireAdmin = require("../middleware/admin");

const courseService = require("../services/courseService");

// =========================================
// HELPERS
// =========================================

function getCourseId(value) {
  const id = Number(value);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return null;
  }

  return id;
}

function handleError(error, res, next) {
  if (
    error.message === "Course not found"
  ) {
    return res.status(404).json({
      success: false,
      message: "Course not found"
    });
  }

  if (
    error.message.startsWith("Invalid ") ||
    error.message === "No course fields provided"
  ) {
    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  return next(error);
}

// =========================================
// GET ACTIVE COURSES
// =========================================

router.get("/", async (req, res, next) => {
  try {
    const courses = await courseService.getAllCourses({
      isActive: true
    });

    res.json({
      success: true,
      courses
    });
  } catch (error) {
    next(error);
  }
});

// =========================================
// ADMIN: GET ALL COURSES
// =========================================

router.get(
  "/admin/all",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      const courses = await courseService.getAllCourses();

      res.json({
        success: true,
        courses
      });
    } catch (error) {
      next(error);
    }
  }
);

// =========================================
// ADMIN: CREATE COURSE
// =========================================

router.post(
  "/",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      const {
        title,
        level,
        description = ""
      } = req.body || {};

      if (
        typeof title !== "string" ||
        !title.trim() ||
        typeof level !== "string" ||
        !level.trim()
      ) {
        return res.status(400).json({
          success: false,
          message: "Course title and level are required"
        });
      }

      if (
        typeof description !== "string" ||
        description.length > 10000
      ) {
        return res.status(400).json({
          success: false,
          message: "Invalid course description"
        });
      }

      const course = await courseService.createCourse({
        title,
        level,
        description,
        isActive: false
      });

      return res.status(201).json({
        success: true,
        course
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  }
);

// =========================================
// ADMIN: UPDATE COURSE
// =========================================

router.patch(
  "/:id",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      const courseId = getCourseId(req.params.id);

      if (!courseId) {
        return res.status(400).json({
          success: false,
          message: "Invalid course ID"
        });
      }

      const {
        title,
        level,
        description
      } = req.body || {};

      const updateData = {};

      if (title !== undefined) {
        updateData.title = title;
      }

      if (level !== undefined) {
        updateData.level = level;
      }

      if (description !== undefined && description !== null) {
        updateData.description = description;
      }

      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({
          success: false,
          message: "No course fields provided"
        });
      }

      const course = await courseService.updateCourse(
        courseId,
        updateData
      );

      return res.json({
        success: true,
        course
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  }
);

// =========================================
// ADMIN: CHANGE COURSE STATUS
// =========================================

router.patch(
  "/:id/status",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      const courseId = getCourseId(req.params.id);
      const { isActive } = req.body || {};

      if (!courseId) {
        return res.status(400).json({
          success: false,
          message: "Invalid course ID"
        });
      }

      if (typeof isActive !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "isActive must be true or false"
        });
      }

      const course = await courseService.updateCourse(
        courseId,
        { isActive }
      );

      return res.json({
        success: true,
        course
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  }
);

// =========================================
// ADMIN: DELETE COURSE
// =========================================

router.delete(
  "/:id",
  authenticateToken,
  requireAdmin,
  async (req, res, next) => {
    try {
      const courseId = getCourseId(req.params.id);

      if (!courseId) {
        return res.status(400).json({
          success: false,
          message: "Invalid course ID"
        });
      }

      const result = await courseService.deleteCourse(courseId);

      return res.json({
        success: true,
        message: "Course deleted successfully",
        course: result
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  }
);

module.exports = router;
