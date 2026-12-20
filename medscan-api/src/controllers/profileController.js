const User = require("../models/User");
const Profile = require("../models/Profile");

const PANEL_ITEMS = ["over", "appointment", "cycle", "vaccine", "meds", "lab", "symptom", "allergy", "emergency",
  "v_bloodPressure", "v_heartRate", "v_spo2", "v_temperature", "v_weight", "v_waist", "v_glucose"];
const PANEL_VITALS = ["bloodPressure", "heartRate", "spo2", "temperature", "weight", "waist", "glucose"];

// Returns the cleaned layout, or null when the shape is not valid.
function cleanHomePanel(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.items) || !Array.isArray(value.vitals)) return null;
  const unique = (list, allowed, max) => [...new Set(list)].filter(id => allowed.includes(id)).slice(0, max);
  const items = unique(value.items, PANEL_ITEMS, 12), vitals = unique(value.vitals, PANEL_VITALS, 3);
  return value.items.length > 40 || value.vitals.length > 40 || !vitals.length ? null : { items, vitals };
}

async function getProfile(req, res, next) {
  try {
    let profile = await Profile.findOne({ userId: req.user._id });

    if (!profile) {
      profile = await Profile.create({ userId: req.user._id });
    }

    return res.json({
      user: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        age: req.user.age
      },
      profile
    });
  } catch (error) {
    next(error);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { name, email, age, verified, relatives, settings, homePanel } = req.body;
    const panel = homePanel === undefined ? undefined : homePanel === null ? null : cleanHomePanel(homePanel);
    if (panel === null && homePanel !== null) return res.status(400).json({ message: "Painel da Início inválido." });

    const numericAge = age === null ? null : age === undefined || age === "" ? undefined : Number(age);
    if (numericAge !== undefined && numericAge !== null && (!Number.isInteger(numericAge) || numericAge < 0 || numericAge > 120)) {
      return res.status(400).json({ message: "Informe uma idade válida entre 0 e 120 anos." });
    }

    if (name || email || numericAge !== undefined) {
      await User.findByIdAndUpdate(req.user._id, {
        ...(name ? { name } : {}),
        ...(email ? { email } : {}),
        ...(numericAge !== undefined ? { age: numericAge } : {})
      });
    }

    const profile = await Profile.findOneAndUpdate(
      { userId: req.user._id },
      {
        ...(typeof verified === "boolean" ? { verified } : {}),
        ...(relatives ? { relatives } : {}),
        ...(settings ? { settings } : {}),
        ...(panel !== undefined ? { homePanel: panel } : {})
      },
      { new: true, upsert: true }
    );

    const user = await User.findById(req.user._id).select("-password");

    return res.json({
      user,
      profile
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  cleanHomePanel,
  getProfile,
  updateProfile
};
