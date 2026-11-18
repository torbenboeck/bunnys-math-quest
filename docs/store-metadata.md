# Store metadata — single source of truth (localized)

The app ships under a **localized display name** per store/locale. This file is the source of truth; the
store consoles (App Store Connect / Play Console) and the native wrappers reference these.

## Localized display name
| Locale | App / store name |
|--------|------------------|
| en-US  | **Bunny's Math Quest** |
| da-DK  | **Bunnys Matematik Eventyr** |
| de-DE  | **Bunnys Mathe-Abenteuer** _(confirm with Torben)_ |

## Where each name is used
- **Store listing title** — set per-locale in App Store Connect (Localizations) and Play Console (Store
  listings → add language). Each locale gets its own title from the table above.
- **Native app label** (the name under the home-screen icon):
  - **Android (TWA):** **one name everywhere** — `name` and `launcherName` are both
    "Bunny's Math Quest" in every locale, no localised `strings.xml` (decided 2026-11-18, matches the
    live Play listing; see `docs/decisions.md` and `docs/twa-release.md`). *(Superseded plan: per-locale
    `values-da/` / `values-de/` labels.)*
  - **iOS (Capacitor):** `CFBundleDisplayName` per `.lproj` (`en.lproj`, `da.lproj`, `de.lproj`)
    InfoPlist.strings.
- **PWA manifest** (`manifest.webmanifest`): **one** value only — keep `name` = "Bunny's Math Quest",
  `short_name` = "Bunny Math" (web manifests don't support per-locale names natively). The localized
  names live in the native wrappers + store consoles above.
- **In-game title** (optional): if we want the menu/brand to also read the localized name, drive it from
  the dicts per language. Currently out of scope unless Torben asks.

## Launch configuration (Google Play — Designed for Families)
| Field | Value |
|-------|-------|
| **Package id (Android)** | `dk.tbjensen.bunny.mathquest` (series namespace `dk.tbjensen.bunny.*`, immutable after first submission) |
| **Price** | **Paid, 19 DKK** |
| **Program** | **Designed for Families** (children's app; target age set via the Families questionnaire) |
| **Developer account** | **Organization account — Bluestar Games** (Bluestar I/S, CVR 44435179). Needs D-U-N-S before the account is created. |
| **Support email** | `support@tbjensen.dk` |
| **Privacy policy URL** | `https://bunnys-math-quest.tbjensen.dk/privacy` |
| **Terms URL** | `https://bunnys-math-quest.tbjensen.dk/terms` |
| **Data safety** | **No data collected, no data shared.** (Local-only `localStorage`; no ads/IAP/tracking — see privacy.html.) |
| **Age rating** | IARC questionnaire → "Everyone"; no ads, no IAP, no user-generated content, no data collection. |

> Hosting: **Cloudflare Pages**, production branch `main`, custom domain `bunnys-math-quest.tbjensen.dk`.
> The legal pages + `/.well-known/assetlinks.json` ship from the repo root via `deploy.mjs` (T-306).

## Store-asset checklist (Play Console)
- [x] **App icon 512×512** — `assets/icons/bunny-icon-512.png` (have it).
- [ ] **Feature graphic 1024×500** — needs making (pixel-art bunny + title on the brand background).
- [ ] **Phone screenshots** — ≥2 (Play needs 2–8), portrait, from the live build (menu, a level mid-play, win screen).
- [ ] **Short description** (≤80 chars) — da / en / de. _TBD (draft from the in-game tagline)._
- [ ] **Full description** — da / en / de. _TBD._
- [ ] **IARC content-rating questionnaire** — answers: no violence, no ads, no IAP, no UGC, no data collection, no location → expect "Everyone / PEGI 3".
- [ ] **Data safety form** — "No data collected" + "No data shared" (matches privacy.html).
- [ ] **Designed for Families / target-age questionnaire** — children's app; confirm the target age band(s) with Torben (e.g. 5–8).
- [ ] **Localized store titles** — from the table above (da/en/de).

## TWA / `.aab` — historical notes (pre-launch)
> **Current runbook: `docs/twa-release.md`** (wrapper lives in `android/`). The notes below predate
> the launch. The assetlinks placeholder was replaced in #51, but with a **wrong** fingerprint
> (`2A:D4:…:CE:40`); the verified Play App Signing SHA-256 (`00:2F:53:…:A1:CE:DD`) landed on
> 2026-11-18 (see `docs/decisions.md`).

The Android `.aab` is **not needed** until the Play Organization account + D-U-N-S exist. When building:
- Use **Google Play App Signing**: Google holds the app-signing key; we keep only a **recoverable upload key**.
  This removes the "lose the key → can never update" risk.
- Generate the **upload key off the sandbox** (Torben's machine or CI) and back it up securely (password manager);
  **never commit it**.
- Finalize `/.well-known/assetlinks.json`: put the SHA-256 of the **Play app-signing certificate**
  (Play Console → Setup → App signing) into `sha256_cert_fingerprints`, then re-deploy. The repo ships a
  placeholder today (T-306). Full steps: `docs/deployment-and-store-guide.md` Part 2.

> Entity: **Bluestar I/S, CVR 44435179**, Denmark. Studio brand: **Bluestar Games**.
