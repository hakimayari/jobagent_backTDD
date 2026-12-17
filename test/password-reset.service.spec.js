const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { test } = require('node:test');
const { PasswordResetService } = require('../dist/application/password-reset.service');

const hashToken = (token) => createHash('sha256').update(token).digest('hex');

function createHarness(overrides = {}) {
  const calls = [];
  const user = { id: 4, email: 'admin@example.com', passwordHash: 'old-hash', sessionVersion: 0 };
  const ports = {
    users: {
      findByEmail: async (email) => {
        calls.push(['findByEmail', email]);
        return overrides.user === undefined ? user : overrides.user;
      },
      updatePasswordHash: async (id, passwordHash) => calls.push(['updatePasswordHash', id, passwordHash]),
    },
    tokens: {
      saveForUser: async (...args) => {
        calls.push(['saveForUser', ...args]);
        return overrides.tokenSaved !== false;
      },
      findActiveUserId: async (tokenHash, now) => {
        calls.push(['findActiveUserId', tokenHash, now]);
        return overrides.activeUserId === undefined ? user.id : overrides.activeUserId;
      },
      consume: async (tokenHash, now) => {
        calls.push(['consume', tokenHash, now]);
        return overrides.consumedUserId === undefined ? user.id : overrides.consumedUserId;
      },
    },
    passwords: {
      compare: async () => false,
      hash: async (password) => {
        calls.push(['hash', password]);
        return 'new-password-hash';
      },
    },
    email: {
      sendPasswordReset: async (...args) => {
        calls.push(['sendPasswordReset', ...args]);
        if (overrides.emailError) throw overrides.emailError;
      },
    },
    logger: { log() {}, error: (message) => calls.push(['logError', message]) },
  };
  const service = new PasswordResetService(
    ports.users,
    ports.tokens,
    ports.passwords,
    ports.email,
    ports.logger,
    'https://jobagent.example',
    () => new Date('2026-12-17T12:00:00.000Z'),
  );
  return { calls, ports, service, user };
}

test('requestPasswordReset sends a single-use link and stores only its token hash', async () => {
  const { calls, service } = createHarness();

  await service.requestPasswordReset('  ADMIN@example.com ');

  const sent = calls.find(([name]) => name === 'sendPasswordReset');
  const link = new URL(sent[2]);
  const token = new URLSearchParams(link.hash.slice(1)).get('token');
  const saved = calls.find(([name]) => name === 'saveForUser');

  assert.equal(sent[1], 'admin@example.com');
  assert.equal(link.origin, 'https://jobagent.example');
  assert.equal(link.pathname, '/reset-password');
  assert.equal(link.search, '');
  assert.equal(saved[1], 4);
  assert.equal(saved[2], hashToken(token));
  assert.notEqual(saved[2], token);
  assert.equal(saved[3].toISOString(), '2026-12-17T12:15:00.000Z');
});

test('requestPasswordReset does not send mail or reveal whether an unknown account exists', async () => {
  const { calls, service } = createHarness({ user: null });

  await assert.doesNotReject(service.requestPasswordReset('unknown@example.com'));

  assert.deepEqual(calls, [['findByEmail', 'unknown@example.com']]);
});

test('requestPasswordReset logs mail delivery failures without changing the public response', async () => {
  const { calls, service } = createHarness({ emailError: new Error('SMTP unavailable') });

  await assert.doesNotReject(service.requestPasswordReset('admin@example.com'));

  assert.ok(calls.some(([name, message]) => name === 'logError' && /SMTP unavailable/.test(message)));
});

test('requestPasswordReset does not send another link during the repository cooldown', async () => {
  const { calls, service } = createHarness({ tokenSaved: false });

  await service.requestPasswordReset('admin@example.com');

  assert.equal(calls.some(([name]) => name === 'sendPasswordReset'), false);
});

test('completePasswordReset changes the hash and consumes a valid token', async () => {
  const { calls, service } = createHarness();

  assert.equal(await service.completePasswordReset('valid-reset-token', 'a sufficiently long password'), true);

  assert.ok(calls.some(([name, value]) => name === 'findActiveUserId' && value === hashToken('valid-reset-token')));
  assert.ok(calls.some(([name, value]) => name === 'consume' && value === hashToken('valid-reset-token')));
  assert.ok(calls.some(([name, id, hash]) => name === 'updatePasswordHash' && id === 4 && hash === 'new-password-hash'));
});

test('completePasswordReset rejects invalid or raced tokens without hashing or updating a password', async () => {
  const { calls, service } = createHarness({ activeUserId: null });

  assert.equal(await service.completePasswordReset('invalid-token', 'a sufficiently long password'), false);

  assert.equal(calls.some(([name]) => name === 'hash'), false);
  assert.equal(calls.some(([name]) => name === 'updatePasswordHash'), false);
});
