const mongoose = require("mongoose");
// One value from a laboratory report, typed by the user. The reference range
// is copied from the report itself; the app never invents one.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  monitoredPersonId: { type: String, required: true, default: "self" },
  name: { type: String, required: true, maxlength: 120 },
  key: { type: String, required: true },
  value: { type: Number, required: true },
  unit: { type: String, default: "", maxlength: 30 },
  referenceMin: { type: Number, default: null },
  referenceMax: { type: Number, default: null },
  date: { type: String, required: true },
  lab: { type: String, default: "", maxlength: 120 },
  // Document in "Meus exames" these values were typed from, if any.
  examFileId: { type: mongoose.Schema.Types.ObjectId, ref: "ExamFile", default: null },
  notes: { type: String, default: "", maxlength: 1000 }
}, { timestamps: true });
schema.index({ userId: 1, monitoredPersonId: 1, key: 1, date: -1 });
module.exports = mongoose.model("LabResult", schema);
