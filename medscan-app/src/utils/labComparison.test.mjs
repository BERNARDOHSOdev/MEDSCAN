import { test } from "node:test";
import assert from "node:assert/strict";
import { changesSummary, compareTwo, demoLabData, rangeStatus } from "./labComparison.js";

test("range status uses the report's own limits", () => {
  assert.equal(rangeStatus(140, null, 130), "above");
  assert.equal(rangeStatus(35, 40, null), "below");
  assert.equal(rangeStatus(100, 70, 99), "above");
  assert.equal(rangeStatus(99, 70, 99), "inside");
  assert.equal(rangeStatus(5, null, null), null);
});

test("the demo LDL shows the drop and that it came back inside the reference", () => {
  const data = demoLabData();
  assert.equal(data.demo, true);
  assert.ok(data.records.every(record => record.demo && record._id.startsWith("demo-")));
  const ldl = data.summary.groups.find(group => group.key === "ldl");
  assert.equal(ldl.count, 3);
  const comparison = compareTwo(ldl);
  assert.equal(comparison.before.value, 162); assert.equal(comparison.now.value, 118);
  assert.equal(comparison.before.status, "above"); assert.equal(comparison.now.status, "inside");
  assert.equal(comparison.crossed, "back");
  assert.equal(comparison.sentence, "Caiu 44 mg/dL (27,2%) e passou a ficar dentro da referência do laudo.");
});

test("summary lists crossings first and describes rises, unchanged and still-outside values", () => {
  const items = changesSummary(demoLabData().summary.groups);
  assert.equal(items.length, 6);
  assert.ok(items.slice(0, 3).every(item => item.comparison.crossed), "LDL, triglycerides and glucose crossed the range");
  const glucose = items.find(item => item.group.key === "glicose em jejum").comparison;
  assert.equal(glucose.sentence, "Subiu 8 mg/dL (8,3%) e passou a ficar acima da referência do laudo.");
  const total = items.find(item => item.group.key === "colesterol total").comparison;
  assert.match(total.sentence, /^Caiu 42 mg\/dL .*, ainda acima da referência do laudo\.$/);
  assert.equal(items.find(item => item.group.key === "tsh").comparison.sentence, "Ficou igual ao exame anterior.");
});

test("no comparison without a previous result or with different units", () => {
  assert.equal(compareTwo({ previous: null }), null);
  assert.equal(compareTwo({ previous: { value: 1 }, latest: { value: 2 }, change: null }), null);
});
