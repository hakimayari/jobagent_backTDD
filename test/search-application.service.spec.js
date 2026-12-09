const assert = require('node:assert/strict');
const { test } = require('node:test');
const { SearchApplicationService } = require('../dist/application/search-application.service');

function createHarness(overrides = {}) {
  const search = {
    id: 7,
    title: 'Développeur',
    location: 'Lyon',
    status: 'idle',
    lastRunAt: null,
    lastError: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };
  const savedJobs = [];
  const searches = {
    findAll: async () => [search],
    findById: async () => search,
    findByTitleAndLocation: async () => null,
    create: async (title, location) => ({ ...search, title, location }),
    markRunning: async () => true,
    markCompleted: async () => {},
    markFailed: async () => {},
    delete: async () => {},
    resetRunning: async () => {},
    ...overrides.searches,
  };
  const jobs = {
    saveIfNew: async (searchId, job) => {
      savedJobs.push({ searchId, ...job });
      return true;
    },
    findAll: async () => savedJobs,
    ...overrides.jobs,
  };
  const finder = {
    findJobs: async () => [],
    ...overrides.finder,
  };
  const logger = { log() {}, error() {} };
  return {
    service: new SearchApplicationService(searches, jobs, finder, logger),
    search,
    savedJobs,
    searches,
    jobs,
    finder,
  };
}

test('createSearch trims values, reuses an existing search, and starts it', async () => {
  const existing = { id: 7, title: 'Développeur', location: 'Lyon' };
  const started = [];
  const { service } = createHarness({
    searches: {
      findByTitleAndLocation: async () => existing,
      markRunning: async (id) => { started.push(id); return false; },
      findById: async () => existing,
    },
  });

  const result = await service.createSearch('  Développeur  ', ' Lyon ');

  assert.equal(result, existing);
  assert.deepEqual(started, [7]);
});

test('runSearch keeps distinct offers from one listing page and removes exact duplicates', async () => {
  const events = [];
  const offer = { title: 'Ingénieur', company: 'Acme', url: 'https://acme.example/jobs/1' };
  const secondOffer = { title: 'Développeur', company: 'Example', url: offer.url };
  const { service, savedJobs } = createHarness({
    searches: {
      markRunning: async () => true,
      markCompleted: async (id) => events.push(['completed', id]),
    },
    finder: { findJobs: async () => [offer, offer, secondOffer] },
    jobs: {
      saveIfNew: async (searchId, job) => {
        events.push(['saved', searchId, job.title, job.url]);
        savedJobs.push({ searchId, ...job });
        return true;
      },
    },
  });

  await service.runSearch(7);

  assert.deepEqual(events, [
    ['saved', 7, offer.title, offer.url],
    ['saved', 7, secondOffer.title, secondOffer.url],
    ['completed', 7],
  ]);
});

test('runSearch normalizes title and location casing before searching', async () => {
  const search = {
    id: 7,
    title: 'DÉVELOPPEUR WEB',
    location: 'LYON',
    status: 'idle',
    lastRunAt: null,
    lastError: null,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };
  const finderInputs = [];
  const { service } = createHarness({
    searches: {
      findById: async () => search,
      markRunning: async () => true,
    },
    finder: {
      findJobs: async (title, location) => {
        finderInputs.push([title, location]);
        return [];
      },
    },
  });

  await service.runSearch(7);

  assert.deepEqual(finderInputs, [['développeur web', 'lyon']]);
});

test('job application status can be marked and cleared', async () => {
  const updates = [];
  const job = { id: 12, title: 'Développeur', company: 'Acme', url: 'https://acme.example/job' };
  const { service } = createHarness({
    jobs: {
      updateApplicationStatus: async (id, appliedAt) => {
        updates.push({ id, appliedAt });
        return { ...job, appliedAt };
      },
    },
  });

  const applied = await service.setJobApplicationStatus(12, true);
  const unapplied = await service.setJobApplicationStatus(12, false);

  assert.equal(updates[0].id, 12);
  assert.ok(updates[0].appliedAt instanceof Date);
  assert.equal(applied.appliedAt, updates[0].appliedAt);
  assert.equal(updates[1].appliedAt, null);
  assert.equal(unapplied.appliedAt, null);
});

test('job rejection status can be marked and cleared', async () => {
  const updates = [];
  const job = { id: 12, title: 'Développeur', company: 'Acme', url: 'https://acme.example/job' };
  const { service } = createHarness({
    jobs: {
      updateRejectionStatus: async (id, rejectedAt) => {
        updates.push({ id, rejectedAt });
        return { ...job, appliedAt: new Date('2026-12-02T10:00:00Z'), rejectedAt };
      },
    },
  });

  const rejected = await service.setJobRejectionStatus(12, true);
  const unmarked = await service.setJobRejectionStatus(12, false);

  assert.equal(updates[0].id, 12);
  assert.ok(updates[0].rejectedAt instanceof Date);
  assert.equal(rejected.rejectedAt, updates[0].rejectedAt);
  assert.equal(updates[1].rejectedAt, null);
  assert.equal(unmarked.rejectedAt, null);
});

test('listAllJobsPage delegates pagination and filters to the job repository', async () => {
  const request = { page: 2, limit: 30, appliedOnly: true };
  let actualRequest;
  const { service } = createHarness({
    jobs: {
      findPage: async (page, limit, appliedOnly) => {
        actualRequest = { page, limit, appliedOnly };
        return { items: [], total: 0, page, limit, totalPages: 1 };
      },
    },
  });

  const result = await service.listAllJobsPage(request.page, request.limit, request.appliedOnly);

  assert.deepEqual(actualRequest, request);
  assert.deepEqual(result, { items: [], total: 0, page: 2, limit: 30, totalPages: 1 });
});

test('getDashboardStats delegates to aggregated repository data', async () => {
  const stats = {
    totalOffers: 0,
    appliedOffers: 0,
    rejectedOffers: 0,
    waitingOffers: 0,
    notAppliedOffers: 0,
    rejectionRate: 0,
    bySearch: [],
  };
  const { service } = createHarness({
    jobs: { getDashboardStats: async () => stats },
  });

  assert.equal(await service.getDashboardStats(), stats);
});

test('runSearch records finder failures instead of reporting success', async () => {
  const failure = new Error('Gemini unavailable');
  const events = [];
  const { service } = createHarness({
    searches: {
      markRunning: async () => true,
      markFailed: async (id, at, message) => events.push(['failed', id, message]),
    },
    finder: { findJobs: async () => { throw failure; } },
  });

  await service.runSearch(7);

  assert.deepEqual(events, [['failed', 7, 'Gemini unavailable']]);
});
