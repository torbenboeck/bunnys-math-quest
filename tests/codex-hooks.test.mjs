// The write-safety hooks (.codex/ and .claude/, copied from bunnys-word-quest a50928c) must stay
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
  assert.match(read('.codex', 'pre_tool_write.sh'), /^parse_payload contain "\$root"$/m, 'containment is checked on the filesystem (links, junctions)');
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
    'write .env with trailing space',
    // Links and junctions resolved on the filesystem (math-quest review 20261125-115349, round 3).
    'write through a link/junction (absolute)', 'relative path through a link/junction',
    'new dirs under a link/junction', 'link/junction under the repo root',
    // Protected names on the resolved target (word-quest Codex review 20261125-171754 #2).
    'write through a junction to .git', 'new file through a junction to .git', 'write a hard link to .env'];
  const allowed = ['relative path resolves against the root', 'new dirs under a real dir in the root',
    'write an existing single-link file'];
  for (const prefix of ['', 'codex: ']) {
    for (const name of blocked) {
      assert.ok(r.stdout.includes(`PASS  (blocked) ${prefix}${name}`), `missing smoke case: ${prefix}${name}`);
    }
    for (const name of allowed) {
      assert.ok(r.stdout.includes(`PASS  (allowed) ${prefix}${name}`), `missing smoke case: ${prefix}${name}`);
    }
  }
  // Bash hook (Codex side only; the .claude bash hook is not wired here): escaped whitespace and
  // flag spellings reach the same block rules (word-quest review 20261125-114130).
  for (const name of ['bash: git<tab>push (escaped tab)', 'bash: git push with unicode-escaped space',
    'bash: rm<tab>-rf / (escaped tab)', 'bash: rm -r -f .git', 'bash: rm -fr .git',
    'bash: bash -c with git<tab>push', 'bash: malformed JSON', 'bash: node missing (HOOK_NODE not found)',
    // word-quest a50928c: unmodelled constructs block (tripwire, docs/decisions.md), and the
    // spellings from Codex reviews 20261125-171754, -173850 and -181657 reach the rules.
    'g-backslash-it push', 'gi-empty-quotes-t push', 'double-quoted git push', 'x=git; $x push',
    'dollar-paren echo git push', 'backtick echo git push', 'g-dollar-paren-it push (glued)',
    'eval git push', 'command git push', 'rm -rf /{,} (brace expansion)', '{git,push} origin main',
    'echo {a..c} (sequence expansion)', 'mkdir -p src/{a,b} (the cost)', 'rm -rf ANSI-C quoted /',
    'locale-quoted git push',
    'env -u NAME git -C . push', 'env -iu NAME git push (combined)', 'env -S split string',
    'nice -n 5 git push', 'timeout -s KILL 10 git push', 'exec -a name git push',
    'leading redirection then git push', 'glued redirection git>file push', '2>&1 then git push',
    '&> redirection then rm -rf /',
    'quoted paren ends substitution early', 'case inside a quoted substitution',
    'env -uu git push (attached value)', 'env --un X git push (long prefix)', 'env --split (long prefix of -S)',
    'curl | /bin/dash', 'curl | zsh', 'curl | ksh', 'curl | python3', 'wget | tee f | sh (later in pipe)', 'irm | iex',
    'time -p git -C . push', 'time -f FMT git push', 'curl | ( sh ) (subshell group)',
    'curl | (cd; sh) (group, later)', 'curl | { cd; sh; } (brace group)',
  ].map((n) => (n.startsWith('bash: ') ? n : `bash: ${n}`))) {
    assert.ok(r.stdout.includes(`PASS  (blocked) codex: ${name}`), `missing smoke case: codex: ${name}`);
  }
  for (const name of ['echo two dollar-paren substitutions', 'echo backtick date', 'x=dollar-paren date && git status',
    'single-quoted braces', 'find -exec with {}', 'braces inside a quoted node -e',
    'ls ${HOME}/x (parameter braces)', 'npm test 2>&1 | tail -5', 'git status > tmp/s.txt',
    'env -u FOO npm test', 'timeout 60 npm test', 'quoted paren in a quoted substitution',
    'env -uFOO npm test (attached value)', 'curl | jq', 'time -p npm test',
    '(cd src && ls) (plain subshell)', 'npm test | (head -5)']) {
    assert.ok(r.stdout.includes(`PASS  (allowed) codex: bash: ${name}`), `missing smoke case: codex: bash: ${name}`);
  }
});

test('the unattended-run preflight runs the hook smoke (review 20261125-201408 #2)', () => {
  const pre = readFileSync(path.join(REPO, 'scripts', 'smoke-perms.sh'), 'utf8');
  assert.match(pre, /^if hook_out="\$\(bash scripts\/smoke-codex-hooks\.sh 2>&1\)"; then$/m, 'smoke-perms.sh must run the hook smoke');
  assert.doesNotMatch(pre, /NO repo-local \.claude\/hooks/, 'the stale "no repo-local hooks" claim is gone');
});
