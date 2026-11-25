// scripts/android-build.mjs must never hit Bubblewrap's "apply changes?" prompt: it runs
// `bubblewrap update --skipVersionUpgrade` first whenever manifest-checksum.txt is stale.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { manifestNeedsUpdate, UPDATE_ARGS } from '../scripts/android-build.mjs';

function project(manifest, checksum) {
  const dir = mkdtempSync(path.join(tmpdir(), 'bmq-twa-'));
  writeFileSync(path.join(dir, 'twa-manifest.json'), manifest);
  if (checksum !== undefined) writeFileSync(path.join(dir, 'manifest-checksum.txt'), checksum);
  return dir;
}
const sha1 = (s) => createHash('sha1').update(s).digest('hex');

for (const [name, manifest, checksum, want] of [
  ['checksum matches (Bubblewrap SHA-1 of the raw bytes)', '{"a":1}\n', sha1('{"a":1}\n'), false],
  ['manifest edited since the last update', '{"a":2}\n', sha1('{"a":1}\n'), true],
  ['line endings changed (raw bytes differ)', '{"a":1}\r\n', sha1('{"a":1}\n'), true],
  ['checksum file missing (Bubblewrap prompts too)', '{"a":1}\n', undefined, true],
]) {
  test(`manifestNeedsUpdate: ${name}`, () => {
    const dir = project(manifest, checksum);
    try {
      assert.equal(manifestNeedsUpdate(dir), want);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test('the update step never bumps versions (they are set by hand in twa-manifest.json)', () => {
  assert.deepEqual(UPDATE_ARGS, ['update', '--skipVersionUpgrade']);
});
