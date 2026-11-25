#!/usr/bin/env node
// Scripted driver for `bubblewrap init` — recreates the TWA wrapper in android/ without a human
// at the questionnaire. Run from the repo root:  node android/bubblewrap-init.mjs
//
// What it does, in order:
//   1. `npx @bubblewrap/cli init --manifest <live manifest> --directory android`, answering every
//      prompt from ANSWERS below (first-run JDK/SDK install prompts included: Bubblewrap installs
//      them into its own default location, ~/.bubblewrap/, never into this repo).
//   2. Post-edits android/twa-manifest.json for the values the questionnaire can't express:
//      - launcherName = "Bunny's Math Quest" (init caps "Short name" at 12 chars; core does not),
//      - appVersionName = package.json version (init forces it to the versionCode),
//      - signingKey.path = "" (the real path lives only in android/keystore.properties),
//   3. `bubblewrap update --skipVersionUpgrade` to regenerate the Gradle project from the edited
//      twa-manifest.json.
//   4. android/patch-sdk36.mjs (targetSdkVersion >= 36 guard).
//
// Needs android/keystore.properties (storeFile must exist) so init sees an existing keystore and
// never offers to create a new one. Passwords are NOT needed here, only for build.

import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readKeystoreProperties, BUBBLEWRAP } from './keystore.mjs';

const ANDROID = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(ANDROID);
const ORIGIN = 'https://bunnys-math-quest.tbjensen.dk';
const APP_NAME = "Bunny's Math Quest";
const PACKAGE_ID = 'dk.tbjensen.bunny.mathquest';
// Re-running over an existing project keeps its versionCode (a fresh init would reset it and
// Play rejects a code it has already seen). A from-nothing init starts above Play's highest
// known code: 7 (built by `bubblewrap update`, in review 2026-11-23), so 8.
const existingTwa = join(ANDROID, 'twa-manifest.json');
const VERSION_CODE = existsSync(existingTwa)
  ? String(JSON.parse(readFileSync(existingTwa, 'utf8')).appVersionCode)
  : '8';
// twa-manifest.json's signingKey.path is committed EMPTY: the keystore location exists only in the
// gitignored keystore.properties, and scripts/android-build.mjs injects it via --signingKeyPath. Bubblewrap
// tolerates "" (build never checks the path); a bare `bubblewrap build` fails at signing instead.
const KEYSTORE_PATH_PLACEHOLDER = '';

const pkg = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8'));
const webManifest = JSON.parse(readFileSync(join(REPO, 'manifest.webmanifest'), 'utf8'));
const ks = readKeystoreProperties();
if (!existsSync(ks.storeFile)) {
  console.error(`keystore not found at ${ks.storeFile} (storeFile in android/keystore.properties)`);
  process.exit(1);
}

// [prompt substring, answer]. Matched against ANSI-stripped output since the last answer.
// '' = accept the default (display: standalone, orientation: portrait — both from the manifest).
const ANSWERS = [
  ['install the JDK', 'Y'],
  ['install the Android SDK', 'Y'],
  ['Android SDK terms and conditions', 'Y'],
  ['Do you want to create it now?', 'Y'],
  ['Domain:', new URL(ORIGIN).host],
  ['URL path:', '/'],
  ['Application name:', APP_NAME],
  ['Short name:', webManifest.short_name], // <=12 chars; replaced with APP_NAME in step 2
  ['Application ID:', PACKAGE_ID],
  ['Starting version code', VERSION_CODE],
  ['Display mode:', ''],
  ['Orientation:', ''],
  ['Status bar color:', webManifest.theme_color.toUpperCase()],
  ['Splash screen color:', webManifest.background_color.toUpperCase()],
  ['Maskable icon URL:', `${ORIGIN}/assets/icons/bunny-icon-maskable-512.png`],
  ['Monochrome icon URL:', ''],
  ['Icon URL:', `${ORIGIN}/assets/icons/bunny-icon-512.png`],
  ['Include app shortcuts?', 'N'],
  ['Play Billing?', 'N'],
  ['geolocation permission?', 'N'],
  ['Key store location:', ks.storeFile],
  ['Key name:', ks.keyAlias],
  ['Do you want to create one now?', 'N'], // must never happen: storeFile exists
];

// Matching ESC is the whole point of this regex (strip terminal escape sequences).
// eslint-disable-next-line no-control-regex
const stripAnsi = (s) => s.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '');

function drive(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('npx', ['-y', BUBBLEWRAP, ...args], { cwd: REPO, shell: true });
    let buf = '';
    const answered = new Set();
    let idleTimer;
    const armIdle = () => {
      clearTimeout(idleTimer);
      // Downloads print progress; a prompt we don't know sits silent. 10 min of silence = stuck.
      idleTimer = setTimeout(() => {
        console.error(`\n[driver] no output for 10 min; unanswered tail:\n${buf.slice(-600)}`);
        child.kill();
      }, 600_000);
    };
    const onData = (chunk) => {
      process.stdout.write(chunk);
      buf += stripAnsi(chunk.toString());
      armIdle();
      // Inquirer prompts start with "? ". Skip the "? (y/N)" inside confirm prompts' own text
      // ("Include support for Play Billing? (y/N)"), or the anchor lands past the question.
      let lastQ = -1;
      for (const m of buf.matchAll(/\? (?!\()/g)) lastQ = m.index;
      if (lastQ < 0) return;
      const tail = buf.slice(lastQ);
      // Longest-substring-wins so "Maskable icon URL:" isn't taken for "Icon URL:".
      const hit = ANSWERS.filter(([q]) => tail.includes(q)).sort((a, b) => b[0].length - a[0].length)[0];
      if (!hit) return;
      buf = '';
      const [q, a] = hit;
      // Inquirer redraws the prompt line on every echoed keystroke: answer each prompt ONCE.
      // (A validation re-ask would then go silent and trip the idle timeout — fail, not loop.)
      if (answered.has(q)) return;
      answered.add(q);
      if (q === 'Do you want to create one now?') {
        console.error('\n[driver] bubblewrap wants to create a NEW signing key — aborting.');
        child.kill();
        return;
      }
      process.stdout.write(`  [driver answers: ${JSON.stringify(a)}]\n`);
      child.stdin.write(`${a}\n`);
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(idleTimer);
      code === 0 ? resolve() : reject(new Error(`bubblewrap ${args[0]} exited ${code}`));
    });
    armIdle();
  });
}

async function run(cmd, args) {
  await new Promise((resolve, reject) => {
    const c = spawn(cmd, args, { cwd: REPO, stdio: 'inherit', shell: true });
    c.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))));
  });
}

await drive(['init', `--manifest=${ORIGIN}/manifest.webmanifest`, '--directory=android']);

const twaPath = join(ANDROID, 'twa-manifest.json');
const twa = JSON.parse(readFileSync(twaPath, 'utf8'));
twa.launcherName = APP_NAME;
// @bubblewrap/core reads the LEGACY key `appVersion` as versionName (TwaManifest.js) and ignores
// `appVersionName` on load; set both so build.gradle's versionName follows package.json.
twa.appVersionName = pkg.version;
twa.appVersion = pkg.version;
twa.signingKey.path = KEYSTORE_PATH_PLACEHOLDER;
// Bubblewrap 1.27.0 defaults minSdkVersion to 21, but its own androidbrowserhelper 2.7.4 declares
// minSdk 24, so the manifest merge fails at build time. 24 = Android 7.0.
twa.minSdkVersion = 24;
// No notifications in the game; a Families listing must not request POST_NOTIFICATIONS.
twa.enableNotifications = false;
// All system-bar colours from the web manifest (Bubblewrap defaults the dark/nav ones to #000000).
const theme = webManifest.theme_color.toUpperCase();
const background = webManifest.background_color.toUpperCase();
twa.themeColor = theme;
twa.themeColorDark = theme;
twa.backgroundColor = background;
for (const k of ['navigationColor', 'navigationColorDark', 'navigationDividerColor', 'navigationDividerColorDark']) {
  twa[k] = background;
}
writeFileSync(twaPath, `${JSON.stringify(twa, null, 2)}\n`);
console.log(`[driver] twa-manifest.json: launcherName=${twa.launcherName}, appVersionName=${twa.appVersionName}`);

await drive(['update', '--skipVersionUpgrade', '--manifest=android/twa-manifest.json', '--directory=android']);
await run('node', [join('android', 'patch-sdk36.mjs')]);
console.log('[driver] done.');
