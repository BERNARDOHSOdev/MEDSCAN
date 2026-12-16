const { test } = require('node:test');
const assert = require('node:assert/strict');
const { detectEmergency, emergencyResult } = require('./emergencyRules');
test('detects emergency signs with or without accents', () => {
  assert.deepEqual(detectEmergency('Estou com DOR NO PEITO desde cedo').ruleIds, ['chest_pain']);
  assert.deepEqual(detectEmergency('ela teve uma convulsão').ruleIds, ['seizure']);
  assert.ok(detectEmergency('boca torta e fala enrolada').ruleIds.includes('stroke'));
  assert.equal(detectEmergency('penso em me matar').selfHarm, true);
});
test('ignores negated signs, partial words and ordinary complaints', () => {
  assert.equal(detectEmergency('dor de cabeça leve, sem dor no peito e não desmaiou'), null);
  assert.equal(detectEmergency('tosse e coriza há dois dias'), null);
  assert.equal(detectEmergency(''), null);
  assert.equal(detectEmergency('avcxyz'), null);
});
test('the emergency result points to 192 and says nothing went to the AI', () => {
  const result = emergencyResult(detectEmergency('desmaiou na rua'));
  assert.match(result.recommendation, /192/); assert.match(result.report.limitations, /Nenhum dado/);
  assert.match(emergencyResult(detectEmergency('quero morrer')).recommendation, /188/);
});
