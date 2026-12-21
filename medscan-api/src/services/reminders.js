// Decides which reminders are due right now. Pure functions: no database and no
// clock of their own, so the scheduler and the tests feed them the same data.
const { parts, zonedInstant, addDays } = require("./zonedTime");

const LEAD_OPTIONS = [5, 10];
const DEFAULT_PREFS = Object.freeze({ medications: true, leadMinutes: 10, appointments: true, showNames: false });
// If the API was asleep or restarting, a reminder is still sent this many
// minutes late. Older ones are dropped so nothing arrives at a strange time.
const GRACE_MINUTES = 6;
// Day-before appointment reminder: from 18:00 until 22:00 (Brasília).
const APPOINTMENT_WINDOW = ["18:00", "22:00"];
const SNOOZE_MINUTES = 10;

function cleanPrefs(value = {}) {
  const prefs = { ...DEFAULT_PREFS };
  if (!value || typeof value !== "object") return prefs;
  for (const key of ["medications", "appointments", "showNames"]) if (typeof value[key] === "boolean") prefs[key] = value[key];
  if (LEAD_OPTIONS.includes(Number(value.leadMinutes))) prefs.leadMinutes = Number(value.leadMinutes);
  return prefs;
}

const firstName = name => String(name || "").trim().split(/\s+/)[0] || "";

function medicationText({ record, time, minutesLeft, relativeName, showNames, snoozed }) {
  const own = record.monitoredPersonId === "self";
  const when = snoozed ? `Lembrete adiado do horário das ${time}.` : minutesLeft > 0 ? `Às ${time}, daqui a ${minutesLeft} min.` : `Às ${time}, agora.`;
  if (!showNames) return { title: own ? "Lembrete de remédio" : "Lembrete de remédio de um familiar", body: when };
  const what = [record.name, record.dose].filter(Boolean).join(" ");
  return { title: own ? "Hora do seu remédio" : `Remédio de ${firstName(relativeName) || "um familiar"}`, body: `${what}. ${when}` };
}

function appointmentText({ record, relativeName, showNames }) {
  const own = record.monitoredPersonId === "self";
  if (!showNames) return { title: own ? "Você tem consulta amanhã" : "Consulta de um familiar amanhã", body: `Amanhã às ${record.time}. Toque para ver a preparação.` };
  const who = record.professional ? ` com ${record.professional}` : "";
  return { title: own ? "Consulta amanhã" : `Consulta de ${firstName(relativeName) || "um familiar"} amanhã`, body: `${record.name}${who}, amanhã às ${record.time}.${record.location ? ` ${record.location}.` : ""}` };
}

function medicationKey(record, date, time) { return `med:${record._id}:${date}:${time}`; }

// Every medication dose whose reminder time (dose time minus lead) has just passed.
function dueMedicationReminders({ now, records = [], doses = [], prefs, relatives = {} }) {
  const settings = cleanPrefs(prefs);
  if (!settings.medications) return [];
  const today = parts(now).date;
  const taken = new Set(doses.map(dose => `${dose.medicationId}:${dose.date}:${dose.time}`));
  const due = [];
  for (const record of records) {
    if (record.kind !== "medication" || record.status !== "active" || record.archived) continue;
    for (const date of [today, addDays(today, 1)]) {
      if ((record.startDate && date < record.startDate) || (record.endDate && date > record.endDate)) continue;
      for (const time of record.times || []) {
        const slot = zonedInstant(date, time);
        const remindAt = slot.getTime() - settings.leadMinutes * 60000;
        const late = now.getTime() - remindAt;
        if (late < 0 || late > GRACE_MINUTES * 60000) continue;
        if (taken.has(`${record._id}:${date}:${time}`)) continue;
        const minutesLeft = Math.max(0, Math.round((slot.getTime() - now.getTime()) / 60000));
        due.push({
          key: medicationKey(record, date, time),
          kind: "medication", record, date, time,
          ...medicationText({ record, time, minutesLeft, relativeName: relatives[record.monitoredPersonId], showNames: settings.showNames })
        });
      }
    }
  }
  return due;
}

// Appointments tomorrow, sent once in the evening window the day before.
function dueAppointmentReminders({ now, records = [], prefs, relatives = {} }) {
  const settings = cleanPrefs(prefs);
  if (!settings.appointments) return [];
  const local = parts(now);
  if (local.time < APPOINTMENT_WINDOW[0] || local.time >= APPOINTMENT_WINDOW[1]) return [];
  const tomorrow = addDays(local.date, 1);
  return records
    .filter(record => record.kind === "appointment" && record.status === "scheduled" && !record.archived && record.date === tomorrow && record.time)
    .map(record => ({
      key: `appt:${record._id}:${record.date}`,
      kind: "appointment", record, date: record.date, time: record.time,
      ...appointmentText({ record, relativeName: relatives[record.monitoredPersonId], showNames: settings.showNames })
    }));
}

// Next dose of the person's own active medications, for the test button.
function nextOwnDose({ now, records = [], doses = [] }) {
  const today = parts(now).date;
  const taken = new Set(doses.map(dose => `${dose.medicationId}:${dose.date}:${dose.time}`));
  let best = null;
  for (const record of records) {
    if (record.kind !== "medication" || record.status !== "active" || record.archived || record.monitoredPersonId !== "self") continue;
    for (const date of [today, addDays(today, 1)]) {
      if ((record.startDate && date < record.startDate) || (record.endDate && date > record.endDate)) continue;
      for (const time of record.times || []) {
        const at = zonedInstant(date, time).getTime();
        if (at < now.getTime() - 60 * 60000 || taken.has(`${record._id}:${date}:${time}`)) continue;
        if (!best || at < best.at) best = { record, date, time, at };
      }
    }
  }
  return best;
}

module.exports = { LEAD_OPTIONS, DEFAULT_PREFS, GRACE_MINUTES, SNOOZE_MINUTES, APPOINTMENT_WINDOW, cleanPrefs, medicationText, appointmentText, medicationKey, dueMedicationReminders, dueAppointmentReminders, nextOwnDose };
