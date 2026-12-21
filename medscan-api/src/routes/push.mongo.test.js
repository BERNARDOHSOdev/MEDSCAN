// Push reminders against a real MongoDB (skipped without MONGO_TEST_URI, like
// endToEnd.mongo.test.js). The push service itself is replaced by a recorder.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const webpush = require('web-push');

const uri = process.env.MONGO_TEST_URI;
const skip = !uri && 'defina MONGO_TEST_URI para rodar contra um MongoDB de teste';
let server, base, sent = [], gone = new Set();

before(async () => {
  if (skip) return;
  assert.ok(!/mongodb\.net/.test(uri), 'use a throwaway database, never Atlas');
  const keys = webpush.generateVAPIDKeys();
  Object.assign(process.env, { JWT_SECRET: 'push-test-secret', VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: 'mailto:teste@example.test' });
  webpush.sendNotification = async (subscription, body) => {
    if (gone.has(subscription.endpoint)) throw Object.assign(new Error('gone'), { statusCode: 410 });
    sent.push({ endpoint: subscription.endpoint, payload: JSON.parse(body) });
  };
  await mongoose.connect(uri.replace(/\/[^/]*$/, '/medscan_push_test'));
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

async function call(method, path, { token, body } = {}) {
  const response = await fetch(base + path, { method, headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}
const device = n => ({ endpoint: `https://push.example.test/device-${n}`, keys: { p256dh: 'BPk' + n, auth: 'au' + n } });

test('remédio e consulta: inscrição, envio único, Tomei, Adiar e saída', { skip }, async () => {
  const { tick } = require('../services/pushScheduler');
  const { zonedInstant } = require('../services/zonedTime');
  const reg = await call('POST', '/api/auth/register', { body: { name: 'Bia Lima', email: 'bia.push@example.test', birthDate: '1990-05-10', password: 'Senha12345' } });
  assert.equal(reg.status, 201, JSON.stringify(reg.body));
  const token = reg.body.token;

  const config = await call('GET', '/api/push/config');
  assert.equal(config.body.enabled, true);
  assert.ok(config.body.publicKey);
  assert.equal((await call('POST', '/api/push/subscribe', { token, body: { subscription: { endpoint: 'http://inseguro' } } })).status, 400);
  assert.equal((await call('POST', '/api/push/subscribe', { token, body: { subscription: device(1), label: 'Celular' } })).status, 201);
  assert.equal((await call('POST', '/api/push/subscribe', { token, body: { subscription: device(2) } })).status, 201);
  assert.equal((await call('PUT', '/api/push/settings', { token, body: { leadMinutes: 7 } })).status, 400);
  const settings = await call('PUT', '/api/push/settings', { token, body: { leadMinutes: 5 } });
  assert.deepEqual(settings.body.prefs, { medications: true, leadMinutes: 5, appointments: true, showNames: false });

  const relative = await call('POST', '/api/profile/relatives', { token, body: { name: 'José Lima', relation: 'Pai', consent: true } });
  assert.equal(relative.status, 201, JSON.stringify(relative.body));
  const own = await call('POST', '/api/care', { token, body: { kind: 'medication', name: 'Losartana', dose: '50 mg', times: ['08:00'] } });
  await call('POST', '/api/care', { token, body: { kind: 'medication', monitoredPersonId: relative.body.id, name: 'Metformina', dose: '500 mg', times: ['08:00'] } });
  await call('POST', '/api/care', { token, body: { kind: 'appointment', name: 'Cardiologia', date: '2027-03-11', time: '14:30' } });

  await tick(zonedInstant('2027-03-10', '07:50'));
  assert.equal(sent.length, 0, 'nothing 10 min before when 5 min was chosen');
  await tick(zonedInstant('2027-03-10', '07:55'));
  assert.equal(sent.length, 4, 'two medicines x two devices');
  const titles = sent.map(item => item.payload.title).sort();
  assert.deepEqual([...new Set(titles)], ['Lembrete de remédio', 'Lembrete de remédio de um familiar']);
  assert.ok(sent.every(item => !/Losartana|Metformina/.test(item.payload.title + item.payload.body)), 'no medicine name on the lock screen');
  assert.deepEqual(sent[0].payload.actions.map(item => item.action), ['take', 'snooze']);

  await tick(zonedInstant('2027-03-10', '07:56'));
  await Promise.all([tick(zonedInstant('2027-03-10', '07:57')), tick(zonedInstant('2027-03-10', '07:57'))]);
  assert.equal(sent.length, 4, 'never sent twice');

  const ownPayload = sent.find(item => item.payload.title === 'Lembrete de remédio').payload;
  assert.equal((await call('POST', '/api/push/action', { body: { token: 'falso', action: 'take' } })).status, 401);
  assert.equal((await call('POST', '/api/push/action', { body: { token: ownPayload.token, action: 'take' } })).status, 200);
  const care = await call('GET', '/api/care', { token });
  assert.ok(care.body.doses.some(dose => dose.medicationId === own.body._id && dose.date === '2027-03-10' && dose.time === '08:00'), 'Tomei registers the dose');

  sent = [];
  const snooze = await call('POST', '/api/push/action', { body: { token: ownPayload.token, action: 'snooze' } });
  assert.equal(snooze.status, 200);
  await tick(new Date());
  assert.equal(sent.length, 0, 'snoozed reminder waits 10 minutes');
  await tick(new Date(Date.now() + 11 * 60000));
  assert.equal(sent.length, 2);
  assert.match(sent[0].payload.body, /adiado/);
  await tick(new Date(Date.now() + 12 * 60000));
  assert.equal(sent.length, 2);

  sent = [];
  await tick(zonedInstant('2027-03-10', '17:59'));
  assert.equal(sent.length, 0);
  await tick(zonedInstant('2027-03-10', '18:00'));
  assert.equal(sent.length, 2);
  assert.equal(sent[0].payload.title, 'Você tem consulta amanhã');
  assert.match(sent[0].payload.body, /14:30/);
  await tick(zonedInstant('2027-03-10', '18:01'));
  assert.equal(sent.length, 2);

  // A device the push service forgot is removed automatically.
  sent = [];
  gone.add(device(2).endpoint);
  const test1 = await call('POST', '/api/push/test', { token, body: {} });
  assert.equal(test1.status, 200, JSON.stringify(test1.body));
  assert.equal(test1.body.sent, 1);
  assert.match(sent[0].payload.title, /^Teste: Lembrete de remédio/);
  assert.equal((await call('POST', '/api/push/test', { token, body: {} })).status, 429);
  assert.equal((await call('GET', '/api/push/settings', { token })).body.devices, 1);

  assert.equal((await call('POST', '/api/push/unsubscribe', { token, body: { endpoint: device(1).endpoint } })).status, 204);
  assert.equal((await call('GET', '/api/push/settings', { token })).body.devices, 0);

  // Signing out everywhere stops reminders and invalidates the action buttons.
  await call('POST', '/api/push/subscribe', { token, body: { subscription: device(3) } });
  assert.equal((await call('POST', '/api/auth/logout-all', { token })).status, 204);
  assert.equal(await mongoose.model('PushSubscription').countDocuments(), 0);
  assert.equal((await call('POST', '/api/push/action', { body: { token: ownPayload.token, action: 'take' } })).status, 401);
});

test('sem variáveis no Render a API cria e guarda as próprias chaves', { skip }, async () => {
  const saved = { ...process.env };
  delete process.env.VAPID_PUBLIC_KEY; delete process.env.VAPID_PRIVATE_KEY; delete process.env.VAPID_SUBJECT;
  try {
    const first = await call('GET', '/api/push/config');
    assert.equal(first.body.enabled, true);
    const stored = await mongoose.connection.db.collection('app_settings').findOne({ _id: 'vapid' });
    assert.equal(stored.publicKey, first.body.publicKey);
    assert.equal((await call('GET', '/api/push/config')).body.publicKey, first.body.publicKey, 'same key every time');
  } finally { Object.assign(process.env, saved); }
});

test('PUSH_ENABLED=false desliga o push e o resto da API segue igual', { skip }, async () => {
  const saved = process.env.PUSH_ENABLED;
  process.env.PUSH_ENABLED = 'false';
  try {
    const config = await call('GET', '/api/push/config');
    assert.deepEqual(config.body, { enabled: false, publicKey: '' });
    const reg = await call('POST', '/api/auth/register', { body: { name: 'Caio', email: 'caio.push@example.test', birthDate: '1990-05-10', password: 'Senha12345' } });
    assert.equal((await call('POST', '/api/push/subscribe', { token: reg.body.token, body: { subscription: device(9) } })).status, 503);
    assert.deepEqual(await require('../services/pushScheduler').tick(), { skipped: true });
  } finally { if (saved === undefined) delete process.env.PUSH_ENABLED; else process.env.PUSH_ENABLED = saved; }
});
