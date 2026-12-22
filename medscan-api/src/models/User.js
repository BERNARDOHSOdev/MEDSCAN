const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },
  age: {
    type: Number,
    min: 0,
    max: 120
  },
  whatsapp: { type: String, default: "", trim: true },
  // Optional health basics given at sign-up (all can be edited later).
  birthDate: { type: String, default: "" },
  sex: { type: String, enum: ["female", "male", "na", ""], default: "" },
  heightCm: { type: Number, min: 30, max: 260, default: null },
  heightLog: { type: [{ _id: false, cm: Number, at: Date }], default: [] },
  pregnant: { type: Boolean, default: false },
  // { startedOn: "YYYY-MM-DD", weightBefore: kg, multiple }, for the weight gain on the IMC screen.
  pregnancy: { type: Object, default: null },
  // Raising this number ends every open session (all devices) at once.
  sessionVersion: { type: Number, default: 0 },
  password: {
    type: String,
    required: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model("User", userSchema);
