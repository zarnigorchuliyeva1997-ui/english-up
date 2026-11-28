
"use strict";

const { pool } = require("../config/database");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");

// =========================================
// TOKEN CONFIGURATION
// =========================================

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || typeof secret !== "string") {
    throw new Error("JWT_SECRET is not configured");
  }

  return secret;
}

// =========================================
// CREATE JWT TOKEN
// =========================================

function createToken(user) {
  if (!user || !user.id || !user.role) {
    throw new Error("Invalid user information");
  }

  return jwt.sign(
    {
      id: user.id,
      role: user.role
    },
    getJwtSecret(),
    {
      algorithm: "HS256",
      expiresIn: "7d"
    }
  );
}

// =========================================
// NORMALIZE EMAIL
// =========================================

function normalizeEmail(email) {
  if (typeof email !== "string") {
    throw new Error("A valid email is required");
  }

  const normalized = email.trim().toLowerCase();

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (
    !emailPattern.test(normalized) ||
    normalized.length > 255
  ) {
    throw new Error("A valid email is required");
  }

  return normalized;
}

// =========================================
// REGISTER USER — EMAIL ONLY
// =========================================

async function registerUser(data = {}) {
  const email = normalizeEmail(data.email);

  getJwtSecret();

  // Hozircha email tasdiqlash keyingi bosqichga qoldirilgan.
  // Ma'lumotlar bazasidagi majburiy password_hash ustuni
  // uchun tasodifiy, foydalanuvchiga noma'lum hash yaratiladi.
  const temporaryPassword = crypto.randomBytes(48).toString("hex");

  const passwordHash = await bcrypt.hash(
    temporaryPassword,
    12
  );

  // Hozircha ism kiritilmagani sababli email nomi ishlatiladi.
  const name = email.split("@")[0].slice(0, 100);

  try {
    const result = await pool.query(
      `INSERT INTO users (
        name,
        email,
        password_hash,
        role
      )
      VALUES ($1, $2, $3, 'student')
      RETURNING
        id,
        name,
        email,
        role,
        level,
        is_active,
        created_at`,
      [
        name,
        email,
        passwordHash
      ]
    );

    const user = result.rows[0];

    return {
      user,
      token: createToken(user)
    };

  } catch (error) {
    if (error.code === "23505") {
      throw new Error(
        "This email is already registered"
      );
    }

    throw error;
  }
}

// =========================================
// LOGIN USER
// =========================================

async function loginUser({ email, password } = {}) {
  const normalizedEmail = normalizeEmail(email);

  getJwtSecret();

  const result = await pool.query(
    `SELECT
      id,
      name,
      email,
      password_hash,
      role,
      level,
      is_active,
      created_at
    FROM users
    WHERE email = $1
    LIMIT 1`,
    [normalizedEmail]
  );

  const user = result.rows[0];

  if (!user) {
    throw new Error("Invalid email or password");
  }

  // Administrator uchun eski parol himoyasi saqlanadi.
  if (user.role === "admin") {
    if (
      typeof password !== "string" ||
      password.length === 0 ||
      password.length > 1024
    ) {
      throw new Error("Email and password are required");
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      throw new Error("Invalid email or password");
    }
  } else if (user.role !== "student") {
    throw new Error("Invalid email or password");
  }

  if (user.is_active !== true) {
    throw new Error("Account is inactive");
  }

  const safeUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    level: user.level,
    is_active: user.is_active,
    created_at: user.created_at
  };

  return {
    user: safeUser,
    token: createToken(safeUser)
  };
}

// =========================================
// EXPORTS
// =========================================

module.exports = {
  registerUser,
  loginUser,
  createToken,
  normalizeEmail
};
