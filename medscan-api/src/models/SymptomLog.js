const mongoose = require("mongoose");
// Symptom diary entry: how strong a symptom felt at a given moment and, when
// the user says so, whether it feels better or worse than before.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  monitoredPersonId: { type: String, required: true, default: "self" },
  symptom: { type: String, required: true, maxlength: 80 },
  key: { type: String, required: true },
  intensity: { type: Number, required: true, min: 0, max: 10 },
  feeling: { type: String, enum: ["better", "same", "worse", ""], default: "" },
  recordedAt: { type: Date, required: true },
  notes: { type: String, default: "", maxlength: 1000 }
}, { timestamps: true });
schema.index({ userId: 1, monitoredPersonId: 1, recordedAt: -1 });
module.exports = mongoose.model("SymptomLog", schema);
