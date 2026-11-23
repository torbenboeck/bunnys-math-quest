// The write-safety hooks (.codex/ and .claude/, copied from bunnys-word-quest 11b0696) must stay
// wired and fail-closed: runs scripts/smoke-codex-hooks.sh, which exercises every block/allow case.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { REPO } from './helpers.mjs';
import { findPersonalPath } from '../scripts/personal-paths.mjs';

// On Windows, a bare `bash` can resolve to WSL's System32\bash.exe; use Git Bash when present.
const GIT_BASH = 'C:\\Program Files\\Git\\bin\\bash.exe';
const BASH = process.platform === 'win32' && existsSync(GIT_BASH) ? GIT_BASH : 'bash';

test('.codex/hooks.json runs each hook with a repo-relative command', () => {
  const raw = readFileSync(path.join(REPO, '.codex', 'hooks.json'), 'utf8');
  assert.equal(findPersonalPath(raw), null, 'no user-profile path in hooks.json');
  const commands = JSON.parse(raw).hooks.PreToolUse.flatMap((m) => m.hooks.map((h) => h.command));
  assert.deepEqual(commands, ['bash .codex/hooks/pre_tool_bash.sh', 'bash .codex/hooks/pre_tool_write.sh']);
});

test('shared hook files are identical and the write hook has no mount-path allowance', () => {
  const read = (dir, f) => readFileSync(path.join(REPO, dir, 'hooks', f), 'utf8').replace(/\r\n/g, '\n');
  for (const f of ['_lib.sh', 'payload.mjs', 'pre_tool_write.sh']) {
    assert.equal(read('.claude', f), read('.codex', f), `.claude and .codex ${f} must stay identical`);
  }
  assert.doesNotMatch(read('.codex', 'pre_tool_write.sh'), /\*\/sessions\/\*|\*\/mnt\/\*/, 'no mount-path exceptions to containment');
  // Hooks parse, they do not grep (word-quest 11b0696): payload.mjs JSON.parses the payload for
  // both hooks, and a missing node blocks every call. The bad-payload cases run in the smoke test.
  assert.match(read('.codex', 'payload.mjs'), /JSON\.parse\(/, 'the payload must be parsed as JSON, not pattern-matched');
  assert.match(read('.codex', '_lib.sh'), /\|\| block "node not found/, 'a missing node must block the call');
  assert.match(read('.codex', 'pre_tool_bash.sh'), /parse_payload/, 'the bash hook must parse the payload too');
});

test('hook smoke: every .claude/ and .codex/ case passes', () => {
  const r = spawnSync(BASH, ['scripts/smoke-codex-hooks.sh'], { cwd: REPO, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.doesNotMatch(r.stdout, /^FAIL/m, r.stdout);
  const blocked = ['write unicode-escaped .. traversal', 'malformed payload text with a file_path',
    'escaped key name hides the real target', 'nested target behind a top-level decoy',
    'malformed JSON with a file_path', 'file_path that is not a string',
    'node missing (HOOK_NODE not found)', 'write .git/config (relative)',
    'write .git (relative)', 'write .GIT/hooks (uppercase)', 'write .ENV (uppercase)',
    'write /outside/sessions/ path', 'write /mnt/ path', 'payload without file_path',
    'unparseable payload', 'escape, root from cwd', 'write .git./config (trailing-dot alias)',
    'write .git /config (trailing-space alias)', 'write .GIT./hooks (uppercase dot alias)',
    'write .env with trailing space'];
  for (const prefix of ['', 'codex: ']) {
    for (const name of blocked) {
      assert.ok(r.stdout.includes(`PASS  (blocked) ${prefix}${name}`), `missing smoke case: ${prefix}${name}`);
    }
  }
  // Bash hook (Codex side only; the .claude bash hook is not wired here): escaped whitespace and
  // flag spellings reach the same block rules (word-quest review 20261125-114130).
  for (const name of ['bash: git<tab>push (escaped tab)', 'bash: git push with unicode-escaped space',
    'bash: rm<tab>-rf / (escaped tab)', 'bash: rm -r -f .git', 'bash: rm -fr .git',
    'bash: bash -c with git<tab>push', 'bash: malformed JSON', 'bash: node missing (HOOK_NODE not found)']) {
    assert.ok(r.stdout.includes(`PASS  (blocked) codex: ${name}`), `missing smoke case: codex: ${name}`);
  }
});
