const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-renew-secret';
const createToken = require('./createToken');
const { shouldRenew, RENEW_AFTER_MS } = createToken;
const User = require('../models/User');
const authMiddleware = require('../middleware/authMiddleware');

function response() { return { set() { return this; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } }; }
async function run(token, sessionVersion) {
  const original = User.findById;
  User.findById = () => ({ select: async () => ({ _id: 'u1', sessionVersion }) });
  try {
    const req = { method: 'GET', headers: { authorization: `Bearer ${token}` } }, res = response();
    let passed = false;
    await authMiddleware(req, res, () => { passed = true; });
    return { passed, code: res.code, req };
  } finally { User.findById = original; }
}

test('token carries the session version and is renewed only after a day', () => {
  const decoded = jwt.decode(createToken('u1', 3));
  assert.equal(decoded.sv, 3);
  assert.equal(shouldRenew(decoded, decoded.iat * 1000 + RENEW_AFTER_MS - 1), false);
  assert.equal(shouldRenew(decoded, decoded.iat * 1000 + RENEW_AFTER_MS), true);
});

test('"sair em todos os aparelhos" invalidates older tokens; tokens without sv keep working at version 0', async () => {
  assert.equal((await run(createToken('u1', 0), 1)).code, 401);
  const current = await run(createToken('u1', 1), 1);
  assert.equal(current.passed, true); assert.equal(current.req.auth.bearer, true);
  assert.equal((await run(jwt.sign({ id: 'u1' }, process.env.JWT_SECRET), 0)).passed, true);
});
