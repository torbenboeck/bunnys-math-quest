// .well-known/assetlinks.json — the Digital Asset Links the Play TWA verifies against
// (docs/twa-release.md). A wrong or missing fingerprint makes the app show browser UI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { REPO } from './helpers.mjs';

const PLAY_APP_SIGNING =
  '00:2F:53:C4:9C:31:EC:90:DE:93:E9:12:ED:F2:C0:52:DB:50:33:16:E7:FF:6C:4F:17:7C:D8:A5:72:A1:CE:DD';
const UPLOAD_KEY =
  'A2:FE:64:17:9A:51:F0:DD:26:E2:42:6A:4F:D4:19:4F:04:E1:79:31:68:D9:E4:65:2D:F4:48:6C:4D:A3:4C:FF';

test('assetlinks.json: valid JSON, one statement, Play App Signing + upload key fingerprints', () => {
  const links = JSON.parse(readFileSync(path.join(REPO, '.well-known', 'assetlinks.json'), 'utf8'));
  assert.equal(links.length, 1);
  const [s] = links;
  assert.deepEqual(s.relation, ['delegate_permission/common.handle_all_urls']);
  assert.equal(s.target.namespace, 'android_app');
  assert.equal(s.target.package_name, 'dk.tbjensen.bunny.mathquest');
  assert.deepEqual(s.target.sha256_cert_fingerprints, [PLAY_APP_SIGNING, UPLOAD_KEY]);
  for (const fp of s.target.sha256_cert_fingerprints) assert.match(fp, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
});
