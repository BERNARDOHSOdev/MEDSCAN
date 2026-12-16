const mongoose = require("mongoose");

const monitoringSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  monitoredPersonId: { type: String, default: "self" },
  source: { type: String, enum: ["legacy", "recorded"], default: "legacy" },
  origin: { type: String, enum: ["manual", "sensor", "simulation"] },
  measuredAt: { type: Date, default: Date.now },
  note: { type: String, default: "", maxlength: 500 },
  context: { type: String, enum: ["rest", "post_exercise", "after_medication", "during_symptoms", "fasting", "after_meal", "other", null], default: null },
  systolic: { type: Number, default: null },
  diastolic: { type: Number, default: null },
  spo2: { type: Number, default: null },
  temperature: { type: Number, default: null },
  weight: { type: Number, default: null },
  waist: { type: Number, default: null },
  heartRate: {
    type: Number,
    default: null
  },
  glucose: {
    type: Number,
    default: null
  },
  bloodPressure: {
    type: String,
    default: null
  },
  sleep: {
    type: String,
    default: null
  },
  status: {
    type: String,
    default: "EstÃ¡vel"
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

monitoringSchema.index({ userId: 1, monitoredPersonId: 1, measuredAt: -1 });

module.exports = mongoose.model("Monitoring", monitoringSchema);
