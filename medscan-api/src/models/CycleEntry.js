const mongoose = require("mongoose");
// One menstrual period. Dates are calendar days (YYYY-MM-DD) in the user's
// own time zone, so they are stored as strings, like care records.
const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  monitoredPersonId: { type: String, required: true, default: "self" },
  startDate: { type: String, required: true },
  endDate: { type: String, default: "" },
  flow: { type: String, enum: ["spotting", "light", "medium", "heavy", ""], default: "" },
  symptoms: { type: [String], default: [] },
  notes: { type: String, default: "", maxlength: 1000 }
}, { timestamps: true });
schema.index({ userId: 1, monitoredPersonId: 1, startDate: -1 });
module.exports = mongoose.model("CycleEntry", schema);
