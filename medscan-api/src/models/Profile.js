const mongoose = require("mongoose");

const profileSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    unique: true
  },
  verified: {
    type: Boolean,
    default: true
  },
  relatives: {
    type: Array,
    default: []
  },
  // Kept outside "settings" so a profile update can neither erase nor forge it.
  aiConsent: {
    type: Object,
    default: null
  },
  // Accepted once, before the first exam file: { version, acceptedAt }.
  examStorageConsent: {
    type: Object,
    default: null
  },
  // Public emergency card. Only the fields the user typed here are ever shown
  // without login, and only while enabled is true.
  emergencyCard: {
    type: Object,
    default: null
  },
  // Cards the person chose for the Início panel: { items: [...], vitals: [...], look }.
  homePanel: {
    type: Object,
    default: null
  },
  // Phone reminder preferences: { medications, leadMinutes, appointments, showNames }.
  push: {
    type: Object,
    default: null
  },
  settings: {
    privacy: {
      type: Boolean,
      default: true
    },
    notifications: {
      type: Boolean,
      default: true
    },
    appPreferences: {
      type: Object,
      default: {}
    }
  }
});

profileSchema.index({ "emergencyCard.publicId": 1 }, { sparse: true });
profileSchema.index({ "relatives.emergencyCard.publicId": 1 }, { sparse: true });

module.exports = mongoose.model("Profile", profileSchema);
