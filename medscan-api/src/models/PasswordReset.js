const mongoose = require("mongoose");
// One-time password reset. Only a SHA-256 hash of the token is stored, so a
// database leak does not reveal usable links. MongoDB deletes the document a
// few minutes after it expires (TTL index).
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
  usedAt: { type: Date, default: null }
}, { timestamps: true });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 600 });
module.exports = mongoose.model("PasswordReset", schema);
