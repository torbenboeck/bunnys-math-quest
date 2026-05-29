# Bunny's Math Quest — Tasks

Idempotency rule: each `T-NNN` appears exactly once across `## Tasks` + `## Done`
combined. Before marking done, search both sections; if it already exists in
`## Done`, dedupe instead of re-moving. Iteration 2 used the `T-1xx` band.
**Iteration 3 uses the `T-2xx` band.**

History: v1 (8 hand levels), v2 (campaign + endless), v3 (fully procedural,
3 modes, name gate, locked campaign, pixel-art bunny, multi-path generator,
obfuscated static build, branded "Cipher Quest"). Iteration 3 rebrands to
**Bunny's Math Quest**, adds mobile-first UI, first-play tutorial,
goal-lock engine rule, semantic versioning (`window.BMQ_VERSION`), and
per-task deploys to `deploy/<version>/`. See `iteration-3-prompt.md` for
the full spec, and `docs/bunny-reference.md` for the bunny aesthetic.

## Tasks

_Iteration 3.x complete through **3.2.0** (T-2xx all done — see ## Done; iteration-3 core
acceptance was 31/31, then 3.1.0 + 3.2.0 shipped playtest/UX fixes). **Iteration 4 ships as
3.3.0**: playtest fixes A1 (bunny head-clip) + A2 (out-of-moves retry button) plus Codex
review findings R1–R8 (CI portability, git config, docs hygiene)._

## Done

- [x] T-200 Read iteration-3-prompt.md fully; verify tasks T-201..T-220 present (no dupes); create docs/iteration-3-context.md with start date, git SHA, one-line summary
- [x] T-201 Add VERSION pipeline: package.json 3.0.0; build.mjs injects window.BMQ_VERSION from package.json; subtle footer display in start-menu; BMQ_VERSION added to RESERVED in build.mjs
- [x] T-202 Create scripts/bump-version.mjs (patch bump) and scripts/deploy.mjs (copy build artifacts to deploy/<version>/; update deploy/latest/; include assets/ if present; idempotent)
- [x] T-203 Rebrand user-facing strings: <title>, SEO meta in build.mjs, og:title, og:description, top-bar, win-screen → "Bunny's Math Quest"; removed user-facing "Cipher Quest"
- [x] T-204 Update CLAUDE.md brand line and intro to "Bunny's Math Quest" while preserving architecture sections
- [x] T-205 Extend migrateLocalStorage(): chain cipher-quest-* → bunnys-math-quest-* (after existing i-a-number-* → cipher-quest-*); both hops idempotent; unit + e2e two-hop chain test
- [x] T-206 Sprite-strip bunny: load assets/bunny-spritesheet.png, slice 10 equal-width frames (canvas drawImage), map to state machine per docs/bunny-reference.md; score overlay over flag area; SVG bunny preserved as fallback when asset missing
  - _Superseded by iteration 3.1 (F7/F8) and 3.2 (P2): the live sheet is **7 frames**, the flag is **decorative** (score moved to the `RESULTAT` row), and the render is contain-fit per iteration-4 A1. The "score overlay over flag area" recipe was never the shipped behavior._
- [x] T-207 Device detection: set gameState.device from matchMedia('(pointer:coarse)') at load; exposed on window for tests
- [x] T-208 Tap/click-to-move on adjacent cell (Manhattan distance 1 from bunny); ignore non-adjacent taps; preserved arrow + WASD keyboard input on desktop
- [x] T-209 Strip in-level chrome: removed arrow/control buttons; render only gameboard + corner back-to-menu + corner restart SVG icons (≥44×44 touch targets); fits iPhone SE (320×568 safe-area)
- [x] T-210 First-play tutorial: 3-panel popup on first level-1 entry; localized tutorial.* strings in all three dicts + INLINE_DICTS; localStorage key bunnys-math-quest-tutorial-seen; Skip + Næste buttons; "Vis introduktion igen" link in menu footer clears the key
- [x] T-211 Win overlay as Next button: full overlay container handles click + Enter/Space → advance to next unlocked level; secondary "Menu" link uses stopPropagation; hover affordance
- [x] T-212 Engine goal-lock rule: goal cell impassable when currentValue !== target; passable + wins when equal; isMoveBlocked + solveLevel BFS updated; unit test covers both states
- [x] T-213 Generator: campaign level 1 gentle (4×4, one + operator, ≤3 moves to solve); tutorial-friendly crafted intro level
- [x] T-214 Generator: level 2 multi-path (+1/+2 vs +3 to reach 4); level 3+ mixed operators (+,-,×); ÷ from level 5+; campaign levels 3-30 minSolutionPaths=2
- [x] T-215 Unit tests: goal-lock both states, level-1 single-path + ≤3 moves, level-2 multi-path, operator variety + division gate; two-hop migration covered by e2e
- [x] T-216 e2e tests: tap-to-move on adjacent cell in e2e-mobile.mjs (incl. 320×568), tutorial flow in e2e-features.mjs, win-overlay-as-next in e2e-play.mjs, brand strings in e2e-features.mjs, goal-lock blocks early goal-step
- [x] T-217 Update verification.md: rows 20-31 marked OK; rows 1-19 preserved
- [x] T-218 Create docs/future-features.md with first entry: Ekspert-mode (multiple-choice difficulty) + implementation hooks
- [x] T-219 Wire per-task deploy protocol and document "Per-task deploy" section in CLAUDE.md
- [x] T-220 Final pass: npm run build && node scripts/deploy.mjs; all 31 verification rows OK; deploy/3.0.1/index.html exists; DONE written as last non-empty line of verification.md

- [x] T-101 Migrate `verification.md` to the `| # | Criterion | Check | Status | Last output |` schema; remove stale DONE
- [x] T-102 Write this `tasks.md` with the T-1xx band (idempotency rule)
- [x] T-103 Move `i-a-number.html` → `src/index.src.html`; add `@@ENGINE_START@@`/`@@ENGINE_END@@` anchors around the engine region
- [x] T-104 Create root `package.json` (terser + javascript-obfuscator deps; build/test scripts) and run `npm install`
- [x] T-105 Write `build.mjs`: minify CSS, terser+obfuscate JS (preserve window exposures), emit obfuscated `index.html` from the source template
- [x] T-106 Point unit tests at `src/index.src.html`; point e2e tests at `index.html`; confirm full suite green on unchanged behaviour
- [x] T-107 Delete `numberToWord_*` + `numberToWord`; remove Numbers section from 3 `.md` + `INLINE_DICTS`; drop number dict-sync test, keep UI-key sync
- [x] T-108 Goal cell: render target digits centered on a checkered-flag SVG background; HUD shows I AM value (no word goal line)
- [x] T-109 Name-entry modal (1–16 chars, trim, OK disabled when empty); `cipher-quest-name`; change-name link in menu footer
- [x] T-110 Start-menu router: fullscreen modal with campaign / endless / daily / continue cards; game opens to menu when a name exists
- [x] T-111 Endless mode: Let/Mellem/Svær selector; fresh procedural level each start
- [x] T-112 Daily mode: level seeded by UTC date (YYYY-MM-DD); ✓ when today solved + streak counter
- [x] T-113 Continue card: visible only when `cipher-quest-last` set; resumes last mode + level. Back-to-menu (Esc / HUD button) in a level
- [x] T-114 Campaign = 100 procedural rising-difficulty levels, deterministic per campaign salt; restart re-locks all but level 1 + new salt
- [x] T-115 `isLevelUnlocked(levelId, progress)`; `completedLevels` in `cipher-quest-progress`; win unlocks next with a transition
- [x] T-116 Level picker: 100 cards with locked (padlock SVG) / unlocked / done (check) / current (yellow) states
- [x] T-117 Pixel-art bunny SVG replaces the circle figure (rect grid, crispEdges, cream body, dark outline)
- [x] T-118 Bunny flag (solid colour) shows current value; updates + pulses on operator trigger
- [x] T-119 Bunny facing-state (U/D/L/R); hop each move; rotate only on direction change; shake on blocked; flag stays upright
- [x] T-120 `solveLevel` enumerates all solution paths (cap ~10) + counts; `minSolutionPaths` generator param
- [x] T-121 Generator: reduce wall density, plant 1–2 secondary solving paths; endless mapping easy 4×4/1, medium 5×5/2, hard 6×6/3
- [x] T-122 Unit tests: solver multi-count, 50 random hard ≥3 paths, `isLevelUnlocked` combinations, migration idempotency
- [x] T-123 Rebrand to Cipher Quest (title, top-bar, win-screen, CLAUDE.md, loop.sh, e2e files)
- [x] T-124 `migrateLocalStorage()`: copy `i-a-number-*` → `cipher-quest-*` on first load if new keys absent, then delete old; idempotent
- [x] T-125 Deploy: `.nojekyll` + `netlify.toml`; `tests/e2e-serve.mjs` static-host smoketest over http://
- [x] T-126 Add `tests/e2e-features.mjs` covering menu, name gate, locked levels, win-unlocks-next, bunny flag/facing, flag goal
- [x] T-127 Tune obfuscation (stringArray base64, hex ids, selfDefending, disableConsoleOutput) preserving window exposures; e2e green on built file
- [x] T-128 Update CLAUDE.md file table + workflow (edit src, never index.html; `npm run build` before commit); update memory
- [x] T-129 Final `/verify` pass — all 19 criteria green; write `DONE` as the last non-empty line of `verification.md`

## Iteration 3.1 — playtest fixes (deployed 3.1.0)

- [x] F1 Menu copy: Kampagne / Tilfældig / Fortsæt + Kampagne captions across all 3 locales (+ INLINE_DICTS)
- [x] F2 Replace "JEG ER: X" HUD row with prominent `RESULTAT: X` display; `ui.result` key added; `ui.iAm` retained but unrendered
- [x] F3 Remove the WASD/arrow control-hint footer (DOM + CSS + JS)
- [x] F4 Speech-bubble tutorial emanating from the bunny (replaces modal); first-person dict phrasings; Næste/Færdig/Spring over
- [x] F5 Replay link clears tutorial-seen + shows confirmation; one-time auto-reset on the 3.1.0 bump via last-tutorial-version
- [x] F6 Back-to-menu + restart icons anchored to gameboard corners (inside boardWrap, circular, ≥44px touch target)
- [x] F7 Sprite render fix: 7-frame sheet, canvas buffer = display×DPR, vertical crop, aspect-preserving bottom-anchor, CSS-mirror R-facing, no drop-shadow; flag decorative (score removed)
- [x] F8 Polished RESULTAT row: gold number (clamp 28–48px), off-white label, pulse on change, 360px flex-column fallback
- [x] Deploy 3.1.0 → deploy/3.1.0/; tests green (unit 23/23 + all e2e 0 problems); DONE written to verification.md
