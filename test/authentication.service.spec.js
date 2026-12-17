const assert = require('node:assert/strict');
const { test } = require('node:test');
const { AuthenticationService } = require('../dist/application/authentication.service');

test('authenticate normalizes the email and returns only the account identity', async () => {
  const calls = [];
  const user = {
    id: 3,
    email: 'ayari.hakim1@gmail.com',
    passwordHash: 'stored-hash',
    sessionVersion: 0,
  };
  const service = new AuthenticationService(
    { findByEmail: async (email) => { calls.push(email); return user; } },
    { compare: async (password, hash) => password === 'correct-password' && hash === user.passwordHash },
  );

  assert.deepEqual(await service.authenticate(' Ayari.Hakim1@Gmail.com ', 'correct-password'), {
    id: 3,
    email: 'ayari.hakim1@gmail.com',
    sessionVersion: 0,
  });
  assert.deepEqual(calls, ['ayari.hakim1@gmail.com']);
});

test('authenticate rejects unknown users and incorrect passwords without exposing account details', async () => {
  const service = new AuthenticationService(
    { findByEmail: async () => null },
    { compare: async () => false },
  );

  assert.equal(await service.authenticate('unknown@example.com', 'wrong-password'), null);
});
