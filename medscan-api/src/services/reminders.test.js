const test = require("node:test");
const assert = require("node:assert/strict");
const { dueMedicationReminders, dueAppointmentReminders, nextOwnDose, cleanPrefs } = require("./reminders");
const { zonedInstant } = require("./zonedTime");

const med = (extra = {}) => ({ _id: "m1", kind: "medication", status: "active", archived: false, monitoredPersonId: "self", name: "Losartana", dose: "50 mg", times: ["08:00", "20:00"], ...extra });
const at = (date, time) => zonedInstant(date, time);

test("08:00 em Brasília é 11:00 UTC (o servidor do Render roda em UTC)", () => {
  assert.equal(at("2026-12-21", "08:00").toISOString(), "2026-12-21T11:00:00.000Z");
});

test("lembra 10 min antes, uma vez por horário, sem o nome do remédio", () => {
  const now = at("2026-12-21", "07:50");
  const [reminder, ...rest] = dueMedicationReminders({ now, records: [med()], prefs: {} });
  assert.equal(rest.length, 0);
  assert.equal(reminder.key, "med:m1:2026-12-21:08:00");
  assert.equal(reminder.title, "Lembrete de remédio");
  assert.match(reminder.body, /Às 08:00, daqui a 10 min/);
  assert.doesNotMatch(reminder.title + reminder.body, /Losartana/);
});

test("respeita 5 min, a tolerância de atraso e não avisa cedo demais", () => {
  const records = [med()];
  assert.equal(dueMedicationReminders({ now: at("2026-12-21", "07:50"), records, prefs: { leadMinutes: 5 } }).length, 0);
  assert.equal(dueMedicationReminders({ now: at("2026-12-21", "07:55"), records, prefs: { leadMinutes: 5 } }).length, 1);
  assert.equal(dueMedicationReminders({ now: at("2026-12-21", "07:59"), records, prefs: { leadMinutes: 5 } }).length, 1);
  assert.equal(dueMedicationReminders({ now: at("2026-12-21", "08:02"), records, prefs: { leadMinutes: 5 } }).length, 0);
});

test("não avisa dose já tomada, remédio pausado, arquivado ou fora do período", () => {
  const now = at("2026-12-21", "07:50");
  assert.equal(dueMedicationReminders({ now, records: [med()], doses: [{ medicationId: "m1", date: "2026-12-21", time: "08:00" }] }).length, 0);
  assert.equal(dueMedicationReminders({ now, records: [med({ status: "paused" })] }).length, 0);
  assert.equal(dueMedicationReminders({ now, records: [med({ archived: true })] }).length, 0);
  assert.equal(dueMedicationReminders({ now, records: [med({ endDate: "2026-12-20" })] }).length, 0);
  assert.equal(dueMedicationReminders({ now, records: [med({ startDate: "2026-12-22" })] }).length, 0);
  assert.equal(dueMedicationReminders({ now, records: [med()], prefs: { medications: false } }).length, 0);
});

test("dose logo após a meia-noite é lembrada no dia anterior", () => {
  const [reminder] = dueMedicationReminders({ now: at("2026-12-21", "23:55"), records: [med({ times: ["00:05"] })] });
  assert.equal(reminder.key, "med:m1:2026-12-22:00:05");
});

test("remédio de familiar avisa o dono da conta, com nome só se ele escolher", () => {
  const records = [med({ monitoredPersonId: "r1" })];
  const now = at("2026-12-21", "07:50");
  assert.equal(dueMedicationReminders({ now, records, relatives: { r1: "Ana Souza" } })[0].title, "Lembrete de remédio de um familiar");
  const named = dueMedicationReminders({ now, records, relatives: { r1: "Ana Souza" }, prefs: { showNames: true } })[0];
  assert.equal(named.title, "Remédio de Ana");
  assert.match(named.body, /Losartana 50 mg/);
});

test("consulta: aviso na véspera entre 18h e 22h", () => {
  const records = [{ _id: "c1", kind: "appointment", status: "scheduled", archived: false, monitoredPersonId: "self", name: "Cardiologia", date: "2026-12-22", time: "14:30" }];
  assert.equal(dueAppointmentReminders({ now: at("2026-12-21", "17:59"), records }).length, 0);
  const [reminder] = dueAppointmentReminders({ now: at("2026-12-21", "18:00"), records });
  assert.equal(reminder.key, "appt:c1:2026-12-22");
  assert.equal(reminder.title, "Você tem consulta amanhã");
  assert.match(reminder.body, /14:30/);
  assert.doesNotMatch(reminder.body, /Cardiologia/);
  assert.equal(dueAppointmentReminders({ now: at("2026-12-21", "22:00"), records }).length, 0);
  assert.equal(dueAppointmentReminders({ now: at("2026-12-21", "19:00"), records: [{ ...records[0], status: "cancelled" }] }).length, 0);
  assert.equal(dueAppointmentReminders({ now: at("2026-12-21", "19:00"), records, prefs: { appointments: false } }).length, 0);
});

test("preferências inválidas voltam ao padrão", () => {
  assert.deepEqual(cleanPrefs({ leadMinutes: 7, medications: "sim" }), { medications: true, leadMinutes: 10, appointments: true, showNames: false });
});

test("teste usa a próxima dose do próprio usuário", () => {
  const next = nextOwnDose({ now: at("2026-12-21", "09:30"), records: [med(), med({ _id: "m2", monitoredPersonId: "r1", times: ["10:00"] })] });
  assert.equal(next.record._id, "m1");
  assert.equal(next.time, "20:00");
});
