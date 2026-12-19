import test from "node:test";
import assert from "node:assert/strict";
import { nextChatStep, chatPatch, skipPatch } from "./analysisChat.js";

test("fluxo do chat de análise", () => {
  assert.equal(nextChatStep({}), "describe");
  let v = { symptoms: "dor de cabeça" };
  assert.equal(nextChatStep(v), "duration");
  assert.deepEqual(chatPatch(v, " ontem "), { duration: "ontem" });
  v = { ...v, duration: "ontem" };
  assert.equal(nextChatStep(v), "intensity");
  v = { ...v, ...skipPatch(v) };
  assert.equal(nextChatStep(v), "context");
  v = { ...v, context: "alergia a dipirona" };
  assert.equal(nextChatStep(v), "done");
  assert.deepEqual(chatPatch(v, "e enjoo"), { context: "alergia a dipirona\ne enjoo" });
  assert.equal(nextChatStep({ selectedImage: { uri: "x" } }), "duration");
  assert.equal(chatPatch({}, "  "), null);
  assert.equal(skipPatch({ symptoms: "a", duration: "b", intensity: "c", context: "d" }), null);
});
