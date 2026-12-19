const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { register, login, me, logoutEverywhere, forgotPassword, resetPassword } = require("../controllers/authController");
const createAuthRateLimit = require("../middleware/authRateLimit");
const { COOKIE_NAME, cookieOptions, requireTrustedBrowserSession } = require("../utils/browserSession");

const router = express.Router();

const authRateLimit = createAuthRateLimit();
router.post("/register", authRateLimit, register);
router.post("/login", authRateLimit, login);
// Separate, stricter counter: each request may send an e-mail.
const resetRateLimit = createAuthRateLimit({ limit: 5, windowMs: 15 * 60 * 1000, store: createAuthRateLimit.createMongoStore(() => require("mongoose").connection.db.collection("reset_rate_limits")) });
router.post("/forgot-password", resetRateLimit, forgotPassword);
router.post("/reset-password", authRateLimit, resetPassword);
router.post("/logout", requireTrustedBrowserSession, (_req, res) => {
  res.set("Cache-Control", "no-store");
  res.clearCookie(COOKIE_NAME, cookieOptions);
  return res.status(204).end();
});
router.get("/me", authMiddleware, me);
router.post("/logout-all", authMiddleware, logoutEverywhere);

module.exports = router;
