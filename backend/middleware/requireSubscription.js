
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

    // Foydalanuvchining haqiqiy holatini bazadan tekshirish.
    const userResult = await pool.query(
      `SELECT id, role, is_active
       FROM users
       WHERE id = $1
       LIMIT 1`,
      [req.user.id]
    );

    if (!userResult.rows.length || userResult.rows[0].is_active !== true) {
      return res.status(403).json({
        success: false,
        code: "ACCOUNT_INACTIVE",
        message: "Akkaunt faol emas yoki mavjud emas."
      });
    }

    const databaseUser = userResult.rows[0];

    // Token va bazadagi rol bir xil bo‘lishi shart.
    if (databaseUser.role !== req.user.role) {
      return res.status(403).json({
        success: false,
        code: "ROLE_CHANGED",
        message: "Akkaunt huquqi o‘zgargan. Qayta tizimga kiring."
      });
    }

    // Faqat bazada tasdiqlangan faol admin obunadan ozod.
    if (databaseUser.role === "admin") {
      return next();
    }

    if (databaseUser.role !== "student") {
      return res.status(403).json({
        success: false,
        code: "ACCESS_DENIED",
        message: "Bu bo‘limga kirishga ruxsat yo‘q."
      });
    }

    const subscription = await getActiveSubscription(
      databaseUser.id
    );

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
