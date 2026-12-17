const assert = require('node:assert/strict');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { scanRef } = require('../scripts/check-sensitive-push.cjs');

function createRepository(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'jobagent-secret-scan-'));
  const git = (...args) => execFileSync('git', args, { cwd: directory, stdio: 'ignore' });
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  git('init', '-q');
  git('config', 'user.name', 'Secret scan test');
  git('config', 'user.email', 'secret-scan@example.test');
  fs.writeFileSync(path.join(directory, 'README.md'), 'safe\n');
  git('add', 'README.md');
  git('commit', '-qm', 'base');
  const base = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: directory, encoding: 'utf8' }).trim();

  return {
    directory,
    base,
    commitFile(file, contents) {
      const target = path.join(directory, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, contents);
      git('add', '--', file);
      git('commit', '-qm', `add ${file}`);
      return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: directory, encoding: 'utf8' }).trim();
    },
    removeFile(file) {
      git('rm', '-q', '--', file);
      git('commit', '-qm', `remove ${file}`);
      return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: directory, encoding: 'utf8' }).trim();
    },
  };
}

test('scanRef blocks environment files committed for pushing', (t) => {
  const repository = createRepository(t);
  const contents = ['DATABASE_URL=', 'postgres://example\n'].join('');
  const pushedCommit = repository.commitFile('.env', contents);

  const findings = scanRef(pushedCommit, repository.base, repository.directory);

  assert.deepEqual(findings.map(({ path: file, reason }) => ({ path: file, reason })), [
    { path: '.env', reason: 'sensitive filename' },
  ]);
});

test('scanRef detects credential-like assignments in ordinary source files', (t) => {
  const repository = createRepository(t);
  const fakeKey = 'notARealCredential123456789';
  const source = ['export const ANTHROPIC_API_KEY = "', fakeKey, '";\n'].join('');
  const pushedCommit = repository.commitFile('src/config.ts', source);

  const findings = scanRef(pushedCommit, repository.base, repository.directory);

  assert.equal(findings.length, 1);
  assert.equal(findings[0].path, 'src/config.ts');
  assert.equal(findings[0].reason, 'credential-like value');
});

test('scanRef detects credentials in package manager configuration files', (t) => {
  const repository = createRepository(t);
  const fixtureValue = 'notARealPackageToken123456789';
  const config = ['//registry.npmjs.org/:_authToken=', fixtureValue, '\n'].join('');
  const pushedCommit = repository.commitFile('.npmrc', config);

  const findings = scanRef(pushedCommit, repository.base, repository.directory);

  assert.equal(findings.length, 1);
  assert.equal(findings[0].path, '.npmrc');
  assert.equal(findings[0].reason, 'credential-like value');
});

test('scanRef catches a sensitive file even when a later commit deletes it', (t) => {
  const repository = createRepository(t);
  repository.commitFile('.env.production', 'TAVILY_API_KEY=example-placeholder\n');
  const pushedCommit = repository.removeFile('.env.production');

  const findings = scanRef(pushedCommit, repository.base, repository.directory);

  assert.equal(findings.length, 1);
  assert.equal(findings[0].path, '.env.production');
});

test('scanRef allows documented environment examples with placeholder values', (t) => {
  const repository = createRepository(t);
  const pushedCommit = repository.commitFile(
    '.env.example',
    'ANTHROPIC_API_KEY=your-anthropic-api-key\n',
  );

  assert.deepEqual(scanRef(pushedCommit, repository.base, repository.directory), []);
});

test('scanRef allows empty environment placeholders followed by other variables', (t) => {
  const repository = createRepository(t);
  const template = ['JWT_SECRET=', 'DB_PASSWORD=', 'GEMINI_API_KEY=', ''].join('\n');
  const pushedCommit = repository.commitFile(
    '.env.example',
    template,
  );

  assert.deepEqual(scanRef(pushedCommit, repository.base, repository.directory), []);
});

test('scanRef allows known credential fixtures only in test sources', (t) => {
  const repository = createRepository(t);
  const fixture = [
    'const password = "',
    'valid-password',
    '";\nconst password = "',
    'wrong-password',
    '";\nconst password = "',
    'a sufficiently long ',
    'password',
    '";\nconst token = "',
    'invalid-',
    'token',
    '";\n',
  ].join('');
  repository.commitFile('test/login.spec.js', fixture);
  const pushedCommit = repository.commitFile(
    'src/config.ts',
    ['const password = "', 'valid-password', '";\n'].join(''),
  );

  const findings = scanRef(pushedCommit, repository.base, repository.directory);

  assert.equal(findings.length, 1);
  assert.equal(findings[0].path, 'src/config.ts');
});

test('scanRef allows generated and hashed reset tokens in application code', (t) => {
  const repository = createRepository(t);
  const generatedToken = [
    'const token = random',
    "Bytes(32).toString('base64url');",
  ].join('');
  const hashedToken = ['const tokenHash = this.hash', 'Token(token);'].join('');
  const pushedCommit = repository.commitFile(
    'src/password-reset.ts',
    [generatedToken, hashedToken].join('\n'),
  );

  assert.deepEqual(scanRef(pushedCommit, repository.base, repository.directory), []);
});

test('scanRef allows configuration lookups and environment substitutions', (t) => {
  const repository = createRepository(t);
  repository.commitFile(
    'src/config.ts',
    [
      "const secret = config.get<string>('JWT_SECRET');",
      "const password = c.get<string>('DB_PASSWORD');",
      'const token = this.getCookie(request.headers.cookie, SESSION_COOKIE);',
    ].join('\n'),
  );
  const compose = [
    'POSTGRES_PASSWORD: ${DB_',
    'PASSWORD:-job',
    'agent}\n',
  ].join('');
  const pushedCommit = repository.commitFile('docker-compose.yml', compose);

  assert.deepEqual(scanRef(pushedCommit, repository.base, repository.directory), []);
});

test('scanRef still blocks an actual credential placed in an example file', (t) => {
  const repository = createRepository(t);
  const fakeKey = 'notARealCredential123456789';
  const pushedCommit = repository.commitFile(
    '.env.example',
    ['ANTHROPIC_API_KEY=', fakeKey, '\n'].join(''),
  );

  const findings = scanRef(pushedCommit, repository.base, repository.directory);

  assert.equal(findings.length, 1);
  assert.equal(findings[0].reason, 'credential-like value');
});

test('the installed pre-push hook blocks a push containing a sensitive file', (t) => {
  const repository = createRepository(t);
  const pushedCommit = repository.commitFile('.env.production', 'DATABASE_URL=private\n');
  const projectRoot = path.resolve(__dirname, '..');
  const hooksDirectory = path.join(repository.directory, '.githooks');
  const scriptsDirectory = path.join(repository.directory, 'scripts');
  fs.mkdirSync(hooksDirectory);
  fs.mkdirSync(scriptsDirectory);
  fs.copyFileSync(path.join(projectRoot, '.githooks', 'pre-push'), path.join(hooksDirectory, 'pre-push'));
  fs.copyFileSync(
    path.join(projectRoot, 'scripts', 'check-sensitive-push.cjs'),
    path.join(scriptsDirectory, 'check-sensitive-push.cjs'),
  );
  execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: repository.directory });

  const result = spawnSync('git', ['hook', 'run', 'pre-push'], {
    cwd: repository.directory,
    encoding: 'utf8',
    input: `refs/heads/main ${pushedCommit} refs/heads/main ${repository.base}\n`,
  });

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout + result.stderr, /Push bloqué/);
  assert.match(result.stdout + result.stderr, /DATABASE_URL|sensitive filename/);
});

test('the scanner does not flag its own rules, tests, or hook documentation', (t) => {
  const repository = createRepository(t);
  const projectRoot = path.resolve(__dirname, '..');
  const files = [
    '.githooks/pre-push',
    '.github/skills/pre-push-tests/SKILL.md',
    'scripts/check-sensitive-push.cjs',
    'test/check-sensitive-push.spec.js',
  ];

  for (const file of files) {
    const target = path.join(repository.directory, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(projectRoot, file), target);
  }
  execFileSync('git', ['add', '-A'], { cwd: repository.directory });
  execFileSync('git', ['commit', '-qm', 'add secret scan checks'], { cwd: repository.directory });
  const pushedCommit = execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: repository.directory,
    encoding: 'utf8',
  }).trim();

  assert.deepEqual(scanRef(pushedCommit, repository.base, repository.directory), []);
});
