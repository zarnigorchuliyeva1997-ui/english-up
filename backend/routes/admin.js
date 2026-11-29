
"use strict";

const express = require("express");
const router = express.Router();

const { pool } = require("../config/database");

const {
  getAdminDashboard,
  getStudents,
  getStudentDetails
} = require("../services/adminService");

const authenticateToken = require("../middleware/auth");
const requireAdmin = require("../middleware/admin");

// Barcha admin API yo'llarini himoyalash
router.use(authenticateToken, requireAdmin);

// =========================================
// ADMIN PROFILI
// =========================================

router.get("/me", async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT
         id,
         name,
         email,
         role,
         is_active,
         created_at
       FROM users
       WHERE id = $1
         AND role = 'admin'
         AND is_active = TRUE
       LIMIT 1`,
      [req.user.id]
    );

    if (!result.rows.length) {
      return res.status(403).json({
        success: false,
        message: "Admin account is not active"
      });
    }

    return res.json({
      success: true,
      user: result.rows[0]
    });
  } catch (error) {
    next(error);
  }
});

// =========================================
// ADMIN DASHBOARD
// =========================================

router.get("/dashboard", async (req, res, next) => {
  try {
    const statistics = await getAdminDashboard();

    return res.json({
      success: true,
      statistics
    });
  } catch (error) {
    next(error);
  }
});

// =========================================
// O'QUVCHILAR RO'YXATI
// =========================================

router.get("/students", async (req, res, next) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);

    const allowedSubscriptionStatuses = [
      "active",
      "expired",
      "none"
    ];

    const subscriptionStatus =
      req.query.subscriptionStatus || null;

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination parameters"
      });
    }

    if (
      subscriptionStatus &&
      !allowedSubscriptionStatuses.includes(
        subscriptionStatus
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid subscription status"
      });
    }

    const result = await getStudents({
      page,
      limit,
      search: req.query.search || null,
      level: req.query.level || null,
      status: req.query.status || null,
      subscriptionStatus
    });

    return res.json({
      success: true,
      students: result.items,
      pagination: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages
      }
    });
  } catch (error) {
    next(error);
  }
});

// =========================================
// BITTA O'QUVCHI MA'LUMOTLARI
// =========================================

router.get("/students/:id", async (req, res, next) => {
  try {
    const studentId = Number(req.params.id);

    if (
      !Number.isSafeInteger(studentId) ||
      studentId < 1
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID"
      });
    }

    const result = await getStudentDetails(studentId);

    if (!result) {
      return res.status(404).json({
        success: false,
        message: "Student not found"
      });
    }

    return res.json({
      success: true,
      ...result
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
