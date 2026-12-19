import test from "node:test";
import assert from "node:assert/strict";
import { maskDate, parseBirthDate, validateStep, accountPayload, followUpRequests, emptyForm } from "./registerForm.js";

test("data de nascimento", () => {
  assert.equal(maskDate("14031992"), "14/03/1992");
  assert.equal(maskDate("1403"), "14/03");
  const now = new Date("2026-12-19T12:00:00Z");
  assert.equal(parseBirthDate("14/03/1992", now), "1992-03-14");
  assert.equal(parseBirthDate("31/02/1992", now), null);
  assert.equal(parseBirthDate("01/01/2999", now), null);
  assert.equal(parseBirthDate("14/03/92", now), null);
});

test("validação por passo e payload", () => {
  const form = { ...emptyForm(), name: "Ana Souza", email: "ana@exemplo.com", password: "Senha-teste-123", confirmPassword: "Senha-teste-123" };
  assert.equal(validateStep(0, form), "");
  assert.match(validateStep(0, { ...form, confirmPassword: "x" }), /confirmação/);
  assert.match(validateStep(1, form), /nascimento/);
  const full = { ...form, birthDate: "14/03/1992", weight: "71,6", height: "1,68", sex: "female", pregnant: true };
  assert.equal(validateStep(1, full), "");
  assert.match(validateStep(1, { ...full, height: "168" }), /metros/);
  assert.match(validateStep(2, { ...full, contactName: "Lucas" }), /telefone/);
  const payload = accountPayload(full);
  assert.equal(payload.birthDate, "1992-03-14");
  assert.equal(payload.heightCm, 168);
  assert.equal(payload.pregnant, true);
  assert.equal(accountPayload({ ...full, sex: "male" }).pregnant, false);
});

test("pedidos depois do cadastro", () => {
  assert.deepEqual(followUpRequests({ ...emptyForm(), aiConsent: false }), []);
  const form = { ...emptyForm(), name: "Ana", weight: "71,6", allergies: "Dipirona, penicilina", conditions: ["Asma"], bloodType: "O+", contactName: "Lucas", contactPhone: "(31) 98888-0000", aiConsent: true };
  const urls = followUpRequests(form).map(r => `${r.method} ${r.url}`);
  assert.deepEqual(urls, ["post /monitoring", "post /care", "post /care", "put /emergency-card", "post /ai/consent"]);
  const card = followUpRequests(form).find(r => r.url === "/emergency-card").data;
  assert.equal(card.enabled, false);
  assert.equal(card.conditions, "Asma");
  assert.equal(card.contacts.length, 1);
});
