const assert = require('node:assert/strict');
const { test } = require('node:test');
const { CreateAdminUser1796840000000 } = require('../dist/adapters/outbound/persistence/migrations/CreateAdminUser1796840000000');

test('admin migration creates a unique email and password-hash-only table', async () => {
  let createdTable;
  await new CreateAdminUser1796840000000().up({
    hasTable: async () => false,
    createTable: async (table) => { createdTable = table; },
  });

  assert.equal(createdTable.name, 'admin_user');
  assert.ok(createdTable.columns.some(({ name }) => name === 'passwordHash'));
  assert.ok(createdTable.uniques.some(({ columnNames }) => columnNames.includes('email')));
});
