const fs = require("fs/promises");
const path = require("path");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const Analysis = require("../models/Analysis");
const CareRecord = require("../models/CareRecord");
const CycleEntry = require("../models/CycleEntry");
const Device = require("../models/Device");
const ExamFile = require("../models/ExamFile");
const LabResult = require("../models/LabResult");
const MedicationDose = require("../models/MedicationDose");
const Monitoring = require("../models/Monitoring");
const PreventiveExam = require("../models/PreventiveExam");
const Profile = require("../models/Profile");
const ShareLink = require("../models/ShareLink");
const SymptomLog = require("../models/SymptomLog");
const User = require("../models/User");
const { COOKIE_NAME, cookieOptions } = require("../utils/browserSession");
const { removeExamFiles } = require("../services/examFiles");
const { AI_CONSENT_VERSION } = require("../services/aiGuards");

const uploadsDir = path.join(__dirname, "..", "..", "uploads");

// Every collection that holds data about an account. Adding a model that
// stores user data means adding it here, or export and deletion miss it.
const CATEGORIES = {
  analyses: { label: "Relatos e análises da IA", model: Analysis },
  vitals: { label: "Sinais vitais", model: Monitoring },
  care: { label: "Medicamentos, alergias, vacinas e consultas", model: CareRecord },
  doses: { label: "Tomadas de medicamentos", model: MedicationDose },
  labs: { label: "Resultados de exames", model: LabResult },
  examFiles: { label: "Arquivos de exames (PDFs e fotos)", model: ExamFile },
  preventive: { label: "Exames preventivos", model: PreventiveExam },
  symptoms: { label: "Diário de sintomas", model: SymptomLog },
  cycle: { label: "Ciclo menstrual", model: CycleEntry },
  shares: { label: "Links compartilhados com médicos", model: ShareLink },
  devices: { label: "Aparelhos cadastrados", model: Device }
};
const DELETABLE = ["analyses", "vitals", "labs", "examFiles", "preventive", "symptoms", "cycle", "shares"];

async function removeUploads(userId, extra = {}) {
  const files = await Analysis.find({ userId, ...extra, privateUploadOwner: userId, imageUrl: { $regex: "^/uploads/" } }).select("imageUrl").lean();
  await Promise.all(files.map(({ imageUrl }) => {
    const name = path.basename(imageUrl);
    return /^[a-zA-Z0-9-]+\.(?:png|jpg|jpeg|webp|pdf)$/i.test(name) ? fs.unlink(path.join(uploadsDir, name)).catch(() => {}) : null;
  }));
}

async function summary(req, res, next) {
  try {
    const userId = req.user._id;
    const [counts, profile, activeShares] = await Promise.all([
      Promise.all(Object.entries(CATEGORIES).map(async ([id, { label, model }]) => ({ id, label, count: await model.countDocuments({ userId }), deletable: DELETABLE.includes(id) }))),
      Profile.findOne({ userId }).lean(),
      ShareLink.countDocuments({ userId, revokedAt: null, expiresAt: { $gt: new Date() } })
    ]);
    const card = profile?.emergencyCard;
    return res.json({
      account: { name: req.user.name, email: req.user.email, createdAt: req.user.createdAt },
      categories: counts,
      relatives: profile?.relatives?.length || 0,
      aiConsent: profile?.aiConsent?.acceptedAt && profile.aiConsent.version === AI_CONSENT_VERSION ? { acceptedAt: profile.aiConsent.acceptedAt, providers: profile.aiConsent.providers || [] } : null,
      activeShares,
      emergencyCard: card ? { enabled: card.enabled === true, accessCount: card.accessCount || 0, lastAccessAt: card.lastAccessAt || null } : null
    });
  } catch (error) { next(error); }
}

// Full copy of the account in a portable format (LGPD art. 18, V).
async function exportData(req, res, next) {
  try {
    const userId = req.user._id;
    const [user, profile, ...collections] = await Promise.all([
      User.findById(userId).select("-password -__v").lean(),
      Profile.findOne({ userId }).select("-__v").lean(),
      ...Object.values(CATEGORIES).map(({ model }) => model.find({ userId }).select("-__v -tokenHash -privateUploadOwner -pages.key -thumb").lean())
    ]);
    const data = Object.fromEntries(Object.keys(CATEGORIES).map((id, index) => [id, collections[index]]));
    res.set("Cache-Control", "no-store");
    res.set("Content-Disposition", `attachment; filename="medscan-meus-dados-${new Date().toISOString().slice(0, 10)}.json"`);
    return res.json({ exportedAt: new Date(), format: "MEDSCAN 1", user, profile, ...data });
  } catch (error) { next(error); }
}

async function deleteCategory(req, res, next) {
  try {
    const id = req.params.category;
    if (!DELETABLE.includes(id)) return res.status(404).json({ message: "Categoria não encontrada." });
    if (req.body?.confirm !== true) return res.status(400).json({ message: "Confirme a exclusão." });
    if (id === "analyses") await removeUploads(req.user._id);
    if (id === "examFiles") return res.json({ deleted: await removeExamFiles({ userId: req.user._id }) });
    const result = await CATEGORIES[id].model.deleteMany({ userId: req.user._id });
    return res.json({ deleted: result.deletedCount || 0 });
  } catch (error) { next(error); }
}

// Permanent deletion of the account and everything linked to it. Requires the
// password again, so a forgotten open session cannot erase someone's data.
async function deleteAccount(req, res, next) {
  try {
    const { password, confirmation } = req.body || {};
    if (confirmation !== "EXCLUIR") return res.status(400).json({ message: "Digite EXCLUIR para confirmar." });
    if (typeof password !== "string" || !password) return res.status(400).json({ message: "Informe sua senha." });
    const user = await User.findById(req.user._id);
    if (!user || !await bcrypt.compare(password, user.password)) return res.status(403).json({ message: "Senha incorreta." });
    const userId = user._id;
    await removeUploads(userId);
    await removeExamFiles({ userId });
    await Promise.all([...Object.values(CATEGORIES).map(({ model }) => model.deleteMany({ userId })), Profile.deleteMany({ userId }), require("../models/PasswordReset").deleteMany({ userId }), require("../models/PushSubscription").deleteMany({ userId }), require("../models/PushDelivery").deleteMany({ userId })]);
    await mongoose.connection.db?.collection("ai_usage_limits").deleteMany({ _id: { $regex: `:${String(userId)}$` } }).catch(() => {});
    await User.deleteOne({ _id: userId });
    res.set("Cache-Control", "no-store");
    res.clearCookie(COOKIE_NAME, cookieOptions);
    return res.status(204).end();
  } catch (error) { next(error); }
}

module.exports = { summary, exportData, deleteCategory, deleteAccount, removeUploads, CATEGORIES, DELETABLE };
