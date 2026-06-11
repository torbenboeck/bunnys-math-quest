# Iteration 19 — in-game iconography, HUD bar, and path-order arrows

A batch of UI/UX fixes from playtest findings. **UI only — no engine changes.** Branch from up-to-date
`origin/main`. Three-locale rule applies to any new/changed user-facing string.

> **Coordination (read first):**
> - **Codex's `dict-*.md` language pass is complete.** Rebase onto the finished dicts and add this PR's
>   few new keys cleanly on top (aria-labels for the icons; no need to re-touch existing strings). Keep
>   the key set identical across da-DK / en-US / de-DE with real translations; dict-sync green.
> - Depends on `iteration-16` (the rules **book** button). If iter-16 has landed, fold its book button
>   into the HUD bar below; if not, build the bar with the controls that exist and leave a slot.

---

## 1. HUD icon bar above the board (finding 7 — icons must not block the board)
Today `#backIcon` (home) and `#restartIcon` are `cornerIcon cornerLeft/cornerRight` **anchored over the
gameboard corners** (inside `#boardWrap`, on top of `#board`), and `#stuckBtn` sits in a separate
`#stuckRow`. They overlap / crowd the playfield.

- **Build one compact horizontal icon bar directly *above* `#board`, LEFT-aligned** (between
  `#hud`/`#stuckRow` and `#boardWrap`, or as the top row of `#boardWrap` reserving its own height so it
  never overlaps the grid). **Playtest finding: the corner icons still sit on top of the board — they must
  be a row just above the board, aligned left.** Move into it the four persistent controls: **menu/home**
  (`#backIcon`), **restart** (`#restartIcon`), **rules/book** (from iter-16), and the **lightbulb / "Sidder
  du fast?" rescue** (`#stuckBtn`, now an icon — see §2).
- Remove the `cornerIcon`/`cornerLeft`/`cornerRight` over-board positioning so **nothing sits on top of
  the board** anymore. Keep each as an inline-SVG icon button (consistent with the existing
  `#backIcon`/`#restartIcon` SVGs), ≥44px tap targets, evenly spaced, **left-aligned**, mobile-first.
  Preserve every existing `aria-label`/`title` and handler.
- Verify the board (and the always-above score badge / row-0 overflow) still lays out correctly with the
  bar reserving space above it — the badge must not collide with the bar.

## 2. "Sidder du fast?" rescue → lightbulb icon (finding 4, clarified)
- **Playtest decision:** the prominent **"Sidder du fast?"** text button (`#stuckBtn`, the rescue) becomes
  a **lightbulb 💡 icon** ("a bright idea / hint"), moved into the HUD icon bar (§1). Keep `help.stuck`
  as its `aria-label`/`title` for accessibility; same handler. This frees the top-center space the text
  button currently occupies.
- **Leave the worked-example "Hjælp" button (`help.button`, on the quiz) as-is** for now — do NOT also make
  it a lightbulb (two lightbulbs would confuse). If it needs an icon later, pick a distinct one (e.g. a
  small abacus/columns glyph), not the bulb.

## 3. Path-order arrows on the lit route (finding 1 — show the sequence)
When the optimal route lights up — both the yellow **`hintGlow`** (hint special) and the red
**`pathHintGlow`** (W2 rescue) — the glow shows *which* cells but not the **order**. Add **directional
arrows so the player can see the sequence to follow.**
- `solvePath(...)` already returns the route as an **ordered** `{x,y}` array — use that order.
- Render an **inline SVG overlay** sized to the grid (a layer over `#board`, driven by the `--cell`
  size var) with an **arrowhead/chevron between each consecutive pair of cells** pointing to the next
  step, and optionally small **step numbers (1, 2, 3 …)**. Match the glow color (amber for hint, red for
  rescue). Subtle directional animation is fine. **No raster asset** — arrows are SVG/code so they
  handle any direction and turn.
- Clear the arrows wherever the glow is cleared (`clearPathHint`, level change). Decorative →
  `aria-hidden`. Deterministic, mobile-first, no layout shift.

## 4. Mystery-cell icon (finding 2 — assets ready)
- Mystery cells currently render a plain text **"?"** (`.cell.special.mystery`, → `✓` when `.done`).
  Replace the look with the **ready raster assets already in `assets/`**:
  - **`assets/mystery-tile.png`** (512×512 RGBA, transparent) — the unopened mystery cell (replaces the
    `?` glyph).
  - **`assets/mystery-tile-opened.png`** (512×512 RGBA, transparent) — the `.done` state (replaces the
    `✓` overlay, or layer the `✓` on top — pick whichever reads cleaner).
- Render them from the same path (`renderSpecials`, ~L1857–1913) as a background-image/`<img>` sized to
  `--cell` (crisp on hi-dpi via the 512px source). **List both files in `assets/README.md`** (deploy
  copies `assets/`). Don't spoil the bonus/hint/flavor taxonomy — the tile stays generic.
- **Drive the iter-16 legend from the same `assets/mystery-tile.png`** so the legend and the board can't
  drift. (Codex provides these PNGs in **pixel-art** style to match the bunny sprite — generated on a
  magenta `#FF00FF` background and chroma-keyed to transparent; see
  `suggested-assets/asset-image-gen-prompts.md`. Reference them by path so art tweaks don't require code
  changes; render with `image-rendering:pixelated` so they stay crisp, not blurred, when scaled.)

## 5. Random rescue questions every press (new finding)
The **"Sidder du fast?"** rescue (`startRescue` → `openQuiz({kind:"rescue"})`, ~L2522) gates the route
reveal behind N quiz questions. Today those questions are **seeded deterministically** (`genQuizQuestion`
is pure, seeded from `quizSeed`/`quizOpens`/cell/attempt; the 12.2 note at ~L1538 already flags that
seeding "only PROBABLY differs across opens"), so pressing the rescue button repeatedly tends to surface
the **same** questions. **Make the rescue questions fresh-random on every press.**
- On each `startRescue()` press **and** each successive rescue question, draw a **fresh random seed** for
  `genQuizQuestion` (e.g. advance a per-session runtime RNG, seeded once at load from a non-reproducible
  source). Keep `genQuizQuestion` itself **pure/deterministic** — only the *seed fed to it at the rescue
  call site* becomes random. Reuse `genQuizQuestionAvoiding` so two questions in a row don't repeat.
- **Scope: the rescue help-gate only.** Do **not** change level generation, scoring, the goal-cell quiz
  reproducibility, or anything in the engine region — this is runtime UI randomness, so it does **not**
  touch the deterministic-generation invariant (no wall-clock / `Math.random` in generators).
- Keep questions at the level's existing `quizDifficulty`/`quizCategory`; no `localStorage` (a per-session
  in-memory counter is enough).
- **Test seam (required for deterministic e2e):** expose a hook on the test API (e.g. `cqTest`/`window`,
  added to `RESERVED`) to force a fixed rescue seed, so `e2e`/unit tests stay deterministic while
  production is random. Add a test asserting two consecutive presses produce different question sets
  (with the seam off) and identical ones (with a forced seed).

## 6. "Vis introduktionen næste gang" → a "Vis hints ved ny rejse" checkbox (new finding)
- The menu-footer link currently reads **"Vis introduktionen næste gang"** (`tutorial.hintsOff`/`hintsOn`).
  **Relabel it to "Vis hints ved ny rejse"** (Show hints on a new journey) and **make it a checkbox**
  (checked = intro/hints shown next new journey), not a text link. Persist as today; all three locales
  (da "Vis hints ved ny rejse", en e.g. "Show hints on a new journey", de e.g. "Hinweise bei neuer Reise
  zeigen"). When iter-20's settings screen lands, this checkbox moves into it.

## 7. Goal-cell number fit for large targets (new finding)
- With large targets (3-digit, and even "46" in the screenshot) the **goal cell looks cramped** — the
  digits crowd the cell. Make the goal-cell target text **auto-fit**: scale the font down (and/or tighten
  letter-spacing/padding) as the digit count grows so 2- and 3-digit targets sit comfortably centred,
  matching the operator-cell legibility. Keep it crisp on the `--cell` grid; verify on a phone viewport.

> **Already-scoped, confirmed still missing in the iter-16 build (this batch fixes them):** the path-order
> **arrows** (§3) and the **random rescue questions** (§5) — Torben re-confirmed both during testing; they
> are the core of this PR. Also note **the front-page (menu) Bluestar logo is NOT this PR** — that's the
> menu studio mark in **iter-17 / T-303**; flag if it's still missing after T-303 lands.

## Asset incorporation (finding 3)
Any asset produced for this work (the mystery-cell raster if chosen; the optimized Bluestar logos from
iter-17) **must be referenced by path from `src/index.src.html`, copied into `assets/`, and listed in
`assets/README.md`** so `scripts/deploy.mjs` ships it. Arrows (item 3) and — if chosen — the SVG mystery
icon (item 4) need no asset file (they're inline SVG).

## Tests + verification
- **e2e** (`e2e-features.mjs` + phone check in `e2e-mobile.mjs`): the HUD bar renders above the board
  with all four icons, **none overlapping `#board`**; menu/restart/rules/stuck handlers still fire; the
  lightbulb opens the worked-example; triggering a hint/rescue shows ordered arrows along the lit path
  that clear on level change; mystery cells show the new icon and still flip to `✓`. Drive the **built
  `index.html`**.
- dict-sync green with the new aria-label keys present in all three locales.
- **Human visual sign-off:** screenshots (desktop + phone) of the HUD bar, the lit path with arrows, and
  a mystery cell — attach to the PR; pause for my approval before merge (these are visual changes).

## Ship → deploy
- `/ship` (Codex, 5-cycle) — hold merge for my visual approval. `/deploy patch`.

## Out of scope
- The rules overlay content (iter-16), the launch splash / menu logo (iter-17), PWA (iter-18). No engine
  or generator changes.
