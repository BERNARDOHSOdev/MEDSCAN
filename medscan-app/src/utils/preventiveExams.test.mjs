import { test } from "node:test";
import assert from "node:assert/strict";
import { preventiveOverview, preventiveSentence } from "./preventiveExams.js";

const today = "2026-12-23";
const woman = { birthDate: "1968-05-10", sex: "female" };
const status = (overview, id) => overview.items.find(item => item.exam.id === id)?.status;

test("asks for birth date and sex before listing anything", () => {
  assert.deepEqual(preventiveOverview({ person: {}, today }).missing, ["birthDate", "sex"]);
  assert.deepEqual(preventiveOverview({ person: { age: 50, sex: "male" }, today }).missing, []);
});

test("the list follows age and sex", () => {
  const ids = person => preventiveOverview({ person, today }).items.map(item => item.exam.id).sort();
  assert.deepEqual(ids(woman), ["cholesterol", "fit", "glucose", "hpv", "mammography"]);
  assert.deepEqual(ids({ age: 58, sex: "male" }), ["cholesterol", "fit", "glucose", "prostate"]);
  assert.deepEqual(ids({ age: 48, sex: "male" }), ["cholesterol", "glucose"]);
  assert.deepEqual(ids({ age: 58, sex: "na" }), ["cholesterol", "fit", "glucose"]);
  assert.deepEqual(ids({ age: 30, sex: "female" }), ["hpv"]);
  assert.deepEqual(ids({ age: 12, sex: "male" }), []);
});

test("mammography and HPV are only for female profiles, even with an old record", () => {
  const records = [{ exam: "mammography", date: "2026-01-10", nextDate: "2027-01-10" }];
  assert.equal(status(preventiveOverview({ person: { age: 58, sex: "male" }, records, today }), "mammography"), undefined);
});

test("the public interval only counts after a normal result", () => {
  const of = record => status(preventiveOverview({ person: woman, records: [record], today }), record.exam);
  assert.equal(of({ exam: "mammography", date: "2024-12-23", followsRule: true }), "ok");
  assert.equal(of({ exam: "mammography", date: "2024-12-22", followsRule: true }), "late");
  assert.equal(of({ exam: "mammography", date: "2026-10-01", followsRule: false }), "ask");
  assert.equal(of({ exam: "hpv", date: "2022-01-10", followsRule: true }), "ok");
});

test("exams without a public interval depend on the doctor's date", () => {
  const of = nextDate => status(preventiveOverview({ person: woman, records: [{ exam: "fit", date: "2026-01-10", nextDate, followsRule: true }], today }), "fit");
  assert.equal(of(""), "ask");
  assert.equal(of("2027-01-10"), "ok");
  assert.equal(of("2026-12-01"), "late");
});

test("cholesterol and prostate are never shown as missing", () => {
  assert.equal(status(preventiveOverview({ person: woman, today }), "cholesterol"), "ask");
  assert.equal(status(preventiveOverview({ person: { age: 58, sex: "male" }, today }), "prostate"), "ask");
});

test("the newest record decides, and other files are only offered", () => {
  const overview = preventiveOverview({ person: woman, today, records: [{ exam: "mammography", date: "2020-01-01", followsRule: true }, { exam: "mammography", date: "2026-02-01", followsRule: true }], sources: [{ name: "Glicose em jejum", date: "2026-11-26" }, { name: "Mamografia bilateral", date: "2025-01-01" }] });
  assert.equal(status(overview, "mammography"), "ok");
  assert.equal(overview.items.find(item => item.exam.id === "mammography").found, null);
  assert.equal(overview.items.find(item => item.exam.id === "glucose").found.date, "2026-11-26");
  assert.equal(status(overview, "glucose"), "todo");
});

test("the sentence sums up what is pending", () => {
  assert.equal(preventiveSentence({ missing: [], total: 5, late: 1, todo: 1, ask: 2 }), "1 vencido, 1 por fazer e 2 para ver com o médico");
  assert.equal(preventiveSentence({ missing: [], total: 2, late: 0, todo: 0, ask: 0 }), "Tudo em dia");
});
