const { test } = require("node:test");
const assert = require("node:assert/strict");
const { cleanRelative, aiPersonProfile, ageFrom } = require("./relatives");

const now = new Date("2026-12-19T12:00:00Z");

test("only the name and the consent are required to add a relative", () => {
  const relative = cleanRelative({ name: " Maria ", consent: true }, null, now);
  assert.equal(relative.name, "Maria");
  assert.match(relative.id, /^relative-[0-9a-f]{12}$/);
  assert.equal(relative.reminders, true);
  assert.equal(relative.emergencyCard, null);
  assert.equal(relative.consent.version, "2026-12-19");
  assert.throws(() => cleanRelative({ name: "Maria" }, null, now), /concorda/);
  assert.throws(() => cleanRelative({ consent: true }, null, now), /nome/);
});

test("birth date sets the age and invalid fields are rejected", () => {
  const relative = cleanRelative({ name: "Maria", consent: true, birthDate: "1948-12-20", age: 10, sex: "female", heightCm: 158, bloodType: "O+", relation: "Avó", specialNeeds: ["Mobilidade reduzida"], conditions: ["Hipertensão", "Hipertensão"] }, null, now);
  assert.equal(relative.age, 77);
  assert.deepEqual(relative.conditions, ["Hipertensão"]);
  assert.equal(ageFrom("1948-12-19", now), 78);
  for (const bad of [{ birthDate: "2030-01-01" }, { birthDate: "1948-02-30" }, { bloodType: "Z" }, { relation: "Chefe" }, { specialNeeds: ["Voa"] }, { heightCm: 999 }, { sex: "x" }, { age: 130 }, { emergencyContact: { name: "Ana", phone: "12" } }, { name: { $gt: "" } }]) {
    assert.throws(() => cleanRelative({ name: "Maria", consent: true, ...bad }, null, now), undefined, JSON.stringify(bad));
  }
});

test("editing keeps id, consent and emergency link the client cannot forge", () => {
  const first = cleanRelative({ name: "Maria", consent: true, emergencyCardEnabled: true }, null, now);
  const edited = cleanRelative({ id: "forged", consent: false, name: "Maria A.", emergencyCard: { publicId: "x" }, pregnant: true }, first, now);
  assert.equal(edited.id, first.id);
  assert.deepEqual(edited.consent, first.consent);
  assert.equal(edited.emergencyCard.publicId, first.emergencyCard.publicId);
  assert.equal(edited.emergencyCard.enabled, true);
  assert.equal(edited.pregnant, false);
  const off = cleanRelative({ emergencyCardEnabled: false }, edited, now);
  assert.equal(off.emergencyCard.enabled, false);
  assert.equal(off.emergencyCard.publicId, first.emergencyCard.publicId);
});

test("the AI sees only what was typed, and nothing when turned off", () => {
  assert.deepEqual(aiPersonProfile({ id: "r", age: 78, sex: "female", conditions: ["Diabetes"], specialNeeds: [], aiProfile: true }), { idade: 78, sexoBiologico: "feminino", condicoesInformadas: ["Diabetes"] });
  assert.equal(aiPersonProfile({ id: "r", age: 78, aiProfile: false }), null);
  assert.equal(aiPersonProfile({ id: "self", age: null, sex: "" }), null);
});
