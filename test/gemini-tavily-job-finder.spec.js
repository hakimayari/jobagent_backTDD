const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  buildJobExtractionPrompt,
  parseFoundJobs,
} = require('../dist/adapters/outbound/agent/gemini-job-extractor');
const { withGeminiRetry } = require('../dist/adapters/outbound/agent/gemini-retry');
const { searchTavily } = require('../dist/adapters/outbound/search/tavily-search.adapter');

test('parseFoundJobs accepts job boards but rejects social sites and unknown URLs', () => {
  const sources = [
    { title: 'Careers', url: 'https://careers.acme.example/jobs/1', content: 'Engineer role' },
    { title: 'LinkedIn', url: 'https://linkedin.com/jobs/1', content: 'Engineer role' },
    { title: 'Welcome', url: 'https://www.welcometothejungle.com/fr/companies/acme/jobs/1', content: 'Engineer role' },
    { title: 'Social post', url: 'https://reddit.com/r/jobs/1', content: 'Engineer role' },
  ];
  const results = parseFoundJobs(JSON.stringify([
    { title: 'Développeur', company: 'Acme', url: sources[0].url },
    { title: 'Développeur', company: 'Acme', url: sources[1].url },
    { title: 'Développeur', company: 'Acme', url: sources[2].url },
    { title: 'Développeur', company: 'Acme', url: sources[0].url },
    { title: 'Reddit', company: 'Social', url: sources[3].url },
    { title: 'Inventée', company: 'Elsewhere', url: 'https://elsewhere.example/jobs/9' },
  ]), sources);

  assert.equal(results.length, 3);
  assert.deepEqual(results.map((result) => result.url), sources.slice(0, 3).map((source) => source.url));
});

test('parseFoundJobs rejects malformed Gemini output', () => {
  assert.throws(() => parseFoundJobs('pas du JSON', []), /valid JSON array/i);
});

test('parseFoundJobs keeps distinct offers that share a listing-page URL', () => {
  const listingUrl = 'https://www.hellowork.com/fr-fr/emploi/developpeur-web-lyon.html';
  const jobs = parseFoundJobs(JSON.stringify([
    { title: 'Développeur Javascript', company: 'Thinkproject France', url: listingUrl },
    { title: 'Développeur Node.js', company: 'Silkhom', url: listingUrl },
  ]), [{
    title: 'Emploi Développeur javascript Lyon',
    url: listingUrl,
    content: 'Développeur Javascript H/F · Thinkproject France. Villeurbanne. Alternance. Développeur Nodejs H/F · Silkhom · Lyon 9e. CDI.',
  }]);

  assert.equal(jobs.length, 2);
  assert.deepEqual(jobs.map((job) => job.company), ['Thinkproject France', 'Silkhom']);
});

test('extraction prompt explicitly allows multiple offers from listing pages', () => {
  const prompt = buildJobExtractionPrompt('développeur web', 'Lyon', [{
    title: 'Offres développeur web',
    url: 'https://example.com/jobs',
    content: 'Deux offres de développeur web à Lyon.',
  }]);

  assert.match(prompt, /page de résultats\/liste peut contenir plusieurs offres/i);
  assert.match(prompt, /réutilise exactement l'URL de cette source/i);
  assert.match(prompt, /ne les écarte pas uniquement parce qu'aucune date de publication n'est visible/i);
  assert.match(prompt, /JavaScript ou Node\.js/i);
  assert.match(prompt, /Villeurbanne pour Lyon/i);
  assert.match(prompt, /Entreprise non précisée/i);
});

test('withGeminiRetry retries transient failures up to five attempts with exponential delays', async () => {
  let attempts = 0;
  const delays = [];
  const result = await withGeminiRetry(async () => {
    attempts++;
    if (attempts < 5) {
      const error = new Error('temporarily unavailable');
      error.status = 503;
      throw error;
    }
    return 'success';
  }, async (delay) => delays.push(delay));

  assert.equal(result, 'success');
  assert.equal(attempts, 5);
  assert.deepEqual(delays, [1000, 2000, 4000, 8000]);
});

test('withGeminiRetry does not retry permanent API errors', async () => {
  let attempts = 0;
  const error = new Error('invalid API key');
  error.status = 400;

  await assert.rejects(withGeminiRetry(async () => {
    attempts++;
    throw error;
  }, async () => {}), (caught) => caught === error);

  assert.equal(attempts, 1);
});

test('withGeminiRetry stops after five transient attempts', async () => {
  let attempts = 0;
  const delays = [];
  const error = new Error('service unavailable');
  error.status = 503;

  await assert.rejects(withGeminiRetry(async () => {
    attempts++;
    throw error;
  }, async (delay) => delays.push(delay)), (caught) => caught === error);

  assert.equal(attempts, 5);
  assert.deepEqual(delays, [1000, 2000, 4000, 8000]);
});

test('withGeminiRetry recognizes Gemini UNAVAILABLE response errors', async () => {
  let attempts = 0;
  const providerError = { error: { code: 503, status: 'UNAVAILABLE' } };

  const result = await withGeminiRetry(async () => {
    attempts++;
    if (attempts === 1) throw providerError;
    return 'recovered';
  }, async () => {});

  assert.equal(result, 'recovered');
  assert.equal(attempts, 2);
});

test('searchTavily excludes general social sites but includes job boards', async () => {
  let request;
  const jobBoardDomains = ['linkedin.com', 'welcometothejungle.com'];
  const fetchMock = async (url, options) => {
    request = { url, options };
    return {
      ok: true,
      json: async () => ({
        results: [
          { title: 'Acme careers', url: 'https://careers.acme.example/jobs/1', content: 'Engineer role' },
          { title: 'LinkedIn', url: 'https://linkedin.com/jobs/1', content: 'Engineer role' },
          { title: 'Welcome', url: 'https://www.welcometothejungle.com/fr/companies/acme/jobs/1', content: 'Engineer role' },
          { title: 'Social post', url: 'https://reddit.com/r/jobs/1', content: 'Engineer role' },
          { title: 'More Applications Google Menu principal', url: 'https://www.google.com/search?q=jobs', content: 'More Applications Google Menu principal' },
        ],
      }),
    };
  };

  const results = await searchTavily('test-tavily-key', 'développeur Lyon', fetchMock, jobBoardDomains);
  const body = JSON.parse(request.options.body);

  assert.equal(request.url, 'https://api.tavily.com/search');
  assert.equal(body.api_key, 'test-tavily-key');
  assert.equal(body.search_depth, 'advanced');
  assert.ok(body.exclude_domains.includes('reddit.com'));
  assert.ok(!body.exclude_domains.includes('linkedin.com'));
  assert.ok(!body.exclude_domains.includes('welcometothejungle.com'));
  assert.deepEqual(body.include_domains, jobBoardDomains);
  assert.deepEqual(results.map((result) => result.url), [
    'https://careers.acme.example/jobs/1',
    'https://linkedin.com/jobs/1',
    'https://www.welcometothejungle.com/fr/companies/acme/jobs/1',
  ]);
});

test('searchTavily surfaces provider failures', async () => {
  const fetchMock = async () => ({ ok: false, status: 401, text: async () => 'invalid key' });

  await assert.rejects(
    searchTavily('bad-key', 'développeur Lyon', fetchMock),
    /Tavily search failed \(401\)/,
  );
});
