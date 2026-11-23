#!/usr/bin/env node
// Guarantees targetSdkVersion (and compileSdkVersion) >= 36 in android/app/build.gradle.
// Google Play requires target SDK 36 for app updates from 2026-08-31. Some Bubblewrap releases'
// template emits 35; 1.27.0 already emits 36, so on that version this is a verified no-op.
// Re-run after every `bubblewrap init` / `bubblewrap update` (both regenerate build.gradle).
// Idempotent. Exits non-zero if either line is missing, so a template change can't slip past.
// Unit-tested in tests/patch-sdk36.test.mjs via the exported patchSdk().
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const TARGET = 36;
const KEYS = ['compileSdkVersion', 'targetSdkVersion'];

// Pure: returns { src, changes } with every KEY below TARGET raised to TARGET.
// Throws if a KEY line is missing (template changed: fix this script, don't ship blind).
export function patchSdk(input) {
  let src = input;
  const changes = [];
  for (const key of KEYS) {
    const re = new RegExp(`(\\b${key}\\s+)(\\d+)`, 'g');
    if (!re.test(src)) throw new Error(`no "${key} <n>" line — template changed, fix patch-sdk36.mjs`);
    src = src.replace(re, (m, pre, n) => {
      const v = Number(n);
      if (v >= TARGET) return m;
      changes.push(`${key} ${v} -> ${TARGET}`);
      return `${pre}${TARGET}`;
    });
  }
  return { src, changes };
}

function main() {
  const file = join(dirname(fileURLToPath(import.meta.url)), 'app', 'build.gradle');
  let result;
  try {
    result = patchSdk(readFileSync(file, 'utf8'));
  } catch (e) {
    console.error(`patch-sdk36: ${e.message} (${file})`);
    process.exit(1);
  }
  for (const c of result.changes) console.log(`patch-sdk36: ${c}`);
  writeFileSync(file, result.src);
  const t = result.src.match(/\btargetSdkVersion\s+(\d+)/)[1];
  const c = result.src.match(/\bcompileSdkVersion\s+(\d+)/)[1];
  console.log(`patch-sdk36: compileSdkVersion ${c}, targetSdkVersion ${t}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
