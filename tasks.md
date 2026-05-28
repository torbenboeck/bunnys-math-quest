# Cipher Quest — Tasks

Idempotency rule: each `T-NNN` appears exactly once across `## Tasks` + `## Done`
combined. Before marking done, search both sections; if it already exists in
`## Done`, dedupe instead of re-moving. Iteration 2 uses the `T-1xx` band.

History (pre-iteration-2): v1 (8 hand levels), v2 (campaign + endless), v3
(fully procedural, 3 modes), v3.1–v3.3 (board coverage, perf, idempotent
injection, test suite) — all complete. See git / decision-log for detail.

## Tasks

## Done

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
