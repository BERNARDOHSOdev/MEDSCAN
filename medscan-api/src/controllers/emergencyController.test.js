const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const Profile = require("../models/Profile");
const controller = require("./emergencyController");

const saved = { findOneAndUpdate: Profile.findOneAndUpdate };
afterEach(() => { Profile.findOneAndUpdate = saved.findOneAndUpdate; });
const response = () => ({ statusCode: 200, set() { return this; }, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });

test("the card keeps its public id and validates contacts and blood type", () => {
  const card = controller.clean({ enabled: true, fullName: "Ana", bloodType: "O+", contacts: [{ name: "João", phone: "(31) 99999-0000" }] }, { publicId: "abcdefghijklmnop", accessCount: 2 });
  assert.equal(card.publicId, "abcdefghijklmnop");
  assert.equal(card.accessCount, 2);
  assert.throws(() => controller.clean({ bloodType: "Z" }), /sanguíneo/);
  assert.throws(() => controller.clean({ contacts: [{ name: "João", phone: "12" }] }), /telefone/);
  assert.throws(() => controller.clean({ enabled: true }), /nome/);
  assert.equal(controller.clean({ vaccines: "  Tétano: 2022 " }).vaccines, "Tétano: 2022");
  assert.throws(() => controller.clean({ vaccines: "x".repeat(301) }), /300/);
});

test("the public card only shows enabled cards and only the card fields", async () => {
  Profile.findOneAndUpdate = query => ({ lean: async () => {
    assert.equal(query["emergencyCard.enabled"], true);
    return { relatives: [{ name: "secret" }], aiConsent: {}, emergencyCard: { enabled: true, publicId: "abcdefghijklmnop", fullName: "Ana", bloodType: "O+", vaccines: "Tétano: 2022", contacts: [], accessCount: 3 } };
  } });
  const res = response();
  await controller.publicCard({ params: { publicId: "abcdefghijklmnop" } }, res, error => { throw error; });
  assert.equal(res.body.fullName, "Ana");
  assert.equal(res.body.vaccines, "Tétano: 2022");
  assert.equal(res.body.relatives, undefined);
  assert.equal(res.body.publicId, undefined);
  assert.equal(res.body.accessCount, undefined);
  const bad = response();
  await controller.publicCard({ params: { publicId: "../etc" } }, bad, error => { throw error; });
  assert.equal(bad.statusCode, 404);
});

test("a relative's enabled card is built from their page and active prontuário items only", async () => {
  const CareRecord = require("../models/CareRecord");
  const originalFind = CareRecord.find;
  let careQuery;
  Profile.findOneAndUpdate = query => ({ lean: async () => {
    if (query["emergencyCard.publicId"]) return null;
    assert.deepEqual(query.relatives.$elemMatch, { "emergencyCard.publicId": "relativecard1234", "emergencyCard.enabled": true });
    return { userId: "owner", relatives: [
      { id: "relative-a", name: "Outra", emergencyCard: { publicId: "zzzzzzzzzzzzzzzz", enabled: true } },
      { id: "relative-b", name: "Maria", bloodType: "O+", conditions: ["Diabetes"], specialNeeds: ["Mobilidade reduzida"], doctor: "Dra. X", consent: {}, emergencyContact: { name: "Bernardo", relation: "Neto", phone: "31999990000" }, emergencyCard: { publicId: "relativecard1234", enabled: true, accessCount: 4 } }
    ] };
  } });
  CareRecord.find = query => { careQuery = query; return { limit: () => ({ lean: async () => [{ kind: "allergy", name: "Dipirona" }, { kind: "medication", name: "Losartana", dose: "50 mg" }] }) }; };
  try {
    const res = response();
    await controller.publicCard({ params: { publicId: "relativecard1234" } }, res, error => { throw error; });
    assert.equal(res.body.fullName, "Maria");
    assert.equal(res.body.allergies, "Dipirona");
    assert.equal(res.body.medications, "Losartana 50 mg");
    assert.equal(res.body.notes, "Mobilidade reduzida");
    assert.equal(res.body.doctor, undefined);
    assert.equal(res.body.consent, undefined);
    assert.equal(careQuery.monitoredPersonId, "relative-b");
    assert.equal(careQuery.status, "active");
  } finally { CareRecord.find = originalFind; }
});
