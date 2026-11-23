# Deployment & app-store guide — Bunny's Math Quest

A step-by-step from "built game" → live PWA on `bunnys-math-quest.tbjensen.dk` (Cloudflare Pages) → Google
Play → iOS App Store.

> **Reality check first.** The stores do **not** host your web app.
> - **Cloudflare Pages** hosts the **web/PWA** (git-connected to this repo, production branch `main`; it's
>   the foundation the **Google Play** TWA loads from). **simply.com = the domain's DNS + email only**
>   (a CNAME points the subdomain at Cloudflare); it does **not** host files.
> - **Google Play** = wrap the hosted PWA as a **TWA** (Android `.aab`). Needs a Play Console account
>   ($25 one-time) + the hosted site.
> - **iOS App Store** = wrap with **Capacitor** (a native shell that **bundles** the web files). Needs a
>   **Mac with Xcode** + an **Apple Developer account ($99/yr)**. **Hosting the PWA alone does NOT get you
>   on the App Store.**
> - It's a **paid app, no ads, no IAP** (Torben's choice) → simplest kids-compliance, but you still need a
>   privacy policy, age rating, and a support URL.

---

## Part 0 — Prerequisites
- [ ] Domain `tbjensen.dk` on simply.com — **DNS + email only** (hosting is Cloudflare Pages). You have this.
- [ ] The game built with PWA support (after iter-18: `index.html` + `manifest.webmanifest` + `sw.js` +
      `assets/` + app icons).
- [ ] App icons generated (the bunny set: 192/512/512-maskable/180 + 1024).
- [ ] A privacy-policy page + support email (T-306).
- [ ] **For Google Play:** a Play Console account ($25), Node + `@bubblewrap/cli`.
- [ ] **For iOS:** a **Mac** with **Xcode**, an **Apple Developer account ($99/yr)**, Node + Capacitor.

---

## Part 1 — Host the PWA on `bunnys-math-quest.tbjensen.dk` (Cloudflare Pages)

Hosting is **Cloudflare Pages**, git-connected to this repo — **auto-deploys on every merge to `main`**,
free HTTPS, no manual upload. This is already set up and live; the steps below are the one-time wiring +
how to verify. (The repo commits the built `index.html` + PWA sidecars, so there is no Cloudflare build
step — it serves the repo root as-is.)

1. **Connect the repo.** Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git** →
   pick this repo. **Production branch = `main`. Build command = empty. Build output directory = `/`**
   (repo root — the committed `index.html`, `manifest.webmanifest`, `sw.js`, `assets/`, `privacy.html`,
   `terms.html`, `.well-known/`). Cloudflare serves HTTPS on a `*.pages.dev` URL automatically.
2. **Custom subdomain (DNS at simply.com, hosting at Cloudflare).** simply.com control panel → `tbjensen.dk`
   → **DNS** → add a **CNAME** `bunnys-math-quest` → `<project>.pages.dev` ("My DNS provider", not a DNS
   transfer). In Cloudflare Pages → the project → **Custom domains** → add `bunnys-math-quest.tbjensen.dk`;
   Cloudflare issues the cert. HTTPS is **mandatory** for a service worker / installable PWA.
3. **Deploy = merge.** `git push` / merge to `main` → Cloudflare builds and publishes automatically. To
   confirm what will be served, `npm run build` locally and check the repo-root `index.html` + sidecars.
4. **Custom headers (only if ever needed).** Add a Cloudflare **`_headers`** file at the repo root —
   **never `netlify.toml`** (Cloudflare ignores it). None is needed today.
5. **Verify:** open `https://bunnys-math-quest.tbjensen.dk` →
   - game loads and plays;
   - DevTools → Application → Manifest valid, Service Worker registered;
   - run **Lighthouse → PWA**: "Installable" ✓;
   - turn off network → reload → still works (offline).

---

## Part 2 — Google Play (TWA via Bubblewrap)

> **Superseded by `docs/twa-release.md`.** The wrapper now lives in-repo under `android/` (scripted
> `init`, `keystore.properties` signing, target SDK 36 guard). The steps below are the original
> first-launch sketch, kept for history — do not follow them (they would create a new signing key).

1. **Play Console account** — register ($25 one-time) at play.google.com/console.
2. **Generate the Android project** from the live manifest:
   ```bash
   npm i -g @bubblewrap/cli
   bubblewrap init --manifest https://bunnys-math-quest.tbjensen.dk/manifest.webmanifest
   ```
   Set: app name "Bunny's Math Quest", **package id** `dk.tbjensen.bunny.mathquest`, and let it create a
   **signing key** (keep it safe — never in the repo).
3. **Build the app bundle:**
   ```bash
   bubblewrap build      # → app-release-bundle.aab + the signing SHA-256
   ```
4. **Digital Asset Links** — put the printed **SHA-256** into `/.well-known/assetlinks.json` on
   `bunnys-math-quest.tbjensen.dk` so the TWA opens chrome-less:
   ```json
   [{ "relation": ["delegate_permission/common.handle_all_urls"],
      "target": { "namespace": "android_app", "package_name": "dk.tbjensen.bunny.mathquest",
                  "sha256_cert_fingerprints": ["<YOUR_SHA256>"] } }]
   ```
   Commit it and merge to `main` (Cloudflare auto-deploys); verify
   `https://bunnys-math-quest.tbjensen.dk/.well-known/assetlinks.json` is reachable.
5. **Localized app name.** Localize the **launcher label** in the generated Android project:
   `res/values/strings.xml` (en "Bunny's Math Quest"), `res/values-da/strings.xml` ("Bunnys Matematik
   Eventyr"), `res/values-de/strings.xml` ("Bunnys Mathe-Abenteuer"). (Names from `docs/store-metadata.md`.)
6. **Play Console listing:** upload the `.aab`; add languages **en/da/de** and give each its **localized
   title** (from `docs/store-metadata.md`) + descriptions, the **512 icon**, phone **screenshots**, a
   **1024×500 feature graphic**, **content rating (IARC)** questionnaire, **privacy policy URL**
   (`https://bunnys-math-quest.tbjensen.dk/privacy`), **Designed for Families** if targeting kids, set the app
   **Paid** with your price (~19–29 DKK), and submit for review.

---

## Part 3 — iOS App Store (Capacitor) — needs a Mac + Xcode

1. **Add Capacitor** to the repo (one-time):
   ```bash
   npm i @capacitor/core @capacitor/cli
   npx cap init "Bunny's Math Quest" dk.tbjensen.bunny.mathquest --web-dir=<built-output-dir>
   ```
   Point `--web-dir` at the built output (the folder with `index.html` + `assets/`). Bundling the files
   (vs loading the remote URL) gives offline + the best shot at Apple guideline **4.2**.
2. **Add the iOS platform + copy the web build:**
   ```bash
   npm i @capacitor/ios
   npx cap add ios
   npm run build && npx cap copy ios
   ```
3. **Open in Xcode** (on the Mac):
   ```bash
   npx cap open ios
   ```
   Set: **bundle id** `dk.tbjensen.bunny.mathquest`, version + build number, the **app icon** (the bunny
   1024 + sizes), a **launch screen** (use the splash/logo), and **Signing & Capabilities** → your Apple
   Developer **Team**. **Localize the app name:** add `da`/`de` localizations and set `CFBundleDisplayName`
   per `.lproj` `InfoPlist.strings` (da "Bunnys Matematik Eventyr", de "Bunnys Mathe-Abenteuer"; from
   `docs/store-metadata.md`).
4. **Test** on the simulator and a real device. Confirm it feels native: offline works, icon + splash
   present, no browser chrome, portrait lock.
5. **Archive & upload:** Xcode → Product → Archive → Distribute App → App Store Connect.
6. **App Store Connect:** create the app record; set **Paid** pricing tier (~19–29 DKK), **age rating**,
   **privacy nutrition labels** ("Data Not Collected"), **screenshots** per device size, description
   (da/en/de), **support URL** + marketing URL, and submit for review. (Kids Category, if used, forbids
   third-party analytics/ads — you have none.)

> **No Mac?** Options: a cloud-Mac service (MacStadium / MacinCloud) for the Xcode steps, or
> **PWABuilder**'s iOS package — but Capacitor on a real Mac is the most reliable for passing review.

---

## Part 4 — Compliance checklist (both stores, kids' app)
- [ ] **Privacy policy** hosted at `https://bunnys-math-quest.tbjensen.dk/privacy` (state: no data collected, no ads,
      no IAP). Linked in both store listings.
- [ ] **Support URL/email** (stores require it).
- [ ] **Age rating** completed (IARC for Play, Apple age rating).
- [ ] **Designed for Families** (Play) / **Kids Category** (Apple) reviewed if you target the kids
      programs — both forbid third-party ads/analytics (you have none).
- [ ] **Parental gate** in-app before any external link (privacy policy / studio site) — T-306.
- [ ] App-store assets: icon, screenshots, feature graphic, descriptions (da/en/de).
- [ ] **Localized app name** per locale (en "Bunny's Math Quest", da "Bunnys Matematik Eventyr", de "Bunnys Mathe-Abenteuer") — set in both store listings + the native launcher labels. Source: `docs/store-metadata.md`.

---

## Part 5 — Shipping an update later
1. Make the change → `/deploy patch` (new version) → merge to `main`.
2. **Web/PWA:** nothing to upload — **Cloudflare Pages auto-deploys the merge to `main`**. The service
   worker's versioned cache (`bmq-<version>`) rolls users onto the new build on next load.
3. **Google Play:** `bubblewrap update` → `bubblewrap build` → upload the new `.aab`.
4. **iOS:** `npm run build && npx cap copy ios` → bump build number in Xcode → Archive → upload.
5. Keep the same signing keys/certs (store them safely, off-repo) — losing them blocks updates.

---

## Quick sequence (TL;DR)
1. Stand up `bunnys-math-quest.tbjensen.dk` on **Cloudflare Pages** (production branch `main`, free HTTPS);
   simply.com holds only the DNS CNAME.
2. Land iter-18 (PWA) + the bunny icons; build; merge → Cloudflare auto-deploys → verify installable + offline.
3. Add the privacy page + support email; finish the legal/parental gate (T-306).
4. Google Play: Bubblewrap → `.aab` → assetlinks → Play Console listing → submit (paid).
5. iOS (on a Mac): Capacitor → Xcode signing + icon + splash → Archive → App Store Connect → submit (paid).
