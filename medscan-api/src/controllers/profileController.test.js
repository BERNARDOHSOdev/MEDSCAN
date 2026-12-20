const { test } = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/User');
const Profile = require('../models/Profile');
const { updateProfile } = require('./profileController');

test('an explicitly cleared age is saved as null rather than silently ignored', async () => {
  const original = { update: User.findByIdAndUpdate, get: User.findById, profile: Profile.findOneAndUpdate };
  let update;
  User.findByIdAndUpdate = async (_id, data) => { update = data; };
  User.findById = () => ({ select: async () => ({ age: null }) });
  Profile.findOneAndUpdate = async () => ({});
  try {
    let body;
    await updateProfile({ user: { _id: 'owner' }, body: { name: 'Pessoa', age: null } }, { json(value) { body = value; return this; } }, error => { throw error; });
    assert.equal(update.age, null); assert.equal(body.user.age, null);
  } finally { User.findByIdAndUpdate = original.update; User.findById = original.get; Profile.findOneAndUpdate = original.profile; }
});

test('the Início panel layout is cleaned before it is saved', async () => {
  const { cleanHomePanel } = require('./profileController');
  assert.deepEqual(cleanHomePanel({ items: ['over', 'cycle', 'cycle', 'hack', 'v_glucose'], vitals: ['weight', 'x'] }), { items: ['over', 'cycle', 'v_glucose'], vitals: ['weight'] });
  assert.equal(cleanHomePanel({ items: ['over'], vitals: [] }), null);
  assert.equal(cleanHomePanel('x'), null);
  const original = { update: User.findByIdAndUpdate, get: User.findById, profile: Profile.findOneAndUpdate };
  let saved; let status;
  User.findById = () => ({ select: async () => ({}) });
  Profile.findOneAndUpdate = async (_filter, data) => { saved = data; return {}; };
  try {
    const res = { status(code) { status = code; return this; }, json() { return this; } };
    await updateProfile({ user: { _id: 'owner' }, body: { homePanel: { items: ['appointment'], vitals: ['heartRate'] } } }, res, error => { throw error; });
    assert.deepEqual(saved.homePanel, { items: ['appointment'], vitals: ['heartRate'] });
    saved = null;
    await updateProfile({ user: { _id: 'owner' }, body: { homePanel: { items: 5 } } }, res, error => { throw error; });
    assert.equal(status, 400); assert.equal(saved, null);
  } finally { User.findByIdAndUpdate = original.update; User.findById = original.get; Profile.findOneAndUpdate = original.profile; }
});
