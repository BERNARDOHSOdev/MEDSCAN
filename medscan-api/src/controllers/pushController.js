const mongoose = require("mongoose");
const CareRecord = require("../models/CareRecord");
const MedicationDose = require("../models/MedicationDose");
const Profile = require("../models/Profile");
const User = require("../models/User");
const PushSubscription = require("../models/PushSubscription");
const PushDelivery = require("../models/PushDelivery");
const { ensurePushKeys, pushConfig, payloadFor, readActionToken, sendToUser } = require("../services/push");
const { cleanPrefs, medicationText, nextOwnDose, SNOOZE_MINUTES } = require("../services/reminders");
const { parts, addDays } = require("../services/zonedTime");

const MAX_DEVICES = 10;
const invalid = (res, message) => res.status(400).json({ message });

async function config(_req, res, next) {
  try {
    await ensurePushKeys();
    res.set("Cache-Control", "no-store");
    res.json(pushConfig());
  } catch (error) { next(error); }
}

async function getSettings(req, res, next) {
  try {
    await ensurePushKeys();
    const [profile, devices] = await Promise.all([Profile.findOne({ userId: req.user._id }).select("push").lean(), PushSubscription.countDocuments({ userId: req.user._id })]);
    res.set("Cache-Control", "no-store");
    res.json({ ...pushConfig(), prefs: cleanPrefs(profile?.push), devices });
  } catch (error) { next(error); }
}

async function saveSettings(req, res, next) {
  try {
    const body = req.body || {};
    if (body.leadMinutes !== undefined && ![5, 10].includes(Number(body.leadMinutes))) return invalid(res, "Escolha 5 ou 10 minutos de antecedência.");
    for (const key of ["medications", "appointments", "showNames"]) if (body[key] !== undefined && typeof body[key] !== "boolean") return invalid(res, "Opção de lembrete inválida.");
    const current = await Profile.findOne({ userId: req.user._id }).select("push").lean();
    const prefs = cleanPrefs({ ...cleanPrefs(current?.push), ...body });
    await Profile.updateOne({ userId: req.user._id }, { $set: { push: prefs }, $setOnInsert: { userId: req.user._id } }, { upsert: true });
    res.json({ ...pushConfig(), prefs });
  } catch (error) { next(error); }
}

function cleanSubscription(value) {
  if (!value || typeof value !== "object") return null;
  const { endpoint, keys } = value;
  if (typeof endpoint !== "string" || endpoint.length > 1000 || !/^https:\/\//.test(endpoint)) return null;
  if (!keys || typeof keys.p256dh !== "string" || typeof keys.auth !== "string" || keys.p256dh.length > 200 || keys.auth.length > 100) return null;
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

async function subscribe(req, res, next) {
  try {
    await ensurePushKeys();
    if (!pushConfig().enabled) return res.status(503).json({ message: "Os lembretes no celular ainda não estão disponíveis." });
    const subscription = cleanSubscription(req.body?.subscription);
    if (!subscription) return invalid(res, "Inscrição de notificação inválida.");
    const label = typeof req.body.label === "string" ? req.body.label.slice(0, 60) : "";
    // The same browser may change accounts: the endpoint always belongs to the latest one.
    await PushSubscription.findOneAndUpdate({ endpoint: subscription.endpoint }, { $set: { ...subscription, userId: req.user._id, label, lastSeenAt: new Date() } }, { upsert: true });
    const devices = await PushSubscription.find({ userId: req.user._id }).sort({ lastSeenAt: -1 }).select("_id").lean();
    if (devices.length > MAX_DEVICES) await PushSubscription.deleteMany({ _id: { $in: devices.slice(MAX_DEVICES).map(item => item._id) } });
    res.status(201).json({ devices: Math.min(devices.length, MAX_DEVICES) });
  } catch (error) { next(error); }
}

async function unsubscribe(req, res, next) {
  try {
    const endpoint = req.body?.endpoint;
    if (typeof endpoint !== "string") return invalid(res, "Informe o aparelho.");
    await PushSubscription.deleteOne({ endpoint, userId: req.user._id });
    res.status(204).end();
  } catch (error) { next(error); }
}

const lastTest = new Map();
// Sends a real-looking medication reminder (with Tomei / Adiar) for the next
// dose of one of the person's own medicines, or a plain test when there is none.
async function sendTest(req, res, next) {
  try {
    await ensurePushKeys();
    if (!pushConfig().enabled) return res.status(503).json({ message: "Os lembretes no celular ainda não estão disponíveis." });
    const key = String(req.user._id);
    if (Date.now() - (lastTest.get(key) || 0) < 10000) return res.status(429).json({ message: "Aguarde alguns segundos antes de enviar outro teste." });
    lastTest.set(key, Date.now());
    const endpoint = typeof req.body?.endpoint === "string" ? req.body.endpoint : undefined;
    const now = new Date();
    const today = parts(now).date;
    const [profile, records, doses] = await Promise.all([
      Profile.findOne({ userId: req.user._id }).select("push").lean(),
      CareRecord.find({ userId: req.user._id, monitoredPersonId: "self", kind: "medication", status: "active", archived: false }).lean(),
      MedicationDose.find({ userId: req.user._id, date: { $in: [today, addDays(today, 1)] } }).select("medicationId date time").lean()
    ]);
    const next = nextOwnDose({ now, records, doses });
    let payload;
    if (next) {
      const prefs = cleanPrefs(profile?.push);
      const text = medicationText({ record: next.record, time: next.time, minutesLeft: prefs.leadMinutes, showNames: prefs.showNames });
      payload = payloadFor(req.user, { key: `test:${next.record._id}:${next.date}:${next.time}`, kind: "medication", record: next.record, date: next.date, time: next.time, ...text, title: `Teste: ${text.title}` });
    } else {
      payload = { title: "MEDSCAN", body: "Notificação de teste: os lembretes estão funcionando neste aparelho.", tag: "medscan-test", kind: "test", url: "/" };
    }
    const result = await sendToUser(req.user._id, payload, { only: endpoint });
    if (!result.devices) return res.status(404).json({ message: "Este aparelho não está inscrito. Ative os lembretes primeiro." });
    if (!result.sent) return res.status(502).json({ message: "O serviço de notificações não aceitou o envio. Tente ativar de novo." });
    res.json({ ...result, kind: payload.kind });
  } catch (error) { next(error); }
}

// Tomei / Adiar pressed on the notification itself (called by the service worker).
async function action(req, res, next) {
  try {
    let token;
    try { token = readActionToken(req.body?.token); } catch { return res.status(401).json({ message: "Lembrete expirado." }); }
    const user = await User.findById(token.uid).select("sessionVersion").lean();
    if (!user || (user.sessionVersion || 0) !== token.sv) return res.status(401).json({ message: "Sessão encerrada." });
    if (!mongoose.isValidObjectId(token.rid)) return res.status(404).json({ message: "Remédio não encontrado." });
    const record = await CareRecord.findOne({ _id: token.rid, userId: user._id, kind: "medication" }).lean();
    if (!record) return res.status(404).json({ message: "Remédio não encontrado." });
    if (req.body.action === "take") {
      const query = { userId: user._id, monitoredPersonId: record.monitoredPersonId, medicationId: record._id, date: token.date, time: token.time };
      await MedicationDose.findOneAndUpdate(query, { $setOnInsert: { ...query, name: record.name, dose: record.dose, takenAt: new Date() } }, { upsert: true }).catch(error => { if (error.code !== 11000) throw error; });
      return res.json({ ok: true, action: "take" });
    }
    if (req.body.action === "snooze") {
      const profile = await Profile.findOne({ userId: user._id }).select("push relatives").lean();
      const relativeName = (profile?.relatives || []).find(person => person.id === record.monitoredPersonId)?.name;
      const text = medicationText({ record, time: token.time, relativeName, showNames: cleanPrefs(profile?.push).showNames, snoozed: true });
      const key = `snooze:${record._id}:${token.date}:${token.time}:${Math.floor(Date.now() / 60000)}`;
      const payload = payloadFor({ _id: user._id, sessionVersion: user.sessionVersion }, { key, kind: "medication", record, date: token.date, time: token.time, ...text });
      await PushDelivery.create({ key, userId: user._id, sendAt: new Date(Date.now() + SNOOZE_MINUTES * 60000), payload, sent: false }).catch(error => { if (error.code !== 11000) throw error; });
      return res.json({ ok: true, action: "snooze", minutes: SNOOZE_MINUTES });
    }
    return invalid(res, "Ação inválida.");
  } catch (error) { next(error); }
}

module.exports = { config, getSettings, saveSettings, subscribe, unsubscribe, sendTest, action };
