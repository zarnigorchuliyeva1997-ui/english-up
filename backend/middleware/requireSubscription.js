
"use strict";

const { pool } = require("../config/database");
const {
  getActiveSubscription
} = require("../services/subscriptionService");

async function requireSubscription(req, res, next) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({
        success: false,
        code: "AUTHENTICATION_REQUIRED",
        message: "Avval akkauntingizga kiring."
      });
    }

    // Rol va akkaunt holatini bazadan qayta tekshirish.
    const userResult = await pool.query(
      `SELECT id, role, is_active
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [req.user.id]
    );

    const user = userResult.rows[0];

    if (!user || user.is_active !== true) {
      return res.status(403).json({
        success: false,
        code: "ACCOUNT_INACTIVE",
        message: "Akkaunt faol emas yoki mavjud emas."
      });
    }

    // Admin faqat bazada ham admin bo'lsa obunadan ozod.
    if (user.role === "admin") {
      req.user.role = "admin";
      req.admin = user;
      return next();
    }

    // Admin bo'lmagan foydalanuvchi student bo'lishi shart.
    if (user.role !== "student") {
      return res.status(403).json({
        success: false,
        code: "ACCESS_DENIED",
        message: "Bu bo'limga kirishga ruxsat yo'q."
      });
    }

    req.user.role = "student";

    const subscription = await getActiveSubscription(user.id);

    if (!subscription) {
      return res.status(403).json({
        success: false,
        code: "SUBSCRIPTION_REQUIRED",
        message: "Saytdan foydalanish uchun obunani faollashtiring."
      });
    }

    const endDate = new Date(subscription.end_date);

    if (
      Number.isNaN(endDate.getTime()) ||
      endDate.getTime() <= Date.now()
    ) {
      return res.status(403).json({
        success: false,
        code: "SUBSCRIPTION_EXPIRED",
        message: "Obuna muddati tugagan. Obunani yangilang."
      });
    }

    req.subscription = subscription;

    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = requireSubscription;
