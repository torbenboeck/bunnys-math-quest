// Guards against a personal filesystem path (e.g. where the upload keystore lives) leaking into
// tracked files. The keystore location belongs ONLY in the gitignored android/keystore.properties;
// see docs/twa-release.md. Scans every git-tracked file under android/ and docs/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { REPO } from './helpers.mjs';
import { findPersonalPath, PROFILE_ROOT, PLACEHOLDER } from '../scripts/personal-paths.mjs';

const REDACTED = new RegExp(`${PROFILE_ROOT}[\\\\/]+${PLACEHOLDER}`, 'gi');

// Assembled from fragments so this file does not itself contain the markers it bans
// (keeps `git grep` / `git log -p` scans for them clean).
const FORBIDDEN = ['Users' + '\\', 'One' + 'Drive'];
const BINARY = /\.(png|jpe?g|gif|webp|ico|jar|aab|apk|jks|keystore)$/i;

test('no tracked file under android/ or docs/ contains a personal path', () => {
  const files = execFileSync('git', ['ls-files', '-z', '--', 'android', 'docs'], { cwd: REPO, encoding: 'utf8' })
    .split('\0')
    .filter((f) => f && !BINARY.test(f));
  assert.ok(files.some((f) => f.startsWith('android/')), 'expected tracked files under android/');

  const hits = [];
  for (const rel of files) {
    const lines = readFileSync(path.join(REPO, rel), 'utf8').split(/\r?\n/);
    lines.forEach((raw, i) => {
      // An already-redacted path (<root>\<profile-dir>, as personal-paths.mjs writes it into
      // review logs) is not a leak: drop it before the literal-marker check.
      const line = raw.replace(REDACTED, '');
      for (const needle of FORBIDDEN) {
        if (line.includes(needle)) hits.push(`${rel}:${i + 1} contains ${JSON.stringify(needle)}`);
      }
      // The same path-shape definition codex-review.sh redacts review logs with (catches
      // forward-slash and MSYS forms the literal markers miss, e.g. C:/<root>/<name>, /c/<root>/<name>).
      if (findPersonalPath(line)) hits.push(`${rel}:${i + 1} contains a user-profile path`);
    });
  }
  assert.deepEqual(hits, [], `personal paths in tracked files:\n${hits.join('\n')}`);
});
