const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const models = { Analysis: require("../models/Analysis"), CareRecord: require("../models/CareRecord"), CycleEntry: require("../models/CycleEntry"), LabResult: require("../models/LabResult"), Monitoring: require("../models/Monitoring"), SymptomLog: require("../models/SymptomLog") };
const { consultationChanges, buildSnapshot } = require("./healthSnapshot");

const originals = Object.fromEntries(Object.entries(models).map(([name, model]) => [name, model.find]));
afterEach(() => { for (const [name, find] of Object.entries(originals)) models[name].find = find; });
const chain = rows => ({ sort: () => chain(rows), limit: () => chain(rows), select: () => chain(rows), lean: async () => rows });
function stub(data, seen = []) {
  for (const [name, model] of Object.entries(models)) model.find = query => { seen.push([name, query]); return chain(typeof data[name] === "function" ? data[name](query) : data[name] || []); };
  return seen;
}

test("consultation mode starts at the last past appointment and compares with the value before it", async () => {
  const seen = stub({
    CareRecord: query => query.kind === "appointment"
      ? [{ kind: "appointment", name: "Retorno", date: "2027-01-10", time: "09:00", status: "scheduled", questions: "Exames" }, { kind: "appointment", name: "Clínico", date: "2026-11-01", time: "10:00", status: "completed" }]
      : [{ kind: "medication", name: "Losartana", dose: "50 mg", startDate: "2026-11-05", status: "active", createdAt: new Date("2026-11-05") }],
    Monitoring: [
      { measuredAt: new Date("2026-12-01T10:00:00"), systolic: 128, diastolic: 82, weight: 71.5 },
      { measuredAt: new Date("2026-10-01T10:00:00"), systolic: 140, diastolic: 90, weight: 73 }
    ],
    LabResult: [{ _id: "1", key: "ldl", name: "LDL", value: 130, unit: "mg/dL", date: "2026-11-20" }, { _id: "2", key: "ldl", name: "LDL", value: 160, unit: "mg/dL", date: "2026-05-01" }, { _id: "3", key: "tsh", name: "TSH", value: 2, unit: "", date: "2026-06-01" }]
  });
  const result = await consultationChanges("owner", { id: "self", name: "Ana" }, { today: "2026-12-16" });
  assert.equal(result.since, "2026-11-01");
  assert.equal(result.sinceSource, "appointment");
  assert.equal(result.nextAppointment.name, "Retorno");
  const weight = result.vitals.find(item => item.key === "weight");
  assert.equal(weight.change, -1.5);
  assert.equal(result.vitals.find(item => item.key === "bloodPressure").before.value, "140/90");
  assert.deepEqual(result.labs.map(item => item.name), ["LDL"], "only exams collected since the last appointment");
  assert.equal(result.labs[0].change, -30);
  assert.deepEqual(result.medications.started.map(item => item.name), ["Losartana"]);
  assert.ok(seen.every(([, query]) => query.userId === "owner"), "every query is scoped to the account");
});

test("the shared snapshot only reads the sections the owner chose", async () => {
  const seen = stub({ Monitoring: [{ measuredAt: new Date(), heartRate: 70 }] });
  const result = await buildSnapshot("owner", { id: "self", name: "Ana", age: 30 }, ["vitals"]);
  assert.deepEqual(seen.map(([name]) => name), ["Monitoring"]);
  assert.equal(result.vitals[0].value, 70);
  assert.equal(result.allergies, undefined);
  assert.equal(result.cycle, undefined);
});
