// End-to-end checks against a real MongoDB, through the real Express app and a
// real HTTP port. Skipped unless MONGO_TEST_URI points to a throwaway database,
// e.g. `docker run -d -p 27017:27017 mongo:7` and
// MONGO_TEST_URI=mongodb://127.0.0.1:27017/medscan_e2e npm test
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const uri = process.env.MONGO_TEST_URI;
const skip = !uri && 'defina MONGO_TEST_URI para rodar contra um MongoDB de teste';
let server, base, sentMail = [];

before(async () => {
  if (skip) return;
  assert.ok(!/mongodb\.net/.test(uri), 'use a throwaway database, never Atlas');
  process.env.JWT_SECRET = process.env.JWT_SECRET || 'e2e-test-secret';
  Object.assign(process.env, { RESEND_API_KEY: 'test-key', MAIL_FROM: 'MEDSCAN <teste@example.test>', APP_PUBLIC_URL: 'https://app.example.test' });
  // Capture e-mails instead of calling the provider.
  const mailer = require('../services/mailer');
  mailer.sendMail = async message => { sentMail.push(message); };
  await mongoose.connect(uri);
  await mongoose.connection.db.dropDatabase();
  const { app } = require('../../server');
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (skip) return;
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
  await new Promise(resolve => server.close(resolve));
});

async function call(method, path, { token, body, agent } = {}) {
  const response = await fetch(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...(agent ? { 'user-agent': agent } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}
async function signUp(email) {
  const res = await call('POST', '/api/auth/register', { body: { name: 'Ana Souza', email, birthDate: '1990-05-10', password: 'Senha12345' } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.token;
}

test('doctor link: create (1 day by default), open without login, see who opened, revoke', { skip }, async () => {
  const token = await signUp('ana.link@example.test');
  await call('POST', '/api/health/labs', { token, body: { name: 'Colesterol LDL', value: 162, unit: 'mg/dL', referenceMax: 130, date: '2026-06-10', today: '2026-12-19' } });
  const created = await call('POST', '/api/shares', { token, body: { label: 'Dra. Paula' } });
  assert.equal(created.status, 201);
  const hours = (new Date(created.body.expiresAt) - Date.now()) / 3600000;
  assert.ok(hours > 23.9 && hours <= 24, `link lasts one day (got ${hours.toFixed(2)} h)`);

  const preview = await call('GET', `/api/public/share/${created.body.token}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.body.firstName, 'Ana');
  assert.equal(preview.body.labs, undefined, 'no health data before the doctor identifies themselves');

  const nameless = await call('POST', `/api/public/share/${created.body.token}/open`, { body: { viewerName: '' } });
  assert.equal(nameless.status, 400);
  const opened = await call('POST', `/api/public/share/${created.body.token}/open`, { body: { viewerName: 'Dra. Paula Lima', viewerRegistry: 'CRM-MG 12345' }, agent: 'Mozilla/5.0 (iPhone) Safari/605.1' });
  assert.equal(opened.status, 200);
  assert.ok(JSON.stringify(opened.body).includes('Colesterol LDL'), 'the doctor sees the shared exams');

  const listed = await call('GET', '/api/shares', { token });
  assert.equal(listed.body[0].accesses[0].viewerName, 'Dra. Paula Lima');
  assert.equal(listed.body[0].accesses[0].viewerRegistry, 'CRM-MG 12345');

  const revoked = await call('POST', `/api/shares/${created.body._id}/revoke`, { token });
  assert.equal(revoked.status, 200); assert.equal(revoked.body.active, false);
  assert.equal((await call('GET', `/api/public/share/${created.body.token}`)).status, 404);
  assert.equal((await call('POST', `/api/public/share/${created.body.token}/open`, { body: { viewerName: 'Dra. Paula Lima' } })).status, 404);
});

test('forgot password: one-time link, old sessions end, old password stops working', { skip }, async () => {
  const oldSession = await signUp('ana.senha@example.test');
  const unknown = await call('POST', '/api/auth/forgot-password', { body: { email: 'ninguem@example.test' } });
  const known = await call('POST', '/api/auth/forgot-password', { body: { email: 'ana.senha@example.test' } });
  assert.equal(unknown.status, 202); assert.deepEqual(unknown.body, known.body);
  assert.equal(sentMail.length, 1);
  const resetToken = sentMail[0].text.match(/redefinir-senha\/([A-Za-z0-9_-]+)/)[1];
  const stored = await mongoose.connection.db.collection('passwordresets').findOne({});
  assert.ok(stored.tokenHash && !JSON.stringify(stored).includes(resetToken));

  const done = await call('POST', '/api/auth/reset-password', { body: { token: resetToken, password: 'NovaSenha123' } });
  assert.equal(done.status, 200);
  assert.equal((await call('POST', '/api/auth/reset-password', { body: { token: resetToken, password: 'OutraSenha123' } })).body.code, 'RESET_INVALID');
  assert.equal((await call('GET', '/api/auth/me', { token: oldSession })).status, 401, 'old sessions end');
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'ana.senha@example.test', password: 'Senha12345' } })).status, 401);
  assert.equal((await call('POST', '/api/auth/login', { body: { email: 'ana.senha@example.test', password: 'NovaSenha123' } })).status, 200);
});

test('expired reset links do not work', { skip }, async () => {
  await signUp('ana.expira@example.test');
  sentMail = [];
  await call('POST', '/api/auth/forgot-password', { body: { email: 'ana.expira@example.test' } });
  const resetToken = sentMail[0].text.match(/redefinir-senha\/([A-Za-z0-9_-]+)/)[1];
  await mongoose.connection.db.collection('passwordresets').updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
  const res = await call('POST', '/api/auth/reset-password', { body: { token: resetToken, password: 'NovaSenha123' } });
  assert.equal(res.body.code, 'RESET_INVALID');
});
