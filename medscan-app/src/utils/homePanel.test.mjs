import test from "node:test";
import assert from "node:assert/strict";
import { defaultPanel, normalizePanel, removeCard, addCard, replaceCard, moveCard, toggleVital, panelRows, panelLook } from "./homePanel.js";

test("Ciclo is only in the default panel when the signup says female", () => {
  assert.deepEqual(defaultPanel("female").items, ["over", "bmi", "appointment", "cycle"]);
  for (const sex of ["male", "na", "", undefined]) assert.deepEqual(defaultPanel(sex).items, ["over", "bmi", "appointment", "lab"]);
});
test("a damaged saved layout falls back to the default", () => {
  assert.deepEqual(normalizePanel(null, "male"), defaultPanel("male"));
  assert.deepEqual(normalizePanel({ items: ["x", "cycle", "cycle"], vitals: ["weight", "z"] }, "male"), { items: ["cycle"], vitals: ["weight"] });
  assert.deepEqual(normalizePanel({ items: ["over"], vitals: [] }, "female"), defaultPanel("female"));
});
test("edit actions never duplicate or lose cards", () => {
  let panel = removeCard(defaultPanel("male"), "bmi");
  panel = removeCard(panel, "lab");
  assert.deepEqual(panel.items, ["over", "appointment"]);
  panel = addCard(addCard(panel, "vaccine"), "vaccine");
  assert.deepEqual(panel.items, ["over", "appointment", "vaccine"]);
  assert.deepEqual(replaceCard(panel, "appointment", "v_glucose").items, ["over", "v_glucose", "vaccine"]);
  assert.equal(replaceCard(panel, "appointment", "vaccine"), panel);
  assert.deepEqual(moveCard(panel, "vaccine", -1).items, ["over", "vaccine", "appointment"]);
  assert.equal(moveCard(panel, "over", -1), panel);
});
test("the green card keeps one to three measurements", () => {
  let panel = defaultPanel("female");
  panel = toggleVital(panel, "glucose");
  assert.deepEqual(panel.vitals, ["heartRate", "weight", "glucose"]);
  panel = toggleVital(toggleVital(toggleVital(panel, "glucose"), "weight"), "heartRate");
  assert.deepEqual(panel.vitals, ["heartRate"]);
});
test("the look of the measurements card survives edits and falls back when unknown", () => {
  assert.equal(panelLook(defaultPanel("male")), "strong");
  const panel = normalizePanel({ items: ["over", "lab"], vitals: ["weight"], look: "focus" }, "male");
  assert.equal(panelLook(panel), "focus");
  assert.equal(panelLook(toggleVital(removeCard(panel, "lab"), "glucose")), "focus");
  assert.equal(panelLook(normalizePanel({ items: ["over"], vitals: ["weight"], look: "pink" }, "male")), "strong");
});
test("rows: wide alone, small in pairs, lone last fills the row unless editing", () => {
  assert.deepEqual(panelRows(["over", "appointment", "cycle", "vaccine"]).map(r => [r.ids.length, r.solo]), [[1, true], [2, false], [1, true]]);
  assert.equal(panelRows(["vaccine"], true)[0].solo, false);
});
