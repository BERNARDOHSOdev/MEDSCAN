const { test } = require('node:test');
const assert = require('node:assert/strict');
const { activeAiProviders, createAiQuota } = require('./aiGuards');
test('lists only the AI providers that are switched on', () => {
  assert.deepEqual(activeAiProviders({}), ['Google (Gemini)']);
  assert.deepEqual(activeAiProviders({ GROQ_FALLBACK_ENABLED: 'true', GROQ_API_KEY: 'k', COHERE_API_KEY: 'k' }), ['Google (Gemini)', 'Groq']);
});
test('quota counts per account and per window', async () => {
  const counts = new Map();
  const store = { async increment(key) { counts.set(key, (counts.get(key) || 0) + 1); return { count: counts.get(key) }; } };
  const consume = createAiQuota({ limit: 2, windowMs: 1000, now: () => 500, store });
  assert.equal((await consume('a')).allowed, true); assert.equal((await consume('a')).allowed, true);
  assert.equal((await consume('a')).allowed, false); assert.equal((await consume('b')).allowed, true);
});
