# Iteration 17 — Bluestar Games logo (official studio branding)

Bring the **Bluestar Games** studio logo into the game as an official asset, in two places:
a **launch splash** on cold load and a **discreet studio mark on the start/menu screen**. (The third
placement — a credits line in the `?` rules overlay — is handled in `iteration-16-rules-legend-prompt.md`;
do that there, not here.)

**Scope:** standalone **UI + asset PR**. No engine changes, no generator/solver edits. Branch from
up-to-date `origin/main`.

## Source art (already in the repo)
`suggested-assets/2026-06-10-bluestar-games-logo/`:
- `BluestarGamesLogo-light-bg.png` (1024×768, **transparent**, **dark navy ink** → for **light**
  surfaces).
- `BluestarGamesLogo-dark-bg.png` (1024×768, **transparent**, **white/light ink** → for **dark**
  surfaces).
- `BluestarGamesLogo.png` (1024×1536 combined original — keep as the master, don't ship it).

The mark = "Bluestar GAMES" wordmark (blue star as the "a") + a die/meeple/lightbulb trio, blue accent
(~`#2da8ff`). Both shipping files have large transparent margins.

## Standing rules
- Edit **`src/index.src.html` only** for runtime; `index.html` is built. **Do not touch the engine
  region.** Any new user-facing text → all three dict files + `INLINE_DICTS`, dict-sync green.
- `assets/` is copied by `scripts/deploy.mjs` into every `deploy/<version>/assets/` — new logo assets go
  there and must be listed in `assets/README.md`.
- `/ship` + 5-cycle Codex policy. **But this PR is a visual change** → see "Human sign-off" below;
  do **not** auto-merge a purely visual change without my screenshot approval.

## 1. Asset prep
- Copy the two transparent variants into `assets/` with intent-clear names:
  - `assets/bluestar-logo-on-light.png` ← `…-light-bg.png` (dark ink)
  - `assets/bluestar-logo-on-dark.png` ← `…-dark-bg.png` (light ink)
- **Trim the transparent margins** (mechanical crop, no recolor) so the art bounds are tight and scale
  predictably in CSS, and **down-scale to web sizes** (the menu mark needs ≤ ~600px wide; the splash can
  use ≤ ~900px). Keep RGBA transparency. Keep the originals untouched in `suggested-assets/`.
- Add the new files to the `assets/README.md` table (dimensions + role).
- **Pick the variant per surface by that surface's actual background** (read the CSS): light-ink logo on
  dark surfaces, dark-ink on light. If a surface's background can vary, default to the variant with the
  better contrast and note it.

## 2. Launch splash (cold load only)
- On cold app load, show a brief brand splash: the logo centered on a branded backdrop, **fade in → hold
  → fade out (~1–1.5 s total)**, then reveal the normal entry flow. It **precedes** the existing
  name-gate / menu — it does not replace the name prompt or tutorial.
- **Skippable** by tap / click / any key → dismiss immediately to the menu.
- **Once per load**, not on in-app navigation (back-to-menu must NOT re-trigger it). A per-load in-memory
  flag is enough — do not gate it behind `localStorage`.
- **`prefers-reduced-motion`:** skip or shorten the animation (no long fade). Don't delay interactivity
  beyond the short hold — preload the menu behind the splash.
- Accessible: `role`/`aria-label`, focus returns to the menu on dismiss, screen-reader-skippable, and it
  must never trap a returning player.

## 3. Menu studio mark
- A small, discreet logo on the start/menu screen (e.g. a footer "a Bluestar Games game" area), variant
  matching the menu background, with `alt`/`aria-label` "Bluestar Games". Must not crowd the existing
  menu (modes, language, name, continue). Mobile-first: scales down cleanly on a phone viewport, ≥ the
  surrounding tap targets' breathing room, no overlap.

## 4. i18n
- The logo image already contains the "GAMES" wordmark, so likely only **alt text** is needed. If you add
  any visible tagline (e.g. "A game by Bluestar Games"), add keys to all three locales + `INLINE_DICTS`
  and run dict-sync. Don't bake translatable text into the image.

## 5. Tests + verification
- **e2e** (`e2e-features.mjs` + a phone check in `e2e-mobile.mjs`): splash shows on load, auto-dismisses,
  and is dismissable by tap and by key; it does **not** reappear on back-to-menu navigation; the menu
  mark is present; no layout breakage at phone widths. Drive the **built `index.html`** (rebuild first).
- Asset present in the build and copied into `deploy/<version>/assets/` on `/deploy`.
- Perf: the logo PNGs are reasonably sized (per asset-prep); confirm no jank on the splash fade.
- **Human visual sign-off (required):** capture screenshots of the splash and the menu mark (desktop +
  phone) and attach them to the PR. **Pause for my approval before merge** — visual branding is a
  judgment call, so this PR does not take the autonomous auto-merge path until I've eyeballed it.

## Ship → deploy
- `/ship` (Codex gate, 5-cycle) — but hold the merge for my visual approval (above). Then `/deploy patch`
  → release PR, symlink check, merge.

## Out of scope
- Favicon / apple-touch-icon / `og:image` / PWA manifest / `theme-color` (not requested this round —
  leave a one-line `docs/future-features.md` note that a **square** app-icon crop of the star mark would
  be needed for these).
- A "Bunny's Math Quest" game wordmark (separate from the studio logo).
- The rules-overlay credits line — that's in `iteration-16-rules-legend-prompt.md`.
