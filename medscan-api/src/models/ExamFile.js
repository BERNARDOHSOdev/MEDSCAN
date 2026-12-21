const mongoose = require("mongoose");
// One exam document kept by the person: a PDF, or one or more photos of the
// paper. The bytes live in private storage (services/examStorage.js); only the
// storage keys are here, and they never leave the API.
const pageSchema = new mongoose.Schema({
  key: { type: String, required: true },
  mime: { type: String, required: true },
  size: { type: Number, required: true }
}, { _id: false });
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  monitoredPersonId: { type: String, required: true, default: "self" },
  name: { type: String, required: true, maxlength: 120 },
  key: { type: String, required: true },
  type: { type: String, enum: ["blood", "image", "heart", "other"], default: "other" },
  date: { type: String, required: true },
  lab: { type: String, default: "", maxlength: 120 },
  format: { type: String, enum: ["pdf", "photo"], required: true },
  pageCount: { type: Number, default: 1 },
  pages: { type: [pageSchema], default: [] },
  thumb: { type: pageSchema, default: null },
  bytes: { type: Number, required: true }
}, { timestamps: true });
schema.index({ userId: 1, date: -1 });
schema.index({ userId: 1, monitoredPersonId: 1, date: -1 });
module.exports = mongoose.model("ExamFile", schema);
