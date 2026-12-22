const User = require("../models/User");
const Profile = require("../models/Profile");
const { cleanRelative, ageFrom } = require("../services/relatives");
const { cleanBody } = require("../services/bodyData");
const { removeExamFiles } = require("../services/examFiles");
const { CATEGORIES, removeUploads } = require("./privacyController");

const MAX_RELATIVES = 12;

const PANEL_ITEMS = ["over", "bmi", "appointment", "cycle", "vaccine", "meds", "lab", "symptom", "allergy", "emergency",
  "v_bloodPressure", "v_heartRate", "v_spo2", "v_temperature", "v_weight", "v_waist", "v_glucose"];
const PANEL_VITALS = ["bloodPressure", "heartRate", "spo2", "temperature", "weight", "waist", "glucose"];

const PANEL_LOOKS = ["strong", "focus"];

// Returns the cleaned layout, or null when the shape is not valid.
function cleanHomePanel(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.items) || !Array.isArray(value.vitals)) return null;
  const unique = (list, allowed, max) => [...new Set(list)].filter(id => allowed.includes(id)).slice(0, max);
  const items = unique(value.items, PANEL_ITEMS, 12), vitals = unique(value.vitals, PANEL_VITALS, 3);
  return value.items.length > 40 || value.vitals.length > 40 || !vitals.length ? null : { items, vitals, ...(PANEL_LOOKS.includes(value.look) ? { look: value.look } : {}) };
}

const bodyOf = user => ({
  birthDate: user.birthDate || "", sex: user.sex || "", heightCm: user.heightCm ?? null, heightLog: user.heightLog || [],
  pregnant: user.pregnant === true, pregnancy: user.pregnancy || null
});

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
        age: req.user.age,
        ...bodyOf(req.user)
      },
      profile
    });
  } catch (error) {
    next(error);
  }
}

async function updateProfile(req, res, next) {
  try {
    // Relatives have their own routes below, with validation.
    const { name, email, age, verified, settings, homePanel } = req.body;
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
        ...(settings ? { settings } : {}),
        ...(panel !== undefined ? { homePanel: panel } : {})
      },
      { returnDocument: "after", upsert: true }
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

function badRequest(res, error) {
  if (error.status === 400) { res.status(400).json({ message: error.message }); return true; }
  return false;
}

// Birth date, sex, height and pregnancy of the account holder ("self") or of a
// relative, saved from the IMC screen without going through the full form.
async function updateBody(req, res, next) {
  try {
    const personId = req.body?.personId || "self", now = new Date();
    const clean = current => { const out = cleanBody(req.body, current, now); return out.birthDate ? { ...out, age: ageFrom(out.birthDate, now) } : out; };
    if (personId === "self") {
      let changes;
      try { changes = clean(req.user); } catch (error) { if (badRequest(res, error)) return; throw error; }
      const user = await User.findByIdAndUpdate(req.user._id, { $set: changes }, { returnDocument: "after" });
      return res.json({ id: "self", name: user.name, age: user.age ?? null, ...bodyOf(user) });
    }
    const profile = await Profile.findOne({ userId: req.user._id }).lean();
    const current = profile?.relatives?.find(person => person.id === personId);
    if (!current) return res.status(404).json({ message: "Familiar não encontrado." });
    let changes;
    try { changes = clean(current); } catch (error) { if (badRequest(res, error)) return; throw error; }
    const relative = { ...current, ...changes, updatedAt: now };
    await Profile.updateOne({ userId: req.user._id, "relatives.id": current.id }, { $set: { "relatives.$": relative } });
    return res.json(relative);
  } catch (error) { next(error); }
}

async function createRelative(req, res, next) {
  try {
    const profile = await Profile.findOne({ userId: req.user._id }).lean();
    const relatives = profile?.relatives || [];
    if (relatives.length >= MAX_RELATIVES) return res.status(400).json({ message: `Você pode acompanhar até ${MAX_RELATIVES} familiares.` });
    let relative;
    try { relative = cleanRelative(req.body); } catch (error) { if (badRequest(res, error)) return; throw error; }
    await Profile.findOneAndUpdate({ userId: req.user._id }, { $push: { relatives: relative }, $setOnInsert: { userId: req.user._id } }, { upsert: true });
    return res.status(201).json(relative);
  } catch (error) { next(error); }
}

async function updateRelative(req, res, next) {
  try {
    const profile = await Profile.findOne({ userId: req.user._id }).lean();
    const current = profile?.relatives?.find(person => person.id === req.params.id);
    if (!current) return res.status(404).json({ message: "Familiar não encontrado." });
    let relative;
    try { relative = cleanRelative(req.body, current); } catch (error) { if (badRequest(res, error)) return; throw error; }
    if (req.body?.rotateEmergencyLink === true && relative.emergencyCard) {
      relative.emergencyCard = { ...relative.emergencyCard, publicId: require("crypto").randomBytes(12).toString("base64url"), accessCount: 0, lastAccessAt: null };
    }
    await Profile.updateOne({ userId: req.user._id, "relatives.id": current.id }, { $set: { "relatives.$": relative } });
    return res.json(relative);
  } catch (error) { next(error); }
}

// Removing a relative erases every record kept about them, so nothing is
// left behind without a person to show it under.
async function deleteRelative(req, res, next) {
  try {
    if (req.body?.confirm !== true) return res.status(400).json({ message: "Confirme a remoção." });
    const userId = req.user._id;
    const profile = await Profile.findOne({ userId }).lean();
    const current = profile?.relatives?.find(person => person.id === req.params.id);
    if (!current) return res.status(404).json({ message: "Familiar não encontrado." });
    const scope = { userId, monitoredPersonId: current.id };
    await removeUploads(userId, { monitoredPersonId: current.id });
    await removeExamFiles(scope);
    const results = await Promise.all(Object.values(CATEGORIES).filter(({ model }) => model.schema?.path("monitoredPersonId")).map(({ model }) => model.deleteMany(scope)));
    await Profile.updateOne({ userId }, { $pull: { relatives: { id: current.id } } });
    return res.json({ deleted: results.reduce((sum, result) => sum + (result?.deletedCount || 0), 0) });
  } catch (error) { next(error); }
}

module.exports = {
  cleanHomePanel,
  getProfile,
  updateProfile,
  updateBody,
  createRelative,
  updateRelative,
  deleteRelative
};
