// The pre-push guard (scripts/githooks/pre-push, copied from bunnys-word-quest a50928c) enforces the
// "pushing is human-only" invariant: it blocks unless ALLOW_PUSH=1 is set for that one invocation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { REPO } from './helpers.mjs';

// On Windows, a bare `bash` can resolve to WSL's System32\bash.exe; use Git Bash when present.
const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe';
const BASH = process.platform === 'win32' && existsSync(GIT_BASH) ? GIT_BASH : 'bash';

function runHook(allowPush) {
  const env = { ...process.env };
  delete env.ALLOW_PUSH;
  if (allowPush !== undefined) env.ALLOW_PUSH = allowPush;
  return spawnSync(BASH, ['scripts/githooks/pre-push', 'origin', 'https://example.invalid/repo.git'],
    { cwd: REPO, env, input: '', encoding: 'utf8' });
}

test('pre-push blocks without ALLOW_PUSH', () => {
  const r = runHook(undefined);
  assert.notEqual(r.status, 0, 'push must be blocked when ALLOW_PUSH is unset');
  assert.match(r.stderr, /pre-push BLOCKED/);
});

test('pre-push blocks any ALLOW_PUSH value other than 1', () => {
  for (const v of ['', '0', 'true', 'yes', ' 1']) {
    assert.notEqual(runHook(v).status, 0, `ALLOW_PUSH=${JSON.stringify(v)} must not unlock the push`);
  }
});

test('pre-push is checked out with LF (no extension, so *.sh eol=lf does not cover it)', () => {
  const r = spawnSync('git', ['check-attr', 'eol', '--', 'scripts/githooks/pre-push'], { cwd: REPO, encoding: 'utf8' });
  assert.match(r.stdout, /eol: lf$/m, 'a CRLF checkout would make bash fail and block every push');
});

test('pre-push allows the push with ALLOW_PUSH=1', () => {
  const r = runHook('1');
  assert.equal(r.status, 0, r.stderr);
});
