---
name: backend-tdd
description: Develop and refactor JobAgent backend behavior with a focused red-green-refactor loop and the existing Node.js test runner.
---

# JobAgent backend: TDD

Use this skill for backend features, bug fixes, and architecture changes.

## Test workflow

1. Identify the observable behavior and its owning application service or adapter.
2. Add the smallest test that demonstrates the requirement or regression before implementing it.
3. Run `npm test` from `backend/`. It builds the TypeScript source and runs the JavaScript specs with Node's built-in test runner.
4. Implement only enough to make the failing test pass.
5. Refactor while keeping the tests green, then rerun `npm test`.

The test command is `npm run build && node --test test/*.spec.js`. JavaScript specs import the compiled output from `backend/dist/`; add specs under `backend/test/` and keep source files under `backend/src/`.

## What to test

- Test application behavior through its public methods and mocked ports; do not require a live PostgreSQL server or Anthropic API for unit tests.
- Cover important success and failure outcomes: search normalization/reuse, concurrent-run locking, unique job persistence, and transitions to completed/error status.
- Test external response parsing at its boundary, including malformed output and rejected sources.
- Assert observable interactions and outcomes, not implementation details such as private methods or framework internals.
- Keep mocks minimal and faithful to the port interfaces.

Example pattern:

```js
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { SearchApplicationService } = require('../dist/application/search-application.service');

test('records an agent failure on the search', async () => {
  const events = [];
  const searches = {
    markRunning: async () => true,
    findById: async () => ({ id: 1, title: 'Engineer', location: 'Lyon' }),
    markFailed: async (id, at, message) => events.push([id, message]),
  };
  const jobs = { saveIfNew: async () => {} };
  const finder = { findJobs: async () => { throw new Error('provider unavailable'); } };
  const logger = { log() {}, error() {} };
  const service = new SearchApplicationService(searches, jobs, finder, logger);

  await service.runSearch(1);

  assert.deepEqual(events, [[1, 'provider unavailable']]);
});
```

For HTTP validation, TypeORM queries, or cron wiring, add integration tests only when the behavior cannot be established through the application service or a focused adapter test. Never make a unit test depend on production credentials, a real API call, or a developer's local database.
