const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const ShareLink = require("../models/ShareLink");
const User = require("../models/User");
const Profile = require("../models/Profile");
const snapshot = require("../services/healthSnapshot");
const controller = require("./shareController");

const saved = { count: ShareLink.countDocuments, create: ShareLink.create, findOne: ShareLink.findOne, updateOne: ShareLink.updateOne, user: User.findById, profile: Profile.findOne, build: snapshot.buildSnapshot };
afterEach(() => { Object.assign(ShareLink, { countDocuments: saved.count, create: saved.create, findOne: saved.findOne, updateOne: saved.updateOne }); User.findById = saved.user; Profile.findOne = saved.profile; snapshot.buildSnapshot = saved.build; });
const response = () => ({ statusCode: 200, headers: {}, set(k, v) { this.headers[k] = v; return this; }, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });
const fail = error => { throw error; };

test("a new link stores only the token hash and expires at the chosen time", async () => {
  ShareLink.countDocuments = async () => 0;
  let stored;
  ShareLink.create = async doc => { stored = doc; return { ...doc, _id: "l1", createdAt: new Date(), accesses: [] }; };
  const res = response();
  const before = Date.now();
  await controller.create({ user: { _id: "owner", name: "Ana" }, body: { hours: 24 } }, res, fail);
  assert.equal(res.statusCode, 201);
  assert.ok(res.body.token.length >= 30);
  assert.equal(stored.tokenHash, controller.hash(res.body.token));
  assert.equal(stored.token, undefined);
  assert.ok(Math.abs(stored.expiresAt.getTime() - before - 24 * 3600000) < 5000);
  assert.ok(!stored.sections.includes("cycle"), "cycle data is opt-in");
});

test("link duration and sections are validated", async () => {
  ShareLink.countDocuments = async () => 0;
  ShareLink.create = () => { throw new Error("unexpected"); };
  for (const body of [{ hours: 999 }, { hours: 1, sections: ["passwords"] }, { hours: 1, sections: [] }]) {
    const res = response();
    await controller.create({ user: { _id: "owner", name: "Ana" }, body }, res, fail);
    assert.equal(res.statusCode, 400);
  }
});

test("opening a link requires a name and logs the access before returning data", async () => {
  const link = { _id: "l1", userId: "owner", monitoredPersonId: "self", sections: ["vitals"], expiresAt: new Date(Date.now() + 3600000), revokedAt: null };
  ShareLink.findOne = async query => { assert.ok(query.tokenHash); return link; };
  User.findById = () => ({ select: () => ({ lean: async () => ({ _id: "owner", name: "Ana Souza", age: 30 }) }) });
  const events = [];
  ShareLink.updateOne = async (_q, update) => { events.push("logged"); assert.equal(update.$push.accesses.$each[0].viewerName, "Dra. Paula Lima"); };
  snapshot.buildSnapshot = async () => { events.push("snapshot"); return { person: { name: "Ana Souza" } }; };
  const missing = response();
  await controller.publicOpen({ params: { token: "a".repeat(32) }, body: { viewerName: " " }, headers: {} }, missing, fail);
  assert.equal(missing.statusCode, 400);
  const res = response();
  await controller.publicOpen({ params: { token: "a".repeat(32) }, body: { viewerName: "Dra.  Paula Lima", viewerRegistry: "CRM 1234" }, headers: { "user-agent": "Test" } }, res, fail);
  assert.deepEqual(events, ["logged", "snapshot"]);
  assert.equal(res.headers["Cache-Control"], "no-store");
});

test("expired or revoked links return 404", async () => {
  for (const link of [{ expiresAt: new Date(Date.now() - 1000), revokedAt: null }, { expiresAt: new Date(Date.now() + 1000), revokedAt: new Date() }, null]) {
    ShareLink.findOne = async () => link;
    const res = response();
    await controller.publicPreview({ params: { token: "b".repeat(32) } }, res, fail);
    assert.equal(res.statusCode, 404);
  }
});

test("a link without a chosen duration lasts one day", async () => {
  ShareLink.countDocuments = async () => 0;
  let stored;
  ShareLink.create = async doc => { stored = doc; return { ...doc, _id: "l2", createdAt: new Date(), accesses: [] }; };
  const res = response();
  const before = Date.now();
  await controller.create({ user: { _id: "owner", name: "Ana" }, body: {} }, res, fail);
  assert.equal(res.statusCode, 201);
  assert.equal(controller.DEFAULT_HOURS, 24);
  assert.ok(Math.abs(stored.expiresAt.getTime() - before - 24 * 3600000) < 5000);
});
