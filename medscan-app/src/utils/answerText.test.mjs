import test from "node:test";
import assert from "node:assert/strict";
import { joinSigns, reportedLines, riskText, splitLead, textLines } from "./answerText.js";

test("separa o nome da explicação sem estragar frases antigas", () => {
  assert.deepEqual(splitLead("Olhos secos: piscamos menos na tela."), { lead: "Olhos secos", text: "piscamos menos na tela." });
  assert.deepEqual(splitLead("Beba água ao longo do dia"), { lead: "", text: "Beba água ao longo do dia" });
  assert.equal(splitLead("Tome às 10:30 com água").lead, "");
  assert.equal(splitLead({ label: "Dor", text: "forte" }).lead, "Dor");
  assert.deepEqual(textLines("Exame de vista: já\n\nConsulta: depois"), ["Exame de vista: já", "Consulta: depois"]);
});
test("sinais de alerta viram uma frase", () => {
  assert.equal(joinSigns(["Dor súbita.", "Febre alta", "AVC na família"]), "Dor súbita; febre alta; AVC na família.");
  assert.equal(joinSigns([]), "");
  assert.equal(riskText("Moderado"), "Prioridade moderada");
  assert.equal(riskText(undefined), "Prioridade a esclarecer");
});
test("o relato mostra a pergunta junto da resposta curta", () => {
  assert.deepEqual(reportedLines({
    symptoms: "Dor de cabeça\nDuração: hoje\n\nInformações adicionais fornecidas agora:\n1 — Sim\npiora à noite",
    followUpContext: [{ questions: ["Sente enjoo?"], answer: "1 — Sim\npiora à noite" }]
  }), ["Dor de cabeça", "Duração: hoje", "Sente enjoo? Sim", "piora à noite"]);
  assert.deepEqual(reportedLines({}), []);
});
