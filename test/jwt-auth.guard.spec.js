const assert = require('node:assert/strict');
const { test } = require('node:test');
const { JwtAuthGuard } = require('../dist/adapters/inbound/http/jwt-auth.guard');

function createGuard(
  request,
  verifyAsync = async () => ({ sub: '4', email: 'admin@example.com' }),
  findSessionVersion = async () => 0,
) {
  const reflector = { getAllAndOverride: () => false };
  const jwt = { verifyAsync };
  const config = { get: (_key, fallback) => fallback };
  const context = {
    getHandler: () => () => {},
    getClass: () => class TestController {},
    switchToHttp: () => ({ getRequest: () => request }),
  };
  return {
    guard: new JwtAuthGuard(reflector, jwt, config, { findSessionVersion }),
    context,
    request,
  };
}

test('JWT guard authenticates requests using the HttpOnly session cookie', async () => {
  const { guard, context, request } = createGuard({
    method: 'GET',
    headers: { cookie: 'other=value; jobagent_access=signed-token' },
  });

  test('JWT guard rejects session cookies issued before a password reset', async () => {
    const stale = createGuard(
      { method: 'GET', headers: { cookie: 'jobagent_access=signed-token' } },
      async () => ({ sub: '4', email: 'admin@example.com', sessionVersion: 0 }),
      async () => 1,
    );

    await assert.rejects(stale.guard.canActivate(stale.context), { status: 401 });
  });

  assert.equal(await guard.canActivate(context), true);
  assert.deepEqual(request.user, { id: 4, email: 'admin@example.com' });
});

test('JWT guard rejects missing or invalid session cookies', async () => {
  const missing = createGuard({ method: 'GET', headers: {} });
  await assert.rejects(missing.guard.canActivate(missing.context), { status: 401 });

  const invalid = createGuard(
    { method: 'GET', headers: { cookie: 'jobagent_access=bad-token' } },
    async () => { throw new Error('invalid token'); },
  );
  await assert.rejects(invalid.guard.canActivate(invalid.context), { status: 401 });
});

test('JWT guard rejects state-changing requests without an allowed origin', async () => {
  const missingOrigin = createGuard({
    method: 'POST',
    headers: { cookie: 'jobagent_access=signed-token' },
  });
  await assert.rejects(missingOrigin.guard.canActivate(missingOrigin.context), { status: 403 });

  const foreignOrigin = createGuard({
    method: 'PATCH',
    headers: {
      cookie: 'jobagent_access=signed-token',
      origin: 'https://attacker.example',
    },
  });
  await assert.rejects(foreignOrigin.guard.canActivate(foreignOrigin.context), { status: 403 });
});

test('JWT guard allows same-origin requests from the local Swagger UI', async () => {
  const { guard, context } = createGuard({
    method: 'POST',
    headers: {
      cookie: 'jobagent_access=signed-token',
      origin: 'http://localhost:3000',
    },
  });

  assert.equal(await guard.canActivate(context), true);
});
