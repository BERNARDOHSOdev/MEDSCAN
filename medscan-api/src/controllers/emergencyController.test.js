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
