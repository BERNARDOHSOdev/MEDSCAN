const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const controller = require("./privacyController");

const saved = { findById: User.findById };
afterEach(() => { User.findById = saved.findById; });
const response = () => ({ statusCode: 200, set() { return this; }, clearCookie() { return this; }, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; }, end() { return this; } });

test("account deletion requires the typed confirmation and the right password", async () => {
  const hash = await bcrypt.hash("certa", 4);
  User.findById = async () => ({ _id: "owner", password: hash });
  for (const body of [{ password: "certa" }, { confirmation: "EXCLUIR" }, { confirmation: "EXCLUIR", password: "errada" }]) {
    const res = response();
    await controller.deleteAccount({ user: { _id: "owner" }, body }, res, error => { throw error; });
    assert.ok([400, 403].includes(res.statusCode));
  }
});

test("only diary-like categories can be deleted one by one", async () => {
  const res = response();
  await controller.deleteCategory({ user: { _id: "owner" }, params: { category: "care" }, body: { confirm: true } }, res, error => { throw error; });
  assert.equal(res.statusCode, 404);
  assert.ok(controller.DELETABLE.every(id => controller.CATEGORIES[id]));
});
