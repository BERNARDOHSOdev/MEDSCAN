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
test('recognises the ways people usually write the same sign', () => {
  for (const text of ['dor muito forte no peito', 'meu peito está doendo', 'peito apertado', 'dores no peito', 'sinto uma pressão no meu peito', 'dor no lado esquerdo do peito']) {
    assert.deepEqual(detectEmergency(text)?.ruleIds, ['chest_pain'], text);
  }
  for (const text of ['falta de ar', 'muita falta de ar', 'estou com dificuldade para respirar', 'não consigo respirar', 'não estou conseguindo respirar']) {
    assert.deepEqual(detectEmergency(text)?.ruleIds, ['breathing'], text);
  }
  assert.equal(detectEmergency('não quero mais viver').selfHarm, true);
  assert.equal(detectEmergency('não quero viver mais').selfHarm, true);
});
test('negation only applies to the sign that follows it', () => {
  for (const text of ['não estou com dor no peito', 'não tenho falta de ar', 'nunca tive convulsão', 'sem sentir dor no peito', 'dor no peito do pé', 'sem febre nem falta de ar']) {
    assert.equal(detectEmergency(text), null, text);
  }
  for (const text of ['não melhora, dor no peito', 'não passa a dor no peito', 'não sei o que é, estou com falta de ar', 'sem dor no peito ontem, hoje dor no peito']) {
    assert.ok(detectEmergency(text), text);
  }
});
