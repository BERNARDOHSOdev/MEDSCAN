const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const User = require('../models/User');
const PasswordReset = require('../models/PasswordReset');
const mailer = require('../services/mailer');
const { forgotPassword, resetPassword } = require('./authController');

const saved = { userFind: User.findOne, userUpdate: User.updateOne, find: PasswordReset.findOne, create: PasswordReset.create, del: PasswordReset.deleteMany, use: PasswordReset.findOneAndUpdate, config: mailer.mailConfig, send: mailer.sendMail };
afterEach(() => { User.findOne = saved.userFind; User.updateOne = saved.userUpdate; Object.assign(PasswordReset, { findOne: saved.find, create: saved.create, deleteMany: saved.del, findOneAndUpdate: saved.use }); mailer.mailConfig = saved.config; mailer.sendMail = saved.send; });
const response = () => ({ statusCode: 200, headers: {}, set(k, v) { this.headers[k] = v; return this; }, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } });
const fail = error => { throw error; };
const configured = { configured: true, missing: [], apiKey: 'k', from: 'MEDSCAN <x@example.test>', appUrl: 'https://app.example.test' };
const lean = value => ({ select: () => ({ lean: async () => value }) });

test('mailer reports exactly which settings are missing', () => {
  assert.deepEqual(saved.config({}).missing, ['RESEND_API_KEY', 'MAIL_FROM', 'APP_PUBLIC_URL']);
  assert.equal(saved.config({ RESEND_API_KEY: 'k', MAIL_FROM: 'a@b.c', APP_PUBLIC_URL: 'http://insecure.test' }).configured, false);
  assert.equal(saved.config({ RESEND_API_KEY: 'k', MAIL_FROM: 'a@b.c', APP_PUBLIC_URL: 'https://app.test/' }).appUrl, 'https://app.test');
});

test('without an e-mail provider the API says so instead of pretending to send', async () => {
  mailer.mailConfig = () => ({ configured: false, missing: ['RESEND_API_KEY'] });
  User.findOne = () => { throw new Error('should not look up the account'); };
  const res = response();
  await forgotPassword({ body: { email: 'ana@example.test' } }, res, fail);
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, 'EMAIL_NOT_CONFIGURED');
});

test('the answer is the same for known and unknown e-mails, and only a hash is stored', async () => {
  mailer.mailConfig = () => configured;
  const sent = [], stored = [];
  mailer.sendMail = async message => { sent.push(message); };
  PasswordReset.findOne = () => lean(null);
  PasswordReset.deleteMany = async () => ({});
  PasswordReset.create = async doc => { stored.push(doc); return doc; };
  User.findOne = () => ({ select: async () => null });
  const unknown = response();
  await forgotPassword({ body: { email: 'ninguem@example.test' } }, unknown, fail);
  User.findOne = () => ({ select: async () => ({ _id: 'u1', name: 'Ana Souza', email: 'ana@example.test' }) });
  const known = response();
  await forgotPassword({ body: { email: ' ANA@example.test ' } }, known, fail);
  assert.equal(unknown.statusCode, 202); assert.equal(known.statusCode, 202);
  assert.deepEqual(unknown.body, known.body);
  assert.equal(sent.length, 1); assert.equal(stored.length, 1);
  const token = sent[0].text.match(/redefinir-senha\/([A-Za-z0-9_-]+)/)[1];
  assert.equal(stored[0].tokenHash, crypto.createHash('sha256').update(token).digest('hex'));
  assert.ok(!JSON.stringify(stored[0]).includes(token), 'token itself is never stored');
  const minutes = (stored[0].expiresAt - Date.now()) / 60000;
  assert.ok(minutes > 29 && minutes <= 30, 'expires in 30 minutes');
  assert.match(sent[0].html, /https:\/\/app\.example\.test\/redefinir-senha\//);
});

test('a second request within a minute does not send another e-mail', async () => {
  mailer.mailConfig = () => configured;
  User.findOne = () => ({ select: async () => ({ _id: 'u1', name: 'Ana', email: 'ana@example.test' }) });
  PasswordReset.findOne = () => lean({ _id: 'recent' });
  mailer.sendMail = async () => { throw new Error('should not send'); };
  const res = response();
  await forgotPassword({ body: { email: 'ana@example.test' } }, res, fail);
  assert.equal(res.statusCode, 202);
});

test('reset spends the token once, checks the password and ends every session', async () => {
  const token = crypto.randomBytes(32).toString('base64url');
  let spent = false, update;
  PasswordReset.findOneAndUpdate = async query => {
    assert.equal(query.tokenHash, crypto.createHash('sha256').update(token).digest('hex'));
    assert.equal(query.usedAt, null); assert.ok(query.expiresAt.$gt instanceof Date);
    if (spent) return null; spent = true; return { _id: 'r1', userId: 'u1' };
  };
  PasswordReset.deleteMany = async () => ({});
  User.updateOne = async (_q, u) => { update = u; return { matchedCount: 1 }; };
  const weak = response();
  await resetPassword({ body: { token, password: 'fraca' } }, weak, fail);
  assert.equal(weak.statusCode, 400); assert.equal(spent, false, 'weak password does not burn the link');
  const ok = response();
  await resetPassword({ body: { token, password: 'NovaSenha123' } }, ok, fail);
  assert.equal(ok.statusCode, 200);
  assert.notEqual(update.$set.password, 'NovaSenha123');
  assert.deepEqual(update.$inc, { sessionVersion: 1 });
  const again = response();
  await resetPassword({ body: { token, password: 'OutraSenha123' } }, again, fail);
  assert.equal(again.statusCode, 400); assert.equal(again.body.code, 'RESET_INVALID');
  const bad = response();
  await resetPassword({ body: { token: 'curto', password: 'NovaSenha123' } }, bad, fail);
  assert.equal(bad.body.code, 'RESET_INVALID');
});
