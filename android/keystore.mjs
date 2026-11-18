// Shared helpers for the android/ scripts: reads android/keystore.properties (gitignored).
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ANDROID = dirname(fileURLToPath(import.meta.url));

// Pinned so a re-run of init/update/build regenerates the same project.
export const BUBBLEWRAP = '@bubblewrap/cli@1.27.0';

export function readKeystoreProperties({ requirePasswords = false } = {}) {
  const file = join(ANDROID, 'keystore.properties');
  if (!existsSync(file)) {
    throw new Error('android/keystore.properties missing — copy keystore.properties.example and fill it in');
  }
  const props = {};
  for (const raw of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    // Java .properties escaping: "\\" is one backslash (Windows paths); forward slashes also work.
    props[line.slice(0, eq).trim()] = line.slice(eq + 1).trim().replace(/\\\\/g, '\\');
  }
  const need = ['storeFile', 'keyAlias', ...(requirePasswords ? ['storePassword', 'keyPassword'] : [])];
  const missing = need.filter((k) => !props[k]);
  if (missing.length) throw new Error(`android/keystore.properties lacks: ${missing.join(', ')}`);
  return props;
}
