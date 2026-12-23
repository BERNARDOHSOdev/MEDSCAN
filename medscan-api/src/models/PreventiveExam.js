const mongoose = require("mongoose");
// A routine exam the person says they did. The app only keeps the date, never
// the result: followsRule tells whether the usual interval applies (normal
// result) or the next date has to come from the doctor.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  monitoredPersonId: { type: String, required: true, default: "self" },
  exam: { type: String, enum: ["mammography", "fit", "hpv", "cholesterol", "glucose", "prostate"], required: true },
  date: { type: String, required: true },
  nextDate: { type: String, default: "" },
  followsRule: { type: Boolean, default: false }
}, { timestamps: true });
schema.index({ userId: 1, monitoredPersonId: 1, date: -1 });
module.exports = mongoose.model("PreventiveExam", schema);
