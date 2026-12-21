const mongoose = require("mongoose");

// One row per reminder already claimed for sending. The unique key keeps two
// scheduler runs (or two API instances during a deploy) from sending the same
// reminder twice. Rows expire on their own after a week.
const schema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  // Pending "Adiar" reminders wait here until sendAt.
  sendAt: { type: Date, default: null },
  payload: { type: Object, default: null },
  sent: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 7 }
});
schema.index({ sent: 1, sendAt: 1 });

module.exports = mongoose.model("PushDelivery", schema);
