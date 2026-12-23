const { test } = require("node:test");
const assert = require("node:assert/strict");
const logs = require("./healthLogs");

test("cycle summary averages real cycles, ignores gaps and estimates the next period", () => {
  const entries = [
    { startDate: "2026-09-01", endDate: "2026-09-05" },
    { startDate: "2026-09-29", endDate: "2026-10-03" },
    { startDate: "2026-10-29", endDate: "2026-11-02" },
    { startDate: "2026-06-01" } // 92-day gap before September: a missing log, not a cycle
  ];
  const summary = logs.cycleSummary(entries, "2026-11-10");
  assert.deepEqual(summary.lengths, [28, 30]);
  assert.equal(summary.averageCycle, 29);
  assert.equal(summary.averagePeriod, 5);
  assert.equal(summary.cycleDay, 13);
  assert.equal(summary.nextStart, "2026-11-27");
  assert.equal(summary.daysUntilNext, 17);
  assert.deepEqual(summary.fertileWindow, { start: "2026-11-08", end: "2026-11-14" });
  assert.equal(summary.variation, 2);
});

test("a single period gives no prediction", () => {
  const summary = logs.cycleSummary([{ startDate: "2026-11-01" }], "2026-11-03");
  assert.equal(summary.averageCycle, null);
  assert.equal(summary.nextStart, null);
  assert.equal(summary.cycleDay, 3);
});

test("cycle validation rejects future dates, reversed ranges and unknown symptoms", () => {
  assert.throws(() => logs.validateCycle({ startDate: "2026-12-30" }, "2026-12-16"), /futuro/);
  assert.throws(() => logs.validateCycle({ startDate: "2026-12-10", endDate: "2026-12-09" }, "2026-12-16"), /anterior/);
  assert.throws(() => logs.validateCycle({ startDate: "2026-12-10", symptoms: ["x"] }, "2026-12-16"), /inválido/);
  assert.deepEqual(logs.validateCycle({ startDate: "2026-12-10", flow: "light", symptoms: ["cramps", "cramps"] }, "2026-12-16").symptoms, ["cramps"]);
});

test("lab results are grouped by name regardless of case and accents", () => {
  const a = logs.validateLab({ name: "Hemoglobina glicada", value: "5,9", unit: "%", referenceMax: "5.6", date: "2026-03-01" }, "2026-12-16");
  const b = logs.validateLab({ name: "HEMOGLOBINA GLICADA ", value: 6.4, unit: "%", referenceMax: 5.6, date: "2026-09-01" }, "2026-12-16");
  assert.equal(a.key, b.key);
  const [group] = logs.labGroups([{ _id: "1", ...a }, { _id: "2", ...b }]);
  assert.equal(group.count, 2);
  assert.equal(group.change, 0.5);
  assert.equal(group.changePercent, 8.5);
  assert.equal(group.outside, "above");
});

test("lab changes are not computed between different units", () => {
  const [group] = logs.labGroups([
    { _id: "1", key: "glicose", name: "Glicose", value: 5.5, unit: "mmol/L", date: "2026-01-01" },
    { _id: "2", key: "glicose", name: "Glicose", value: 99, unit: "mg/dL", date: "2026-06-01" }
  ]);
  assert.equal(group.change, null);
  assert.equal(group.unitMismatch, true);
});

test("lab validation keeps the report's reference range consistent", () => {
  assert.throws(() => logs.validateLab({ name: "TSH", value: 2, referenceMin: 5, referenceMax: 1, date: "2026-01-01" }, "2026-12-16"), /mínimo/);
  assert.throws(() => logs.validateLab({ name: "TSH", value: "abc", date: "2026-01-01" }, "2026-12-16"), /número/);
});

test("symptom trend compares the two latest intensities, falling back to the user's answer", () => {
  const trends = logs.symptomTrends([
    { _id: "1", key: "dor de cabeca", symptom: "Dor de cabeça", intensity: 7, recordedAt: new Date("2026-12-01") },
    { _id: "2", key: "dor de cabeca", symptom: "Dor de cabeça", intensity: 4, recordedAt: new Date("2026-12-05") },
    { _id: "3", key: "tosse", symptom: "Tosse", intensity: 3, feeling: "worse", recordedAt: new Date("2026-12-06") }
  ]);
  assert.equal(trends[0].symptom, "Tosse");
  assert.equal(trends[0].trend, "worse");
  assert.equal(trends[1].trend, "better");
  assert.equal(trends[1].delta, -3);
  assert.equal(trends[1].firstIntensity, 7);
});

test("symptom validation limits intensity to whole numbers from 0 to 10", () => {
  assert.throws(() => logs.validateSymptom({ symptom: "Tosse", intensity: 11 }), /0 a 10/);
  assert.throws(() => logs.validateSymptom({ symptom: "Tosse", intensity: 2.5 }), /0 a 10/);
  assert.throws(() => logs.validateSymptom({ symptom: "Tosse", intensity: 2, recordedAt: new Date(Date.now() + 3600000).toISOString() }), /futuro/);
  assert.equal(logs.validateSymptom({ symptom: " Tosse ", intensity: "0" }).intensity, 0);
});

test("preventive exams accept only known exams, past dates and a later repeat date", () => {
  const today = "2026-12-23";
  assert.deepEqual(logs.validatePreventive({ exam: "hpv", date: "2026-10-08", followsRule: true, result: "x" }, today), { exam: "hpv", date: "2026-10-08", nextDate: "", followsRule: true });
  assert.equal(logs.validatePreventive({ exam: "fit", date: "2026-10-08" }, today).followsRule, false);
  assert.equal(logs.validatePreventive({ exam: "prostate", date: "2026-10-08" }, today).exam, "prostate");
  assert.throws(() => logs.validatePreventive({ exam: "psa", date: "2026-10-08" }, today), /inválido/);
  assert.throws(() => logs.validatePreventive({ exam: "fit", date: "2027-03-01" }, today), /futuro/);
  assert.throws(() => logs.validatePreventive({ exam: "fit", date: "2026-10-08", nextDate: "2026-10-08" }, today), /depois/);
});
