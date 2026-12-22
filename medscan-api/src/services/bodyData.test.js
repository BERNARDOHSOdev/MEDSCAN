const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cleanBody } = require('./bodyData');
const { cleanRelative } = require('./relatives');
const User = require('../models/User');
const Profile = require('../models/Profile');
const { updateBody } = require('../controllers/profileController');
const now = new Date('2026-12-22T12:00:00Z');
const reply = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } });

test('only the fields sent change, and every height is logged with its date', () => {
  assert.deepEqual(cleanBody({}, { sex: 'female', pregnant: true }, now), {});
  const first = cleanBody({ heightCm: 140 }, { sex: 'female' }, now);
  assert.deepEqual(first, { heightCm: 140, heightLog: [{ cm: 140, at: now }] });
  const later = new Date('2027-06-22T12:00:00Z');
  assert.equal(cleanBody({ heightCm: 140 }, { ...first, sex: 'female' }, later).heightLog.length, 2);
  assert.equal(cleanBody({ heightCm: 141 }, { ...first, sex: 'female' }, now).heightLog.length, 1);
});
test('weeks become a start date and end with the pregnancy', () => {
  const body = { pregnant: true, pregnancy: { weeks: 24, weightBefore: 61.5, today: '2026-12-22' } };
  assert.deepEqual(cleanBody(body, { sex: 'female' }, now), { pregnant: true, pregnancy: { startedOn: '2026-07-07', weightBefore: 61.5, multiple: false } });
  assert.deepEqual(cleanBody(body, { sex: 'male' }, now), { pregnant: false, pregnancy: null });
  assert.deepEqual(cleanBody({ pregnant: false }, { sex: 'female', pregnant: true }, now), { pregnant: false, pregnancy: null });
});
test('invalid values are refused', () => {
  const current = { sex: 'female', pregnant: true };
  for (const bad of [[], { heightCm: '165' }, { heightCm: 999 }, { sex: { $gt: '' } }, { birthDate: '' }, { birthDate: '2030-01-01' }, { pregnancy: { weeks: 50, weightBefore: 60 } }, { pregnancy: { weeks: 20, weightBefore: '60' } }, { pregnancy: { weeks: 20, weightBefore: 60, today: '2020-01-01' } }]) assert.throws(() => cleanBody(bad, current, now), { status: 400 }, JSON.stringify(bad));
});
test('the full relative form keeps the pregnancy and does not log the same height twice', () => {
  const first = cleanRelative({ name: 'Bia', consent: true, sex: 'female', heightCm: 140, pregnant: true, pregnancy: { hack: 1 } }, null, now);
  assert.equal(first.heightLog.length, 1); assert.equal(first.pregnancy, null);
  const stored = { ...first, pregnancy: { startedOn: '2026-07-07', weightBefore: 60, multiple: false } };
  const edited = cleanRelative({ name: 'Bia', heightCm: 140, pregnant: true }, stored, new Date('2027-01-22T12:00:00Z'));
  assert.equal(edited.heightLog.length, 1); assert.deepEqual(edited.pregnancy, stored.pregnancy);
  assert.equal(cleanRelative({ name: 'Bia', pregnant: false }, stored, now).pregnancy, null);
});
test('PUT /profile/body updates the owner or one known relative', async () => {
  const original = { update: User.findByIdAndUpdate, find: Profile.findOne, relative: Profile.updateOne };
  let saved, stored;
  User.findByIdAndUpdate = async (_id, update) => { saved = update.$set; return { name: 'Ana', ...update.$set }; };
  Profile.findOne = () => ({ lean: async () => ({ relatives: [{ id: 'r1', name: 'José', sex: 'male', doctor: 'Dra. Lia' }] }) });
  Profile.updateOne = async (_q, update) => { stored = update.$set['relatives.$']; };
  const fail = error => { throw error; }, user = { _id: 'owner', sex: 'female' };
  try {
    const own = reply(); await updateBody({ user, body: { birthDate: '1984-05-10', heightCm: 165, name: 'x' } }, own, fail);
    assert.equal(own.body.heightCm, 165); assert.equal(saved.name, undefined); assert.ok(saved.age >= 42);
    const ok = reply(); await updateBody({ user, body: { personId: 'r1', heightCm: 168 } }, ok, fail);
    assert.equal(stored.heightCm, 168); assert.equal(stored.doctor, 'Dra. Lia');
    const unknown = reply(); await updateBody({ user, body: { personId: 'zz', heightCm: 168 } }, unknown, fail);
    assert.equal(unknown.statusCode, 404);
    const bad = reply(); await updateBody({ user, body: { heightCm: 5 } }, bad, fail);
    assert.equal(bad.statusCode, 400);
  } finally { User.findByIdAndUpdate = original.update; Profile.findOne = original.find; Profile.updateOne = original.relative; }
});
