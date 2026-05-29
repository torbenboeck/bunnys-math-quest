# Bunny's Math Quest — Iteration 3 (Single-Shot Autonomous Prompt)

## Mission

You are Claude Code running autonomously in a single session. Execute this
entire iteration end-to-end without asking the user questions. Do NOT use
the Ralph loop (`scripts/ralph.*`). State your progress via your built-in
TaskList tools and via the project's `tasks.md` / `verification.md` files.

This is **iteration 3** of an existing working project. Iterations 1 and 2
are complete (see `tasks.md ## Done` and `verification.md` rows 1-19). This
iteration:

1. Rebrands "Cipher Quest" → **"Bunny's Math Quest"**
2. Replaces the SVG bunny with a 10-frame pixel-art sprite strip (`assets/bunny-spritesheet.png`)
3. Mobile-first UI overhaul (iPhone SE 2020 viewport feedback)
4. First-play tutorial popups
5. Goal-lock engine rule (goal cell impassable unless `currentValue === target`)
6. More operation variety from level 3 + multi-path levels early
7. Semantic versioning (`window.BMQ_VERSION`) + per-step deployment to `deploy/<version>/`

## Required reading (in order)

Read these BEFORE writing any code:

1. `CLAUDE.md` — project context, build pipeline, file roles
2. `tasks.md` — work queue; T-2xx band for this iteration; honor idempotency
3. `verification.md` — acceptance criteria; rows 20-31 are this iteration
4. `docs/bunny-reference.md` — sprite strip layout, score-overlay approach
5. `src/index.src.html` — the only source of truth for code (NEVER edit `index.html`)
6. `build.mjs`, `package.json` — build pipeline
7. `dict-da-dk.md`, `dict-en-us.md`, `dict-de-de.md` — localization source of truth

Do NOT read curriculum folders, decision-log, or scripts/ralph.*.

## Hard constraints (do not violate)

- **Single source of truth:** edit `src/index.src.html` only. `index.html` is the
  obfuscated build artifact; produced by `npm run build`.
- **Tests must stay green** at every deployment point. If a test fails, fix it
  before deploying.
- **No new runtime dependencies.** Build-time deps (terser, javascript-obfuscator)
  already in `package.json`; do not add more without strong justification.
- **Preserve `RESERVED` window exposures** in `build.mjs` for obfuscation safety.
  When adding new identifiers that tests/e2e drive, add them to `RESERVED`.
- **localStorage migration chain is sacred:** `i-a-number-*` → `cipher-quest-*` →
  `bunnys-math-quest-*`. Both hops idempotent. Old keys deleted only after copy.
- **Dual storage discipline:** dict `.md` files and `INLINE_DICTS` object in
  `src/index.src.html` stay byte-equivalent for all locales.
- **No user-facing "Cipher Quest"** after this iteration. Internal comments may
  reference the rebrand history.

## Iteration 3 goals (G1-G10)

### G1 — Rebrand to "Bunny's Math Quest"

- `<title>`, SEO `<meta>`, `og:title`, `og:description` → "Bunny's Math Quest"
- Top-bar label → "Bunny's Math Quest" (compact "BMQ" only when viewport < 480px)
- Win-screen header: brand reads "Bunny's Math Quest"; subtext still uses `ui.wellDone`
- `CLAUDE.md` brand line + intro paragraph updated; architecture sections preserved
- `build.mjs` `SEO_META` array rewritten
- `e2e-features.mjs` brand-string assertion updated
- New code identifiers use `bmq` prefix; do not rename existing engine functions

### G2 — localStorage migration chain extension

New keys: `bunnys-math-quest-{name,lang,progress,last,daily,tutorial-seen,highscore,version}`

`migrateLocalStorage()` extended:

1. (existing, preserved) If `cipher-quest-*` absent and `i-a-number-*` present:
   copy each key, delete old. Idempotent.
2. (NEW) If `bunnys-math-quest-*` absent and `cipher-quest-*` present:
   copy each key, delete old. Idempotent.

Both hops re-runnable safely. Unit test covers full two-hop chain
(legacy `i-a-number-*` → final `bunnys-math-quest-*`).

### G3 — Semantic versioning in code

- `package.json` `version` is the single source of truth (start at `3.0.0`)
- `build.mjs` injects `<script>window.BMQ_VERSION = "X.Y.Z";</script>` from `package.json` at build time
- Subtle version display: small text in start-menu footer (`v3.0.7` style, low-contrast)
- `BMQ_VERSION` added to `RESERVED` list in `build.mjs`
- localStorage key `bunnys-math-quest-version` stores last-seen version (for future migration hooks)

### G4 — Sprite-strip bunny (`assets/bunny-spritesheet.png`)

- Read `docs/bunny-reference.md` and `assets/README.md` for frame map and score-overlay strategy
- **Strip dimensions:** 1536 × 1024 px, 10 equal-width frames horizontally
  (frame width = `img.naturalWidth / 10` ≈ 153.6 px — use floor or float-precision
  `drawImage` so all 10 frames render without gap or overlap)
- Slice into 10 frames; render selected frame via canvas `drawImage` or
  `<img>` with `object-position` + `clip-path`
- Map frames to bunny state machine:
  - Idle facing L → frame 1
  - Idle facing R → frame 10
  - Idle facing D/U → frames 2/3 cycle (every 800ms for breathing)
  - Move-in-progress → frames 4 → 5 → idle (200ms total)
  - Win-screen → frames 6 → 7 → 8 → 7 loop (400ms per frame)
  - Operator-trigger → no frame change; flag-score scale-pulse instead
- Score overlay: separate DOM element (`<span class="bunny-score">`) positioned
  absolute over the flag area per the CSS in `docs/bunny-reference.md`
- Fallback: if `assets/bunny-spritesheet.png` is missing at load time, log a warning
  and fall back to existing SVG bunny (still present in source). Tests should
  verify both code paths work.
- The existing SVG bunny stays in the source as the fallback. Do NOT delete it.

### G5 — Mobile-first UI overhaul

- Device detection on load: `gameState.device = matchMedia('(pointer:coarse)').matches ? 'touch' : 'pointer'`
  (also expose on window for tests)
- **No visible directional controls in the in-level view.** If any arrow-button
  DOM exists from earlier iterations, remove it
- In-level chrome: gameboard + two corner SVG icons (back-to-menu top-left, restart
  top-right). Icons ~24×24 px; touch target ≥44×44 px (padding) on touch devices
- Tap/click on adjacent cell moves the bunny there. Non-adjacent taps ignored
  (no path-finding). Adjacency = Manhattan distance 1
- Arrow keys + WASD preserved for desktop
- Viewport target: iPhone SE 2020 portrait (375×667 actual; 320×568 safe-area
  minimum). On a 6×6 board, board + corner icons + bunny score must all be
  visible without scroll. Add CSS media query and scale grid cells with `min()`
  / `clamp()` to fit
- `e2e-mobile.mjs` tests 390×844 (iPhone 14) AND 320×568 (SE safe-area minimum)

### G6 — First-play tutorial

- localStorage key: `bunnys-math-quest-tutorial-seen` (string `"1"` once dismissed)
- On entering campaign level 1 without the key set: show 3 popup panels in sequence
- Localized strings (add to all 3 `.md` files AND `INLINE_DICTS`):
  - `tutorial.title` — "Sådan spiller du" / "How to play" / "So spielst du"
  - `tutorial.move.touch` — "Tryk på en celle ved siden af kaninen for at flytte"
  - `tutorial.move.pointer` — "Klik på en celle ved siden af — eller brug piletasterne"
  - `tutorial.flag` — "Kaninens flag viser dit tal. Gå på de gule felter for at ændre det"
  - `tutorial.goal` — "Nå målet med det rigtige tal på flaget"
  - `tutorial.next` — "Næste" / "Next" / "Weiter"
  - `tutorial.skip` — "Spring over" / "Skip" / "Überspringen"
  - `tutorial.replay` — "Vis introduktion igen" / "Show intro again" / "Anleitung neu zeigen"
- Variant selection: use `.move.touch` on touch device, `.move.pointer` on pointer
- Bottom-right of each panel: "Næste" button → next panel; on panel 3 → "Færdig" sets the key
- "Spring over" link on panel 1 sets the key immediately
- "Vis introduktion igen" link in start-menu footer clears the key (allows re-trigger)

### G7 — Win overlay doubles as Next-level button

- Wrap the entire win-overlay panel in a clickable container (`role="button"`,
  `tabindex="0"`, keyboard Enter / Space handler)
- Click anywhere on the overlay → advance to next unlocked level
- Title: "Flot klaret, {name}!" (uses `ui.wellDone` + name)
- Secondary small "Tilbage til menu" link in corner of overlay; `stopPropagation`
  so it doesn't trigger next-level
- Subtle hover/press affordance (e.g., overlay scales 1.0 → 1.02 on hover)
- `e2e-play.mjs` asserts click-overlay-advances

### G8 — Engine goal-lock rule

- New rule: goal cell is **impassable** (treated as wall for movement) when
  `gameState.currentValue !== gameState.target`. **Passable + triggers win** when equal.
- Update `isMoveBlocked(cellType, gameState)` to apply this
- Update `solveLevel` BFS: only enqueue a goal-step when bunny value matches target
  at that step. Solutions remain valid by construction since they end at goal with target
- Update generator: permitted to place goal mid-board (no longer must be on edge);
  multi-path levels benefit most from this
- Unit test: cannot step on goal with wrong value; can with right value; solver
  finds at least one path on a sample seeded level

### G9 — Level variety from level 3 + multi-path defaults

- Campaign level 1: 4×4, single `+N` operator, ≤3 moves to solve, tutorial-friendly
- Campaign level 2: still 4×4 but **multi-path** (≥2 distinct solution paths).
  Example shape: start=1, target=4, operators include both `+1, +2` (two-step path)
  AND `+3` (one-step path). `minSolutionPaths = 2`
- Level 3+: generator mixes `+`, `-`, `×` operators. `÷` appears from level 5+
- Levels 2-30: `minSolutionPaths = 2` is the default
- Re-roll campaign salt if needed to make new designs land
- Update generator parameters in `engine` region between `@@ENGINE_START@@`/`@@ENGINE_END@@`

### G10 — Future expansion documentation

Create `docs/future-features.md`. First entry (mandatory):

**Ekspert-mode (multiple-choice difficulty).** A new difficulty tier in Endless
mode (and a post-Mester campaign branch). When bunny is adjacent to an operator
cell, the cell's operator is hidden; the player must mentally compute the
post-operator value. UI shows 3-4 number choices (one correct, others
plausible-wrong derived by ±1 or sign-flip of a sub-step). Tapping the correct
choice applies the operator and moves bunny. Wrong choice: no movement, no
penalty, subtle shake. Pedagogical: forces actual mental math instead of
walk-and-discover.

Implementation hooks (document, do not implement):

- `gameState.expertMode` boolean flag
- Operator-cell render mode (hide vs. show operator)
- New component: choice-bar with 3-4 buttons (touch + click)
- Choice generator: builds 1 correct + 2-3 plausible distractors
- New dict keys: `mode.expert`, `mode.expert.desc`, `mode.expert.locked`

Document succinctly (~30 lines). Append further future ideas with `## H2`
sections as the project evolves.

## Implementation order

Work through these tasks in order. After each task in T-201..T-219 that changes
runtime code or assets: run the deploy step (see below). T-200 and T-220 are
bookkeeping — no deploy.

```
T-200  Read this prompt and verification.md; update tasks.md (idempotency: skip any T-2NN already present)
T-201  Add VERSION pipeline (package.json 3.0.0, build.mjs injects window.BMQ_VERSION, menu-footer display, RESERVED)
T-202  Create scripts/bump-version.mjs (patch bump) and scripts/deploy.mjs (copy build to deploy/<version>/, update deploy/latest)
T-203  Rebrand strings: <title>, SEO meta, og:title, og:description, top-bar, win-screen → "Bunny's Math Quest"; update SEO_META in build.mjs
T-204  Update CLAUDE.md brand line and intro; preserve architecture sections
T-205  Extend migrateLocalStorage(): cipher-quest-* → bunnys-math-quest-* hop; idempotent; unit test two-hop chain
T-206  Sprite-strip bunny: load assets/bunny-spritesheet.png, slice 10 frames, map to states, render via canvas/img; score overlay positioned on flag; SVG fallback preserved
T-207  Device detection: gameState.device from matchMedia('(pointer:coarse)'); expose on window
T-208  Tap/click adjacent cell moves bunny; preserve arrow + WASD; ignore non-adjacent
T-209  Strip in-level chrome: remove arrow buttons if any; render only board + back/restart corner icons; iPhone SE 2020 (320×568) safe-area test
T-210  First-play tutorial popups: 3 panels, localized, touch-vs-pointer variant, localStorage tutorial-seen key, replay link in menu
T-211  Win overlay = Next button: entire overlay clickable; secondary menu link stopPropagation; hover affordance; e2e covers click-anywhere
T-212  Engine goal-lock: isMoveBlocked + solveLevel BFS respect "goal passable only at target value"; unit test both states
T-213  Generator level 1: gentle 4×4, single +N operator, ≤3 moves; tutorial-friendly
T-214  Generator level 2 multi-path; level 3+ mixed operators (+,-,×); ÷ from level 5+; levels 2-30 minSolutionPaths=2; re-roll campaign salt if needed
T-215  Unit tests: goal-lock, multi-path coverage 3+, tutorial idempotency, device detection, two-hop migration
T-216  e2e tests: tap-to-move (mobile), tutorial flow (features), win-as-next (play), brand strings (features), goal-lock (engine)
T-217  Update verification.md: rows 20-31 already exist as PENDING; mark each OK as you complete; do not remove 1-19
T-218  Create docs/future-features.md per G10
T-219  Wire deploy step into per-task protocol (see below); document "Per-task deploy" in CLAUDE.md
T-220  Final pass: npm run build && node scripts/deploy.mjs; verify deploy/<final-version>/index.html exists; write DONE as last non-empty line of verification.md
```

Each `T-2NN` task: implement the change in `src/index.src.html` (or relevant
file), update / add tests, then run the deploy step.

## Per-task deploy protocol

After each T-201..T-219 task's code changes pass tests:

```bash
npm run build                          # prebuild runs `cd tests && node --test`
node scripts/bump-version.mjs          # patch bump in package.json
node scripts/deploy.mjs                # copy build to deploy/<new-version>/
```

If `npm run build` fails: do NOT bump, do NOT deploy. Fix or revert first.

`scripts/deploy.mjs` MUST:

1. Read `package.json` version
2. Create `deploy/<version>/` if missing
3. Copy: `index.html`, `netlify.toml`, `.nojekyll`, `dict-da-dk.md`, `dict-en-us.md`,
   `dict-de-de.md`, and the entire `assets/` directory if it exists
4. Write `deploy/<version>/version.txt` containing the version string
5. Update `deploy/latest/`: on Windows use directory junction (`mklink /J` via
   `child_process.execSync`) or copy; on POSIX use symlink. Falls back to copy on error
6. Be idempotent: re-running for the same version overwrites cleanly without throw

## Existing acceptance criteria reference

See `verification.md` for the full table:

- Rows 1-19 are iteration 2 (OK / kept for history)
- Rows 20-31 are iteration 3 (PENDING — mark OK as each completes)

## Done signal

Last non-empty line of `verification.md` is exactly `DONE` (no whitespace, no
punctuation, no markdown). Write it only when:

1. All T-2xx tasks moved from `## Tasks` to `## Done` in `tasks.md`
2. All 31 rows in `verification.md` show OK
3. Final `deploy/<package.version>/index.html` exists
4. `npm run build` and full e2e suite pass

## On ambiguity

If a sub-decision is not specified above: pick the option that best respects
**mobile-first**, **single-file static deploy**, **calm-aha-puzzle feel**,
**three locales perfectly synced**, **tests must stay green**. Commit to your
choice — do not flag it.

START NOW. Begin by reading `CLAUDE.md`, then `tasks.md`, then this file
again to confirm task order, then execute T-200.
