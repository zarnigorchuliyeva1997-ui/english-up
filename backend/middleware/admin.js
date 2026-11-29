
"use strict";

const { pool } = require("../config/database");

async function requireAdmin(req, res, next) {
  try {
    // 1. Foydalanuvchi autentifikatsiyasini tekshirish
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        code: "AUTHENTICATION_REQUIRED",
        message: "Avval tizimga kiring."
      });
    }

    // 2. Administrator rolini tekshirish
    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        code: "ADMIN_ACCESS_ONLY",
        message: "Bu bo'lim faqat administrator uchun."
      });
    }

    // 3. Admin akkauntini bazadan tekshirish
    const result = await pool.query(
      `SELECT id, role, is_active
       FROM users
       WHERE id = $1
         AND role = 'admin'
         AND is_active = TRUE
       LIMIT 1`,
      [req.user.id]
    );

    // 4. Admin mavjud va faol bo'lishi shart
    if (result.rows.length === 0) {
      return res.status(403).json({
        success: false,
        code: "ADMIN_ACCOUNT_INACTIVE",
        message: "Administrator akkaunti faol emas yoki mavjud emas."
      });
    }

    // 5. Tekshiruv muvaffaqiyatli
    req.admin = result.rows[0];

    return next();

  } catch (error) {
    return next(error);
  }
}

module.exports = requireAdmin;
