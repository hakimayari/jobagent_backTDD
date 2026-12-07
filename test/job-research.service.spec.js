const assert = require('node:assert/strict');
const { test } = require('node:test');
const { JobResearchService } = require('../dist/application/job-research.service');

test('searches career sites and job boards, then extracts offers from both result sets', async () => {
  const queries = [];
  const includeDomains = [];
  let extractedSources = [];
  const search = {
    search: async (query, domains) => {
      queries.push(query);
      includeDomains.push(domains);
      return [{ title: query, url: `https://jobs.example/${queries.length}`, content: 'Offer details' }];
    },
  };
  const extraction = {
    extractJobs: async (_title, _location, sources) => {
      extractedSources = sources;
      return [];
    },
  };
  const service = new JobResearchService(search, extraction);

  await service.findJobs('développeur web', 'Lyon');

  assert.equal(queries.length, 2);
  assert.match(queries[0], /carrière|careers/i);
  assert.match(queries[1], /offre emploi/i);
  assert.ok(queries[0].includes('"développeur web"'));
  assert.ok(queries[0].includes('"Lyon"'));
  assert.ok(queries[1].includes('"développeur web"'));
  assert.ok(queries[1].includes('"Lyon"'));
  assert.equal(includeDomains[0], undefined);
  assert.ok(includeDomains[1].includes('linkedin.com'));
  assert.ok(includeDomains[1].includes('welcometothejungle.com'));
  assert.equal(extractedSources.length, 2);
});
