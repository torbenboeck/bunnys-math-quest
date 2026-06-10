# Iteration 21 — legal pages, parental gate, brand hygiene (T-306)

Release-readiness compliance: a **privacy policy** + light **terms**, a **parental gate** before any
external link, an `assetlinks.json` placeholder for the future TWA, and fixing stale brand strings.
**UI + content + config — no engine changes.** Branch from up-to-date `origin/main`. Three-locale rule
applies to user-facing strings.

> **The legal text is a DRAFT for human review — not final legal advice.** Write clear, accurate copy
> from the facts below; Torben reviews before it goes live.

## Facts to use
- **Legal entity:** Bluestar I/S, **CVR 44435179**, Denmark.
- **Support contact:** `<SUPPORT_EMAIL>` — **placeholder; Torben sets the real address** (e.g.
  `support@tbjensen.dk`). Stores require a working support email/URL.
- **Data practice (the key selling point):** the game collects **no personal data**, has **no accounts,
  no ads, no in-app purchases, no third-party tracking/analytics**. The only storage is **`localStorage`
  on the device** (name, progress, settings) — never transmitted anywhere. This makes COPPA / GDPR-K
  compliance simple: there is no data collection to disclose beyond local-only storage.

## 1. Privacy policy + terms (public pages)
- Add **static pages** served at the deploy root: `privacy.html` and `terms.html` (so stores get a public
  **privacy-policy URL** like `https://bunny.tbjensen.dk/privacy.html`). Keep them simple, styled to match
  the game, and **localized** (da/en/de — either three pages or a language switch).
- **Privacy policy** states: no personal data collected; local-only `localStorage`; no ads/IAP/tracking;
  it's a children's app and collects nothing; data controller = Bluestar I/S, CVR 44435179, contact
  `<SUPPORT_EMAIL>`; how to clear data (uninstall / reset progress in settings).
- **Terms** (light): ownership, acceptable use, "as-is", contact. (Apple also accepts its standard EULA;
  a simple terms page is enough.)
- Make sure the deploy pipeline ships these files (they're served from the site root, copied like the
  other deploy artifacts).

## 2. Parental gate (before leaving the kids' experience)
- Required by Apple **Kids Category** and Google **Designed for Families**: before any action that **leaves
  the app** (opening the privacy policy, terms, or a studio link), show a **parental gate** the target
  child can't trivially pass.
- Implement a small reusable gate: e.g. **"type the current year"** or **a two-digit multiplication**
  (harder than the gameplay), answer not shown, wrong answer → stays. Then proceed to the external link.
- Wire it in front of every external link (the settings/credits links to privacy/terms, the Bluestar
  studio link in the iter-16 credits). New `gate.*` strings → all three locales.

## 3. assetlinks.json placeholder (future Google Play TWA)
- Add `/.well-known/assetlinks.json` (placeholder content + a comment) so the path exists and deploys; the
  real SHA-256 of the TWA signing key gets filled in during store packaging (see
  `docs/deployment-and-store-guide.md` Part 2). Ensure the deploy pipeline ships the `.well-known/` folder.

## 4. Brand hygiene
- **Fix the stale brand in `netlify.toml`** ("Cipher Quest" → "Bunny's Math Quest"). Note: hosting is
  moving to **Cloudflare Pages**, so `netlify.toml` may be unused — but don't leave the wrong brand in the
  repo. (If a Cloudflare Pages config/headers file is wanted, add it; otherwise just correct the string.)
- **Grep the repo for any remaining "Cipher Quest"** in user-facing strings, meta tags, or config and fix
  them (the brand is **Bunny's Math Quest**, studio **Bluestar Games / Bluestar I/S**).

## Tests + verification
- e2e: the parental gate appears before each external link and blocks a wrong answer; privacy/terms pages
  load and are linked from settings/credits; language switch works on them.
- dict-sync green with new `gate.*` (and any legal-link label) keys in all three locales.
- Confirm `privacy.html`, `terms.html`, and `.well-known/assetlinks.json` are present in the build/deploy
  output. No "Cipher Quest" left anywhere (grep clean).
- **Human review:** Torben reviews the legal copy + sets `<SUPPORT_EMAIL>` before this merges.

## Ship → deploy
- `/ship` (Codex, 5-cycle). Because of the legal-copy review, **pause for Torben's approval before merge**.
  Then `/deploy patch`.

## Out of scope
- Cookie consent (no cookies/tracking used). Account/data-deletion flows (no accounts). The actual store
  privacy-label forms (done in the store consoles, see the deployment guide).
