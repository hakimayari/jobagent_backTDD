const assert = require('node:assert/strict');
const { test } = require('node:test');
const { CreateInitialSchema1796540000000 } = require('../dist/adapters/outbound/persistence/migrations/CreateInitialSchema1796540000000');

test('initial schema migration creates the job-agent tables for a fresh database', async () => {
  const tables = [];
  const migration = new CreateInitialSchema1796540000000();

  await migration.up({
    hasTable: async () => false,
    createTable: async (table) => tables.push(table),
  });

  assert.deepEqual(tables.map(({ name }) => name), ['search_entity', 'job_entity', 'job_searches']);
  assert.ok(tables[1].columns.some(({ name }) => name === 'appliedAt'));
  assert.ok(tables[1].columns.some(({ name }) => name === 'rejectedAt'));
  assert.ok(tables[2].foreignKeys.every(({ onDelete }) => onDelete === 'CASCADE'));
});

test('initial schema migration leaves existing job tables untouched', async () => {
  let createCount = 0;
  await new CreateInitialSchema1796540000000().up({
    hasTable: async () => true,
    createTable: async () => { createCount += 1; },
  });

  assert.equal(createCount, 0);
});
