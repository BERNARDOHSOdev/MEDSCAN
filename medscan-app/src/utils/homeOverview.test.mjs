import test from "node:test";
import assert from "node:assert/strict";
import { dayAndMonth, daysUntil, inDays, initials, measuredAgo, sparkPoints, sparkValues, vitalChange } from "./homeOverview.js";

test("counts calendar days and labels them", () => {
  assert.equal(daysUntil("2026-12-21", "2026-12-17"), 4);
  assert.equal(daysUntil("2027-01-01", "2026-12-31"), 1);
  assert.equal(inDays(0), "hoje");
  assert.equal(inDays(1), "amanhã");
  assert.equal(inDays(4), "em 4 dias");
  assert.deepEqual(dayAndMonth("2026-12-05"), { day: "5", month: "dez" });
});

test("says how long ago a measurement was taken", () => {
  const now = new Date(2026, 11, 17, 15).getTime();
  assert.equal(measuredAgo(new Date(2026, 11, 17, 8).getTime(), now), "hoje");
  assert.equal(measuredAgo(new Date(2026, 11, 16, 22).getTime(), now), "ontem");
  assert.equal(measuredAgo(new Date(2026, 11, 14, 9).getTime(), now), "há 3 dias");
});

test("sparkline uses only real values, oldest first, and needs two points", () => {
  const history = [{ value: { weight: 71.6 } }, { value: { weight: 72 } }, { value: { weight: 72.4 } }];
  assert.deepEqual(sparkValues(history, "weight"), [72.4, 72, 71.6]);
  assert.deepEqual(sparkPoints([70], 100, 30), []);
  const points = sparkPoints([1, 3], 100, 30);
  assert.deepEqual(points.map(point => Math.round(point.x)), [4, 96]);
  assert.ok(points[1].y < points[0].y);
});

test("initials come from first and last name", () => {
  assert.equal(initials("Ana Souza Lima"), "AL");
  assert.equal(initials("ana"), "A");
  assert.equal(initials(""), "");
});

test("greeting follows the time of day and keeps the name short", async () => {
  const { greetingFor, shortName } = await import("./homeOverview.js");
  assert.equal(greetingFor(8), "Bom dia,");
  assert.equal(greetingFor(14), "Boa tarde,");
  assert.equal(greetingFor(22), "Boa noite,");
  assert.equal(greetingFor(2), "Boa noite,");
  assert.equal(shortName("Ana Souza Lima"), "Ana Lima");
  assert.equal(shortName("Ana"), "Ana");
});

test("change against the previous record, never for blood pressure or equal values", () => {
  const weight = { id: "weight", unit: "kg", fields: [{ key: "weight" }] };
  const history = values => values.map(value => ({ value: { weight: value } }));
  assert.equal(vitalChange(history([71.6, 72.4]), weight), "↓ 0,8 kg");
  assert.equal(vitalChange(history([72, 71]), weight), "↑ 1 kg");
  assert.equal(vitalChange(history([72, 72]), weight), null);
  assert.equal(vitalChange(history([72]), weight), null);
  assert.equal(vitalChange([{ value: {} }, { value: {} }], { id: "bloodPressure", fields: [{ key: "systolic" }] }), null);
});
