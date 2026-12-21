const mongoose = require("mongoose");
// Temporary read-only access for a health professional. Only a SHA-256 hash of
// the link token is stored, so a database leak does not reveal usable links.
const accessSchema = new mongoose.Schema({
  at: { type: Date, required: true },
  viewerName: { type: String, required: true, maxlength: 120 },
  viewerRegistry: { type: String, default: "", maxlength: 40 },
  device: { type: String, default: "", maxlength: 80 }
}, { _id: false });
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  monitoredPersonId: { type: String, required: true, default: "self" },
  tokenHash: { type: String, required: true, unique: true },
  label: { type: String, default: "", maxlength: 80 },
  sections: { type: [String], default: [] },
  // With the "files" section: only these exams, or every exam when empty.
  examFileIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
  expiresAt: { type: Date, required: true },
  revokedAt: { type: Date, default: null },
  accesses: { type: [accessSchema], default: [] }
}, { timestamps: true });
schema.index({ userId: 1, createdAt: -1 });
module.exports = mongoose.model("ShareLink", schema);
