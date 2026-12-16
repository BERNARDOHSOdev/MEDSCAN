const { test, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const LabResult = require("../models/LabResult");
const Profile = require("../models/Profile");
const controller = require("./healthLogController");

const saved = { find: LabResult.find, findOne: LabResult.findOne, create: LabResult.create, update: LabResult.findOneAndUpdate, remove: LabResult.deleteOne, profile: Profile.findOne };
afterEach(() => Object.assign(LabResult, { find: saved.find, findOne: saved.findOne, create: saved.create, findOneAndUpdate: saved.update, deleteOne: saved.remove }) && (Profile.findOne = saved.profile));
const response = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; }, end() { return this; } });
const fail = error => { throw error; };
const id = "507f1f77bcf86cd799439011";

test("diaries list only the authenticated account's records for an owned person", async () => {
  let query;
  Profile.findOne = async () => ({ relatives: [{ id: "relative" }] });
  LabResult.find = q => { query = q; return { sort: () => ({ limit: () => ({ lean: async () => [] }) }) }; };
  const res = response();
  await controller.list({ params: { kind: "labs" }, query: { personId: "relative" }, user: { _id: "owner" } }, res, fail);
  assert.deepEqual(query, { userId: "owner", monitoredPersonId: "relative" });
  assert.deepEqual(res.body.summary.groups, []);
  const other = response();
  await controller.list({ params: { kind: "labs" }, query: { personId: "stranger" }, user: { _id: "owner" } }, other, fail);
  assert.equal(other.statusCode, 404);
});

test("unknown diary returns 404", async () => {
  const res = response();
  await controller.list({ params: { kind: "passwords" }, query: {}, user: { _id: "owner" } }, res, fail);
  assert.equal(res.statusCode, 404);
});

test("an update cannot move a record to another account or person", async () => {
  LabResult.findOne = async query => { assert.equal(query.userId, "owner"); return { _id: id, monitoredPersonId: "self", toObject: () => ({ name: "TSH", value: 2, unit: "mUI/L", date: "2026-01-01" }) }; };
  let update;
  LabResult.findOneAndUpdate = async (query, value) => { assert.equal(query.userId, "owner"); update = value.$set; return update; };
  const res = response();
  await controller.save({ params: { kind: "labs", id }, user: { _id: "owner" }, body: { userId: "intruder", monitoredPersonId: "other", value: "2,5" } }, res, fail);
  assert.equal(res.statusCode, 200);
  assert.equal(update.value, 2.5);
  assert.equal(update.userId, undefined);
  assert.equal(update.monitoredPersonId, undefined);
});

test("delete is scoped to the account", async () => {
  LabResult.deleteOne = async query => { assert.equal(query.userId, "owner"); return { deletedCount: 0 }; };
  const res = response();
  await controller.remove({ params: { kind: "labs", id }, user: { _id: "owner" } }, res, fail);
  assert.equal(res.statusCode, 404);
});

test("the client's calendar day is used only when it is close to the server clock", () => {
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(controller.clientToday(today), today);
  assert.equal(controller.clientToday("2001-01-01"), today);
  assert.equal(controller.clientToday("x"), today);
});
