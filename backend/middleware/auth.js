"use strict";

const jwt = require("jsonwebtoken");

const SESSION_COOKIE_NAME = "eu_session";

function getTokenFromRequest(req) {
  // 1. Avval Authorization: Bearer token tekshiriladi.
  const authorization = req.headers.authorization;

  if (
    authorization &&
    typeof authorization === "string" &&
    authorization.startsWith("Bearer ")
  ) {
    const bearerToken = authorization.slice(7).trim();

    if (bearerToken) {
      return bearerToken;
    }
  }

  // 2. Brauzer sahifalar uchun yuboradigan HttpOnly cookie tekshiriladi.
  const cookieHeader = req.headers.cookie;

  if (typeof cookieHeader === "string" && cookieHeader.length > 0) {
    const cookies = cookieHeader.split(";");

    for (const cookie of cookies) {
      const separatorIndex = cookie.indexOf("=");

      if (separatorIndex === -1) {
        continue;
      }

      const name = cookie.slice(0, separatorIndex).trim();

      if (name !== SESSION_COOKIE_NAME) {
        continue;
      }

      const value = cookie.slice(separatorIndex + 1).trim();

      if (!value) {
        return null;
      }

      try {
        return decodeURIComponent(value);
      } catch {
        return null;
      }
    }
  }

  return null;
}

function authenticateToken(req, res, next) {
  try {
    const token = getTokenFromRequest(req);

    if (!token) {
      return res.status(401).json({
        success: false,
        code: "AUTHENTICATION_REQUIRED",
        message: "Avval akkauntingizga kiring."
      });
    }

    const jwtSecret = process.env.JWT_SECRET;

    if (!jwtSecret) {
      return res.status(500).json({
        success: false,
        code: "SERVER_CONFIGURATION_ERROR",
        message: "Server xavfsizlik sozlamasi mavjud emas."
      });
    }

    const decoded = jwt.verify(token, jwtSecret, {
      algorithms: ["HS256"]
    });

    if (
      !decoded ||
      !decoded.id ||
      !["student", "admin"].includes(decoded.role)
    ) {
      return res.status(401).json({
        success: false,
        code: "INVALID_TOKEN",
        message: "Kirish tokeni yaroqsiz. Qayta tizimga kiring."
      });
    }

    req.user = {
      id: decoded.id,
      role: decoded.role
    };

    req.authToken = token;

    return next();
  } catch (error) {
    if (
      error.name === "TokenExpiredError" ||
      error.name === "JsonWebTokenError" ||
      error.name === "NotBeforeError"
    ) {
      return res.status(401).json({
        success: false,
        code: "INVALID_OR_EXPIRED_TOKEN",
        message: "Sessiya muddati tugagan. Qayta tizimga kiring."
      });
    }

    return next(error);
  }
}

module.exports = authenticateToken;
