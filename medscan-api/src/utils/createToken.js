const jwt = require("jsonwebtoken");

// Sessions stay open while the app is used: /auth/me renews a token older than this.
const RENEW_AFTER_MS = 24 * 60 * 60 * 1000;

function createToken(userId, sessionVersion = 0) {
  return jwt.sign(
    { id: String(userId), sv: sessionVersion || 0 },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

function shouldRenew(decoded, now = Date.now()) {
  return Boolean(decoded && typeof decoded.iat === "number" && now - decoded.iat * 1000 >= RENEW_AFTER_MS);
}

module.exports = createToken;
module.exports.createToken = createToken;
module.exports.shouldRenew = shouldRenew;
module.exports.RENEW_AFTER_MS = RENEW_AFTER_MS;
