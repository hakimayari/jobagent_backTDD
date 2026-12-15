const assert = require('node:assert/strict');
const { test } = require('node:test');
const { AuthController } = require('../dist/adapters/inbound/http/auth.controller');

test('login sets a short-lived HttpOnly, SameSite session cookie', async () => {
  const headers = {};
  const controller = new AuthController(
    { authenticate: async () => ({ id: 8, email: 'admin@example.com' }) },
    { signAsync: async (payload, options) => {
      assert.deepEqual(payload, { email: 'admin@example.com', role: 'admin' });
      assert.deepEqual(options, { subject: '8' });
      return 'signed.jwt.token';
    } },
    { get: () => 'development' },
  );

  const user = await controller.login(
    { email: 'admin@example.com', password: 'valid-password' },
    { setHeader: (name, value) => { headers[name] = value; } },
  );

  assert.deepEqual(user, { id: 8, email: 'admin@example.com' });
  assert.match(headers['Set-Cookie'], /HttpOnly/);
  assert.match(headers['Set-Cookie'], /SameSite=Strict/);
  assert.match(headers['Set-Cookie'], /Max-Age=3600/);
  assert.match(headers['Set-Cookie'], /Path=\/api/);
  assert.equal(headers['Cache-Control'], 'no-store');
});

test('login returns one generic unauthorized error for invalid credentials', async () => {
  const controller = new AuthController(
    { authenticate: async () => null },
    { signAsync: async () => { throw new Error('must not sign a token'); } },
    { get: () => 'development' },
  );

  await assert.rejects(
    controller.login({ email: 'unknown@example.com', password: 'wrong-password' }, { setHeader() {} }),
    { status: 401 },
  );
});
