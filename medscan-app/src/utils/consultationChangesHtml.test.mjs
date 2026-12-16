import { test } from "node:test";
import assert from "node:assert/strict";
import { consultationChangesHtml } from "./consultationChangesHtml.js";

test("printable summary escapes typed text", () => {
  const html = consultationChangesHtml({ person: { name: "<script>x</script>", age: 30 }, since: "2026-11-01", lastAppointment: null, vitals: [], labs: [{ name: "LDL<b>", unit: "mg/dL", latest: { date: "2026-12-01", value: 130 }, previous: { date: "2026-05-01", value: 160 }, change: -30 }], symptoms: [], medications: { started: [], ended: [] }, allergies: [], cycle: null, nextAppointment: { questions: "a\nb" } });
  assert.ok(!html.includes("<script>x"));
  assert.ok(html.includes("LDL&lt;b&gt;"));
  assert.ok(html.includes("a<br>b"));
  assert.ok(!html.includes("<h2>Sinais vitais"));
});
