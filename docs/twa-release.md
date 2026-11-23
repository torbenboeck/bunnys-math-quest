# TWA release — Google Play (Bunny's Math Quest)

The web game ships on Android as a Trusted Web Activity. The Bubblewrap wrapper lives **in this
repo** under `android/` (package `dk.tbjensen.bunny.mathquest`, existing Play listing) so it can
never be lost again — the previous out-of-repo Bubblewrap project was. This doc is the runbook for
regenerating, building and releasing it, plus the game-repo side (Digital Asset Links).

## What is in `android/`

| Path | Committed? | Role |
|---|---|---|
| `twa-manifest.json` | yes | Bubblewrap's source of truth (package, versions, name, colours, icons). |
| `app/`, `gradle/`, `build.gradle`, `settings.gradle`, `gradlew*`, … | yes | Generated Gradle project (`bubblewrap init`/`update` output). |
| `manifest-checksum.txt` | yes | Bubblewrap's "twa-manifest.json changed since last update" marker. |
| `bubblewrap-init.mjs` | yes | **Scripted driver** for `bubblewrap init` — answers the questionnaire, post-edits, runs `update` + `patch-sdk36`. |
| `patch-sdk36.mjs` | yes | Guarantees `targetSdkVersion`/`compileSdkVersion` ≥ 36 in `app/build.gradle`. |
| `keystore.mjs` | yes | Shared: reads `keystore.properties`; pins the Bubblewrap CLI version. |
| `keystore.properties.example` | yes | Template for the real file. |
| `keystore.properties` | **no** (gitignored) | `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. |
| `app-release-bundle.aab`, `app-release-signed.apk`, `app/build/`, `.gradle/` | **no** (gitignored) | Build outputs. |

The build entry point lives outside `android/`, at **`scripts/android-build.mjs`** (same name and
place as the sibling repos): it wraps `npx @bubblewrap/cli build` with signing from
`keystore.properties` and is fully non-interactive (see *Build a release*).

**Signing material never enters the repo.** The upload keystore
(`bunnys-math-quest-upload.jks`, alias `upload`) lives outside the repo, e.g. a synced folder.
Its location and passwords are recorded **only** in the gitignored `android/keystore.properties`
(template: `keystore.properties.example`). `.gitignore` blocks `*.jks`, `*.keystore`,
`keystore.properties`. `twa-manifest.json`'s `signingKey.path` is committed **empty** on purpose.
Always build through `node scripts/android-build.mjs`, which injects the real path with `--signingKeyPath`.
A bare `bubblewrap build` fails at the signing step. `tests/no-personal-paths.test.mjs` fails
`npm test` if any tracked file under `android/` or `docs/` contains a Windows user-profile path
or a synced-folder name (the exact markers are listed in the test).

**JDK / Android SDK** live outside the repo, recorded in `~/.bubblewrap/config.json`
(`jdkPath`, `androidSdkPath`) — never in the repo. The Android SDK can be Bubblewrap's own install
(`~/.bubblewrap/android_sdk`).

**The JDK must be 64-bit.** Bubblewrap's auto-installed JDK (`~/.bubblewrap/jdk`) is a 32-bit
build on Windows, and Gradle crashes with a metaspace `OutOfMemoryError` on it. The fix is
machine-local, not a repo change: install a 64-bit JDK 17 and point `jdkPath` in
`~/.bubblewrap/config.json` at it (e.g. `"jdkPath": "C:\\Program Files\\Eclipse Adoptium\\jdk-17…"`).
Check: `<jdkPath>/release` must say `OS_ARCH="x86_64"` (or `amd64`/`aarch64`), not `x86`/`i586`.

## Fixed values (do not change without a decision entry)

| Field | Value | Why |
|---|---|---|
| `packageId` | `dk.tbjensen.bunny.mathquest` | Existing Play listing; can never change. |
| `name` / `launcherName` | `Bunny's Math Quest` (both) | One name everywhere, every locale; no localised `strings.xml`. Matches the store listing. |
| `appVersionName` | `package.json` version at wrapper build time | Traceability web ↔ wrapper. |
| `appVersionCode` | strictly increasing, **+1 every release**; currently **7** | 6 was the first in-repo build (Play's highest before was 5 production / 2 internal); 7 came from the `bubblewrap update` that turned notifications off and emptied the signing path, and is in Play review (2026-11-23). |
| colours | `themeColor`(+`Dark`) = `theme_color`; `backgroundColor`, `navigationColor`(+`Dark`), `navigationDividerColor`(+`Dark`) = `background_color`; all `#0F0F1A` | From `manifest.webmanifest`, not Bubblewrap's `#000000` defaults. |
| `minSdkVersion` | **24** (Android 7.0) | Bubblewrap 1.27.0 defaults to 21, but its own `androidbrowserhelper` 2.7.4 declares minSdk 24, so the build fails with a manifest-merge error at 21. |
| `enableNotifications` | `false` | The game sends none; a Families listing must not request `POST_NOTIFICATIONS`. |
| icons | `assets/icons/bunny-icon-512.png` (any) + `bunny-icon-maskable-512.png` (maskable) | Same files the manifest and store listing use; fetched from the live origin (verified byte-identical to the repo copies at init time). |
| target SDK | **36** | Play requires 36 for updates from 2026-08-31. |

`launcherName` note: `bubblewrap init`'s "Short name" prompt caps input at 12 characters
(a home-screen truncation guideline, enforced only in the CLI prompt, not in `@bubblewrap/core`).
The driver answers it with the manifest `short_name`, then sets `launcherName` to the full name
in `twa-manifest.json` and regenerates with `bubblewrap update`. Launchers may ellipsize the
18-character label under the icon; that is the accepted trade-off for one name everywhere.

## Recreate from scratch

Only needed if `android/` is lost or must be regenerated from the live manifest.

```bash
cp android/keystore.properties.example android/keystore.properties   # fill in storeFile + alias
node android/bubblewrap-init.mjs
```

The driver runs `npx @bubblewrap/cli@1.27.0 init --manifest https://bunnys-math-quest.tbjensen.dk/manifest.webmanifest --directory android`,
answers every prompt from its `ANSWERS` table (including the first-run "install JDK / Android
SDK / accept SDK terms" prompts — yes to all, into Bubblewrap's default location), then
post-edits `twa-manifest.json` (`launcherName`, `appVersion`/`appVersionName`, empty
`signingKey.path`, `enableNotifications: false`, all system-bar colours from the manifest),
runs `bubblewrap update --skipVersionUpgrade`, then `patch-sdk36.mjs`. It aborts if Bubblewrap
ever offers to create a signing key. Re-running over an existing `android/` keeps the current
`appVersionCode` from `twa-manifest.json` (only a from-nothing init starts at 8, above Play's 7); bump it for a
release as in *Build a release* below.

How the driver works: it watches Bubblewrap's (inquirer) output for known prompt texts and
answers each prompt **exactly once** — inquirer redraws the prompt line on every echoed keystroke,
and long prompts wrap, so neither "prompt text reappeared" nor "line ended" is a reliable signal.
An unknown prompt (or a validation re-ask) goes silent and trips a 10-minute idle timeout.

## `patch-sdk36.mjs`

Bubblewrap's template has emitted `targetSdkVersion 35` in some releases; Play requires 36 for
updates from 2026-08-31. The script rewrites any `compileSdkVersion`/`targetSdkVersion` below 36
to 36 in `android/app/build.gradle`, is idempotent, and exits non-zero if either line is missing
(template changed → fix the script, don't ship blind). **Run it after every `bubblewrap init` or
`bubblewrap update`** (both regenerate `build.gradle`); `bubblewrap-init.mjs` and
`scripts/android-build.mjs` both call it. With the pinned CLI 1.27.0 the template already emits
36, so today it is a verified no-op guard — it exists so an older/newer template can't silently regress the target.

## Build a release

1. Bump in `android/twa-manifest.json`: `appVersionCode` **+1, always**, and **both**
   `appVersion` and `appVersionName` = current `package.json` version (`@bubblewrap/core` reads
   the legacy `appVersion` key as versionName; `appVersionName` alone is ignored on load).
2. `node scripts/android-build.mjs` → `android/app-release-bundle.aab` (and `app-release-signed.apk`).
   It is non-interactive, with stdin closed for every child. If `android/manifest-checksum.txt`
   is missing or no longer matches `twa-manifest.json` (SHA-1, as Bubblewrap computes it), it
   first runs `bubblewrap update --skipVersionUpgrade`, which regenerates the Gradle project and
   the checksum. Otherwise `bubblewrap build` would stop at its "apply changes?" prompt, and with a
   closed stdin that aborts the build. Then `patch-sdk36.mjs`, then `bubblewrap build`.
   It puts `android/` on the child's `PATH`, because Bubblewrap runs a bare `gradlew.bat`, and that
   fails with "'gradlew.bat' is not recognized" when `NoDefaultCurrentDirectoryInExePath` is set
   (e.g. under Claude Code).
3. Verify before uploading. Use the JDK from `jdkPath` (`<jdkPath>/bin`); download
   `bundletool-all-<ver>.jar` from github.com/google/bundletool/releases to a temp dir (not the repo):
   ```bash
   java -jar bundletool.jar dump manifest --bundle android/app-release-bundle.aab
   java -jar bundletool.jar dump resources --bundle android/app-release-bundle.aab --resource string/launcherName --values
   ~/.bubblewrap/android_sdk/build-tools/<ver>/aapt2 dump badging android/app-release-signed.apk
   keytool -printcert -jarfile android/app-release-bundle.aab
   ```
   Expect `package="dk.tbjensen.bunny.mathquest"`, the new `versionCode`/`versionName`,
   `minSdkVersion="24"`, `targetSdkVersion="36"`, no `POST_NOTIFICATIONS`, label
   `"Bunny's Math Quest"`, and the signer SHA-256 equal to the upload keystore's `upload` alias
   (`A2:FE:64:…:4C:FF`: the current upload key, generated 2026-11-18. That is the certificate's
   own "valid from" date and only means the key exists; it says nothing about Play accepting it).
4. Commit `android/` changes (explicit paths) through the normal PR gate.
5. Upload the `.aab` in Play Console — internal testing first, then promote. **Upload only once
   Play accepts the upload key.** Play Console accepts the current key only from
   **2026-11-20 15:46 CET**; before that, an AAB signed with it will not be accepted, even though
   it is correctly signed. Building and verifying earlier is fine.

Web deploys and wrapper releases are independent: content/gameplay updates reach the TWA via the
site, with no Play release. Only wrapper changes (SDK bumps, icon/name/colour, version) need a new AAB.

## Game-repo side: Digital Asset Links

`/.well-known/assetlinks.json` proves to Android that the Play app and this origin belong
together — without a matching fingerprint the TWA shows browser UI. It is copied into every
deploy by `scripts/deploy.mjs`. It carries **two** fingerprints:

1. the **Play App Signing** certificate SHA-256 (`00:2F:53:…:A1:CE:DD`) — the cert Play re-signs
   every store install with. (#51 had recorded a wrong value, `2A:D4:…:CE:40`, corrected
   2026-11-18 after a `keytool` check; see `docs/decisions.md`. Always verify with `keytool`,
   never transcribe from the Console page.)
2. the **upload key** SHA-256 (`A2:FE:64:…:4C:FF`, alias `upload`, added 2026-11-23), so a
   locally sideloaded `app-release-signed.apk` also runs without browser UI. Store installs only
   need the first.

`tests/assetlinks.test.mjs` pins both values. To re-verify the upload key:
`keytool -list -v -keystore <storeFile> -alias upload`. To re-verify the app-signing fingerprint: Play Console → *Test and release → App integrity → App signing key
certificate* → download `deployment_cert.der`, then
`keytool -printcert -file deployment_cert.der` and compare the `SHA256:` line with the file.
Verify live: `https://bunnys-math-quest.tbjensen.dk/.well-known/assetlinks.json` must return the
JSON, not the game page.
