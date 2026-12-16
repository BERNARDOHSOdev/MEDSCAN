import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, daysBetween, parseBrDate, monthGrid, brDate } from "./healthDates.js";
import { dayMarks } from "./cycleCalendar.js";

test("brazilian dates are parsed strictly", () => {
  assert.equal(parseBrDate("5/3/2026"), "2026-03-05");
  assert.equal(brDate("2026-03-05"), "05/03/2026");
  assert.throws(() => parseBrDate("31/02/2026"), /não existe/);
  assert.throws(() => parseBrDate("2026-03-05"), /formato/);
});

test("day arithmetic crosses months and years", () => {
  assert.equal(addDays("2026-12-30", 3), "2027-01-02");
  assert.equal(daysBetween("2026-02-27", "2026-03-01"), 2);
});

test("month grid starts on Sunday and has whole weeks", () => {
  const grid = monthGrid(2026, 11); // December 2026 starts on a Tuesday
  assert.equal(grid.length % 7, 0);
  assert.equal(grid[0].day, "2026-11-29");
  assert.equal(grid.find(cell => cell.inMonth).day, "2026-12-01");
});

test("calendar marks logged, predicted and fertile days without overlap", () => {
  const marks = dayMarks([{ startDate: "2026-12-01", endDate: "2026-12-04" }], { nextStart: "2026-12-29", averagePeriod: 3, fertileWindow: { start: "2026-12-10", end: "2026-12-16" } }, "2026-12-16");
  assert.equal(marks["2026-12-04"], "period");
  assert.equal(marks["2026-12-05"], undefined);
  assert.equal(marks["2026-12-31"], "predicted");
  assert.equal(marks["2027-01-01"], undefined);
  assert.equal(marks["2026-12-12"], "fertile");
});
