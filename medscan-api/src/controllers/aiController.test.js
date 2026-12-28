const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const Analysis = require('../models/Analysis');
const aiService = require('../services/aiService');
const guards = require('../services/aiGuards');
const original = { create: Analysis.create, find: Analysis.findOne, analyze: aiService.analyzeMedicalData, consent: guards.hasAiConsent, quota: guards.consumeAiQuota };
const { beforeEach } = require('node:test');
beforeEach(() => { guards.hasAiConsent = async () => true; guards.consumeAiQuota = async () => ({ allowed: true, limit: 20, retryAfterSeconds: 1 }); });
function response() { return { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } }; }
function controller() { delete require.cache[require.resolve('./aiController')]; return require('./aiController'); }
afterEach(() => { Analysis.create = original.create; Analysis.findOne = original.find; aiService.analyzeMedicalData = original.analyze; guards.hasAiConsent = original.consent; guards.consumeAiQuota = original.quota; delete require.cache[require.resolve('./aiController')]; });
test('complement saves a new linked record and leaves original unchanged', async () => {
  const parent = { _id: '123456789012345678901234', symptoms: 'Relato original', monitoredPersonId: 'self', monitoredPersonName: 'Teste' };
  Analysis.findOne = async () => parent;
  let saved;
  Analysis.create = async value => { saved = { ...value, _id: 'new-id' }; return saved; };
  aiService.analyzeMedicalData = async input => { assert.match(input.symptoms, /Novo contexto/); return { possibleCondition: 'Orientação atualizada', report: {} }; };
  const res = response();
  await controller().analyze({ user: { _id: 'owner', name: 'Teste' }, body: { parentAnalysisId: parent._id, additionalInfo: 'Novo contexto', type: 'symptoms' } }, res, e => { throw e; });
  assert.equal(res.statusCode, 201); assert.equal(saved.caseId, parent._id); assert.equal(saved.parentAnalysisId, parent._id); assert.equal(parent.symptoms, 'Relato original'); assert.equal(saved.userId, 'owner');
});
test('provider failure never saves an incomplete revision', async () => {
  Analysis.findOne = async () => ({ _id: '123456789012345678901234', symptoms: 'Original' });
  Analysis.create = async () => { throw Error('Unexpected save'); };
  aiService.analyzeMedicalData = async () => { throw Object.assign(Error('Unavailable'), { status: 503 }); };
  let failure;
  await controller().analyze({ user: { _id: 'owner' }, body: { parentAnalysisId: '123456789012345678901234', additionalInfo: 'Novo contexto' } }, response(), e => { failure = e; });
  assert.equal(failure.status, 503);
});

test('controller sends and saves the same question-answer context for future complements', async () => {
  const parent={_id:'123456789012345678901234',symptoms:'Original',result:{report:{questionsForClinician:['Usa óculos?']}}};
  Analysis.findOne=async()=>parent;
  let sent,saved;
  aiService.analyzeMedicalData=async input=>{sent=input;return {report:{}}};
  Analysis.create=async value=>{saved=value;return value};
  await controller().analyze({user:{_id:'owner'},body:{parentAnalysisId:parent._id,additionalInfo:'1-sim'}},response(),e=>{throw e});
  assert.deepEqual(sent.followUpContext,[{questions:['Usa óculos?'],answer:'1-sim'}]);
  assert.deepEqual(saved.followUpContext,sent.followUpContext);
});

test('emergency rules answer before consent, quota or the AI provider', async () => {
  guards.hasAiConsent = async () => false; guards.consumeAiQuota = async () => { throw Error('quota should not run'); };
  aiService.analyzeMedicalData = async () => { throw Error('AI should not run'); };
  let saved; Analysis.create = async value => { saved = value; return value; };
  const res = response();
  await controller().analyze({ user: { _id: 'owner', name: 'T' }, body: { symptoms: 'Meu pai está com dor no peito e suando frio' } }, res, e => { throw e; });
  assert.equal(res.statusCode, 201); assert.equal(saved.result.source, 'emergency-rules'); assert.equal(saved.result.emergency.phone, '192'); assert.equal(saved.riskLevel, 'Alto');
});
test('AI is blocked without consent and when the account quota is used up', async () => {
  aiService.analyzeMedicalData = async () => { throw Error('AI should not run'); };
  Analysis.create = async () => { throw Error('Unexpected save'); };
  guards.hasAiConsent = async () => false;
  let failure; await controller().analyze({ user: { _id: 'owner' }, body: { symptoms: 'Dor de cabeça leve' } }, response(), e => { failure = e; });
  assert.equal(failure.status, 403); assert.equal(failure.code, 'AI_CONSENT_REQUIRED');
  guards.hasAiConsent = async () => true; guards.consumeAiQuota = async () => ({ allowed: false, limit: 20, retryAfterSeconds: 60 });
  const res = { ...response(), set(k, v) { this[k] = v; } };
  await controller().analyze({ user: { _id: 'owner' }, body: { symptoms: 'Dor de cabeça leve' } }, res, e => { failure = e; });
  assert.equal(failure.status, 429); assert.equal(res['Retry-After'], '60');
});
test('a warning the person dismissed reaches the AI and stays visible in the result', async () => {
  let sent, saved;
  aiService.analyzeMedicalData = async input => { sent = input; return { riskLevel: 'Moderado', report: {} }; };
  Analysis.create = async value => { saved = value; return value; };
  await controller().analyze({ user: { _id: 'owner' }, body: { symptoms: 'Meu pai teve AVC em 2010, hoje tosse', emergencyDismissed: 'true' } }, response(), e => { throw e; });
  assert.deepEqual(sent.dismissedEmergency.ruleIds, ['stroke']);
  assert.deepEqual(saved.result.emergencyNotice.signs, ['Sinais de AVC']);
  assert.equal(saved.result.emergency, undefined);
});
test('dismissing without a detected sign changes nothing', async () => {
  let sent;
  aiService.analyzeMedicalData = async input => { sent = input; return { report: {} }; };
  Analysis.create = async value => value;
  await controller().analyze({ user: { _id: 'owner' }, body: { symptoms: 'tosse', emergencyDismissed: 'true' } }, response(), e => { throw e; });
  assert.equal(sent.dismissedEmergency, null);
});
