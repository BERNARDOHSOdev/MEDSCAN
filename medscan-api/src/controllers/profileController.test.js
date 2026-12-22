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

const { createRelative, updateRelative, deleteRelative } = require('./profileController');
const models = Object.values(require('./privacyController').CATEGORIES).map(item => item.model);
const reply = () => ({ statusCode: 200, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } });

test('relatives are validated on create and the client cannot send a raw list through PUT /profile', async () => {
  const original = { find: Profile.findOne, upsert: Profile.findOneAndUpdate, user: User.findById };
  let pushed; let saved;
  Profile.findOne = () => ({ lean: async () => ({ relatives: [] }) });
  Profile.findOneAndUpdate = async (_q, update) => { pushed = update.$push; saved = update; return {}; };
  User.findById = () => ({ select: async () => ({}) });
  try {
    const bad = reply(); await createRelative({ user: { _id: 'owner' }, body: { name: 'Maria' } }, bad, error => { throw error; });
    assert.equal(bad.statusCode, 400); assert.equal(pushed, undefined);
    const ok = reply(); await createRelative({ user: { _id: 'owner' }, body: { name: 'Maria', consent: true, relation: 'Avó' } }, ok, error => { throw error; });
    assert.equal(ok.statusCode, 201); assert.equal(pushed.relatives.name, 'Maria');
    await updateProfile({ user: { _id: 'owner' }, body: { relatives: [{ id: 'x', name: '<b>' }] } }, reply(), error => { throw error; });
    assert.equal(saved.relatives, undefined);
  } finally { Profile.findOne = original.find; Profile.findOneAndUpdate = original.upsert; User.findById = original.user; }
});

test('editing or removing an unknown relative is refused, and removal erases only that person', async () => {
  const Analysis = require('../models/Analysis');
  const ExamFile = require('../models/ExamFile');
  const findExams = ExamFile.find; let examQuery; ExamFile.find = query => { examQuery = query; return { lean: async () => [] }; };
  const original = { find: Profile.findOne, update: Profile.updateOne, deletes: models.map(model => model.deleteMany), analyses: Analysis.find };
  let uploadQuery; Analysis.find = query => { uploadQuery = query; return { select: () => ({ lean: async () => [] }) }; };
  const deleted = []; let pulled;
  Profile.findOne = () => ({ lean: async () => ({ relatives: [{ id: 'relative-1', name: 'Maria', consent: { at: 1 } }] }) });
  Profile.updateOne = async (_q, update) => { pulled = update.$pull; };
  models.forEach(model => { model.deleteMany = async filter => { deleted.push(filter); return { deletedCount: 1 }; }; });
  try {
    const unknown = reply(); await updateRelative({ user: { _id: 'owner' }, params: { id: 'other' }, body: { name: 'X' } }, unknown, error => { throw error; });
    assert.equal(unknown.statusCode, 404);
    const noConfirm = reply(); await deleteRelative({ user: { _id: 'owner' }, params: { id: 'relative-1' }, body: {} }, noConfirm, error => { throw error; });
    assert.equal(noConfirm.statusCode, 400); assert.equal(deleted.length, 0);
    const done = reply(); await deleteRelative({ user: { _id: 'owner' }, params: { id: 'relative-1' }, body: { confirm: true } }, done, error => { throw error; });
    assert.ok(deleted.length >= 7);
    assert.ok(deleted.every(filter => filter.userId === 'owner' && filter.monitoredPersonId === 'relative-1'));
    assert.deepEqual(pulled, { relatives: { id: 'relative-1' } });
    assert.equal(uploadQuery.monitoredPersonId, 'relative-1');
    assert.deepEqual(examQuery, { userId: 'owner', monitoredPersonId: 'relative-1' });
  } finally { ExamFile.find = findExams; Profile.findOne = original.find; Profile.updateOne = original.update; models.forEach((model, index) => { model.deleteMany = original.deletes[index]; }); Analysis.find = original.analyses; }
});

test('the Início panel layout is cleaned before it is saved', async () => {
  const { cleanHomePanel } = require('./profileController');
  assert.deepEqual(cleanHomePanel({ items: ['over', 'cycle', 'cycle', 'hack', 'v_glucose'], vitals: ['weight', 'x'] }), { items: ['over', 'cycle', 'v_glucose'], vitals: ['weight'] });
  assert.deepEqual(cleanHomePanel({ items: ['over'], vitals: ['weight'], look: 'focus' }), { items: ['over'], vitals: ['weight'], look: 'focus' });
  assert.deepEqual(cleanHomePanel({ items: ['over'], vitals: ['weight'], look: 'hack' }), { items: ['over'], vitals: ['weight'] });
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
