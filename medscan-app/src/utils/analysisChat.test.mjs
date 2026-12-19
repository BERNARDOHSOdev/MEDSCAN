import test from "node:test";
import assert from "node:assert/strict";
import { nextChatStep, chatPatch, skipPatch } from "./analysisChat.js";

test("fluxo do chat de análise", () => {
  assert.equal(nextChatStep({}), "describe");
  let v = { symptoms: "dor de cabeça" };
  assert.equal(nextChatStep(v), "duration");
  assert.deepEqual(chatPatch(v, " ontem "), { duration: "ontem" });
  v = { ...v, duration: "ontem" };
  assert.equal(nextChatStep(v), "context");
  v = { ...v, context: "alergia a dipirona" };
  assert.equal(nextChatStep(v), "done");
  v = { symptoms: "a", duration: "b" };
  v = { ...v, ...skipPatch(v) };
  assert.equal(nextChatStep(v), "done");
  assert.deepEqual(chatPatch({ ...v, context: "alergia" }, "e enjoo"), { context: "alergia\ne enjoo" });
  assert.equal(nextChatStep({ selectedImage: { uri: "x" } }), "duration");
  assert.equal(nextChatStep({ vital: { title: "Peso" } }), "duration");
  assert.equal(chatPatch({}, "  "), null);
  assert.equal(skipPatch({ symptoms: "a", duration: "b", context: "d" }), null);
});

import { attachmentsFromRecords, vitalPrompt } from "./chatVitals.js";
test("sinal vital anexado ao chat", () => {
  const now = Date.parse("2026-12-19T12:00:00Z");
  const records = [
    { systolic: 126, diastolic: 81, measuredAt: "2026-12-16T09:00:00Z" },
    { systolic: 132, diastolic: 85, measuredAt: "2026-12-11T09:00:00Z" },
    { weight: 71.6, measuredAt: "2026-12-17T07:00:00Z" }
  ];
  const list = attachmentsFromRecords(records, now);
  assert.deepEqual(list.map(item => item.typeId), ["bloodPressure", "weight"]);
  assert.equal(list[0].value, "126/81");
  assert.match(vitalPrompt(list[0]), /Pressão arterial, último valor 126\/81 mmHg/);
  assert.match(vitalPrompt(list[0]), /132\/85/);
  assert.equal(vitalPrompt(null), "");
});
