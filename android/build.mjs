#!/usr/bin/env node
// Builds the signed release bundle: android/app-release-bundle.aab (+ app-release-signed.apk).
// Run from anywhere:  node android/build.mjs
//
// Wraps `npx @bubblewrap/cli build`, feeding it the keystore path/alias (flags) and passwords
// (BUBBLEWRAP_KEYSTORE_PASSWORD / BUBBLEWRAP_KEY_PASSWORD env vars) from the gitignored
// android/keystore.properties — the only place the keystore location is recorded;
// twa-manifest.json's signingKey.path is deliberately empty.
// Runs patch-sdk36.mjs first so a regenerated build.gradle can never ship below target SDK 36.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readKeystoreProperties, BUBBLEWRAP } from './keystore.mjs';

const ANDROID = dirname(fileURLToPath(import.meta.url));
const ks = readKeystoreProperties({ requirePasswords: true });
if (!existsSync(ks.storeFile)) {
  console.error(`keystore not found at ${ks.storeFile}`);
  process.exit(1);
}

function run(cmd, args, env = process.env) {
  return new Promise((resolve, reject) => {
    // stdin closed: if bubblewrap ever prompts (e.g. "create a new key?"), it fails instead of waiting.
    const c = spawn(cmd, args, { cwd: ANDROID, env, stdio: ['ignore', 'inherit', 'inherit'], shell: true });
    c.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

await run('node', ['patch-sdk36.mjs']);
await run(
  'npx',
  ['-y', BUBBLEWRAP, 'build', '--skipPwaValidation', `--signingKeyPath="${ks.storeFile}"`, `--signingKeyAlias=${ks.keyAlias}`],
  {
    ...process.env,
    // Bubblewrap runs a bare `gradlew.bat`, relying on cmd.exe's current-directory lookup, which
    // is off when NoDefaultCurrentDirectoryInExePath is set (e.g. under Claude Code). Putting
    // android/ on PATH finds it either way without re-enabling the lookup.
    PATH: `${ANDROID}${delimiter}${process.env.PATH}`,
    BUBBLEWRAP_KEYSTORE_PASSWORD: ks.storePassword,
    BUBBLEWRAP_KEY_PASSWORD: ks.keyPassword,
  },
);
console.log(`built ${join(ANDROID, 'app-release-bundle.aab')}`);
