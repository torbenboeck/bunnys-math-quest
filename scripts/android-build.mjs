#!/usr/bin/env node
// scripts/android-build.mjs — builds the signed Play bundle for the TWA wrapper in android/:
// android/app-release-bundle.aab (+ app-release-signed.apk). Same name/place as the sibling repos.
// Usage (from anywhere):  node scripts/android-build.mjs
//
// Fully non-interactive (stdin is closed for every child, so a prompt fails instead of hanging):
//   1. If android/manifest-checksum.txt is missing or no longer matches twa-manifest.json,
//      `bubblewrap build` would ask "apply changes?" — with a closed stdin that aborts the
//      build. So the Gradle project is regenerated first with
//      `bubblewrap update --skipVersionUpgrade` (versions are set by hand in twa-manifest.json),
//      which also rewrites the checksum.
//   2. patch-sdk36.mjs, so a regenerated build.gradle can never ship below target SDK 36.
//   3. `bubblewrap build`, fed the keystore path/alias (flags) and passwords
//      (BUBBLEWRAP_KEYSTORE_PASSWORD / BUBBLEWRAP_KEY_PASSWORD env vars) from the gitignored
//      android/keystore.properties — the only place the keystore location is recorded;
//      twa-manifest.json's signingKey.path is deliberately empty.
//
// Toolchain: ~/.bubblewrap/config.json's jdkPath must point at a 64-bit JDK 17 (Bubblewrap's
// auto-installed JDK is 32-bit and Gradle dies with a metaspace OOM). docs/twa-release.md.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { delimiter, dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readKeystoreProperties, BUBBLEWRAP } from '../android/keystore.mjs';

export const ANDROID = join(dirname(fileURLToPath(import.meta.url)), '..', 'android');

// `bubblewrap update` arguments: regenerate from twa-manifest.json without touching versions.
export const UPDATE_ARGS = ['update', '--skipVersionUpgrade'];

// Bubblewrap 1.27's computeChecksum: SHA-1 hex of the raw twa-manifest.json bytes, compared
// as a string with the contents of manifest-checksum.txt. Missing checksum file = prompt too.
export function manifestNeedsUpdate(dir = ANDROID) {
  const sumFile = join(dir, 'manifest-checksum.txt');
  if (!existsSync(sumFile)) return true;
  const current = createHash('sha1').update(readFileSync(join(dir, 'twa-manifest.json'))).digest('hex');
  return readFileSync(sumFile, 'utf8') !== current;
}

function run(cmd, args, env = process.env) {
  return new Promise((resolve, reject) => {
    // stdin closed: if bubblewrap ever prompts (e.g. "create a new key?"), it fails instead of waiting.
    const c = spawn(cmd, args, { cwd: ANDROID, env, stdio: ['ignore', 'inherit', 'inherit'], shell: true });
    c.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} ${args[0] ?? ''} exited ${code}`))));
  });
}

async function main() {
  const ks = readKeystoreProperties({ requirePasswords: true });
  if (!existsSync(ks.storeFile)) {
    console.error(`keystore not found at ${ks.storeFile}`);
    process.exit(1);
  }
  const env = {
    ...process.env,
    // Bubblewrap runs a bare `gradlew.bat`, relying on cmd.exe's current-directory lookup, which
    // is off when NoDefaultCurrentDirectoryInExePath is set (e.g. under Claude Code). Putting
    // android/ on PATH finds it either way without re-enabling the lookup.
    PATH: `${ANDROID}${delimiter}${process.env.PATH}`,
  };
  if (manifestNeedsUpdate()) {
    console.log('twa-manifest.json changed since the last update: regenerating android/ (bubblewrap update --skipVersionUpgrade)');
    await run('npx', ['-y', BUBBLEWRAP, ...UPDATE_ARGS], env);
    if (manifestNeedsUpdate()) throw new Error('bubblewrap update did not refresh manifest-checksum.txt');
  }
  await run('node', ['patch-sdk36.mjs']);
  await run(
    'npx',
    ['-y', BUBBLEWRAP, 'build', '--skipPwaValidation', `--signingKeyPath="${ks.storeFile}"`, `--signingKeyAlias=${ks.keyAlias}`],
    { ...env, BUBBLEWRAP_KEYSTORE_PASSWORD: ks.storePassword, BUBBLEWRAP_KEY_PASSWORD: ks.keyPassword },
  );
  console.log(`built ${join(ANDROID, 'app-release-bundle.aab')}`);
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
