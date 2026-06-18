/* Per-version deploy: copy the built artifact + static assets into deploy/<version>/
   and point deploy/latest/ at it. Idempotent — re-running for the same version
   overwrites cleanly. Run after a passing `npm run build` (+ optional bump-version). */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const VERSION = PKG.version;

const DEPLOY = path.join(ROOT, 'deploy');
const DEST = path.join(DEPLOY, VERSION);
const LATEST = path.join(DEPLOY, 'latest');

// Files copied verbatim into every version folder. Host is Cloudflare Pages (serves the repo root);
// no netlify.toml / .nojekyll — those were dead GitHub-Pages/Netlify config (T-309, series §7).
const FILES = ['index.html', 'manifest.webmanifest', 'sw.js',
  'dict-da-dk.md', 'dict-en-us.md', 'dict-de-de.md',
  'privacy.html', 'terms.html'];   // T-306: public legal pages served at the deploy root

// Bunny-series convention (docs/series-conventions.md §3): assets/ is the single runtime tree;
// assets/_src/ is authoring-only and never shipped. `skipNames` drops matching entries at any
// depth so a stray nested `_src/` can't leak into a deploy either.
function copyDirRecursive(src, dst, skipNames) {
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skipNames && skipNames.has(entry.name)) continue;
    const s = path.join(src, entry.name), d = path.join(dst, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d, skipNames);
    else fs.copyFileSync(s, d);
  }
}

// iter-18 (T-304) review r1: refuse to deploy stale builds. build.mjs stamps the package.json
// version into index.html (BMQ_VERSION), and sw.js (cache name bmq-<version>) — if either lags
// package.json, the build ran before the bump; rebuild before deploying.
function assertFreshBuild() {
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const stale = [];
  if (!idx.includes(`window.BMQ_VERSION = "${VERSION}"`)) stale.push('index.html');
  if (!sw.includes(`"bmq-${VERSION}"`)) stale.push('sw.js');
  if (stale.length) {
    console.error(`deploy: ABORT — ${stale.join(' + ')} not stamped with v${VERSION}. ` +
      'Run `npm run build` after bumping (bump -> build -> deploy).');
    process.exit(1);
  }
}

function deploy() {
  assertFreshBuild();
  // Hardening (audit #10): truly idempotent — wipe the version folder first so a re-run cannot leave
  // stale files (e.g. an asset removed since the last deploy of this version). DEST is a plain
  // directory (deploy/latest is the only link, handled separately below), so this is safe.
  fs.rmSync(DEST, { recursive: true, force: true });
  fs.mkdirSync(DEST, { recursive: true });

  let copied = 0;
  for (const f of FILES) {
    const src = path.join(ROOT, f);
    if (fs.existsSync(src)) { fs.copyFileSync(src, path.join(DEST, f)); copied++; }
    else console.warn(`deploy: skip missing ${f}`);
  }

  // ship the assets/ directory if present (sprite strip, etc.), EXCEPT assets/_src/ (authoring only)
  const assetsSrc = path.join(ROOT, 'assets');
  if (fs.existsSync(assetsSrc) && fs.statSync(assetsSrc).isDirectory()) {
    copyDirRecursive(assetsSrc, path.join(DEST, 'assets'), new Set(['_src']));
    copied++;
  }

  // T-306: ship /.well-known/ (Digital Asset Links for the future Google Play TWA)
  const wellKnownSrc = path.join(ROOT, '.well-known');
  if (fs.existsSync(wellKnownSrc) && fs.statSync(wellKnownSrc).isDirectory()) {
    copyDirRecursive(wellKnownSrc, path.join(DEST, '.well-known'));
    copied++;
  }

  fs.writeFileSync(path.join(DEST, 'version.txt'), VERSION + '\n', 'utf8');

  // Point deploy/latest at this version. Junction on Windows; symlink on POSIX;
  // plain copy as a last resort. Idempotent: remove any prior latest first.
  try {
    if (fs.existsSync(LATEST) || fs.lstatSync(LATEST, { throwIfNoEntry: false })) {
      try { fs.rmSync(LATEST, { recursive: true, force: true }); } catch (e) {}
    }
  } catch (e) {}
  let linkMode = 'copy';
  try {
    if (process.platform === 'win32') {
      execSync(`mklink /J "${LATEST}" "${DEST}"`, { stdio: 'ignore', shell: 'cmd.exe' });
      linkMode = 'junction';
    } else {
      fs.symlinkSync(DEST, LATEST, 'dir');
      linkMode = 'symlink';
    }
  } catch (e) {
    copyDirRecursive(DEST, LATEST);
    linkMode = 'copy';
  }

  console.log(`deploy: v${VERSION} -> deploy/${VERSION}/ (${copied} items), latest=${linkMode}`);
}

deploy();
