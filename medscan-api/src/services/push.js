// Web Push for the PWA: sends reminders to the devices a person turned on.
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const webpush = require("web-push");
const PushSubscription = require("../models/PushSubscription");

// Keys come from VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY when set. Otherwise the
// API creates a pair once and keeps it in MongoDB (collection app_settings), so
// nobody has to paste keys anywhere. PUSH_ENABLED=false turns everything off.
let storedKeys = null;
let loading = null;
let configured = null;

function envKeys() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || "").trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
  return publicKey && privateKey ? { publicKey, privateKey } : null;
}

function subject() {
  const value = (process.env.VAPID_SUBJECT || process.env.APP_PUBLIC_URL || "").trim();
  return /^(mailto:|https:\/\/)/.test(value) ? value : "https://medscan-h9jq.onrender.com";
}

async function loadStoredKeys() {
  const db = mongoose.connection.db;
  if (!db || mongoose.connection.readyState !== 1) return null;
  const collection = db.collection("app_settings");
  const found = await collection.findOne({ _id: "vapid" });
  if (found?.publicKey && found?.privateKey) return { publicKey: found.publicKey, privateKey: found.privateKey };
  const keys = webpush.generateVAPIDKeys();
  try { await collection.insertOne({ _id: "vapid", ...keys, createdAt: new Date() }); return keys; }
  catch (error) {
    if (error.code !== 11000) throw error;
    // Another instance created it first: use theirs.
    const other = await collection.findOne({ _id: "vapid" });
    return other ? { publicKey: other.publicKey, privateKey: other.privateKey } : null;
  }
}

async function ensurePushKeys() {
  if (process.env.PUSH_ENABLED === "false" || envKeys() || storedKeys) return;
  if (!loading) loading = loadStoredKeys().then(keys => { storedKeys = keys; }).catch(error => console.error("Chaves de notificação:", error.message)).finally(() => { loading = null; });
  await loading;
}

function pushConfig() {
  const keys = process.env.PUSH_ENABLED === "false" ? null : envKeys() || storedKeys;
  if (!keys) return { enabled: false, publicKey: "" };
  const id = `${keys.publicKey}|${subject()}`;
  if (configured !== id) {
    try { webpush.setVapidDetails(subject(), keys.publicKey, keys.privateKey); configured = id; }
    catch (error) { console.error("Chaves VAPID inválidas:", error.message); return { enabled: false, publicKey: "" }; }
  }
  return { enabled: true, publicKey: keys.publicKey };
}

// The service worker calls back with this token for Tomei / Adiar, because it
// has no access to the app's login. It only allows that one action on that dose.
function actionToken(user, reminder) {
  return jwt.sign({ purpose: "push-action", uid: String(user._id), sv: user.sessionVersion || 0, rid: String(reminder.record._id), date: reminder.date, time: reminder.time }, process.env.JWT_SECRET, { expiresIn: "24h" });
}
function readActionToken(token) {
  const decoded = jwt.verify(String(token || ""), process.env.JWT_SECRET);
  if (decoded.purpose !== "push-action") throw new Error("Token de ação inválido.");
  return decoded;
}

// What the service worker receives. "url" is the page the tap opens.
function payloadFor(user, reminder) {
  const url = reminder.kind === "appointment" ? "/consultas" : "/inicio";
  const base = { title: reminder.title, body: reminder.body, tag: reminder.key || `medscan-${Date.now()}`, kind: reminder.kind, url };
  if (reminder.kind === "medication") return { ...base, actions: [{ action: "take", title: "Tomei" }, { action: "snooze", title: "Adiar 10 min" }], token: actionToken(user, reminder) };
  return base;
}

// Sends to every device of the account. Devices the push service no longer
// knows (404/410) are removed.
async function sendToUser(userId, payload, { only } = {}) {
  await ensurePushKeys();
  if (!pushConfig().enabled) return { sent: 0, failed: 0, devices: 0 };
  const subscriptions = await PushSubscription.find({ userId, ...(only ? { endpoint: only } : {}) }).lean();
  let sent = 0, failed = 0;
  await Promise.all(subscriptions.map(async subscription => {
    try {
      await webpush.sendNotification({ endpoint: subscription.endpoint, keys: subscription.keys }, JSON.stringify(payload), { TTL: 60 * 60, urgency: "high", timeout: 10000 });
      sent += 1;
    } catch (error) {
      failed += 1;
      if ([404, 410].includes(error.statusCode)) await PushSubscription.deleteOne({ _id: subscription._id }).catch(() => {});
      else console.error("Falha ao enviar push:", error.statusCode || error.message);
    }
  }));
  return { sent, failed, devices: subscriptions.length };
}

module.exports = { ensurePushKeys, pushConfig, actionToken, readActionToken, payloadFor, sendToUser };
