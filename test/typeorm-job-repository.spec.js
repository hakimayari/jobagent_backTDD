const assert = require('node:assert/strict');
const { test } = require('node:test');
const { TypeOrmJobRepository } = require('../dist/adapters/outbound/persistence/typeorm-job.repository');

test('findAll without a search id does not cap the saved offers', async () => {
  const calls = [];
  const query = {
    leftJoinAndSelect: (relation, alias) => { calls.push(['leftJoinAndSelect', relation, alias]); return query; },
    innerJoin: (relation, alias, condition, parameters) => {
      calls.push(['innerJoin', relation, alias, condition, parameters]);
      return query;
    },
    orderBy: (column, direction) => { calls.push(['orderBy', column, direction]); return query; },
    take: (count) => { calls.push(['take', count]); return query; },
    getMany: async () => [],
  };
  const repository = new TypeOrmJobRepository({
    createQueryBuilder: () => query,
  });

  await repository.findAll();

  assert.deepEqual(calls, [
    ['leftJoinAndSelect', 'job.searches', 'allSearches'],
    ['orderBy', 'job.foundAt', 'DESC'],
  ]);
});

test('findAll filters by any linked search while loading all search associations', async () => {
  const calls = [];
  const query = {
    leftJoinAndSelect: (relation, alias) => { calls.push(['leftJoinAndSelect', relation, alias]); return query; },
    innerJoin: (relation, alias, condition, parameters) => {
      calls.push(['innerJoin', relation, alias, condition, parameters]);
      return query;
    },
    orderBy: (column, direction) => { calls.push(['orderBy', column, direction]); return query; },
    take: (count) => { calls.push(['take', count]); return query; },
    getMany: async () => [],
  };
  const repository = new TypeOrmJobRepository({
    createQueryBuilder: () => query,
  });

  await repository.findAll(7);

  assert.deepEqual(calls, [
    ['leftJoinAndSelect', 'job.searches', 'allSearches'],
    ['orderBy', 'job.foundAt', 'DESC'],
    ['innerJoin', 'job.searches', 'matchingSearches', 'matchingSearches.id = :searchId', { searchId: 7 }],
    ['take', 500],
  ]);
});

test('saveIfNew stores one offer globally and associates each matching search', async () => {
  const inserts = [];
  let insertedValues;
  const repository = new TypeOrmJobRepository({
    createQueryBuilder: () => {
      const builder = {
        insert: () => builder,
        into: (table) => { builder.table = table; return builder; },
        values: (values) => { insertedValues = values; return builder; },
        orIgnore: () => builder,
        execute: async () => {
          inserts.push({ table: builder.table, values: insertedValues });
        },
      };
      return builder;
    },
    findOneBy: async (criteria) => {
      assert.deepEqual(criteria, {
        url: 'https://acme.example/job',
        title: 'Développeur',
        company: 'Acme',
      });
      return { id: 31 };
    },
  });
  const job = {
    title: 'Développeur',
    company: 'Acme',
    url: 'https://acme.example/job',
    description: 'Poste web',
  };

  await repository.saveIfNew(1, job);
  await repository.saveIfNew(2, job);

  assert.equal(inserts.length, 4);
  assert.deepEqual(inserts[1], { table: 'job_searches', values: { jobId: 31, searchId: 1 } });
  assert.deepEqual(inserts[3], { table: 'job_searches', values: { jobId: 31, searchId: 2 } });
});

test('updateApplicationStatus persists and returns the application timestamp', async () => {
  const appliedAt = new Date('2026-12-02T18:00:00Z');
  const row = {
    id: 12,
    title: 'Développeur',
    company: 'Acme',
    location: 'Lyon',
    contract: 'CDI',
    description: 'Développement web',
    url: 'https://acme.example/job',
    searchId: 4,
    foundAt: new Date('2026-12-02T17:00:00Z'),
    appliedAt,
    rejectedAt: null,
    searches: [{ id: 4 }, { id: 7 }],
  };
  let update;
  const repository = new TypeOrmJobRepository({
    update: async (id, values) => {
      update = { id, values };
      return { affected: 1 };
    },
    findOne: async (options) => {
      assert.deepEqual(options, { where: { id: 12 }, relations: { searches: true } });
      return row;
    },
  });

  const result = await repository.updateApplicationStatus(12, appliedAt);

  assert.deepEqual(update, { id: 12, values: { appliedAt, rejectedAt: null } });
  assert.equal(result.appliedAt, appliedAt);
  assert.equal(result.rejectedAt, null);
  assert.deepEqual(result.searchIds, [4, 7]);
});

test('updateRejectionStatus only updates applications and returns the refusal timestamp', async () => {
  const rejectedAt = new Date('2026-12-02T18:00:00Z');
  const row = {
    id: 12,
    title: 'Développeur',
    company: 'Acme',
    location: 'Lyon',
    contract: 'CDI',
    description: 'Développement web',
    url: 'https://acme.example/job',
    searchId: 4,
    foundAt: new Date('2026-12-02T17:00:00Z'),
    appliedAt: new Date('2026-12-02T17:30:00Z'),
    rejectedAt,
    searches: [{ id: 4 }],
  };
  const calls = [];
  let affected = 1;
  const query = {
    update: () => { calls.push('update'); return query; },
    set: (values) => { calls.push(['set', values]); return query; },
    where: (condition, parameters) => { calls.push(['where', condition, parameters]); return query; },
    execute: async () => ({ affected }),
  };
  const repository = new TypeOrmJobRepository({
    createQueryBuilder: () => query,
    findOne: async () => row,
  });

  const result = await repository.updateRejectionStatus(12, rejectedAt);

  assert.deepEqual(calls, [
    'update',
    ['set', { rejectedAt }],
    ['where', 'id = :id AND "appliedAt" IS NOT NULL', { id: 12 }],
  ]);
  assert.equal(result.rejectedAt, rejectedAt);
  assert.deepEqual(result.searchIds, [4]);

  affected = 0;
  assert.equal(await repository.updateRejectionStatus(12, null), null);
});
