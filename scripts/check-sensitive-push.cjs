const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ZERO_SHA = '0000000000000000000000000000000000000000';
const MAX_BLOB_SIZE = 64 * 1024 * 1024;
const LOCAL_DB_PASSWORD_SUBSTITUTION = '${DB_' + 'PASSWORD:-jobagent}';
const TEST_CREDENTIAL_FIXTURES = new Set([
  'valid-password',
  'wrong-password',
  'a-long-password',
  'a sufficiently long password',
  'invalid-token',
  'one-time-token',
]);
const PLACEHOLDER_VALUE = /^(?:your|example|sample|placeholder|replace|change[-_]?me|dummy|fake|xxx)(?:[-_].*)?$|^(?:process\.env|import\.meta\.env|env\.|config\.)/i;
const SECRET_PATTERNS = [
  { reason: 'private key material', pattern: /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/i },
  { reason: 'AWS credential', pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { reason: 'GitHub token', pattern: /\b(?:gh[pousr]_[A-Za-z0-9_]{30,}|github_pat_[A-Za-z0-9_]{50,})\b/ },
  { reason: 'GitLab token', pattern: /\bglpat-[A-Za-z0-9_-]{20,}\b/ },
  { reason: 'npm token', pattern: /\bnpm_[A-Za-z0-9]{36}\b/ },
  { reason: 'Google API key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { reason: 'OpenAI API key', pattern: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/ },
  { reason: 'Stripe key', pattern: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/ },
  { reason: 'Slack token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { reason: 'database credential', pattern: /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s/@]+:([^@\s/]{8,})@/i },
  { reason: 'bearer token', pattern: /\bBearer\s+([A-Za-z0-9._~+/-]{24,})/i },
];
const ASSIGNMENT_PATTERN = /(?:^|[^A-Za-z0-9])(?:[A-Z0-9_]*(?:API[_-]?KEY|SECRET(?:[_-]?KEY|[_-]?KEY_BASE)?|TOKEN|PASSWORD|PRIVATE[_-]?KEY|ACCESS[_-]?KEY(?:[_-]?ID)?|ACCOUNT[_-]?KEY|DATABASE_URL|CONNECTION_STRING|AUTH[_-]?TOKEN)|api[_-]?key|client[_-]?secret|access[_-]?token|auth[_-]?token)\b[ \t]*[:=][ \t]*["']?([^\s"'`,;]{12,})/gi;

function runGit(args, cwd, encoding = 'utf8') {
  return execFileSync('git', args, {
    cwd,
    encoding,
    maxBuffer: MAX_BLOB_SIZE,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function sensitivePathReason(filePath) {
  const basename = path.posix.basename(filePath).toLowerCase();
  if (
    (basename === '.env' || basename === '.envrc' || basename.startsWith('.env.'))
    && !/(?:^|\.)(?:example|sample|template|dist)(?:\.|$)/i.test(basename)
  ) {
    return 'sensitive filename';
  }
  if (/^(?:id_(?:rsa|dsa|ecdsa|ed25519)|.*\.(?:pem|p12|pfx|jks|keystore|key))$/i.test(basename)) {
    return 'private key filename';
  }
  if (
    /^(?:credentials(?:[-_.].*)?|service[-_.]?account(?:[-_.].*)?|firebase-adminsdk.*)\.json$/i.test(basename)
    && !/(?:^|\.)(?:example|sample|template|dist)(?:\.|$)/i.test(basename)
  ) {
    return 'credential file';
  }
  return null;
}

function hasPlaceholderValue(value, filePath) {
  const normalized = value.replace(/^['"]|['"]$/g, '');
  return PLACEHOLDER_VALUE.test(normalized)
    || (filePath.startsWith('test/') && TEST_CREDENTIAL_FIXTURES.has(normalized))
    || normalized === LOCAL_DB_PASSWORD_SUBSTITUTION
    || /^(?:randomBytes\(\d+\)\.toString\(|this\.hashToken\()/i.test(normalized)
    || /^c\.get(?:<[^>]+>)?\(/i.test(normalized)
    || /^this\.getCookie\(/i.test(normalized);
}

function scanContent(buffer, filePath) {
  if (buffer.includes(0)) return null;
  const content = buffer.toString('utf8');

  for (const { reason, pattern } of SECRET_PATTERNS) {
    const match = pattern.exec(content);
    pattern.lastIndex = 0;
    if (match && !hasPlaceholderValue(match[1] ?? match[0], filePath)) return reason;
  }

  ASSIGNMENT_PATTERN.lastIndex = 0;
  let match;
  while ((match = ASSIGNMENT_PATTERN.exec(content)) !== null) {
    if (!hasPlaceholderValue(match[1], filePath)) return 'credential-like value';
  }
  ASSIGNMENT_PATTERN.lastIndex = 0;
  return null;
}

function scanRef(localSha, remoteSha, cwd = process.cwd()) {
  if (!localSha || /^0+$/.test(localSha)) return [];

  const revisions = ['rev-list', '--reverse', localSha];
  if (remoteSha && !/^0+$/.test(remoteSha)) revisions.push('--not', remoteSha);
  const commits = runGit(revisions, cwd).trim().split(/\r?\n/).filter(Boolean);
  const findings = [];

  for (const commit of commits) {
    const changedPaths = runGit([
      'diff-tree',
      '--root',
      '--no-commit-id',
      '--name-only',
      '--diff-filter=ACMRT',
      '-r',
      '-z',
      commit,
    ], cwd, 'buffer').toString('utf8').split('\0').filter(Boolean);

    for (const filePath of changedPaths) {
      const pathReason = sensitivePathReason(filePath);
      if (pathReason) {
        findings.push({ commit, path: filePath, reason: pathReason });
        continue;
      }

      const content = runGit(['show', `${commit}:${filePath}`], cwd, 'buffer');
      const contentReason = scanContent(content, filePath);
      if (contentReason) findings.push({ commit, path: filePath, reason: contentReason });
    }
  }

  return findings;
}

function readPushRefs(input, cwd) {
  const refs = input.trim().split(/\r?\n/).filter(Boolean).map((line) => line.trim().split(/\s+/));
  if (refs.length) return refs.map(([, localSha, , remoteSha]) => ({ localSha, remoteSha }));

  const localSha = runGit(['rev-parse', 'HEAD'], cwd).trim();
  let remoteSha = ZERO_SHA;
  try {
    remoteSha = runGit(['rev-parse', '--verify', '@{u}'], cwd).trim();
  } catch {
    // A branch without an upstream will publish its complete reachable history.
  }
  return [{ localSha, remoteSha }];
}

function main() {
  const cwd = process.cwd();
  const refs = readPushRefs(fs.readFileSync(0, 'utf8'), cwd);
  const findings = [];
  const seen = new Set();

  for (const { localSha, remoteSha } of refs) {
    for (const finding of scanRef(localSha, remoteSha, cwd)) {
      const key = `${finding.commit}:${finding.path}:${finding.reason}`;
      if (!seen.has(key)) {
        seen.add(key);
        findings.push(finding);
      }
    }
  }

  if (findings.length) {
    console.error('[secret-scan] Push bloqué : des fichiers ou valeurs sensibles sont présents dans les commits envoyés.');
    for (const finding of findings) {
      console.error(`- ${finding.reason} dans ${finding.path} (commit ${finding.commit.slice(0, 8)})`);
    }
    console.error('[secret-scan] Retire les données des commits concernés, puis révoque toute clé déjà exposée.');
    process.exitCode = 1;
    return;
  }

  console.log('[secret-scan] Aucun fichier ou motif de secret détecté dans les commits envoyés.');
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error('[secret-scan] Vérification impossible ; push bloqué.', error.message);
    process.exitCode = 1;
  }
}

module.exports = { scanRef };
