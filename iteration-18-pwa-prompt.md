# Iteration 18 — PWA + app-store packaging

Turn Bunny's Math Quest into an **installable PWA** and lay the groundwork to ship it to the **Google
Play Store** and **iOS App Store**.

> **Read this first — the honest reality.** A PWA **cannot be uploaded directly** to either store. The
> PWA is the *foundation*; each store needs a **native wrapper**:
> - **Google Play:** wrap the PWA as a **TWA (Trusted Web Activity)** via **Bubblewrap** or **PWABuilder**.
> - **iOS App Store:** wrap it (WKWebView) via **Capacitor** (recommended) or **PWABuilder**. Apple
>   guideline **4.2 (minimum functionality)** means a thin web-view wrapper can be **rejected** — it must
>   feel app-like (offline, native splash/icon, no broken web chrome).
>
> So this splits into **Part A — the PWA (in-repo, Ralph-able, one PR)** and **Part B — store packaging
> (separate, partly-manual: needs developer accounts, a Mac for iOS, signing keys, store listings, and a
> privacy policy)**. Part A is the deliverable for the autonomous loop; Part B is a guided checklist.

---

## Coexistence with the "works by double-click (`file://`)" invariant
The game must still run from `file://` by double-click **and** as a served PWA. Therefore:
- Service workers only work over **https/localhost**, never `file://`. **Feature-detect and register the
  SW only when `location.protocol` is `http(s):`** — on `file://` it silently no-ops, game still works.
- The `<link rel="manifest">` and meta tags are harmless on `file://`.
- All asset paths stay **relative** (they already are).
- **Deploy artifact evolves:** the hosted build is no longer a lone `index.html` — it gains
  `manifest.webmanifest`, `sw.js`, and `/icons/*`. The double-click single-file use is unaffected.
  Update `CLAUDE.md`'s "single built HTML file" description to note the hosted PWA also ships these
  sidecar files.

---

# Part A — the PWA (in-repo, one PR)

## A1. Web App Manifest (`manifest.webmanifest` at the deploy root)
- `name` "Bunny's Math Quest", `short_name` (≤12 chars, e.g. "Bunny Math"), `description`, `lang`/`dir`,
  `start_url` "./", `scope` "./", `display` "standalone", `orientation` "portrait",
  `background_color` + `theme_color` (match the menu chrome — feeds the status bar), `categories`
  ["games","education"], and the `icons` array (A2).
- Emit it from the build (`build.mjs`) with the version injected, and have `scripts/deploy.mjs` copy it
  into `deploy/<version>/` and the canonical hosted root.
- **Manifest name stays English** ("Bunny's Math Quest") — web manifests have no per-locale name. The
  **localized** app names (da "Bunnys Matematik Eventyr", de "Bunnys Mathe-Abenteuer") live in the native
  wrappers + store listings (Part B); single source of truth: `docs/store-metadata.md`.

## A2. Icons (square — this is a design decision → human sign-off)
- PWA/store icons must be **square**; the Bluestar logo is a **wide wordmark**, so it is NOT a good app
  icon. The app icon should represent **the game** — recommend either the **bunny mascot** (crop/redraw
  from `assets/bunny-spritesheet.png`) or the **blue star** mark on a solid brand background. **Pick the
  icon art with me (visual sign-off), like the logo PR** — do not ship an auto-padded wordmark.
- Required set (PNG): **192×192** and **512×512** (`purpose:"any"`), a **512×512 maskable** (with ~20%
  safe-zone padding so Android's adaptive mask never clips it), and **180×180 apple-touch-icon**. Also a
  monochrome/512 for completeness is nice-to-have. Put them in `assets/icons/` and reference in the
  manifest + `<head>`.

## A3. Service worker (`sw.js`, separate file at the deploy root)
- **Precache** the app shell (`index.html`, the manifest, every file under `assets/` incl. the new logo
  + icons) on install; **cache-first** at runtime (the game makes no runtime network calls, so this makes
  it **fully offline**). Name the cache by **`BMQ_VERSION`**; on `activate`, delete old-version caches.
  Use a sane `skipWaiting`/`clients.claim` so updates roll out on next load.
- Generate the precache file list at build time (`build.mjs`) so it can't drift from what's shipped.
- **Register guarded:** only `navigator.serviceWorker.register('sw.js')` when served over http(s) and
  `'serviceWorker' in navigator`.

## A4. `<head>` meta (in `src/index.src.html`)
- `<link rel="manifest" href="manifest.webmanifest">`, `<meta name="theme-color" …>`,
  `apple-mobile-web-app-capable=yes`, `apple-mobile-web-app-status-bar-style`,
  `apple-mobile-web-app-title` "Bunny Math", `<link rel="apple-touch-icon" href="assets/icons/apple-touch-icon.png">`.
  iOS **startup images** (splash) are optional polish. Viewport already exists.

## A5. Build / deploy wiring
- `build.mjs`: emit `manifest.webmanifest` + `sw.js` (with version + precache list injected) alongside
  `index.html`. `deploy.mjs`: copy them + `assets/icons/` into `deploy/<version>/` and re-point
  `deploy/latest/`. Pick a **canonical hosted URL** (the site root / `latest`) for `scope`/`start_url`
  and for the store wrappers to target — the per-version subfolders are archives, not the PWA origin.

## A6. Verify
- **Lighthouse PWA audit passes** (installable: manifest valid, icons present, SW registered, offline
  works, themed). Run against the served build (`e2e-serve.mjs`-style http origin), not `file://`.
- Manual: "Add to Home Screen" on Android Chrome **and** iOS Safari; launches standalone (no browser
  chrome); **works offline** after first load; `file://` double-click still works with **no console
  errors** and no SW.
- e2e: SW registers on the http origin and not on `file://`; manifest link present; icons resolve.

---

# Part B — store packaging (separate track; needs accounts + signing + a privacy policy)

> Mostly **outside the repo and outside the autonomous loop.** Treat as a guided checklist; several steps
> need human action (accounts, a Mac, signing keys — never commit keys to the repo).

## B1. Shared prerequisites
- A **canonical HTTPS host** for the PWA (Netlify / GitHub Pages / Cloudflare Pages — already available).
- A **privacy policy URL** — **required by both stores**, and mandatory because the audience is children.
- **Age rating** (IARC for Play, Apple age rating) — it's a kids' math game.
- **Kids-compliance is gating:** no third-party tracking/ads (or only certified kid-safe ads), COPPA /
  GDPR-K. Google Play **"Designed for Families / Teacher Approved"** and Apple **Kids Category** both add
  requirements (no third-party analytics/ads, parental gate for any external links/purchases). **This is a
  stop-and-ask / human-owned area — do not make compliance calls autonomously.**

## B2. Google Play (TWA)
- Package with **Bubblewrap** (`@bubblewrap/cli`) or **PWABuilder** → an Android `.aab`.
- Host **`/.well-known/assetlinks.json`** (Digital Asset Links) on the PWA origin with the **SHA-256 of
  the app signing key** — this removes the browser address bar in the TWA. (HTTPS required.)
- Play Console account (one-time **$25**), app signing, store listing (512 icon, 1024×500 feature
  graphic, phone screenshots, descriptions), content rating, privacy policy, Families program if targeting
  kids.
- **Localized app name** (from `docs/store-metadata.md`): set the per-locale **store-listing title** in
  Play Console (add languages en/da/de), and localize the **launcher label** in the generated Android
  project — `res/values/strings.xml` (en default "Bunny's Math Quest"), `res/values-da/strings.xml`
  ("Bunnys Matematik Eventyr"), `res/values-de/strings.xml` ("Bunnys Mathe-Abenteuer").

## B3. iOS App Store
- Wrap with **Capacitor** (recommended: real native shell + plugins, best 4.2 odds) or the **PWABuilder
  iOS** package (WKWebView). **Requires macOS + Xcode** to build/sign.
- Apple **Developer Program ($99/yr)**, app icons + launch screen, signing/provisioning, App Store Connect
  listing, **privacy nutrition labels**.
- **Localized app name** (from `docs/store-metadata.md`): localize `CFBundleDisplayName` per `.lproj`
  (`en`/`da`/`de` `InfoPlist.strings`) so the home-screen label is "Bunnys Matematik Eventyr" in Danish,
  "Bunnys Mathe-Abenteuer" in German; and set the per-locale **App Store Connect** listing title to match.
- **Guideline 4.2 risk:** thin web wrappers get rejected — mitigate with offline support, native splash +
  icon, no visible browser chrome, app-like feel. Kids Category → no third-party analytics/ads, parental
  gate, privacy policy.

## B4. Recommended sequencing
1. Land **Part A** (the PWA PR); confirm Lighthouse installable + offline + iOS/Android "Add to Home
   Screen".
2. Stand up the canonical HTTPS host + privacy policy.
3. **Play first** (TWA via Bubblewrap is the lower-friction path), then **iOS** (Capacitor; needs the Mac).
4. Keep signing keys / store credentials **out of the repo** (a secrets manager / local only).

## Out of scope (this iteration)
- Native gameplay features beyond the web app; push notifications; in-app purchases. The game stays the
  single web codebase wrapped per store.
