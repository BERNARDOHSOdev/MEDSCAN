import { test } from "node:test";
import assert from "node:assert/strict";
import { compareExams, examsByYear, filterExams, formatLabel, nameFromFile, previousExam, sizeLabel } from "./examFiles.js";

const ldl = value => ({ key: "ldl", name: "LDL", value, unit: "mg/dL" });
const files = [
  { _id: "1", key: "colesterol", name: "Colesterol", type: "blood", format: "pdf", date: "2025-11-10", monitoredPersonId: "self", results: [ldl(142)] },
  { _id: "2", key: "colesterol", name: "Colesterol", type: "blood", format: "photo", date: "2026-10-22", monitoredPersonId: "self", lab: "Laboratório Exemplo", results: [ldl(128)] },
  { _id: "3", key: "colesterol", name: "Colesterol", type: "blood", format: "pdf", date: "2026-01-01", monitoredPersonId: "pai", results: [] },
  { _id: "4", key: "raio x", name: "Raio-X", type: "image", format: "photo", date: "2026-12-02", monitoredPersonId: "pai", results: [] }
];
const ids = list => list.map(file => file._id);

test("filters combine person, type or format, and search without accents", () => {
  assert.deepEqual(ids(filterExams(files)), ["1", "2", "3", "4"]);
  assert.deepEqual(ids(filterExams(files, { person: "pai", filter: "pdf" })), ["3"]);
  assert.deepEqual(ids(filterExams(files, { filter: "image" })), ["4"]);
  assert.deepEqual(ids(filterExams(files, { query: "laboratorio" })), ["2"]);
  assert.deepEqual(ids(filterExams(files, { query: "ldl" })), ["1", "2"]);
});

test("exams are grouped by year, newest first", () => {
  assert.deepEqual(examsByYear(files).map(group => [group.year, ids(group.files)]), [["2026", ["4", "2", "3"]], ["2025", ["1"]]]);
});

test("comparison never mixes people and needs the same unit", () => {
  assert.equal(previousExam(files[1], files)._id, "1");
  assert.equal(previousExam(files[2], files), null);
  assert.equal(compareExams(files[0], files[1])[0].change, -14);
  assert.equal(compareExams({ results: [{ ...ldl(3.6), unit: "mmol/L" }] }, files[1])[0].change, null);
});

test("labels and names suggested from the file", () => {
  assert.equal(formatLabel({ format: "pdf", pageCount: 2 }), "PDF · 2 pág.");
  assert.equal(formatLabel({ format: "photo", files: 3 }), "3 fotos");
  assert.equal(sizeLabel(1572864), "1,5 MB");
  assert.equal(nameFromFile("hemograma_completo-2026.pdf"), "Hemograma completo 2026");
  for (const name of ["IMG_1234.jpg", "20261221_101010.jpg", "laudo.pdf", ""]) assert.equal(nameFromFile(name), "");
});
