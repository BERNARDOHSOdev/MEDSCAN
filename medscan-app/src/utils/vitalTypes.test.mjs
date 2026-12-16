import { test } from "node:test";
import assert from "node:assert/strict";
import { VITAL_TYPES, clampStep, formatVital, parseMeasuredAt, recordValue, validateVitalForm, vitalHistory, vitalSummaryLines, vitalType } from "./vitalTypes.js";

test("covers the seven vital types", () => {
  assert.deepEqual(VITAL_TYPES.map(type => type.id), ["bloodPressure", "heartRate", "spo2", "temperature", "weight", "waist", "glucose"]);
});
test("blood pressure reads new fields and legacy strings", () => {
  const bp = vitalType("bloodPressure");
  assert.deepEqual(recordValue({ systolic: 130, diastolic: 85 }, bp), { systolic: 130, diastolic: 85 });
  assert.deepEqual(recordValue({ bloodPressure: "110/70" }, bp), { systolic: 110, diastolic: 70 });
  assert.equal(recordValue({ heartRate: 70 }, bp), null);
  assert.equal(formatVital({ systolic: 120, diastolic: 80 }, bp), "120/80");
});
test("form validation catches range and pressure order", () => {
  assert.match(validateVitalForm(vitalType("bloodPressure"), { systolic: 80, diastolic: 90 }), /maior/);
  assert.match(validateVitalForm(vitalType("spo2"), { spo2: 101 }), /entre/);
  assert.equal(validateVitalForm(vitalType("temperature"), { temperature: "36,8" }), "");
});
test("slider steps and decimal display", () => {
  const t = vitalType("temperature").fields[0];
  assert.equal(clampStep(36.66, t), 36.7); assert.equal(clampStep(99, t), 42);
  assert.equal(formatVital({ temperature: 36.5 }, vitalType("temperature")), "36,5");
});
test("history filters type and period, newest first", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  const records = [{ heartRate: 70, measuredAt: "2026-12-15T12:00:00Z" }, { heartRate: 80, measuredAt: "2026-10-01T12:00:00Z" }, { glucose: 90, measuredAt: "2026-12-16T11:00:00Z" }];
  assert.deepEqual(vitalHistory(records, vitalType("heartRate"), 7, now).map(i => i.record.heartRate), [70]);
  assert.equal(vitalHistory(records, vitalType("heartRate"), 0, now).length, 2);
  assert.deepEqual(vitalSummaryLines({ systolic: 120, diastolic: 80, weight: 70.5 }), ["Pressão arterial: 120/80 mmHg", "Peso: 70,5 kg"]);
});
test("measurement time accepts past dates and refuses future or invalid ones", () => {
  const now = new Date(2026, 11, 16, 12, 0);
  assert.equal(parseMeasuredAt("15/12/2026", "21:22", now).getHours(), 21);
  assert.throws(() => parseMeasuredAt("17/12/2026", "08:00", now), /futuro/);
  assert.throws(() => parseMeasuredAt("31/02/2026", "08:00", now), /Confira/);
});
