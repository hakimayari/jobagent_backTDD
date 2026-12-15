const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const YAML = require('yaml');

test('OpenAPI YAML documents every public route and its request contract', () => {
  const contents = fs.readFileSync(path.join(__dirname, '../documentation/openapi.yaml'), 'utf8');
  const spec = YAML.parse(contents);

  assert.equal(spec.openapi, '3.0.0');
  assert.ok(spec.paths['/api/auth/login']?.post, 'Missing POST /api/auth/login');
  assert.ok(spec.paths['/api/auth/me']?.get, 'Missing GET /api/auth/me');
  assert.ok(spec.paths['/api/auth/logout']?.post, 'Missing POST /api/auth/logout');
  assert.equal(spec.components.securitySchemes.jobagentSession.name, 'jobagent_access');
  assert.ok(spec.paths['/api/searches'].get.security.some((entry) => entry.jobagentSession));
  assert.ok(spec.paths['/api/searches']?.get, 'Missing GET /api/searches');
  assert.ok(spec.paths['/api/searches']?.post, 'Missing POST /api/searches');
  assert.ok(spec.paths['/api/searches/{id}/run']?.post, 'Missing POST /api/searches/{id}/run');
  assert.ok(spec.paths['/api/searches/{id}']?.delete, 'Missing DELETE /api/searches/{id}');
  assert.ok(spec.paths['/api/jobs']?.get, 'Missing GET /api/jobs');
  assert.ok(spec.paths['/api/jobs/stats']?.get, 'Missing GET /api/jobs/stats');
  assert.ok(spec.paths['/api/jobs/{id}/application']?.patch, 'Missing PATCH /api/jobs/{id}/application');
  assert.ok(spec.paths['/api/jobs/{id}/rejection']?.patch, 'Missing PATCH /api/jobs/{id}/rejection');
  assert.deepEqual(spec.components.schemas.CreateSearchDto.required, ['title', 'location']);
  assert.deepEqual(spec.components.schemas.UpdateJobApplicationDto.required, ['applied']);
  assert.deepEqual(spec.components.schemas.UpdateJobRejectionDto.required, ['rejected']);
  assert.ok(spec.components.schemas.SearchResponseDto.properties.status.enum.includes('running'));
  assert.ok(Object.hasOwn(spec.components.schemas.JobResponseDto.properties, 'appliedAt'));
  assert.ok(Object.hasOwn(spec.components.schemas.JobResponseDto.properties, 'rejectedAt'));
  assert.ok(Object.hasOwn(spec.components.schemas.JobResponseDto.properties, 'searchIds'));
  assert.ok(Object.hasOwn(spec.components.schemas.JobPageResponseDto.properties, 'items'));
  assert.ok(spec.paths['/api/jobs'].get.parameters.some((parameter) => parameter.name === 'page'));
  assert.ok(spec.paths['/api/jobs'].get.parameters.some((parameter) => parameter.name === 'limit'));
});
