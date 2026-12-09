const assert = require('node:assert/strict');
const { test } = require('node:test');
const { AddJobListIndexes1796740000000 } = require('../dist/adapters/outbound/persistence/migrations/AddJobListIndexes1796740000000');

test('pagination migration adds indexes for ordered pages and applied offers', async () => {
  const queries = [];
  const migration = new AddJobListIndexes1796740000000();

  await migration.up({
    hasTable: async () => true,
    query: async (sql) => queries.push(sql),
  });

  assert.equal(queries.length, 2);
  assert.match(queries[0], /"foundAt" DESC, "id" DESC/);
  assert.match(queries[1], /WHERE "appliedAt" IS NOT NULL/);
});
