const crypto = require("crypto");
const Profile = require("../models/Profile");
const CareRecord = require("../models/CareRecord");

const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", ""];
const TEXT_FIELDS = { fullName: 120, allergies: 600, conditions: 600, medications: 600, vaccines: 300, notes: 600 };

const newPublicId = () => crypto.randomBytes(12).toString("base64url");

function clean(body, current) {
  const card = { enabled: body.enabled === true, publicId: current?.publicId || newPublicId() };
  for (const [field, max] of Object.entries(TEXT_FIELDS)) {
    if (body[field] != null && typeof body[field] !== "string") throw new Error("Preencha o cartão com texto.");
    card[field] = (body[field] || "").trim();
    if (card[field].length > max) throw new Error(`Um campo do cartão passou de ${max} caracteres.`);
  }
  card.bloodType = body.bloodType || "";
  if (!BLOOD_TYPES.includes(card.bloodType)) throw new Error("Tipo sanguíneo inválido.");
  card.organDonor = body.organDonor === true;
  const contacts = body.contacts == null ? [] : body.contacts;
  if (!Array.isArray(contacts) || contacts.length > 3) throw new Error("Cadastre até 3 contatos de emergência.");
  card.contacts = contacts.map(contact => {
    const name = typeof contact?.name === "string" ? contact.name.trim().slice(0, 80) : "";
    const relation = typeof contact?.relation === "string" ? contact.relation.trim().slice(0, 40) : "";
    const phone = typeof contact?.phone === "string" ? contact.phone.replace(/[^\d+() -]/g, "").trim().slice(0, 25) : "";
    if (!name || phone.replace(/\D/g, "").length < 8) throw new Error("Cada contato precisa de nome e telefone com DDD.");
    return { name, relation, phone };
  });
  if (card.enabled && !card.fullName) throw new Error("Informe o nome que aparece no cartão.");
  card.accessCount = current?.accessCount || 0;
  card.lastAccessAt = current?.lastAccessAt || null;
  card.updatedAt = new Date();
  return card;
}

async function get(req, res, next) {
  try {
    const profile = await Profile.findOne({ userId: req.user._id }).lean();
    return res.json(profile?.emergencyCard || null);
  } catch (error) { next(error); }
}

async function save(req, res, next) {
  try {
    const profile = await Profile.findOne({ userId: req.user._id }).lean();
    let card;
    try { card = clean(req.body, profile?.emergencyCard); } catch (error) { return res.status(400).json({ message: error.message }); }
    if (req.body.rotate === true) { card.publicId = newPublicId(); card.accessCount = 0; card.lastAccessAt = null; }
    await Profile.findOneAndUpdate({ userId: req.user._id }, { $set: { emergencyCard: card }, $setOnInsert: { userId: req.user._id } }, { upsert: true });
    return res.json(card);
  } catch (error) { next(error); }
}

// Public: opened by anyone holding the link or QR code, without login, for
// first responders. Shows only what the owner typed in the card.
async function publicCard(req, res, next) {
  try {
    res.set("Cache-Control", "no-store");
    const id = req.params.publicId;
    if (typeof id !== "string" || !/^[A-Za-z0-9_-]{16}$/.test(id)) return res.status(404).json({ message: "Cartão de emergência não encontrado ou desativado." });
    const profile = await Profile.findOneAndUpdate({ "emergencyCard.publicId": id, "emergencyCard.enabled": true }, { $inc: { "emergencyCard.accessCount": 1 }, $set: { "emergencyCard.lastAccessAt": new Date() } }, { returnDocument: "after" }).lean();
    if (!profile) {
      const card = await relativeCard(id);
      return card ? res.json(card) : res.status(404).json({ message: "Cartão de emergência não encontrado ou desativado." });
    }
    const { fullName, bloodType, allergies, conditions, medications, vaccines, notes, organDonor, contacts, updatedAt } = profile.emergencyCard;
    return res.json({ fullName, bloodType, allergies, conditions, medications, vaccines: vaccines || "", notes, organDonor, contacts, updatedAt });
  } catch (error) { next(error); }
}

// A relative's card is built from the relative's page and their prontuário
// (active allergies and medicines), so it never goes out of date.
async function relativeCard(id) {
  const profile = await Profile.findOneAndUpdate(
    { relatives: { $elemMatch: { "emergencyCard.publicId": id, "emergencyCard.enabled": true } } },
    { $inc: { "relatives.$[person].emergencyCard.accessCount": 1 }, $set: { "relatives.$[person].emergencyCard.lastAccessAt": new Date() } },
    { returnDocument: "after", arrayFilters: [{ "person.emergencyCard.publicId": id }] }
  ).lean();
  const person = profile?.relatives?.find(item => item.emergencyCard?.publicId === id && item.emergencyCard?.enabled === true);
  if (!person) return null;
  const records = await CareRecord.find({ userId: profile.userId, monitoredPersonId: person.id, kind: { $in: ["allergy", "medication"] }, status: "active", archived: { $ne: true } }).limit(60).lean();
  const names = kind => records.filter(item => item.kind === kind).map(item => [item.name, item.dose].filter(Boolean).join(" ")).join(", ");
  return {
    fullName: person.name, bloodType: person.bloodType || "", allergies: names("allergy"), conditions: (person.conditions || []).join(", "),
    medications: names("medication"), vaccines: "", notes: (person.specialNeeds || []).join(", "), organDonor: false,
    contacts: person.emergencyContact ? [person.emergencyContact] : [], updatedAt: person.updatedAt || null
  };
}

module.exports = { get, save, publicCard, clean, BLOOD_TYPES };
