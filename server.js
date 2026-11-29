
"use strict";

const express = require("express");
const cors = require("cors");
const path = require("path");
const jwt = require("jsonwebtoken");

const {
  pool,
  testDatabase,
  closeDatabase
} = require("./backend/config/database");

const authenticateToken = require("./backend/middleware/auth");
const requireSubscription = require("./backend/middleware/requireSubscription");

const app = express();

app.disable("x-powered-by");

if (process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

// =========================================
// CORS CONFIGURATION
// =========================================

const allowedOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map(origin => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin) {
      return callback(null, true);
    }

    const normalizedOrigin = origin.replace(/\/+$/, "");

    callback(null, allowedOrigins.includes(normalizedOrigin));
  },
  credentials: true,
  methods: [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "OPTIONS"
  ],
  allowedHeaders: [
    "Content-Type",
    "Authorization"
  ],
  optionsSuccessStatus: 204
}));

// =========================================
// BODY PARSING
// =========================================

app.use(express.json({
  limit: "10mb"
}));

app.use(express.urlencoded({
  extended: true,
  limit: "10mb"
}));

// =========================================
// PUBLIC HEALTH ROUTES
// =========================================

app.get("/api/health", (req, res) => {
  return res.json({
    success: true,
    status: "online",
    service: "English Up API",
    timestamp: new Date().toISOString()
  });
});

app.get("/api/health/database", async (req, res) => {
  try {
    const result = await testDatabase();

    return res.json({
      success: true,
      database: "connected",
      time: result.current_time,
      databaseName: result.database_name
    });
  } catch (error) {
    console.error(
      "Database health check failed:",
      error.message
    );

    return res.status(503).json({
      success: false,
      database: "disconnected",
      message: "PostgreSQL connection failed"
    });
  }
});

// =========================================
// API AUTHORIZATION
// =========================================

const publicApiPaths = [
  "/api/health",
  "/api/health/database",
  "/api/auth",
  "/api/activation-codes/check"
];

const authenticatedWithoutSubscription = [
  "/api/activation-codes/redeem",
  "/api/subscriptions/me"
];

function matchesPath(pathname, route) {
  return pathname === route ||
    pathname.startsWith(route + "/");
}

app.use("/api", (req, res, next) => {
  const fullPath = "/api" + req.path;

  const isPublic = publicApiPaths.some(route =>
    matchesPath(fullPath, route)
  );

  if (isPublic) {
    return next();
  }

  return authenticateToken(req, res, next);
});

app.use("/api", (req, res, next) => {
  const fullPath = "/api" + req.path;

  const noSubscriptionRequired =
    authenticatedWithoutSubscription.some(route =>
      matchesPath(fullPath, route)
    );

  if (noSubscriptionRequired) {
    return next();
  }

  return requireSubscription(req, res, next);
});

// =========================================
// API ROUTES
// =========================================

app.use("/api/auth", require("./backend/routes/auth"));
app.use("/api/users", require("./backend/routes/users"));
app.use("/api/admin", require("./backend/routes/admin"));

app.use(
  "/api/activation-codes",
  require("./backend/routes/activationCodes")
);

app.use(
  "/api/announcements",
  require("./backend/routes/announcements")
);

app.use("/api/backup", require("./backend/routes/backup"));
app.use("/api/courses", require("./backend/routes/courses"));
app.use("/api/files", require("./backend/routes/files"));
app.use("/api/lessons", require("./backend/routes/lessons"));

app.use("/api/listening", require("./backend/routes/listening"));
app.use("/api/messages", require("./backend/routes/messages"));
app.use("/api/progress", require("./backend/routes/progress"));

app.use("/api/reading", require("./backend/routes/reading"));
app.use("/api/results", require("./backend/routes/results"));
app.use("/api/security", require("./backend/routes/security"));

app.use("/api/speaking", require("./backend/routes/speaking"));
app.use("/api/statistics", require("./backend/routes/statistics"));

app.use(
  "/api/subscriptions",
  require("./backend/routes/subscriptions")
);

app.use("/api/tests", require("./backend/routes/tests"));
app.use("/api/vocabulary", require("./backend/routes/vocabulary"));
app.use("/api/writing", require("./backend/routes/writing"));

// =========================================
// FRONTEND PAGE ACCESS CONTROL
// =========================================

const publicPages = new Set([
  "/",
  "/login.html",
  "/admin/login",
  "/admin/login/",
  "/admin/login/index.html"
]);

function getRequestToken(req) {
  const authorization = req.headers.authorization;

  if (
    typeof authorization === "string" &&
    authorization.startsWith("Bearer ")
  ) {
    return authorization.slice(7).trim();
  }

  const cookieHeader = req.headers.cookie || "";

  for (const item of cookieHeader.split(";")) {
    const separator = item.indexOf("=");

    if (separator === -1) {
      continue;
    }

    const name = item.slice(0, separator).trim();

    if (name !== "eu_session") {
      continue;
    }

    try {
      return decodeURIComponent(
        item.slice(separator + 1).trim()
      );
    } catch {
      return null;
    }
  }

  return null;
}

function verifyPageUser(req) {
  const token = getRequestToken(req);
  const secret = process.env.JWT_SECRET;

  if (!token || !secret) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: ["HS256"]
    });

    if (
      !decoded ||
      !decoded.id ||
      !["student", "admin"].includes(decoded.role)
    ) {
      return null;
    }

    return {
      id: decoded.id,
      role: decoded.role
    };
  } catch {
    return null;
  }
}

// =========================================
// PAGE PROTECTION
// =========================================

app.use(async (req, res, next) => {
  if (
    req.method !== "GET" &&
    req.method !== "HEAD"
  ) {
    return next();
  }

  const pathname = req.path;

  if (publicPages.has(pathname)) {
    return next();
  }

  if (!pathname.toLowerCase().endsWith(".html")) {
    return next();
  }

  const user = verifyPageUser(req);

  if (!user) {
    return res.redirect(302, "/login.html");
  }

  req.user = user;

  // ADMIN SAHIFALARI
  if (
    pathname.startsWith("/admin/") ||
    pathname === "/admin.html"
  ) {
    if (user.role !== "admin") {
      return res.status(403).send(
        "Bu sahifaga kirish uchun administrator huquqi kerak."
      );
    }

    // Admin akkaunti bazada ham faol bo'lishi shart.
    try {
      const adminResult = await pool.query(
        `SELECT id
         FROM users
         WHERE id = $1
           AND role = 'admin'
           AND is_active = TRUE
         LIMIT 1`,
        [user.id]
      );

      if (adminResult.rows.length === 0) {
        return res.status(403).send(
          "Administrator akkaunti faol emas."
        );
      }
    } catch (error) {
      console.error(
        "Admin page access check failed:",
        error.message
      );

      return res.status(503).send(
        "Administrator holatini tekshirib bo‘lmadi. Keyinroq qayta urinib ko‘ring."
      );
    }

    return next();
  }

  // Adminlar obuna tekshiruvidan ozod.
  if (user.role === "admin") {
    return next();
  }

  // O'quvchilar uchun faol obuna shart.
  try {
    await requireSubscription(req, res, next);
  } catch (error) {
    return next(error);
  }
});

// =========================================
// FRONTEND ROUTES
// =========================================

app.get("/", (req, res) => {
  return res.sendFile(
    path.join(__dirname, "login.html")
  );
});

app.get("/login.html", (req, res) => {
  return res.sendFile(
    path.join(__dirname, "login.html")
  );
});

app.get("/index.html", (req, res) => {
  return res.sendFile(
    path.join(__dirname, "index.html")
  );
});

// =========================================
// STATIC FILE SECURITY
// =========================================

const blockedPaths = new Set([
  "backend",
  "node_modules",
  ".git",
  ".github",
  ".vscode"
]);

const blockedFiles = new Set([
  "server.js",
  "package.json",
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml"
]);

const allowedExtensions = new Set([
  ".html",
  ".css",
  ".js",
  ".mjs",
  ".json",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".svg",
  ".webp",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".mp3",
  ".wav",
  ".ogg",
  ".mp4",
  ".webm",
  ".pdf"
]);

app.use((req, res, next) => {
  if (
    req.method !== "GET" &&
    req.method !== "HEAD"
  ) {
    return res.status(404).json({
      success: false,
      message: "File not found"
    });
  }

  let requestedPath;

  try {
    requestedPath = decodeURIComponent(req.path);
  } catch {
    return res.status(400).json({
      success: false,
      message: "Invalid file path"
    });
  }

  if (
    requestedPath.includes("\0") ||
    requestedPath.includes("\\")
  ) {
    return res.status(400).json({
      success: false,
      message: "Invalid file path"
    });
  }

  const normalizedPath = path.posix.normalize(
    requestedPath
  );

  const segments = normalizedPath
    .split("/")
    .filter(Boolean);

  const filename =
    segments[segments.length - 1] || "";

  const containsBlockedPath = segments.some(segment => {
    const name = segment.toLowerCase();

    return (
      blockedPaths.has(name) ||
      name.startsWith(".")
    );
  });

  const isBlockedFile = blockedFiles.has(
    filename.toLowerCase()
  );

  const extension = path.extname(filename).toLowerCase();

  if (
    containsBlockedPath ||
    isBlockedFile ||
    !allowedExtensions.has(extension)
  ) {
    return res.status(404).json({
      success: false,
      message: "File not found"
    });
  }

  return next();
});

// =========================================
// FRONTEND STATIC FILES
// =========================================

app.use(express.static(__dirname, {
  index: false,
  dotfiles: "deny",
  fallthrough: true,

  maxAge: process.env.NODE_ENV === "production"
    ? "1d"
    : 0,

  setHeaders(res, filePath) {
    if (filePath.endsWith(".html")) {
      res.setHeader("Cache-Control", "no-cache");
    }

    res.setHeader(
      "X-Content-Type-Options",
      "nosniff"
    );
  }
}));

// =========================================
// 404 HANDLER
// =========================================

app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: "API endpoint or file not found"
  });
});

// =========================================
// GLOBAL ERROR HANDLER
// =========================================

app.use((error, req, res, next) => {
  console.error("Server error:", {
    method: req.method,
    url: req.originalUrl,
    message: error.message,
    code: error.code
  });

  if (res.headersSent) {
    return next(error);
  }

  const statusCode =
    Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : Number.isInteger(error.status) &&
        error.status >= 400 &&
        error.status <= 599
        ? error.status
        : 500;

  return res.status(statusCode).json({
    success: false,
    message: statusCode >= 500
      ? "Internal server error"
      : error.message
  });
});

// =========================================
// START SERVER
// =========================================

const PORT = Number(process.env.PORT || 3000);

if (
  !Number.isInteger(PORT) ||
  PORT < 1 ||
  PORT > 65535
) {
  throw new Error("Invalid PORT configuration");
}

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`English Up running on port ${PORT}`);
});

// =========================================
// GRACEFUL SHUTDOWN
// =========================================

let isShuttingDown = false;

async function shutdown(signal) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;

  console.log(`${signal} received. Closing server...`);

  server.close(async error => {
    if (error) {
      console.error(
        "HTTP server shutdown error:",
        error
      );

      process.exitCode = 1;
    }

    try {
      await closeDatabase();
      console.log("Database pool closed.");
    } catch (dbError) {
      console.error(
        "Database shutdown error:",
        dbError.message
      );

      process.exitCode = 1;
    }
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
