import test from "node:test";
import assert from "node:assert/strict";
import { nextChatStep, chatPatch, skipPatch, chatState, cardPatch, chatEmergency, pendingAddition } from "./analysisChat.js";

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

const answer = (extra = {}) => ({ _id: "a1", result: { report: { questionsForClinician: ["Um lado ou dois?", "Sente enjoo?"], questionOptions: ["Dois lados | Um lado só", "Sim | Não"], ...extra } } });
test("a última resposta do relato já pede a orientação", () => {
  assert.equal(chatPatch({ symptoms: "tosse" }, "ontem").autoSend, undefined);
  assert.equal(chatPatch({ symptoms: "tosse", duration: "ontem" }, "nada").autoSend, true);
  assert.equal(skipPatch({ symptoms: "tosse", duration: "ontem" }).autoSend, true);
});
test("perguntas da IA uma por vez, com o número certo", () => {
  let v = { symptoms: "dor", duration: "hoje", skipped: ["context"] };
  v = { ...v, ...cardPatch(v, answer()) };
  assert.equal(chatState(v).phase, "ask");
  assert.deepEqual(chatState(v).questions[0].options, ["Dois lados", "Um lado só"]);
  v = { ...v, ...skipPatch(v) };
  assert.equal(chatState(v).index, 1);
  assert.equal(v.autoSend, false);
  v = { ...v, ...chatPatch(v, "Não") };
  assert.equal(v.autoSend, true);
  assert.equal(pendingAddition(v), "2 — Não");
  v = { ...v, ...cardPatch(v, { ...answer(), _id: "a2" }) };
  assert.equal(chatState(v).phase, "idle");
  assert.equal(pendingAddition(v), "");
  v = { ...v, ...chatPatch(v, "piorou hoje") };
  assert.equal(pendingAddition(v), "piorou hoje");
});
test("pular todas as perguntas não gasta uma análise", () => {
  let v = cardPatch({}, answer());
  v = { ...v, ...skipPatch(v) }; v = { ...v, ...skipPatch(v) };
  assert.equal(v.autoSend, false);
  assert.equal(chatState(v).phase, "idle");
});
test("sem opções confiáveis a pergunta fica só com texto", () => {
  assert.deepEqual(chatState(cardPatch({}, answer({ questionOptions: ["Sim | Não"] }))).questions[1].options, []);
  assert.equal(chatState(cardPatch({}, answer({ questionsForClinician: undefined }))).phase, "idle");
});
test("aviso do 192 na primeira mensagem, até a pessoa dispensar", () => {
  assert.deepEqual(chatEmergency({ symptoms: "dor muito forte no peito" }).ruleIds, ["chest_pain"]);
  assert.equal(chatEmergency({ symptoms: "dor no peito", dismissed: ["chest_pain"] }), null);
  assert.deepEqual(chatEmergency({ symptoms: "dor no peito", context: "falta de ar", dismissed: ["chest_pain"] }).ruleIds, ["breathing"]);
  const turns = [{ card: answer() }, { q: "Você sente falta de ar?", a: "Não" }];
  assert.equal(chatEmergency({ turns }), null);
  turns[1].a = "Sim";
  assert.deepEqual(chatEmergency({ turns }).ruleIds, ["breathing"]);
});
