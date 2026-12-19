import test from "node:test";
import assert from "node:assert/strict";
import { areaPath, changeLabel, chartPoints, chartScale } from "./vitalChart.js";

test("chartScale covers every series with some room", () => {
  const scale = chartScale([[120, 130], [80, 85]], 0.1);
  assert.ok(scale.min < 80 && scale.max > 130);
  assert.equal(chartScale([[]]), null);
  const flat = chartScale([[70, 70]], 0);
  assert.deepEqual(flat, { min: 69, max: 71 });
});

test("chartPoints spreads values across the width, high values on top", () => {
  const scale = { min: 0, max: 10 };
  const points = chartPoints([0, 10], 100, 50, scale, 0, 0);
  assert.deepEqual(points, [{ x: 0, y: 50 }, { x: 100, y: 0 }]);
  assert.deepEqual(chartPoints([5], 100, 50, scale), []);
  assert.deepEqual(chartPoints([1, 2], 0, 50, scale), []);
});

test("areaPath closes the shape at the bottom", () => {
  assert.equal(areaPath([{ x: 0, y: 10 }, { x: 50, y: 5 }], 40), "M0 10 L50 5 L50 40 L0 40 Z");
  assert.equal(areaPath([{ x: 0, y: 1 }], 40), "");
});

test("changeLabel compares the two newest values", () => {
  const history = [{ value: { systolic: 126 } }, { value: { systolic: 130 } }];
  assert.equal(changeLabel(history, "systolic", "mmHg"), "↓ 4 mmHg desde a última");
  assert.equal(changeLabel([{ value: { weight: 71.6 } }, { value: { weight: 70.8 } }], "weight", "kg"), "↑ 0,8 kg desde a última");
  assert.equal(changeLabel([{ value: { x: 1 } }, { value: { x: 1 } }], "x", ""), "igual à última");
  assert.equal(changeLabel(history.slice(0, 1), "systolic", "mmHg"), "");
});
