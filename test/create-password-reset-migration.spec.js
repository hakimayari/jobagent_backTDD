const assert = require('node:assert/strict');
const { test } = require('node:test');
const { AddPasswordReset1796920000000 } = require('../dist/adapters/outbound/persistence/migrations/AddPasswordReset1796920000000');

test('password reset migration adds session version and a one-token-per-admin table', async () => {
  let addedColumn;
  let createdTable;
  await new AddPasswordReset1796920000000().up({
    hasTable: async (name) => name === 'admin_user',
    hasColumn: async () => false,
    addColumn: async (_table, column) => { addedColumn = column; },
    createTable: async (table) => { createdTable = table; },
  });

  assert.equal(addedColumn.name, 'sessionVersion');
  assert.equal(addedColumn.default, '0');
  assert.equal(createdTable.name, 'admin_password_reset');
  assert.ok(createdTable.columns.some(({ name }) => name === 'tokenHash'));
  assert.ok(createdTable.columns.some(({ name }) => name === 'expiresAt'));
  assert.ok(createdTable.uniques.some(({ columnNames }) => columnNames.includes('adminUserId')));
  assert.ok(createdTable.foreignKeys.some(({ referencedTableName, onDelete }) =>
    referencedTableName === 'admin_user' && onDelete === 'CASCADE'));
});
