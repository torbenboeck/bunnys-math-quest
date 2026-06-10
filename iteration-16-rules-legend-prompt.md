# Iteration 16 — "?" rules & legend overlay (anytime help)

A persistent **`?` help button** the player can tap **at any time** to see a short "how to play"
summary **and a legend of every cell/icon** and what it means. Today the game only explains itself via
the campaign tutorial (`tutorial.*`, campaign-intro only) and the one-time teleport/mystery intros
(`openIntro`, `INTRO_TELEPORT_KEY`/`INTRO_MYSTERY_KEY`) — there is no way to re-read the rules or look
up what a symbol means mid-game. This adds that, as a self-contained reference.

**Scope:** this is a **standalone UI + i18n PR**, not part of the linearity engine work. It ships
**after** the iter-15 linearity Stage B PR is merged. No engine changes, no generator/solver edits.

## Standing rules (do not violate)
- Branch from **up-to-date `origin/main`**. Edit **`src/index.src.html` only** for runtime; `index.html`
  is built, never hand-edited. **Do not touch the engine region** (`@@ENGINE_START@@`…`@@ENGINE_END@@`).
- **Three-locale alignment is mandatory and semantic.** Every new user-facing string is added to all
  three dict source files (`dict-da-dk.md`, `dict-en-us.md`, `dict-de-de.md`) **and** the runtime mirror
  `INLINE_DICTS`, with real translations (not placeholders). Run the dict-sync unit test.
- Determinism / no engine behaviour change. `/ship` per PR with the 5-cycle Codex policy. `/deploy
  patch` for the release (mechanical, symlink check, no auto-merge).

---

## What to build

### 1. The rules button — a **book icon** (not a `?`)
- A small, always-available **book (📖) icon button** that opens the rules overlay. In-game it lives in
  the HUD icon bar above the board (the bar is built in `iteration-19-ui-iconography-prompt.md` — if
  that hasn't landed yet, place the book button in the current HUD and iter-19 will fold it into the
  bar). Mobile-first: ≥44px tap target, `aria-label` from a new dict key (`rules.button` / "Regler og
  symboler"). Keyboard-reachable; pressing it opens the overlay. Use an inline SVG book glyph
  (consistent with the existing inline-SVG corner icons), not an emoji.
- **Also surface it on the start/mode menu** (same handler) so a player can read the rules before
  starting — a single shared `openRules()` entry point, reachable both in-game and from the main menu.

### 2. The overlay — reuse the existing modal pattern
- Reuse the existing intro/quiz overlay styling and behaviour (modal-over-board, dim backdrop), the
  same close affordance, **Esc to close**, focus-trap while open, and restore focus to the `?` button
  on close. It must layer cleanly over the board and over an open level (it's reference-only — it
  changes no game state, costs no moves, never reveals a level's answer).
- Two parts: a short **"How to play"** recap, then the **legend**.

### 3. "How to play" recap (keep it child-simple — Frida is the player)
Three or four short lines, reusing/condensing the existing `tutorial.*` copy so wording stays
consistent: you ARE the number on the badge above the bunny; tap an adjacent cell to move (desktop:
arrow keys); step on the yellow operator cells to change your number; reach the **green goal cell**
showing the target number to win; fewer moves → more stars ★.

### 4. The legend — one row per cell/icon, sourced from the real render code
**Enumerate the icons from the actual rendering (single source of truth — do not invent glyphs).**
Read `renderSpecials` / the cell-render path (~`src/index.src.html` L1857–1913) and the operator/goal/
start rendering, and build one legend row per visual the player can actually see:
- **Bunny + score badge** — "This is you. The number on the badge is your value right now."
- **Start cell** (`ui.startCell` / START) — where you begin.
- **Green goal cell** — "Reach it with your number equal to the target shown on it."
- **Operator cells** (the yellow `+ − × ÷` cells) — "Step on one to add / subtract / multiply / divide
  your number." Show all four operator symbols as they render in-game (×/÷ glyphs, not `*`/`/`).
- **Mystery `?` cell** — "A surprise! Answer a question to get a bonus or a hint. Turns into ✓ once
  done." **Keep it generic** — do NOT spoil the bonus/hint/flavor taxonomy; the player sees only `?`.
- **Teleport** — show the in-game teleport icon: "Step on it to jump to its twin somewhere else on the
  board."
- **Walls** — cells you can't enter (only if visually distinct enough to be worth a row).
- **Stars ★** — "Earned for winning; more for solving in fewer moves."
- Mention the in-quiz **"Hjælp"** (`help.button`, worked-example) and the **"Sidder du fast?"** rescue
  path-hint as the two ways to get unstuck, so the `?` overlay is the single discoverable hub for help.

Render the legend so the **icon shown matches the in-game icon** (same glyph/markup), not a lookalike —
if an icon ever changes in the board renderer, the legend should be driven off the same source so it
can't silently drift. Prefer a small shared map/helper over duplicated literals.

### 4b. Credits footer — Bluestar Games logo
At the bottom of the overlay, a small **credits line** with the **Bluestar Games** studio logo
(`assets/bluestar-logo-on-light.png` / `…-on-dark.png` — pick the variant matching the overlay's
background) + `alt`/`aria-label` "Bluestar Games", and an optional caption like "A game by Bluestar
Games". If you add that caption text, it's a dict key in all three locales (the logo image itself
already contains the "GAMES" wordmark, so alt text may be all that's needed). This is the **credits
placement** of the logo; the launch splash + menu mark live in `iteration-17-bluestar-logo-prompt.md`.
If iter-17's asset-prep hasn't landed yet, this PR may add the trimmed `assets/bluestar-logo-on-*.png`
itself (and list it in `assets/README.md`) — coordinate so the asset isn't added twice.

### 5. New dict keys (all three locales + INLINE_DICTS)
Add a `rules.*` / `legend.*` key set, e.g. `rules.button` (aria-label), `rules.title`,
`rules.howToTitle`, the 3–4 how-to lines, `legend.title`, one label+description key per legend row
above, and (if used) a `rules.credits` caption (e.g. "A game by Bluestar Games"). Keep the key set
**identical across da-DK / en-US / de-DE**; write real Danish, English, and German. Run the dict-sync
test (structural) and self-check semantic parity.

---

## Tests
- **e2e** (add to `e2e-features.mjs`, and a mobile check in `e2e-mobile.mjs`): the `?` button is visible
  in-game and on the menu; activating it opens the overlay; the overlay contains a legend row for each
  expected entry (start, goal, the four operators, mystery `?`, teleport, stars); Esc and the close
  button dismiss it and restore focus; opening/closing changes **no** game state (value, moves, score
  unchanged) and is available over an active level. Drive the **built `index.html`** (rebuild first).
- **dict-sync unit test** stays green; assert the new keys exist in all three locales.
- Runtime-probe on a phone viewport: button reachable, overlay scrolls, tap target ≥44px.

## Build + verify
- `npm run build`, then `cd tests && node --test` · `node engine-playthrough.mjs` · `node
  e2e-features.mjs` · `node e2e-play.mjs` · `node e2e-mobile.mjs` · `node e2e-serve.mjs`. All green.

## Ship → deploy
- `/ship` (Codex gate, up-to-5-cycle policy). Codex focus for this PR: i18n completeness/semantic
  parity across the three locales, accessibility (focus-trap, Esc, aria-label, tap target), the overlay
  being purely reference (no state mutation, no answer reveal), and that the legend glyphs match the
  board renderer.
- `/deploy patch` → release PR, symlink check, human squash-merge.

## Out of scope
- No engine/generator/solver changes. No new gameplay mechanics. Not a replacement for the campaign
  tutorial or the one-time teleport/mystery intros (those stay) — this is the anytime reference hub.
