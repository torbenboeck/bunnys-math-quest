// android/patch-sdk36.mjs — the target-SDK-36 guard for the TWA wrapper (docs/twa-release.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { REPO } from './helpers.mjs';
import { patchSdk, TARGET } from '../android/patch-sdk36.mjs';

const gradle = (compile, target) => `android {
    compileSdkVersion ${compile}
    defaultConfig {
        minSdkVersion 24
        targetSdkVersion ${target}
        versionCode 7
    }
}
`;

test('patchSdk raises compile/target SDK 35 to 36 and touches nothing else', () => {
  const { src, changes } = patchSdk(gradle(35, 35));
  assert.equal(TARGET, 36);
  assert.equal(src, gradle(36, 36));
  assert.deepEqual(changes, ['compileSdkVersion 35 -> 36', 'targetSdkVersion 35 -> 36']);
});

test('patchSdk is a no-op at 36 and never lowers a higher SDK', () => {
  for (const [c, t] of [[36, 36], [37, 36], [36, 37]]) {
    const { src, changes } = patchSdk(gradle(c, t));
    assert.equal(src, gradle(c, t));
    assert.deepEqual(changes, []);
  }
});

test('patchSdk is idempotent', () => {
  const once = patchSdk(gradle(34, 35)).src;
  assert.equal(patchSdk(once).src, once);
});

test('patchSdk throws when a SDK line is missing (template changed)', () => {
  assert.throws(() => patchSdk('android { compileSdkVersion 36 }'), /targetSdkVersion/);
  assert.throws(() => patchSdk('android { targetSdkVersion 36 }'), /compileSdkVersion/);
});

test('committed android/app/build.gradle already satisfies the guard', () => {
  const real = readFileSync(path.join(REPO, 'android', 'app', 'build.gradle'), 'utf8');
  const { src, changes } = patchSdk(real);
  assert.deepEqual(changes, []);
  assert.equal(src, real);
  assert.match(real, /\btargetSdkVersion\s+36\b/);
  assert.match(real, /\bminSdkVersion\s+24\b/);
});

test('committed build.gradle carries twa-manifest.json versionCode (7: in Play review)', () => {
  const real = readFileSync(path.join(REPO, 'android', 'app', 'build.gradle'), 'utf8');
  const twa = JSON.parse(readFileSync(path.join(REPO, 'android', 'twa-manifest.json'), 'utf8'));
  assert.equal(twa.appVersionCode, 7);
  assert.equal(/\bversionCode\s+(\d+)\b/.exec(real)?.[1], String(twa.appVersionCode));
});
