import { test } from "node:test";
import assert from "node:assert/strict";
import { parseNumber, suggestExams } from "./labCatalog.js";

test("numbers accept the brazilian decimal comma and thousands dot", () => {
  assert.equal(parseNumber("5,9"), 5.9);
  assert.equal(parseNumber("250.000"), 250);
  assert.equal(parseNumber("250.000,5"), 250000.5);
  assert.equal(parseNumber("abc"), null);
  assert.equal(parseNumber(""), null);
});

test("suggestions ignore accents and put the user's own exams first", () => {
  const list = suggestExams("acido", [{ name: "Ácido fólico", unit: "ng/mL" }]);
  assert.equal(list[0].name, "Ácido fólico");
  assert.ok(list.some(item => item.name === "Ácido úrico"));
});
