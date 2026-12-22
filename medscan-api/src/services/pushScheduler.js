// Checks once a minute for medication and appointment reminders. The API is
// kept awake by an external monitor; if it restarts, reminders up to a few
// minutes late are still sent (see reminders.GRACE_MINUTES). PushDelivery's
// unique key makes sure each reminder goes out once, even with two instances.
const mongoose = require("mongoose");
const CareRecord = require("../models/CareRecord");
const MedicationDose = require("../models/MedicationDose");
const Profile = require("../models/Profile");
const User = require("../models/User");
const PushSubscription = require("../models/PushSubscription");
const PushDelivery = require("../models/PushDelivery");
const { parts, addDays } = require("./zonedTime");
const { dueMedicationReminders, dueAppointmentReminders } = require("./reminders");
const { ensurePushKeys, pushConfig, payloadFor, sendToUser } = require("./push");

async function claim(key, userId) {
  try { await PushDelivery.create({ key, userId }); return true; }
  catch (error) { if (error.code === 11000) return false; throw error; }
}

async function remindersForUser(userId, now) {
  const [profile, records] = await Promise.all([
    Profile.findOne({ userId }).select("relatives push").lean(),
    CareRecord.find({ userId, archived: false, $or: [{ kind: "medication", status: "active" }, { kind: "appointment", status: "scheduled" }] }).lean()
  ]);
  const prefs = profile?.push || {};
  const relatives = Object.fromEntries((profile?.relatives || []).map(person => [person.id, person.name]));
  // Records of a relative that no longer exists are ignored.
  const known = records.filter(record => record.monitoredPersonId === "self" || relatives[record.monitoredPersonId] !== undefined);
  const today = parts(now).date;
  const doses = await MedicationDose.find({ userId, date: { $in: [today, addDays(today, 1)] } }).select("medicationId date time").lean();
  return [...dueMedicationReminders({ now, records: known, doses, prefs, relatives }), ...dueAppointmentReminders({ now, records: known, prefs, relatives })];
}

async function sendSnoozed(now) {
  for (let i = 0; i < 100; i += 1) {
    const item = await PushDelivery.findOneAndUpdate({ sent: false, sendAt: { $lte: now } }, { $set: { sent: true } }, { returnDocument: "after" }).lean();
    if (!item) return;
    await sendToUser(item.userId, item.payload).catch(error => console.error("Lembrete adiado falhou:", error.message));
  }
}

let running = false;
async function tick(now = new Date()) {
  if (mongoose.connection.readyState === 1) await ensurePushKeys();
  if (running || !pushConfig().enabled || mongoose.connection.readyState !== 1) return { skipped: true };
  running = true;
  let sent = 0;
  try {
    const userIds = await PushSubscription.distinct("userId");
    for (const userId of userIds) {
      try {
        const due = await remindersForUser(userId, now);
        if (!due.length) continue;
        const user = await User.findById(userId).select("sessionVersion").lean();
        if (!user) continue;
        for (const reminder of due) {
          if (!await claim(reminder.key, userId)) continue;
          await sendToUser(userId, payloadFor(user, reminder));
          sent += 1;
        }
      } catch (error) { console.error("Lembretes de um usuário falharam:", error.message); }
    }
    await sendSnoozed(now);
  } finally { running = false; }
  return { sent };
}

let timer = null;
function startPushScheduler() {
  if (timer || process.env.PUSH_SCHEDULER === "off") return;
  const run = () => tick().catch(error => console.error("Agendador de lembretes:", error.message));
  setTimeout(run, 15000).unref();
  timer = setInterval(run, 60000);
  timer.unref();
}

module.exports = { tick, startPushScheduler, remindersForUser };
