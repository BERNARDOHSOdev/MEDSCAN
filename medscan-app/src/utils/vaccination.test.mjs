import { test } from "node:test";
import assert from "node:assert/strict";
import { addToIso, vaccineCalendar, vaccineOverview, vaccineStatus } from "./vaccination.js";
import { maskDate, maskTime, shiftDisplayDate, toggleListText, toggleTime } from "./formMasks.js";

const today = "2026-12-16";
const dose = (name, date, extra = {}) => ({ kind: "vaccine", name, date, status: "administered", ...extra });

test("adds months without overflowing the month", () => {
  assert.equal(addToIso("2026-01-31", { months: 1 }), "2026-02-28");
  assert.equal(addToIso("2024-02-29", { years: 1 }), "2025-02-28");
  assert.equal(addToIso("2026-12-16", { years: 10 }), "2036-12-16");
  assert.equal(addToIso("2026-12-20", { days: 15 }), "2027-01-04");
});

test("status of a dose follows the next dose date", () => {
  assert.deepEqual(vaccineStatus(dose("Influenza", "2025-11-18", { nextDate: "2026-12-10" }), today).id, "late");
  assert.equal(vaccineStatus(dose("Influenza", "2025-11-18", { nextDate: "2026-12-10" }), today).label, "Atrasada há 6 dias");
  assert.equal(vaccineStatus(dose("A", "2026-01-01", { nextDate: "2026-12-17" }), today).label, "É amanhã");
  assert.equal(vaccineStatus(dose("A", "2026-01-01", { nextDate: "2027-01-10" }), today).id, "soon");
  assert.equal(vaccineStatus(dose("A", "2026-01-01", { nextDate: "2027-06-01" }), today).id, "ok");
  assert.equal(vaccineStatus(dose("A", "2026-01-01"), today).id, "done");
  assert.equal(vaccineStatus({ kind: "vaccine", name: "B", status: "planned", date: "2026-12-01" }, today).id, "late");
});

test("a later dose of the same vaccine clears the earlier next date", () => {
  const records = [
    dose("Hepatite B", "2026-06-01", { nextDate: "2026-07-01" }),
    dose("hepatite b", "2026-07-02"),
    dose("Influenza", "2025-11-18", { nextDate: "2026-11-18" }),
    dose("Antiga", "2020-01-01", { nextDate: "2021-01-01", archived: true })
  ];
  const overview = vaccineOverview(records, today);
  assert.equal(overview.received, 3);
  assert.deepEqual(overview.pending.map(item => item.record.name), ["Influenza"]);
  assert.equal(overview.attention.record.name, "Influenza");
  assert.equal(overview.late.length, 1);
});

test("calendar compares the age with the card", () => {
  assert.equal(vaccineCalendar(null, [], today).reason, "unknown-age");
  assert.equal(vaccineCalendar(6, [], today).reason, "child");
  assert.equal(vaccineCalendar(70, [], today).reason, "senior");
  const adult = vaccineCalendar(34, [dose("Dupla adulto (dT)", "2015-03-10"), dose("Hepatite B", "2020-01-01"), dose("Hepatite B", "2020-02-01"), dose("Febre amarela", "2010-05-05")], today);
  const by = key => adult.items.find(item => item.key === key);
  assert.deepEqual(adult.items.map(item => item.key), ["hepatiteB", "dt", "febreAmarela", "triplice"]);
  assert.equal(by("dt").status, "late");
  assert.equal(by("dt").due, "2025-03-10");
  assert.equal(by("hepatiteB").status, "partial");
  assert.equal(by("hepatiteB").detail, "2 de 3 doses registradas.");
  assert.equal(by("febreAmarela").status, "complete");
  assert.equal(by("triplice").needed, 1);
  assert.equal(by("triplice").status, "missing");
  const teen = vaccineCalendar(12, [dose("HPV", "2024-01-01")], today);
  assert.deepEqual(teen.items.map(item => item.key), ["hepatiteB", "dt", "febreAmarela", "triplice", "hpv", "meningo"]);
  assert.equal(teen.items.find(item => item.key === "hpv").status, "complete");
  assert.equal(teen.items.find(item => item.key === "triplice").needed, 2);
  assert.deepEqual(vaccineCalendar(9, [], today).items.map(item => item.key), ["hpv"]);
});

test("form masks and shortcuts", () => {
  assert.equal(maskDate("0310"), "03/10");
  assert.equal(maskDate("03102026abc"), "03/10/2026");
  assert.equal(maskDate("031"), "03/1");
  assert.equal(maskTime("0830"), "08:30");
  assert.equal(maskTime("08"), "08");
  assert.equal(toggleTime("20:00, 08:00", "12:00"), "08:00, 12:00, 20:00");
  assert.equal(toggleTime("08:00, 20:00", "08:00"), "20:00");
  assert.equal(shiftDisplayDate("18/11/2026", { years: 1 }), "18/11/2027");
  assert.equal(shiftDisplayDate("18/1", { months: 1 }).length, 10);
  assert.equal(toggleListText("Urticária", "Coceira"), "Urticária, Coceira");
  assert.equal(toggleListText("Urticária, Coceira", "Urticária"), "Coceira");
});
