import test from "node:test";
import assert from "node:assert/strict";
import { ageFromBirthDate, emptyRelativeForm, parseTimes, relativeFollowUps, relativePayload, validateRelativeStep } from "./relativeForm.js";

const now = new Date("2026-12-19T12:00:00Z");

test("só o nome e o consentimento são obrigatórios", () => {
  const form = { ...emptyRelativeForm(), name: "Maria" };
  assert.equal(validateRelativeStep(0, form, { now }), "");
  assert.match(validateRelativeStep(0, { ...form, name: " " }), /nome/);
  assert.match(validateRelativeStep(0, { ...form, birthDate: "31/02/1948" }, { now }), /nascimento/);
  assert.equal(validateRelativeStep(0, { ...form, useAge: true, age: "78" }), "");
  assert.match(validateRelativeStep(0, { ...form, useAge: true, age: "200" }), /idade/);
  assert.equal(validateRelativeStep(1, form), "");
  assert.equal(validateRelativeStep(2, form), "");
  assert.match(validateRelativeStep(3, form), /concorda/);
  assert.equal(validateRelativeStep(3, form, { editing: true }), "");
});

test("remédios pedem dose e horários", () => {
  assert.deepEqual(parseTimes("8h, 20:00"), ["08:00", "20:00"]);
  assert.equal(parseTimes("25:00"), null);
  assert.equal(parseTimes(""), null);
  const form = { ...emptyRelativeForm(), name: "Maria", medications: [{ name: "Losartana", dose: "", times: "08:00" }] };
  assert.match(validateRelativeStep(2, form), /dose/);
  assert.match(validateRelativeStep(2, { ...form, medications: [{ name: "Losartana", dose: "50 mg", times: "manhã" }] }), /horários/);
  assert.equal(validateRelativeStep(2, { ...form, medications: [{ name: "", dose: "", times: "" }] }), "");
});

test("payload e registros que vão para o prontuário da pessoa", () => {
  const form = { ...emptyRelativeForm(), name: " Maria ", relation: "Avó", birthDate: "12/03/1948", sex: "female", height: "1,58", weight: "62", bloodType: "O+",
    conditions: ["Diabetes"], otherConditions: "Glaucoma", allergies: "Dipirona, penicilina", medications: [{ name: "Losartana", dose: "50 mg", times: "8h, 20h" }],
    contactName: "Bernardo", contactPhone: "(31) 98888-0000", consent: true };
  const body = relativePayload(form);
  assert.equal(body.name, "Maria"); assert.equal(body.birthDate, "1948-03-12"); assert.equal(body.heightCm, 158);
  assert.deepEqual(body.conditions, ["Diabetes", "Glaucoma"]); assert.equal(body.consent, true);
  assert.equal(relativePayload(form, { editing: true }).consent, undefined);
  const requests = relativeFollowUps(form, "relative-1");
  assert.equal(requests.length, 4);
  assert.ok(requests.every(request => request.data.monitoredPersonId === "relative-1"));
  assert.deepEqual(requests.at(-1).data.times, ["08:00", "20:00"]);
  assert.equal(ageFromBirthDate("1948-03-12", now), 78);
});

test("editar começa com os dados salvos", () => {
  const form = emptyRelativeForm({ name: "Maria", birthDate: "1948-03-12", heightCm: 158, conditions: ["Diabetes", "Glaucoma"], reminders: true, emergencyCard: { enabled: true } });
  assert.equal(form.birthDate, "12/03/1948"); assert.equal(form.height, "1,58");
  assert.deepEqual(form.conditions, ["Diabetes"]); assert.equal(form.otherConditions, "Glaucoma");
  assert.equal(form.emergencyCard, true);
});
