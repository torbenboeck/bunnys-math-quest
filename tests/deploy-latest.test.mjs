// scripts/deploy.mjs writes deploy/latest as a PLAIN COPY, never a junction or symlink: a link over
// tracked files breaks every branch switch across a version bump (git deletes the link's target
// when the other branch lacks it, and the link dangles; incident of 2026-11-25).
// Runs the real deploy script in a throwaway fixture repo under the gitignored tmp/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from './helpers.mjs';

const V = '9.9.9';

function fixture() {
  fs.mkdirSync(path.join(REPO, 'tmp'), { recursive: true });
  const root = fs.mkdtempSync(path.join(REPO, 'tmp', 'deploy-latest-'));
  const w = (rel, body) => {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), body);
  };
  w('scripts/deploy.mjs', fs.readFileSync(path.join(REPO, 'scripts', 'deploy.mjs')));
  w('package.json', JSON.stringify({ name: 'fixture', version: V, type: 'module' }));
  w('index.html', `<script>window.BMQ_VERSION = "${V}";</script>`);
  w('sw.js', `const CACHE = "bmq-${V}";`);
  for (const f of ['manifest.webmanifest', 'dict-da-dk.md', 'dict-en-us.md', 'dict-de-de.md', 'privacy.html', 'terms.html']) w(f, f);
  w('assets/sprite.png', 'png');
  w('assets/_src/authoring.psd', 'never shipped');
  w('.well-known/assetlinks.json', '[]');
  return root;
}

// Unlink a junction/symlink itself (never what is behind it), then remove the fixture.
function cleanup(root) {
  const latest = path.join(root, 'deploy', 'latest');
  const st = fs.lstatSync(latest, { throwIfNoEntry: false });
  if (st?.isSymbolicLink()) { try { fs.unlinkSync(latest); } catch { fs.rmdirSync(latest); } }
  fs.rmSync(root, { recursive: true, force: true });
}

const deploy = (root) => spawnSync(process.execPath, ['scripts/deploy.mjs'], { cwd: root, encoding: 'utf8' });

function assertPlainLatest(root) {
  const latest = path.join(root, 'deploy', 'latest');
  const st = fs.lstatSync(latest);
  assert.equal(st.isSymbolicLink(), false, 'deploy/latest must not be a junction or symlink');
  assert.equal(st.isDirectory(), true, 'deploy/latest must be a real directory');
  assert.equal(fs.readFileSync(path.join(latest, 'version.txt'), 'utf8'), `${V}\n`);
  for (const f of ['index.html', 'sw.js', 'assets/sprite.png', '.well-known/assetlinks.json']) {
    assert.deepEqual(fs.readFileSync(path.join(latest, f)), fs.readFileSync(path.join(root, 'deploy', V, f)), `latest/${f} equals deploy/${V}/${f}`);
  }
  assert.equal(fs.existsSync(path.join(latest, 'assets', '_src')), false, 'assets/_src is never shipped');
}

test('deploy writes deploy/latest as a plain directory copy', () => {
  const root = fixture();
  try {
    const r = deploy(root);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /latest=copy/);
    assertPlainLatest(root);
    // Re-running replaces the copy cleanly (idempotent) and it stays plain.
    const again = deploy(root);
    assert.equal(again.status, 0, again.stderr);
    assertPlainLatest(root);
  } finally {
    cleanup(root);
  }
});

test('a junction/symlink left by an older deploy is replaced, and its target is not touched', () => {
  const root = fixture();
  try {
    const old = path.join(root, 'deploy', '0.0.1');
    fs.mkdirSync(old, { recursive: true });
    fs.writeFileSync(path.join(old, 'version.txt'), '0.0.1\n');
    fs.symlinkSync(old, path.join(root, 'deploy', 'latest'), 'junction'); // a junction on Windows
    assert.equal(fs.lstatSync(path.join(root, 'deploy', 'latest')).isSymbolicLink(), true, 'fixture starts with a link');
    const r = deploy(root);
    assert.equal(r.status, 0, r.stderr);
    assertPlainLatest(root);
    assert.equal(fs.readFileSync(path.join(old, 'version.txt'), 'utf8'), '0.0.1\n', 'the old link target must survive');
  } finally {
    cleanup(root);
  }
});
