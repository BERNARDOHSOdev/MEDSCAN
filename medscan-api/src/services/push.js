// Web Push for the PWA. Everything here is switched off until the three VAPID
// variables exist, so the API behaves exactly as before without them.
const jwt = require("jsonwebtoken");
const webpush = require("web-push");
const PushSubscription = require("../models/PushSubscription");

let configured = null;
function pushConfig() {
  const publicKey = (process.env.VAPID_PUBLIC_KEY || "").trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || "").trim();
  const subject = (process.env.VAPID_SUBJECT || "").trim();
  const enabled = Boolean(publicKey && privateKey && /^(mailto:|https:\/\/)/.test(subject));
  if (enabled && configured !== `${publicKey}|${subject}`) {
    try { webpush.setVapidDetails(subject, publicKey, privateKey); configured = `${publicKey}|${subject}`; }
    catch (error) { console.error("Chaves VAPID inválidas:", error.message); return { enabled: false, publicKey: "" }; }
  }
  return { enabled, publicKey: enabled ? publicKey : "" };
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

module.exports = { pushConfig, actionToken, readActionToken, payloadFor, sendToUser };
