const assert = require('node:assert/strict');
const { test } = require('node:test');
const { AuthController } = require('../dist/adapters/inbound/http/auth.controller');

test('login sets a short-lived HttpOnly, SameSite session cookie', async () => {
  const headers = {};
  const controller = new AuthController(
    { authenticate: async () => ({ id: 8, email: 'admin@example.com', sessionVersion: 0 }) },
    { signAsync: async (payload, options) => {
      assert.deepEqual(payload, { email: 'admin@example.com', role: 'admin', sessionVersion: 0 });
      assert.deepEqual(options, { subject: '8' });
      return 'signed.jwt.token';
    } },
    { get: () => 'development' },
  );

  const user = await controller.login(
    { email: 'admin@example.com', password: 'fake-password' },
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

test('password reset request always returns the same generic accepted message', async () => {
  const requestedEmails = [];
  const controller = new AuthController(
    {},
    {},
    {},
    { requestPasswordReset: async (email) => requestedEmails.push(email) },
  );

  const response = await controller.requestPasswordReset({ email: 'admin@example.com' });

  assert.deepEqual(requestedEmails, ['admin@example.com']);
  assert.deepEqual(response, {
    message: 'Si un compte est associé à cette adresse, un e-mail de réinitialisation a été envoyé.',
  });
});

test('password reset confirmation rejects invalid or expired links', async () => {
  const controller = new AuthController(
    {},
    {},
    {},
    { completePasswordReset: async () => false },
  );

  await assert.rejects(
    controller.confirmPasswordReset({ token: 'invalid-token', password: 'a sufficiently long password' }),
    { status: 400 },
  );
});
