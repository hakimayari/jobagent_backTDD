const assert = require('node:assert/strict');
const { test } = require('node:test');
const { TypeOrmJobRepository } = require('../dist/adapters/outbound/persistence/typeorm-job.repository');

test('findAll requires a search id to avoid an unbounded offer query', async () => {
  const repository = new TypeOrmJobRepository({});

  await assert.rejects(repository.findAll(), /identifiant de recherche valide/);
});

test('findAll filters by a search id and caps the result size', async () => {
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
    ['innerJoin', 'job.searches', 'matchingSearches', 'matchingSearches.id = :searchId', { searchId: 7 }],
    ['orderBy', 'job.foundAt', 'DESC'],
    ['take', 500],
  ]);
});

test('findPage retrieves later pages with a stable sort and optional application filter without recounting', async () => {
  const calls = [];
  const row = {
    id: 31,
    title: 'Développeur',
    company: 'Acme',
    url: 'https://acme.example/job',
    searchId: 7,
    foundAt: new Date('2026-12-02T10:00:00Z'),
    appliedAt: new Date('2026-12-03T10:00:00Z'),
    rejectedAt: null,
    searches: [{ id: 7 }],
  };
  const query = {
    leftJoinAndSelect: (relation, alias) => { calls.push(['leftJoinAndSelect', relation, alias]); return query; },
    where: (condition) => { calls.push(['where', condition]); return query; },
    orderBy: (column, direction) => { calls.push(['orderBy', column, direction]); return query; },
    addOrderBy: (column, direction) => { calls.push(['addOrderBy', column, direction]); return query; },
    skip: (count) => { calls.push(['skip', count]); return query; },
    take: (count) => { calls.push(['take', count]); return query; },
    getMany: async () => [row],
  };
  const repository = new TypeOrmJobRepository({
    createQueryBuilder: () => query,
  });

  const result = await repository.findPage(2, 30, true);

  assert.deepEqual(calls, [
    ['leftJoinAndSelect', 'job.searches', 'allSearches'],
    ['where', 'job.appliedAt IS NOT NULL'],
    ['orderBy', 'job.foundAt', 'DESC'],
    ['addOrderBy', 'job.id', 'DESC'],
    ['skip', 30],
    ['take', 30],
  ]);
  assert.equal(result.total, null);
  assert.equal(result.page, 2);
  assert.equal(result.limit, 30);
  assert.equal(result.totalPages, null);
  assert.equal(result.items[0].id, 31);
});

test('findPage counts offers only when loading the first page', async () => {
  const calls = [];
  const query = {
    leftJoinAndSelect: () => query,
    orderBy: () => query,
    addOrderBy: () => query,
    skip: (count) => { calls.push(['skip', count]); return query; },
    take: (count) => { calls.push(['take', count]); return query; },
    getManyAndCount: async () => [[], 61],
  };
  const repository = new TypeOrmJobRepository({
    createQueryBuilder: () => query,
  });

  const result = await repository.findPage(1, 30);

  assert.deepEqual(calls, [['skip', 0], ['take', 30]]);
  assert.equal(result.total, 61);
  assert.equal(result.totalPages, 3);
});

test('getDashboardStats returns aggregate counts without loading job entities', async () => {
  const queries = [];
  const repository = new TypeOrmJobRepository({
    query: async (sql) => {
      queries.push(sql);
      if (sql.includes('COUNT(*) AS "totalOffers"')) {
        return [{ totalOffers: '4', appliedOffers: '3', rejectedOffers: '1' }];
      }
      return [{
        searchId: '7',
        title: 'Développeur',
        location: 'Lyon',
        totalOffers: '4',
        appliedOffers: '3',
        rejectedOffers: '1',
      }];
    },
  });

  const stats = await repository.getDashboardStats();

  assert.equal(queries.length, 2);
  assert.ok(queries.every((query) => query.includes('COUNT')));
  assert.deepEqual(stats, {
    totalOffers: 4,
    appliedOffers: 3,
    rejectedOffers: 1,
    waitingOffers: 2,
    notAppliedOffers: 1,
    rejectionRate: 33,
    bySearch: [{
      searchId: 7,
      title: 'Développeur',
      location: 'Lyon',
      totalOffers: 4,
      appliedOffers: 3,
      rejectedOffers: 1,
      waitingOffers: 2,
      notAppliedOffers: 1,
    }],
  });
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
    ['innerJoin', 'job.searches', 'matchingSearches', 'matchingSearches.id = :searchId', { searchId: 7 }],
    ['orderBy', 'job.foundAt', 'DESC'],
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
