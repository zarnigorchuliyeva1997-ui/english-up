"use strict";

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

    // Administratorlar obuna talabidan ozod.
    if (req.user.role === "admin") {
      return next();
    }

    if (req.user.role !== "student") {
      return res.status(403).json({
        success: false,
        code: "ACCESS_DENIED",
        message: "Bu bo‘limga kirishga ruxsat yo‘q."
      });
    }

    const subscription = await getActiveSubscription(
      req.user.id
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
