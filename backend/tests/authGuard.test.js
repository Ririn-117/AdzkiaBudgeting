import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequireAuth } from '../src/middleware/authGuard.js';

function invoke({ verifyToken = () => ({ sub: 1, jti: 'session' }), loadSessionUser = () => ({ user: { id: 1, role: 'administrator' } }), header = 'Bearer sample-token' } = {}) {
  const logs = [];
  const req = { headers: { authorization: header } };
  const res = { statusCode: 200, status(n) { this.statusCode = n; return this; }, json(body) { this.body = body; return this; } };
  let nextCalls = 0;
  createRequireAuth({ verifyToken, loadSessionUser, logger: { warn: (...x) => logs.push(x), error: (...x) => logs.push(x) } })(req, res, () => { nextCalls++; });
  return { req, res, nextCalls, logs };
}
test('valid session reaches protected handler', () => {
  const { req, nextCalls, res } = invoke();
  assert.equal(nextCalls, 1); assert.equal(req.user.id, 1); assert.equal(req.tokenJti, 'session'); assert.equal(res.statusCode, 200);
});
test('no bearer token is rejected without database lookup', () => {
  const { res, nextCalls } = invoke({ header: '', loadSessionUser: () => assert.fail('database lookup') });
  assert.equal(res.statusCode, 401); assert.equal(nextCalls, 0);
});
test('invalid and expired JWTs remain 401 and are not logged in full', () => {
  for (const name of ['JsonWebTokenError', 'TokenExpiredError']) {
    const { res, logs, nextCalls } = invoke({ verifyToken: () => { throw Object.assign(new Error('sample-token'), { name }); }, loadSessionUser: () => assert.fail('database lookup') });
    assert.equal(res.statusCode, 401); assert.equal(nextCalls, 0); assert.ok(JSON.stringify(logs).includes(name)); assert.ok(!JSON.stringify(logs).includes('sample-token'));
  }
});
test('database errors return 500, not 401, without granting access', () => {
  const { res, logs, nextCalls } = invoke({ loadSessionUser: () => { throw Object.assign(new Error("Unknown column 'example'"), { code: 'ER_BAD_FIELD_ERROR', authStep: 'loadUser' }); } });
  assert.equal(res.statusCode, 500); assert.equal(nextCalls, 0); assert.ok(JSON.stringify(logs).includes('ER_BAD_FIELD_ERROR')); assert.ok(JSON.stringify(logs).includes('loadUser')); assert.ok(!res.body.message.includes('example'));
});
test('inactive, revoked, and missing users remain denied', () => {
  for (const [reason, status] of [['inactive', 403], ['session', 401], ['notfound', 401]]) {
    const { res, nextCalls } = invoke({ loadSessionUser: () => ({ reason }) });
    assert.equal(res.statusCode, status); assert.equal(nextCalls, 0);
  }
});
