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

**Active launch wave — iterations 16–19 + PWA (T-3xx band).** Work top-down; each task = one PR per the
PR + Codex-5-cycle + auto-merge-on-PASS policy. Tasks marked _(visual sign-off)_ do the work and open the
PR with screenshots, then **pause for Torben's visual approval before merge** (do not auto-merge a visual
change). Respect each task's dependency. Pick the first unchecked task here; do NOT pick from
"## Human-gated backlog".

- [x] T-301 **Iteration 16 — rules & legend overlay.** Per `iteration-16-rules-legend-prompt.md`: a **book-icon** trigger that opens a rules + icon-legend overlay, reachable **in-game and from the main menu**; legend sourced from `assets/mystery-tile.png`; Bluestar credits footer (logo from `assets/_src/2026-06-10-bluestar-games-logo/web/`). Three-locale `rules.*`/`legend.*` keys, dict-sync green. _(visual sign-off)_ — **DONE** (PR #33, merged after visual sign-off)
- [x] T-302 **Iteration 19 — UI iconography + HUD bar + arrows + rescue.** Per `iteration-19-ui-iconography-prompt.md`: HUD icon bar **above** the board (move `#backIcon`/`#restartIcon` off the board corners; add restart + rules-book + stuck); **lightbulb** help button; **path-order SVG arrows** on the hint/rescue glow; `assets/mystery-tile.png`(+`-opened.png`) on the board; **random rescue questions every press** (runtime-only, test seam). Depends on **T-301**. _(visual sign-off)_ — **DONE** (PR feat/playtest-fixes-1, full updated spec incl. §6 hints checkbox + §7 goal auto-fit)
- [x] T-303 **Iteration 17 — Bluestar logo.** Per `iteration-17-bluestar-logo-prompt.md`: copy the optimized logos from `assets/_src/2026-06-10-bluestar-games-logo/web/` into `assets/`, add a **launch splash** + a discreet **menu studio mark**. _(visual sign-off)_ — **DONE** (PR feat/playtest-fixes-1; fixes "logo missing on the front page")
- [x] T-307 **Score-reset bug + run-score persistence.** Playtest finding: `startCampaign()` called `resetRunScore()` on EVERY entry, so menu→re-enter wiped `sessionScore`/`streak` (contradicting the keep-score-on-loss design → a bug). Reset now happens only on a genuine new journey (`restartCampaign`); `sessionScore`+`streak` persist under `bunnys-math-quest-session` so Continue/reload resumes with points intact. Regression e2e: win → menu → re-enter → score kept; restart → reset. — **DONE** (PR feat/playtest-fixes-1)
- [x] T-304 **Iteration 18 (Part A) — PWA.** Per `iteration-18-pwa-prompt.md` Part A: manifest, service worker (cache-first → offline), icons, `<head>` meta, build/deploy wiring, Lighthouse installable; SW registered only over http(s) so `file://` still works. Set `scope`/`start_url` for the **`bunny.tbjensen.dk`** origin. _(visual sign-off)_ — **DONE** (PR #37, merged after visual sign-off; icon blocker resolved by the committed pixel-art bunny set in `assets/icons/`; `scope`/`start_url` are `./` so the manifest is origin-agnostic incl. `bunny.tbjensen.dk`; e2e asserts installability criteria + offline reload — LH ≥12 dropped its PWA category; shipped as **3.8.8**)
- [~] T-310 **Ralph harness modernization (series parity, adapted to math-quest's PR governance).** — **PR #49 open, awaiting human merge** (branch `claude/t-310-ralph-harness`, commit b53ec95; gates: lint 14 files 0 errors, build green incl. playthrough 400/400 invariants, e2e 0 problems across all five suites; review trail `docs/reviews/claude-t-310-ralph-harness.md`). Depends on **T-309** (consumes `npm run lint`). math-quest has only the old `scripts/ralph.sh` + `loop.sh`; bring it to word-quest parity **without** adopting word-quest's local-commit "never push" model — math-quest's governance is **PR-on-`main` + branch protection + Codex/Claude `/review` + human merge**, and the supervised loop must respect it (work on a branch → open a PR → run the review gate → **STOP for human merge**; never push to `main`, never auto-merge). Deliver: (1) `scripts/watch-progress.sh` — **already added** (retitled word-quest dashboard); (2) `scripts/run-supervised.sh` adapted from word-quest's worker+supervisor/arbiter (5-cycle review, low-interruption decisions logged to `docs/decisions.md`, defer to `docs/backlog.md`, escalate via `docs/escalations.md` `## NEEDS-HUMAN`) **rewritten for the PR/branch-protection flow**; (3) scaffold `docs/escalations.md` (+ `decisions.md`/`backlog.md` if absent) with the heading `watch-progress.sh` greps for; (4) `scripts/smoke-perms.sh` preflight (claude CLI on PATH, clean tree, Node 22) adapted from word-quest. Keep scripts `.sh` (Git Bash runtime — no PS1 ports). Verify smoke-perms passes + watch-progress renders. `/review` + Torben sign-off. **PROGRESS (hand-added 2026-08-06 in the Cowork thread, UNREVIEWED — do not redo from scratch, verify/adapt instead):** items (2)(3)(4) now exist on disk — `scripts/run-supervised.sh` rewritten for the PR flow (worker: branch → implement → 5-cycle review → push feature branch → `gh pr create` → mark task `- [~] … PR #<n> open, awaiting human merge` → stop; wrapper exits cleanly on the `- [~]` wait-state; re-run after merge reconciles via `gh pr view` and continues), `scripts/smoke-perms.sh` (light preflight: claude CLI, gh auth, Node vs .nvmrc, near-clean tree with queue-state + harness files exempt), scaffolded `docs/escalations.md`/`decisions.md`/`backlog.md`, `scripts/ralph.sh` modernized to word-quest parity (set -uo pipefail, consec-fail backoff, escalation halt, exit 5 on PR-wait) and `watch-progress.sh` now tails `logs/supervised-*.log` too. Remaining for this task: consume `npm run lint` once T-309 lands, end-to-end verify, land the harness itself via PR, `/review` + Torben sign-off.

## Human-gated backlog (NOT for the autonomous loop — do not auto-pick)

_(Parked 2026-08-07: T-305 is BLOCKED on a human-supplied music file — move the line back to `## Tasks` when the file lands in `assets/`.)_
- [ ] T-305 **Iteration 20 — background music + mute + settings.** Per `iteration-20-music-settings-prompt.md`: looping **background music** (default on, gesture-gated for autoplay) with a **mute toggle** in a small **settings screen** (gathers language + change-name + replay-intro + sound), persisted in `localStorage`. Music file human-supplied → `assets/` (see backlog). Three-locale `settings.*` strings. _(visual + audio sign-off)_

- **App-icon art (decided: pixel-art bunny).** Codex generates a **pixel-art** bunny (red bandana) on a magenta `#FF00FF` background (see `assets/_src/asset-image-gen-prompts.md`), keys out the magenta, and composites onto an **opaque** icon background (no alpha — iOS); save the 1024 master to `assets/icons/`. Then derive the 192/512/512-maskable/180 + 1024 set. Unblocks T-304's icons.
- **Hosting + domain — LIVE on Cloudflare Pages.** The built PWA is hosted on **Cloudflare Pages** (git-connected, production branch `main`, build command empty, output = repo root; free HTTPS, auto-deploys on every merge to `main`). **simply.com holds DNS + email only** — one CNAME `bunnys-math-quest` → the `*.pages.dev` address; it does **not** host files. Origin = `bunnys-math-quest.tbjensen.dk` (the PWA + Play-TWA origin; `/.well-known/assetlinks.json` lives here). No `netlify.toml` / `.nojekyll` / GitHub Pages; custom headers (if ever needed) via a Cloudflare `_headers` file. See `docs/deployment-and-store-guide.md` Part 1 and `docs/series-conventions.md` §5/§7.
- **Background-music asset:** source/license a kid-friendly looping track (or commission) → drop into `assets/`; unblocks T-305's audio. (Confirm licensing for store use.)
- **Store packaging** (iter-18 Part B): Google Play **TWA/Bubblewrap** (+ `assetlinks.json`) and iOS **Capacitor** (needs a Mac + Xcode). Requires developer accounts ($25 Play / $99-yr Apple), signing keys (never in the repo), the privacy-policy URL, and kids-compliance (Designed for Families / Kids Category).
- **Pricing + store listing:** paid, no ads/IAP — price ~**19–29 DKK** (Torben to confirm tier); **localized app names** per locale (en "Bunny's Math Quest", da "Bunnys Matematik Eventyr", de "Bunnys Mathe-Abenteuer") + subtitle/descriptions (da/en/de), screenshots, feature graphic, keywords, age rating (IARC + Apple), privacy labels, support URL. Single source of truth: **`docs/store-metadata.md`**. Localize the **native app label** too (Android `values-da/de/strings.xml`, iOS `CFBundleDisplayName` per `.lproj`); PWA manifest keeps the English name.
- **IP / licensing check:** confirm rights for the bunny art, Bluestar brand, fonts, and the music track for commercial store release.
- **Difficulty-tuning follow-up — L66-100 arithmetic dip (PLAYTEST-GATED).** Do **not** action until a human playtest confirms the back third feels flat. Lever: gate the top band on **value non-monotonicity** + **÷-usage** within the `[2,100]` ceiling. **Do NOT raise the target ceiling** (age-appropriateness → stop-and-ask).

> **Harness runtime: Git Bash.** The loop/supervised scripts stay `.sh`. No PowerShell ports of the new scripts are needed.
> **Status:** only the old `scripts/ralph.sh` + `loop.sh` exist today; `scripts/watch-progress.sh` is now added, and `scripts/run-supervised.sh` + `smoke-perms.sh` + the escalation/decision/backlog scaffolding are ported in **T-310** (adapted to the PR-on-`main` governance — not word-quest's local-commit model). Until T-310 lands, run single tasks via `bash scripts/ralph.sh` (or paste a task's prompt into a normal Claude Code session).

_Iteration 3.x complete through **3.2.0** (T-2xx all done — see ## Done; iteration-3 core
acceptance was 31/31, then 3.1.0 + 3.2.0 shipped playtest/UX fixes). **Iteration 4 ships as
3.3.0**: playtest fixes A1 (bunny head-clip) + A2 (out-of-moves retry button) plus Codex
review findings R1–R8 (CI portability, git config, docs hygiene)._

## Done

- [x] T-311 **Landscape/free-form + edge-to-edge hardening (Play Console recommendations, queued by hand 2026-08-06 — prioritized FIRST, before T-305).** Android 16+ ignores the TWA wrapper's portrait lock on large screens, and the wrapper is moving to edge-to-edge display, so the game must survive landscape/free-form windows. Add `viewport-fit=cover` to the viewport meta + `env(safe-area-inset-*)` padding on fixed/absolute chrome (HUD icon bar, overlays, `#bunnyScore` badge, splash), and ensure menu, board, overlays and the level picker stay scrollable, centered and unclipped (no overlap, no crash) when the viewport is wider than tall. HARDEN ONLY (Torben's scope call) — do NOT design real landscape layouts. -- acceptance: a new e2e (`tests/e2e-landscape.mjs`) drives menu + campaign levels + win/lose overlays at 900x600 and 1280x800 viewports asserting no clipped/overflowing or overlapping UI and no page errors, plus screenshots for manual QA. _(visual sign-off)_ — **DONE** (branch claude/t-311-landscape-hardening, commit 47b031f, shipped as 3.8.14; PR squash-merged by Torben 2026-08-07 — queue reconciled by hand)
- [x] T-306 **Legal pages + parental gate + brand hygiene.** Per `iteration-21-legal-compliance-prompt.md`: `privacy.html` + `terms.html` (no data collected / no ads / no IAP; entity **Bluestar I/S, CVR 44435179**, contact `<SUPPORT_EMAIL>`), a **parental gate** before external links, `/.well-known/assetlinks.json` placeholder, and fix stale **"Cipher Quest"** strings (grep clean). Legal copy is a **draft for Torben's review**; he sets `<SUPPORT_EMAIL>` before merge. _(human review before merge)_ — **DONE** (merged per commit history — PRs #45/#47, commits 1d998a4/98b2dc5; queue reconciled by hand 2026-08-07 after the T-311 run flagged the drift)
- [x] T-309 **CI/CD + hosting standardization (series §7).** One scoped PR, no game/engine/dict changes; align to `../bunny-series-conventions.md` §7. **(A) Remove the dead Netlify/GH-Pages config** — the live host is **Cloudflare Pages** (production branch `main` → `bunnys-math-quest.tbjensen.dk`); Cloudflare **ignores `netlify.toml`**, it is vestigial. Delete `netlify.toml` **and** `.nojekyll` from the repo root, and stop `scripts/deploy.mjs` copying them into `deploy/<version>/`. Fix any docs/comments implying Netlify/GitHub-Pages/simply.com **hosting** to read: hosting = Cloudflare Pages; **DNS + email = simply.com**; custom headers (if ever needed) = a Cloudflare `_headers` file — specifically `docs/deployment-and-store-guide.md` (Part 1 + the "Manual vs auto-deploy" note + Part 5) and the "Hosting + domain" backlog note above. **Do NOT touch DNS.** **(B) CI to §7** — set CI `node-version` `20`→`22` to match `.nvmrc` (confirm build + unit + all 4 e2e green on Node 22); add a **lint gate**: port `scripts/lint.mjs` + `eslint.config.mjs` from the §7 reference impl (`bunnys-history-quest`), add a `"lint"` npm script, fix any violations, and add an `npm run lint` step to `.github/workflows/ci.yml` **before** the build step. Keep the existing **verification.md DONE-gate** + **Playwright-core pinning**. Verify the live PWA still serves after the deploy.mjs change (manifest, sw.js, offline). `/review` + Torben sign-off; **human merge gate — do not auto-merge.** — **DONE** (merged per commit history — PRs #45/#47, commits 1d998a4/98b2dc5; queue reconciled by hand 2026-08-07 after the T-311 run flagged the drift)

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
