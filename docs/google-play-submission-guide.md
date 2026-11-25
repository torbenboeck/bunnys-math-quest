# Google Play submission — full tutorial (Bunny's Math Quest)

Specific to: **Organization account "Bluestar Games"** (Bluestar I/S, CVR 44435179), **no D-U-N-S yet**,
**TWA** wrapper of the live PWA at **`https://bunnys-math-quest.tbjensen.dk`**, **paid 19 DKK**,
**Designed for Families**, support **support@tbjensen.dk**.

Two timelines run in parallel: the **account/verification track** (slow, bureaucratic — start now) and the
**app-artifacts track** (Claude Code + you can prep while you wait).

---

## Phase 0 — D-U-N-S number (the long pole — start TODAY)
An Organization account requires a **D-U-N-S number** (free, but issuance can take ~1–4 weeks).
- **Easiest route: get it through Google.** Begin the Play Console org registration (Phase 1); at the
  business-verification step Google both **looks up** an existing D-U-N-S and, if none, shows a **"request
  a free D-U-N-S number"** link to the correct Dun & Bradstreet form — skip the dnb.com marketing maze.
- Fill the D&B form with: legal name **Bluestar I/S**, registered address, **CVR 44435179**, contact
  (support@tbjensen.dk or your phone). D&B may email/phone to verify.
- You can't *finish* org verification until the number is issued and Google confirms the org details match.

> **Good news (Org vs Personal):** new **personal** Play accounts must run a **20-tester / 14-day closed
> test** before they may apply for production. **Organization** accounts are exempt from that — another
> reason you chose the org route.

## Phase 1 — Create the Play Console account (Organization)
1. Go to **play.google.com/console** and sign in with the Google account that should **own** the developer
   account (pick deliberately — ownership transfer later is painful; a dedicated account is cleanest).
2. Pay the **one-time $25** registration fee.
3. Account type → **Organization**.
4. Enter: legal org name **Bluestar I/S**, address, website (`https://bunnys-math-quest.tbjensen.dk` or a
   studio site), contact email **support@tbjensen.dk**, and the **D-U-N-S** (request via the link if none).
5. Set the **public developer name** = **Bluestar Games** (what players see).
6. Complete **identity + business verification** (upload ID / org docs if asked). This can take several days
   after the D-U-N-S is issued.

## Phase 2 — Prep the app artifacts (parallel — Claude Code does most)
- [ ] **Privacy policy live** at `https://bunnys-math-quest.tbjensen.dk/privacy` (T-306 — in progress).
- [ ] **TWA `.aab`** via Bubblewrap, package id **`dk.tbjensen.bunny.mathquest`**, built with **Play App
      Signing** (see Phase 4). Build it on your machine or CI (not the ephemeral sandbox); keep the
      **upload keystore** backed up off the repo.
- [ ] **`assetlinks.json`** ready to deploy to `https://bunnys-math-quest.tbjensen.dk/.well-known/` (the
      SHA-256 is filled in Phase 4 — it must be Google's **app-signing** cert, not your upload key).
- [ ] **Store-listing assets:** app **icon 512×512** (have it — the bunny icon), **feature graphic
      1024×500** (needs making), **2–8 phone screenshots**, **short description (≤80 chars)** + **full
      description (≤4000)** in **da/en/de** (source: `docs/store-metadata.md`).
- [ ] **Localized app names:** da "Bunnys Matematik Eventyr", en "Bunny's Math Quest", de "Bunnys
      Mathe-Abenteuer".

## Phase 3 — Create the app + fill the console (after the account is verified)
1. **Create app:** default name + language; type **Game**; **Paid**.
2. **Store listing** per locale (da/en/de): title, short + full description, icon, feature graphic,
   screenshots.
3. **Pricing:** Paid, **19 DKK**; review the auto-converted prices for other countries.
4. **Content rating:** complete the **IARC** questionnaire (educational kids' game, no violence) → submit.
5. **Data safety:** declare **no data collected, no data shared** (local-only `localStorage`).
6. **App content / Target audience:** target age = children; **ads = No**; privacy policy URL =
   `https://bunnys-math-quest.tbjensen.dk/privacy`.
7. **Designed for Families:** opt in, complete the Families questionnaire (no third-party ads/analytics —
   you have none).

## Phase 4 — Upload, sign, release
1. Create a release — **start with a Closed (or Internal) testing track**, not straight to Production, so
   you can verify on a real device first.
2. **Enable Play App Signing** (default for new apps): Google holds the **app signing key**; you upload
   with your **upload key**. This means a lost upload key is recoverable — a lost key is no longer fatal.
3. **Upload the `.aab`.**
4. **Fix the TWA address bar (the classic gotcha):** copy the **SHA-256 of the *app signing* certificate**
   from **Play Console → (your app) → Test and release → App integrity → App signing key certificate** —
   NOT your upload key — into `assetlinks.json`, deploy it to
   `https://bunnys-math-quest.tbjensen.dk/.well-known/assetlinks.json`, and verify it loads. (If you use
   the upload key's SHA, the TWA will show a browser address bar.)
5. Install the testing build on an Android device → confirm it launches full-screen (no URL bar), works
   offline, icon + splash correct.
6. **Promote to Production** and **submit for review.** First review for a **kids/Families** app is
   stricter and can take several days to ~a week.

## Phase 5 — Updates later
- Rebuild: follow **`docs/twa-release.md`** → *Build a release*. In `android/twa-manifest.json`
  bump `appVersionCode` (+1, always) **and** set both `appVersion` and `appVersionName` to the
  current `package.json` version (Bubblewrap reads the legacy `appVersion` key as versionName;
  `appVersionName` alone is ignored) →
  `node scripts/android-build.mjs` (runs `bubblewrap update --skipVersionUpgrade` when the
  manifest changed, then `patch-sdk36`, then the signed build) → verify → upload the new `.aab`,
  roll out. Same upload key every time.

---

## The critical gotchas (don't skip)
1. **D-U-N-S is the long pole** — start it today via the Google flow; everything else can wait on it.
2. **assetlinks uses the APP-SIGNING SHA-256 from Play Console (App integrity), not the upload key.**
3. **Keep the upload keystore + password backed up off the repo** (password manager). With Play App
   Signing it's recoverable, but losing it still means a support dance.
4. **Test on a real device via a testing track before Production.**
5. **Privacy policy URL is mandatory** for a kids/Families app — T-306 must be live first.
