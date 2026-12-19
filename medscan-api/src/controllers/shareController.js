const crypto = require("crypto");
const mongoose = require("mongoose");
const ShareLink = require("../models/ShareLink");
const User = require("../models/User");
const { personInfo } = require("../services/people");
const healthSnapshot = require("../services/healthSnapshot");
const { SHARE_SECTIONS, DEFAULT_SHARE_SECTIONS } = healthSnapshot;

const DURATIONS_HOURS = [1, 24, 72, 168];
// A doctor link lasts one day unless the person picks another duration.
const DEFAULT_HOURS = 24;
const MAX_ACTIVE_LINKS = 10;
const MAX_LOGGED_ACCESSES = 100;
const hash = token => crypto.createHash("sha256").update(token).digest("hex");
const isActive = (link, now = Date.now()) => !link.revokedAt && new Date(link.expiresAt).getTime() > now;

// Owner view of a link. The token itself is never stored, so it only exists in
// the response that created it.
function ownerView(link) {
  return { _id: link._id, monitoredPersonId: link.monitoredPersonId, label: link.label, sections: link.sections, expiresAt: link.expiresAt, revokedAt: link.revokedAt, createdAt: link.createdAt, active: isActive(link), accesses: [...(link.accesses || [])].reverse() };
}

async function create(req, res, next) {
  try {
    const personId = req.body.monitoredPersonId || "self";
    const person = await personInfo(req.user, personId);
    if (!person) return res.status(404).json({ message: "Pessoa não encontrada." });
    const hours = req.body.hours == null || req.body.hours === "" ? DEFAULT_HOURS : Number(req.body.hours);
    if (!DURATIONS_HOURS.includes(hours)) return res.status(400).json({ message: "Escolha por quanto tempo o link vale: 1 hora, 24 horas, 3 dias ou 7 dias." });
    const sections = req.body.sections == null ? DEFAULT_SHARE_SECTIONS : req.body.sections;
    if (!Array.isArray(sections) || !sections.length || sections.some(section => !SHARE_SECTIONS.includes(section))) return res.status(400).json({ message: "Escolha pelo menos uma parte do prontuário para compartilhar." });
    const label = typeof req.body.label === "string" ? req.body.label.trim().slice(0, 80) : "";
    const active = await ShareLink.countDocuments({ userId: req.user._id, revokedAt: null, expiresAt: { $gt: new Date() } });
    if (active >= MAX_ACTIVE_LINKS) return res.status(409).json({ message: `Você já tem ${MAX_ACTIVE_LINKS} links ativos. Encerre algum antes de criar outro.` });
    const token = crypto.randomBytes(24).toString("base64url");
    const link = await ShareLink.create({ userId: req.user._id, monitoredPersonId: personId, tokenHash: hash(token), label, sections: [...new Set(sections)], expiresAt: new Date(Date.now() + hours * 3600000) });
    return res.status(201).json({ ...ownerView(link), token });
  } catch (error) { next(error); }
}

async function list(req, res, next) {
  try {
    const links = await ShareLink.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
    return res.json(links.map(ownerView));
  } catch (error) { next(error); }
}

async function revoke(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Link não encontrado." });
    const link = await ShareLink.findOneAndUpdate({ _id: req.params.id, userId: req.user._id, revokedAt: null }, { $set: { revokedAt: new Date() } }, { new: true }).lean();
    if (!link) return res.status(404).json({ message: "Link não encontrado ou já encerrado." });
    return res.json(ownerView(link));
  } catch (error) { next(error); }
}

async function findUsable(token) {
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const link = await ShareLink.findOne({ tokenHash: hash(token) });
  return link && isActive(link) ? link : null;
}

const gone = res => res.status(404).json({ message: "Este link não existe, expirou ou foi encerrado pela pessoa que o compartilhou." });

// Public: what the professional sees before identifying themselves. No health
// data, only enough to know whose record it is and until when.
async function publicPreview(req, res, next) {
  try {
    res.set("Cache-Control", "no-store");
    const link = await findUsable(req.params.token);
    if (!link) return gone(res);
    const owner = await User.findById(link.userId).select("name age").lean();
    const person = owner && await personInfo(owner, link.monitoredPersonId);
    if (!person) return gone(res);
    return res.json({ firstName: String(person.name || "").split(/\s+/)[0], expiresAt: link.expiresAt, sections: link.sections });
  } catch (error) { next(error); }
}

// Public: the professional states who they are; the access is logged for the
// owner before any data is returned.
async function publicOpen(req, res, next) {
  try {
    res.set("Cache-Control", "no-store");
    const viewerName = typeof req.body.viewerName === "string" ? req.body.viewerName.trim().replace(/\s+/g, " ") : "";
    const viewerRegistry = typeof req.body.viewerRegistry === "string" ? req.body.viewerRegistry.trim().slice(0, 40) : "";
    if (viewerName.length < 3 || viewerName.length > 120) return res.status(400).json({ message: "Informe seu nome completo para abrir o prontuário. A pessoa que compartilhou verá quem acessou." });
    const link = await findUsable(req.params.token);
    if (!link) return gone(res);
    const owner = await User.findById(link.userId).select("name age").lean();
    const person = owner && await personInfo(owner, link.monitoredPersonId);
    if (!person) return gone(res);
    const device = String(req.headers["user-agent"] || "").replace(/[^\x20-\x7E]/g, "").slice(0, 80);
    await ShareLink.updateOne({ _id: link._id }, { $push: { accesses: { $each: [{ at: new Date(), viewerName, viewerRegistry, device }], $slice: -MAX_LOGGED_ACCESSES } } });
    const snapshot = await healthSnapshot.buildSnapshot(link.userId, person, link.sections);
    return res.json({ ...snapshot, expiresAt: link.expiresAt });
  } catch (error) { next(error); }
}

module.exports = { create, list, revoke, publicPreview, publicOpen, DURATIONS_HOURS, DEFAULT_HOURS, hash, isActive };
