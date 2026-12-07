const assert = require('node:assert/strict');
const { test } = require('node:test');
const { MergeDuplicateJobs1796640000000 } = require('../dist/adapters/outbound/persistence/migrations/MergeDuplicateJobs1796640000000');

test('migration merges duplicate rows, preserves linked searches, and replaces per-search uniqueness', async () => {
  const statements = [];
  const dropped = [];
  const created = [];
  const oldUnique = { name: 'UQ_old_job_identity', columnNames: ['url', 'searchId', 'title', 'company'] };
  let uniques = [oldUnique];
  const queryRunner = {
    hasTable: async (name) => name === 'job_entity',
    createTable: async (table) => created.push(table),
    getTable: async () => ({
      uniques,
      findColumnByName: () => true,
    }),
    query: async (sql) => statements.push(sql),
    dropUniqueConstraint: async (_table, unique) => {
      dropped.push(unique);
      uniques = uniques.filter((item) => item !== unique);
    },
    createUniqueConstraint: async (_table, unique) => {
      created.push(unique);
      uniques.push(unique);
    },
  };

  await new MergeDuplicateJobs1796640000000().up(queryRunner);

  assert.equal(created[0].name, 'job_searches');
  assert.match(statements[0], /INSERT INTO "job_searches"/);
  assert.match(statements[1], /grouped_jobs\."keptId"/);
  assert.match(statements[2], /"appliedAt"/);
  assert.match(statements[3], /DELETE FROM "job_entity"/);
  assert.deepEqual(dropped, [oldUnique]);
  assert.equal(created[1].name, 'UQ_jobs_offer_identity');
  assert.deepEqual(created[1].columnNames, ['url', 'title', 'company']);
});
