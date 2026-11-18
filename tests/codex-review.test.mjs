// scripts/codex-review.sh must FAIL CLOSED (docs/codex-review-setup.md): only a reviewer that
// exits 0 and ends with exactly one "VERDICT: PASS" passes. Drives the real script with a fake
// reviewer (tests/fixtures/fake-reviewer.mjs) and a temp log dir (REVIEW_LOG_DIR).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { REPO } from './helpers.mjs';
import { PROFILE_ROOT, PLACEHOLDER } from '../scripts/personal-paths.mjs';

// On Windows, a bare `bash` can resolve to WSL's System32\bash.exe; use Git Bash when present.
const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe';
const BASH = process.platform === 'win32' && existsSync(GIT_BASH) ? GIT_BASH : 'bash';
const fwd = (p) => p.replace(/\\/g, '/');

function review({ args = ['--base', 'HEAD'], env = {} } = {}) {
  const logDir = mkdtempSync(path.join(tmpdir(), 'bmq-review-'));
  try {
    const r = spawnSync(BASH, ['scripts/codex-review.sh', ...args], {
      cwd: REPO,
      encoding: 'utf8',
      env: {
        ...process.env,
        REVIEW_CMD: 'node tests/fixtures/fake-reviewer.mjs',
        REVIEW_LOG_DIR: fwd(logDir),
        ...env,
      },
    });
    const logs = readdirSync(logDir);
    const log = logs.length ? readFileSync(path.join(logDir, logs[0]), 'utf8') : null;
    const lastLine = r.stdout.trim().split(/\r?\n/).pop();
    return { code: r.status, stdout: r.stdout, stderr: r.stderr, lastLine, log, logs };
  } finally {
    rmSync(logDir, { recursive: true, force: true });
  }
}

const MSG = 'Looks good.\n\nVERDICT: PASS\n';

test('clean PASS: exit 0, log = header + final message', () => {
  const r = review({ env: { FAKE_REVIEW: MSG } });
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.lastLine, 'VERDICT: PASS');
  assert.equal(r.logs.length, 1);
  assert.match(r.log, /^# Adversarial review — \d{8}-\d{6}\n/);
  assert.match(r.log, /- base: `HEAD`/);
  assert.match(r.log, /- reviewer: `node tests\/fixtures\/fake-reviewer\.mjs` \(exit 0\)/);
  assert.ok(r.log.endsWith(MSG), r.log);
});

test('FAIL with a numbered list: exit 1, VERDICT: FAIL', () => {
  const r = review({ env: { FAKE_REVIEW: 'Broken.\n\nVERDICT: FAIL\n1. thing\n2. other\n' } });
  assert.equal(r.code, 1);
  assert.equal(r.lastLine, 'VERDICT: FAIL');
});

const rejected = [
  ['reviewer exits non-zero after printing PASS', { FAKE_REVIEW: MSG, FAKE_EXIT: '7' }, /reviewer exited 7/],
  ['conflicting FAIL then PASS', { FAKE_REVIEW: 'VERDICT: FAIL\n1. x\nVERDICT: PASS\n' }, /exactly one VERDICT line, found 2/],
  ['"VERDICT: PASS with unresolved blockers"', { FAKE_REVIEW: 'VERDICT: PASS with unresolved blockers\n' }, /malformed verdict/],
  ['text after VERDICT: PASS', { FAKE_REVIEW: 'VERDICT: PASS\nbut also one blocker\n' }, /text after VERDICT: PASS/],
  ['no verdict at all', { FAKE_REVIEW: 'I reviewed it.\n' }, /found 0/],
  ['empty reply', { FAKE_REVIEW: '' }, /found 0/],
];
for (const [name, env, reason] of rejected) {
  test(`rejects: ${name}`, () => {
    const r = review({ env });
    assert.equal(r.code, 1, `expected FAIL for ${name}`);
    assert.match(r.lastLine, /^VERDICT: FAIL/);
    assert.match(r.stdout + r.stderr, reason);
  });
}

test('a crashed reviewer surfaces its stderr tail on the terminal, redacted, not in the log', () => {
  const err = `fatal: quota exceeded\nsee C:\\${PROFILE_ROOT}\\someone\\.codex\\log\n`;
  const r = review({ env: { FAKE_REVIEW: '', FAKE_EXIT: '1', FAKE_STDERR: err } });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /reviewer stderr \(last 20 lines/);
  assert.match(r.stderr, /fatal: quota exceeded/);
  assert.ok(!r.stderr.includes('someone'), r.stderr);
  assert.ok(!r.log.includes('quota exceeded'), r.log);
});

test('untracked files with non-ASCII names reach the reviewer verbatim; empty files are not "binary"', () => {
  // git C-quotes non-ASCII names unless -z is used; the script must still read the real file.
  const tag = `${process.pid}-${Date.now()}`;
  const uni = `tests/ændring-øvelse-${tag}.md`;
  const empty = `tests/empty-${tag}.md`;
  const work = mkdtempSync(path.join(tmpdir(), 'bmq-prompt-'));
  const promptFile = path.join(work, 'prompt.txt');
  try {
    writeFileSync(path.join(REPO, uni), `unique-content-${tag}\n`);
    writeFileSync(path.join(REPO, empty), '');
    const r = review({ env: { FAKE_REVIEW: MSG, FAKE_PROMPT_FILE: fwd(promptFile) } });
    assert.equal(r.code, 0, r.stderr);
    // Headers are matched at line START: the captured diff may contain this very test file,
    // whose diff lines (prefixed "+") quote these header strings.
    const lines = readFileSync(promptFile, 'utf8').split(/\r?\n/);
    assert.ok(lines.includes(`=== NEW FILE: ${uni} ===`), 'non-ASCII file header missing');
    assert.ok(lines.includes(`+unique-content-${tag}`), 'non-ASCII file content missing');
    assert.ok(lines.includes(`=== NEW FILE (empty): ${empty} ===`), 'empty file mislabelled');
    const binary = lines.filter((l) => l.startsWith('=== NEW BINARY FILE (omitted): tests/'));
    assert.deepEqual(binary, [], 'a text file was reported as binary');
  } finally {
    rmSync(path.join(REPO, uni), { force: true });
    rmSync(path.join(REPO, empty), { force: true });
    rmSync(work, { recursive: true, force: true });
  }
});

test('invalid --base aborts before the reviewer runs and writes no log', () => {
  const marker = path.join(mkdtempSync(path.join(tmpdir(), 'bmq-marker-')), 'ran');
  const r = review({ args: ['--base', 'no-such-ref-xyz'], env: { FAKE_REVIEW: MSG, FAKE_MARKER: fwd(marker) } });
  assert.equal(r.code, 1);
  assert.match(r.stdout, /VERDICT: FAIL .*not a valid commit/);
  assert.equal(existsSync(marker), false, 'reviewer must not run');
  assert.deepEqual(r.logs, []);
  rmSync(path.dirname(marker), { recursive: true, force: true });
});

test('unknown argument and bare --base are errors, not ignored', () => {
  for (const args of [['--bsae', 'main'], ['--base'], ['main']]) {
    const r = review({ args, env: { FAKE_REVIEW: MSG } });
    assert.equal(r.code, 1, `args ${args.join(' ')}`);
    assert.match(r.lastLine, /^VERDICT: FAIL/);
  }
});

test('final-message file wins over stdout: the transcript never reaches the log', () => {
  const r = review({
    env: { FAKE_MODE: 'file', FAKE_REVIEW: MSG, FAKE_NOISE: 'TRANSCRIPT: loaded skill X\nVERDICT: FAIL\n' },
  });
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!r.log.includes('TRANSCRIPT'), r.log);
  assert.ok(r.log.endsWith(MSG));
});

test('user-profile paths in the reviewer reply are redacted in the saved log', () => {
  const leaked = `C:\\${PROFILE_ROOT}\\someone\\repo\\file.mjs`;
  const r = review({ env: { FAKE_REVIEW: `See ${leaked}:3.\n\nVERDICT: PASS\n` } });
  assert.equal(r.code, 0, r.stderr);
  assert.ok(!r.log.includes('someone'), r.log);
  assert.ok(r.log.includes(PLACEHOLDER));
});
