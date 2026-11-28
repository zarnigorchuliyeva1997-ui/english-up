"use strict";

const express = require("express");
const router = express.Router();

const {
  registerUser,
  loginUser
} = require("../services/authService");

const {
  authLimiter
} = require("../middleware/rateLimit");

const SESSION_COOKIE_NAME = "eu_session";

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: 7 * 24 * 60 * 60 * 1000
};

function setSessionCookie(res, token) {
  res.cookie(
    SESSION_COOKIE_NAME,
    token,
    COOKIE_OPTIONS
  );
}

// =========================================
// REGISTER
// =========================================

router.post(
  "/register",
  authLimiter,
  async (req, res, next) => {
    try {
      const result = await registerUser(req.body || {});

      setSessionCookie(res, result.token);

      return res.status(201).json({
        success: true,
        message: "Registration successful",
        user: result.user,
        token: result.token
      });
    } catch (error) {
      const message = String(error.message || "");

      if (message === "This email is already registered") {
        error.statusCode = 409;
      } else if (
        message.includes("required") ||
        message.includes("valid") ||
        message.includes("between")
      ) {
        error.statusCode = 400;
      }

      return next(error);
    }
  }
);

// =========================================
// LOGIN
// =========================================

router.post(
  "/login",
  authLimiter,
  async (req, res, next) => {
    try {
      const result = await loginUser(req.body || {});

      setSessionCookie(res, result.token);

      return res.status(200).json({
        success: true,
        message: "Login successful",
        user: result.user,
        token: result.token
      });
    } catch (error) {
      const message = String(error.message || "");

      if (message === "Invalid email or password") {
        error.statusCode = 401;
      } else if (
        message.includes("required") ||
        message.includes("valid")
      ) {
        error.statusCode = 400;
      } else if (message === "Account is inactive") {
        error.statusCode = 403;
      }

      return next(error);
    }
  }
);

// =========================================
// LOGOUT
// =========================================

router.post("/logout", (req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/"
  });

  return res.status(200).json({
    success: true,
    message: "Logout successful"
  });
});

module.exports = router;
