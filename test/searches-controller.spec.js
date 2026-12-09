const assert = require('node:assert/strict');
const { test } = require('node:test');
const { SearchesController } = require('../dist/adapters/inbound/http/searches.controller');

test('listJobs returns a bounded page by default and supports the applied filter', async () => {
  const calls = [];
  const controller = new SearchesController({
    listAllJobsPage: async (...args) => {
      calls.push(args);
      return { items: [], total: 0, page: args[0], limit: args[1], totalPages: 1 };
    },
  });

  const result = await controller.listJobs();
  await controller.listJobs(undefined, 2, 30, 'true');

  assert.deepEqual(result, { items: [], total: 0, page: 1, limit: 30, totalPages: 1 });
  assert.deepEqual(calls, [[1, 30, false], [2, 30, true]]);
});

test('listJobs preserves search-specific array responses and rejects invalid pagination', async () => {
  const calls = [];
  const controller = new SearchesController({
    listJobs: async (searchId) => {
      calls.push(['search', searchId]);
      return [];
    },
    listAllJobsPage: async (...args) => {
      calls.push(['page', ...args]);
      return { items: [], total: 0, page: args[0], limit: args[1], totalPages: 1 };
    },
  });

  await controller.listJobs('7');

  assert.deepEqual(calls, [['search', 7]]);
  await assert.rejects(controller.listJobs(undefined, 0, 30), { status: 400 });
  await assert.rejects(controller.listJobs(undefined, 1, 31), { status: 400 });
  await assert.rejects(controller.listJobs(undefined, 1, 30, 'yes'), { status: 400 });
});
