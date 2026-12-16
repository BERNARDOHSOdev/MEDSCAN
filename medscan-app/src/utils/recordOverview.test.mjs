import { test } from "node:test";
import assert from "node:assert/strict";
import { byMonth, filterTimeline, recordSummary, recordTimeline } from "./recordOverview.js";

const care = [
  { _id: "a1", kind: "allergy", name: "Dipirona", status: "active", createdAt: "2026-10-01T10:00:00Z" },
  { _id: "a2", kind: "allergy", name: "Antiga", status: "inactive", createdAt: "2026-10-01T10:00:00Z" },
  { _id: "m1", kind: "medication", name: "Losartana", dose: "50 mg", times: ["08:00"], status: "active", startDate: "2026-11-21" },
  { _id: "m2", kind: "medication", name: "Arquivado", dose: "1", times: ["08:00"], status: "active", archived: true },
  { _id: "c1", kind: "appointment", name: "Retorno", date: "2026-12-21", time: "14:30", status: "scheduled", questions: "LDL?\n\nPressão?" },
  { _id: "c0", kind: "appointment", name: "Clínico", date: "2026-11-16", time: "09:00", status: "completed" },
  { _id: "v1", kind: "vaccine", name: "Influenza", date: "2026-11-18", nextDate: "2027-11-18", status: "administered" }
];
const vitals = [
  { _id: "x2", measuredAt: "2026-12-14T10:00:00", systolic: 126, diastolic: 81, weight: 71.6 },
  { _id: "x1", measuredAt: "2026-10-01T10:00:00", systolic: 138, diastolic: 88, weight: 73.2 }
];

test("summary lists active allergies and medicines, latest vitals and the next appointment", () => {
  const summary = recordSummary({ care, vitals, today: "2026-12-16" });
  assert.deepEqual(summary.allergies, ["Dipirona"]);
  assert.deepEqual(summary.medications.map(item => item.name), ["Losartana"]);
  assert.deepEqual(summary.vitals.map(item => [item.id, item.value, item.previous, item.change]), [["bloodPressure", "126/81", "138/88", null], ["weight", "71,6", "73,2", -1.6]]);
  assert.equal(summary.nextAppointment.name, "Retorno");
  assert.equal(summary.nextAppointment.daysAway, 5);
  assert.equal(summary.nextAppointment.questions, 2);
  assert.equal(summary.vaccine, null);
  const late = recordSummary({ care: [...care, { _id: "v2", kind: "vaccine", name: "Hepatite B", date: "2026-10-01", nextDate: "2026-12-01", status: "administered" }], vitals, today: "2026-12-16" });
  assert.deepEqual(late.vaccine, { id: "v2", name: "Hepatite B", label: "Atrasada há 15 dias", tone: "red", due: "2026-12-01" });
  assert.equal(summary.empty, false);
  assert.equal(recordSummary({}).empty, true);
});

test("timeline joins every kind of record, newest first, each with a destination", () => {
  const items = recordTimeline({
    analyses: [{ _id: "r1", type: "image", possibleCondition: "Pedido de exames", createdAt: "2026-11-16T12:00:00Z" }],
    labs: [{ _id: "l1", key: "ldl", name: "LDL", value: 131, unit: "mg/dL", date: "2026-11-26" }],
    labGroups: [{ latest: { _id: "l1" }, change: -21, previous: { date: "2026-07-19" } }],
    symptoms: [{ _id: "s1", key: "tosse", symptom: "Tosse", intensity: 5, recordedAt: "2026-12-14T09:10:00" }],
    symptomTrends: [{ latest: { _id: "s1", intensity: 5 }, previous: { intensity: 3 }, trend: "worse" }],
    care, vitals, cycle: [{ _id: "y1", startDate: "2026-12-03", endDate: "2026-12-07" }]
  });
  assert.deepEqual(items.slice(0, 4).map(item => item.kind), ["appointment", "vital", "symptom", "cycle"]);
  assert.ok(!items.some(item => item.title.includes("Arquivado")));
  const lab = items.find(item => item.kind === "lab");
  assert.equal(lab.tag.text, "↓ 21 desde 19 jul");
  assert.deepEqual(lab.target, { screen: "LabResults", params: { personId: "self", exam: "ldl" } });
  assert.equal(items.find(item => item.kind === "symptom").tag.text, "Piorou 3 → 5");
  assert.equal(items.find(item => item.kind === "report").tag.target.screen, "LabResults");
  assert.equal(items.find(item => item.kind === "vaccine").tag.text, "Próxima dose 18 nov 2027");
  assert.ok(items.every(item => item.target?.screen && item.hiddenTitle));
});

test("filter and month grouping", () => {
  const items = recordTimeline({ care, vitals });
  assert.deepEqual(filterTimeline(items, "vaccine", "").map(item => item.title), ["Influenza"]);
  assert.deepEqual(filterTimeline(items, "all", "influenza").length, 1);
  assert.deepEqual(filterTimeline(items, "all", "consultas").map(item => item.kind), ["appointment", "appointment"]);
  assert.deepEqual(byMonth(items).map(section => section.title).slice(0, 2), ["Dezembro 2026", "Novembro 2026"]);
});
