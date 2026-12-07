const assert = require('node:assert/strict');
const { test } = require('node:test');
const { TypeOrmSearchRepository } = require('../dist/adapters/outbound/persistence/typeorm-search.repository');
const { SearchEntity } = require('../dist/adapters/outbound/persistence/typeorm.entities');

test('delete keeps offers linked to another search and removes the selected search transactionally', async () => {
  const events = [];
  const manager = {
    query: async (sql, parameters) => events.push(['query', sql, parameters]),
    delete: async (entity, id) => events.push(['delete', entity, id]),
  };
  const repository = new TypeOrmSearchRepository({
    manager: {
      transaction: async (operation) => {
        events.push(['begin']);
        await operation(manager);
        events.push(['commit']);
      },
    },
  });

  await repository.delete(7);

  assert.equal(events[0][0], 'begin');
  assert.equal(events[1][0], 'query');
  assert.match(events[1][1], /UPDATE "job_entity"/);
  assert.deepEqual(events[1][2], [7]);
  assert.deepEqual(events[2], ['delete', SearchEntity, 7]);
  assert.deepEqual(events[3], ['commit']);
});
