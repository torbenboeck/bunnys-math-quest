# Bunny's Math Quest — Verification

> **Current shipped version: 3.5.0** (iteration 9 — score-follows-bunny badge + the real split fix:
> per-frame crop table). Iteration 8 (3.4.1) snapped the bunny; iteration 7 added engine-playthrough
> coverage (test-only, no bump).
> Shipped lineage: 3.0.1 (iteration 3) → 3.1.0 → 3.2.0 → 3.3.0 → 3.4.0 → 3.4.1 → **3.5.0**. Sections below
> are in chronological order; the single `DONE` at the very bottom is the loop's exit signal —
> older per-iteration closures are recorded in prose, not as extra `DONE` markers.

Source of truth is `src/index.src.html`; the deploy artifact `index.html` is
built + obfuscated by `build.mjs`. Unit tests extract the engine from
`src/index.src.html`; e2e tests drive the built `index.html` in real Chrome.

All `Check` commands run from the **repo root**. `node --test` runs are wrapped
as `cd tests && node --test`.

## Iteration 2 acceptance criteria (Cipher Quest era — kept for history)

| # | Criterion | Check | Status | Last output |
|---|-----------|-------|--------|-------------|
| 1 | `index.html` exists in repo root (the built/obfuscated artifact) | `node -e "process.exit(require('fs').existsSync('index.html')?0:1)"` | OK | exit 0 |
| 2 | `src/index.src.html` exists as readable source with engine anchors | grep both anchors | OK | exit 0 |
| 3 | `build.mjs` + `package.json` exist; `npm run build` produces `index.html` without error | `npm run build` | OK | build wrote index.html (75.1 kB) |
| 4 | Game opens to a start menu when a name exists; menu has 3-4 mode cards | e2e-features.mjs | OK | FEATURE PROBLEMS 0 |
| 5 | First-load without a name shows the name-input modal before the menu | e2e-features.mjs | OK | FEATURE PROBLEMS 0 |
| 6 | `cipher-quest-name` saved and used in HUD + win-screen | e2e-features.mjs | OK | FEATURE PROBLEMS 0 |
| 7 | Target shown as digits on the goal cell with checkered-flag background | grep numberToWord absent | OK (superseded) | exit 0 — _checkered background superseded by 3.2 P3: goal cell is now flat green and pulses when value === target_ |
| 8 | Dict `.md` files have no Numbers section; dict-sync test green | `cd tests && node --test` | OK | 20/20 |
| 9 | Campaign is procedural: 100 locked rising-difficulty levels | `cd tests && node --test` | OK | 20/20 |
| 10 | Generator honours `minSolutionPaths`; 50 random hard levels each have at least 3 solution paths | `cd tests && node --test` | OK | 20/20 |
| 11 | localStorage migration `i-a-number-*` to `cipher-quest-*` implemented and idempotent | e2e-features.mjs | OK | FEATURE PROBLEMS 0 |
| 12 | Built `index.html` works served from a static host (http://), not just file:// | e2e-serve.mjs | OK | SERVE PROBLEMS 0 |
| 13 | JS in built `index.html` is obfuscated (string-array + hex identifiers visible) | grep `_0x` pattern | OK | exit 0 |
| 14 | All unit + e2e tests green | full suite | OK | unit 20/20; e2e all 0 |
| 15 | Level picker shows locked levels with padlock; only level 1 unlocked initially | `cd tests && node --test` | OK | 20/20 |
| 16 | After winning level 1, level 2 is clickable; level 3 is still locked | e2e-features.mjs | OK | FEATURE PROBLEMS 0 |
| 17 | Pixel-art bunny figure implemented; circle figure removed from code | grep `id="bunny"` and absence of border-radius 50% in figure scope | OK | exit 0 |
| 18 | Bunny flag shows current value and updates on operator trigger | e2e-features.mjs | OK (superseded) | FEATURE PROBLEMS 0 — _superseded by 3.1 F7/F8: the flag is now decorative; the running value is shown in the `RESULTAT` row above the board_ |
| 19 | Bunny has facing-state; rotation animates only on direction change | e2e-features.mjs | OK | FEATURE PROBLEMS 0 |

Iteration 2 acceptance: 19/19 passed at 2026-05-28 16:32 (Unit 20/20; e2e play, mobile, features, serve all 0 problems).

## Iteration 3 acceptance criteria (Bunny's Math Quest — complete)

Driven by `iteration-3-prompt.md`. T-2xx band in `tasks.md`. All rows below are
green; the iteration-3 core shipped as 3.0.1, then 3.1.0 and 3.2.0 layered
playtest/UX fixes (see the dated sections further down).

| # | Criterion | Check | Status |
|---|-----------|-------|--------|
| 20 | Brand strings updated: `Bunny's Math Quest` appears in title, win-screen, top-bar; no user-facing `Cipher Quest` | `grep -c "Bunny.s Math Quest" src/index.src.html` is at least 3 | OK |
| 21 | localStorage migration chain `cipher-quest-*` to `bunnys-math-quest-*` idempotent, follows existing `i-a-number-*` to `cipher-quest-*` step | e2e-features.mjs migration group + unit test for two-hop chain | OK |
| 22 | `window.BMQ_VERSION` injected by build, matches `package.json` version, visible in start-menu footer | DOM check in e2e + grep BMQ_VERSION in built index.html | OK |
| 23 | `scripts/deploy.mjs` exists; `deploy/<version>/index.html` exists for current version; `deploy/latest/` resolves to it | `node -e "const v=require('./package.json').version;process.exit(require('fs').existsSync('deploy/'+v+'/index.html')?0:1)"` | OK |
| 24 | Device detection: `gameState.device` is `touch` on touch viewport, `pointer` on desktop | e2e-mobile.mjs + e2e-play.mjs | OK |
| 25 | Tap-to-move on adjacent cell works on touch viewport; non-adjacent taps ignored | e2e-mobile.mjs | OK |
| 26 | In-level view has no visible directional control buttons; only board + corner back/restart icons | DOM check in e2e-features.mjs | OK |
| 27 | First-play tutorial on level 1 when `bunnys-math-quest-tutorial-seen` absent; dismissal sets key; replay link in menu | e2e-features.mjs tutorial group | OK |
| 28 | Win overlay container is clickable as next-level CTA; secondary menu link does not propagate | e2e-play.mjs | OK |
| 29 | Goal cell impassable when `currentValue !== target`; passable + wins when equal; solver respects rule | engine unit tests | OK |
| 30 | Campaign level 2 multi-path (at least 2 paths); level 3+ mixes operators; division from level 5+ | engine generator unit tests | OK |
| 31 | `docs/future-features.md` documents multiple-choice difficulty mode (Ekspert) | file exists; grep `Ekspert` or `multiple-choice` | OK |

Iteration 3 acceptance: 31/31 passed at 2026-05-29 (iteration-3 core shipped as 3.0.1; later
superseded by 3.1.0/3.2.0/3.3.0 — see below for current state). Unit 23/23;
e2e features (13 groups), play (campaign 1–36 + 50 endless + win-overlay-as-next), mobile
(tap-to-move on 390×844 and 320×568 + device detection), and serve all 0 problems.
`deploy/3.0.1/index.html` + `deploy/latest/` produced; no user-facing "Cipher Quest" remains.

## Context notes (carried from v3 history)

- v1 = 8 hand levels; v2 = campaign + endless; v3 = fully procedural, one
  difficulty number `d`. Iteration 2 kept the procedural engine but reshaped
  the surface: brand to Cipher Quest, start menu, name entry, flag goal cell
  (digits, no words), locked 100-level campaign, pixel-art bunny, multi-path
  generator, obfuscated static build.
- **Campaign design (user decision, 2026-05-28):** campaign is not curated.
  100 procedural levels of rising difficulty, deterministic per a campaign
  salt. Restarting re-locks all but level 1 and re-rolls fresh levels (new
  salt). Endless mode generates a fresh level on every start.
- Engine invariants preserved: every operator reachable (no stranded ops),
  all levels solvable within `maxMoves`, targets in [2,100], gentle start
  (level 1 = 4x4, one `+`), determinism in the campaign generation path.
- **Iteration 3 (Bunny's Math Quest)** rebrands the surface, layers mobile-first
  UI, first-play tutorial, goal-lock engine rule, semantic versioning with
  `window.BMQ_VERSION`, and per-task deploys to `deploy/<version>/`. See
  `iteration-3-prompt.md` for the full spec and `docs/bunny-reference.md` for
  the refined bunny aesthetic.

## Iteration 3.1 — playtest fixes (2026-05-29)

| # | Fix | Status |
|---|-----|--------|
| F1 | Menu copy (Kampagne/Tilfældig/Fortsæt-caption) | OK |
| F2 | JEG ER line removed | OK |
| F3 | WASD/arrow footer removed | OK |
| F4 | Bubble tutorial from bunny | OK |
| F5 | Tutorial re-trigger + one-time auto-reset | OK |
| F6 | Back/restart icons anchored on board | OK |
| F7 | Sprite aspect preserved + auto-detect | OK |
| F8 | Flag score readability | OK |

Deploy: 3.1.0 → deploy/3.1.0/

Iteration 3.1 acceptance: 8/8 fixes verified at 2026-05-29. Unit 23/23; e2e features
(14 groups incl. menu copy, RESULTAT, no-d-pad, board-anchored icons, 7-frame sprite,
bubble tutorial, F5 replay+auto-reset), play (campaign 1–36 + 50 endless + win-as-next),
mobile (tap-to-move on 390×844 and 320×568), serve — all 0 problems. Sprite geometry
verified on 320×568 6×6: ~100% cell-height fill, feet bottom-anchored.
_Iteration 3.1 closed and shipped as 3.1.0._

## Iteration 3.2 — UX polish (2026-05-29)

| # | Fix | Status |
|---|-----|--------|
| P1 | RESULTAT same-size label and value | OK |
| P2 | Bunny fills ≥70% cell height (cover-fit + tighter crop) | OK |
| P3 | Goal cell green; unlocked-pulse when value === target | OK |
| P4 | Back-arrow replaced with house/menu icon button | OK |
| P5 | TRÆK counter has warning/danger color states | OK |

Deploy: 3.2.0 → deploy/3.2.0/

Iteration 3.2 acceptance: 5/5 fixes verified at 2026-05-29. P1 — #hudResult shares
font-size (36px) + weight (700) across label/value, color-only distinction. P2 —
drawSprite uses cover-fit (Math.max) with a tighter 0.28/0.50 source crop + one-time
console.info sanity log. P3 — checkered SVG removed; flat #3a5a3a goal, .unlocked → #5cb85c
+ goalPulse glow toggled via updateGoalLockClass() in the render path. P4 — back icon is a
house glyph (aria-label "Menu", title tooltip) on rounded-rectangle chrome with
:focus-visible; shared with the restart icon. P5 — #hudMoves wraps the count in
.moves-value with progressive warning (<3 left) / danger (≤1 left) colors. Unit 23/23;
e2e features (16 groups incl. new green-goal-unlock toggle, menu-button click, RESULTAT row
layout, TRÆK progressive states), play (campaign 1–36 + 50 endless + win-as-next), mobile
(320×568, 46px touch target), serve — all 0 problems. Dicts untouched (menu title hardcoded
per spec), so dict-sync remains green.
_Iteration 3.2 closed and shipped as 3.2.0._

## Iteration 4 — playtest fixes + code review (2026-05-29)

### Playtest findings (player-observed runtime bugs)

| # | Finding | Status |
|---|---------|--------|
| A1 | Bunny head clipping from cover-fit; switched to contain-fit + tighter crop | OK |
| A2 | Out-of-moves overlay (retry primary + menu secondary) AND win overlay (NÆSTE primary + menu secondary) | OK |

### Codex review findings

| # | Finding | Status |
|---|---------|--------|
| R1 | E2E tests hardcoded a Windows checkout path | OK |
| R2 | Local git branch tracking had iteration-3.3 artifact | OK |
| R3 | AGENTS.md still described old I-A-Number project | OK |
| R4 | Contributor workflow doc missing | OK |
| R5 | Docs encoded superseded sprite and goal-cell behavior | OK |
| R6 | tests/README.md was obsolete | OK |
| R7 | Playwright launcher and CI browser install now agree | OK |
| R8 | verification.md and tasks.md current state cleaned | OK |

A1 — `drawSprite()` now uses contain-fit (`Math.min`) with the `SPRITE_CROP` constant
(`sy=0.30, sh=0.42, sx=0.08, sw=0.84`); `cqTest.bunnyHeightRatio()` returns `dh/bufH`.
e2e-mobile.mjs asserts ratio ≥ 0.6 (measured 1.00) across frames on 320×568 — ears never
clipped. A2 — both overlays use the same primary/secondary button pattern: the lose overlay shows
`PRØV IGEN` (`.btn-primary`, solid #e8b04a) + `MENU` (`.btn-secondary`, outline), and the win
overlay shows `NÆSTE` (`.btn-primary`) + `MENU` (`.btn-secondary`) — MENU becomes primary when
it is the only action (campaign complete / daily). Buttons are ≥44×44, stacked < 360px; retry
re-loads the level (moves=0, value=startValue) and NÆSTE advances, both without a menu
round-trip; the dead `overlayMenuLink` was removed. e2e-features groups [17]/[18] cover the
lose overlay; e2e-play covers the win CTA (NÆSTE advances, MENU → menu).
R1 — `tests/helpers.mjs` derives paths from `import.meta.url`; e2e-features/e2e-play import the
shared `URL`. R7 — all four e2e launches dropped `channel:'chrome'` to use the chromium CI
installs. R2 — `branch.master.*` unset, `branch.main` tracks `origin/main` (git config only).
R3/R4/R6 — AGENTS.md rewritten, CONTRIBUTING.md added, tests/README.md rewritten for the
current suite. R5/R8 — stale sprite/goal-cell docs marked superseded, current-state notes added.
Unit 23/23; e2e features, play (campaign 1–36 + 50 endless), mobile (390×844 + 320×568), serve
— all 0 problems.

Deploy: 3.3.0 → deploy/3.3.0/
PR: feature/iter-4-playtest-and-review → main (squash-merged, CI green, user-approved)
_Iteration 4 closed and shipped as 3.3.0._

## Iteration 5 — bandana sprite + hop-clip fix (2026-05-30)

| # | Fix | Status |
|---|-----|--------|
| B1 | New 7-frame bandana sprite map; CSS mirror for R-facing | OK |
| B2 | figHop translateY reduced to -8% + overflow:visible on cell — no more head clip on 320×568 | OK |
| B3 | Removed dead .bunny-score DOM + CSS + JS + RESERVED entry | OK |
| B4 | docs/bunny-reference.md updated for 7-frame bandana + hop amplitude | OK |
| B5 | e2e coverage for hop-clip regression + .bunny-score absence | OK |
| B7 | Menu copy revised (3 locales); empty descEndless caption skipped; Fortsæt card shown only for an in-progress campaign (shouldShowContinue), omitted from DOM otherwise | OK |
| B8 | Tutorial copy realigned: tutorial.flag→tutorial.result (RESULTAT/RESULT/ERGEBNIS), goal points at the green tile; flag refs gone | OK |
| B9 | figHop horizontal scale reduced to ±4% + #figure transform-origin 50% 100% — no bleed into adjacent cell | OK |

B1 — `spriteFrameIndex()` already mapped to the new 7-frame layout (0/1 side-left idle,
2/3 front idle, 4 hop apex, 5/6 win), and R-facing uses the `ctx.scale(-1,1)` mirror from
A1 — verified unchanged, no code edit needed. The new `assets/bunny-spritesheet.png` (red
bandana, no flag) kept the exact 1536×1024 / 7-frame pixel layout. B2 — `@keyframes figHop`
max `translateY` reduced from -16% to **-8%** (scale .92/1.10 → 1.08/.92) and `.bunny-cell`
made `overflow:visible; z-index:2`, so the bottom-anchored bunny's ears are no longer clipped
at the hop apex on 320×568. B3 — `.bunny-score` DOM/CSS/JS and the `bunnyScore` RESERVED entry
were already absent (removed back in 3.1 F2/F8); verified, nothing to delete. B4 — bunny
reference + CLAUDE.md now describe the bandana art, the 7-frame map, the ≤8% hop amplitude, and
the R-facing mirror. B5 — e2e-mobile parses the `figHop` keyframe (asserts `|translateY| ≤ 8%`
+ overflow:visible + no clipping ancestor on 390×844 and 320×568); e2e-features [19] asserts no
`.bunny-score` element and that `RESULTAT` is the value display. Unit 23/23; e2e features, play
(campaign 1–36 + 50 endless), mobile, serve — all 0 problems.

Deploy: 3.4.0 → deploy/3.4.0/
PR: feature/iter-5-bandana-sprite-and-hop → main (squash-merged, CI green, user-approved)
_Iteration 5 closed and shipped as 3.4.0._

## Iteration 7 — engine playthrough coverage (2026-05-30)

| # | Item | Status |
|---|------|--------|
| D1 | tests/engine-playthrough.mjs covers 100 campaign + 300 endless + 400 invariants | OK |

D1 — new `tests/engine-playthrough.mjs` runs purely against the engine extracted from
`src/index.src.html` (no browser): 100 campaign levels (baked salt 1) + 100 endless levels per
difficulty (let/mellem/svaer, seeds 1–100) = 400 levels, each solved (`bfsPath`), simulated
(`replay` → wins at the goal with value === target within maxMoves), and invariant-audited
(target ∈ [2,100], 0 stranded ops, ≥ minSolutionPaths where required). Wired into `npm test` →
`prebuild`, so every build validates full engine completeness (~2s). `BMQ_EXHAUSTIVE=1` widens
to 3 campaign salts + 300 endless seeds/diff (1200 levels, ~12s); `--seed=N` re-runs a single
index. Smoke-tested by temporarily forcing an out-of-range target — the run failed with a clear,
level-pinpointing message. No version bump (test-only); `src/index.src.html` untouched.

PR: feature/iter-7-engine-playthrough → main (squash-merged, CI green, user-approved)

## Iteration 8 — bunny split fix (2026-05-30)

| # | Fix | Status |
|---|-----|--------|
| E1 | Removed the left/top CSS transition on #figure; the bunny now snaps to its destination cell instead of gliding; figHop bounce still plays in place; no more mid-glide straddle across the inter-cell gap ("split in two") | OK |

E1 — root cause was NOT re-parenting (Codex's B10 premise). Runtime probes confirmed a **single**
bunny element, child of `#board`, never inside a `.cell`, moved by a `transition: left, top`
**glide**. Mid-glide the tall, narrow, bottom-anchored sprite straddled two cells, reading as a
split. Fix: drop the left/top transition on `#figure` so position snaps; the `figHop` bounce
(transform animation, unchanged) still plays in place at the new cell. B10's prescribed hoist was
cosmetic (already board-level) and kept the same glide, so it would not have fixed the split — not
implemented. e2e-features [20] asserts `#figure` transition-duration is 0s and that the `hop`
class is applied on move. No string changes (dicts untouched). Unit 23/23; e2e features, play
(campaign 1–36 + 50 endless), mobile (390×844 + 320×568), serve — all 0 problems.

Deploy: 3.4.1 → deploy/3.4.1/
PR: feature/iter-8-bunny-split-snap → main (squash-merged, CI green, user-approved)

## Iteration 9 — score-follows-bunny + video-driven split fix (2026-05-31)

| # | Fix | Status |
|---|-----|--------|
| G1 | Bunny split-bug, video-diagnosed and fixed: the 7 sheet bunnies aren't tiled at `naturalWidth/7 = 219.43px` (non-integer), so `sx = fi*spriteFW` drifted off each bunny and the mid-hop crop (frame 4) straddled the gap between two bunnies → painted fragments of both. Fix: measured per-frame crop table `FRAME_X` (true x-extents as fractions of sheet width), even-grid fallback for other sheets. | OK |
| G2 | Top `RESULTAT` row removed; floating `.bunny-score-badge` (`#bunnyScore`) tracks the bunny on every move via the same `cellOrigin+CELL` math, pulses on value change, flips below for a top-row bunny, sits below the win/lose overlay (z-7). | OK |
| G3 | `debug-assets/` added to `.gitignore`; local `debug-assets/README.md` created (not committed). | OK |

G1 — diagnosis was runtime-probe-driven (the standing rule). All three spec'd hypotheses were
**falsified** by probes against built v3.4.1 (served over http so canvas pixels are readable):
H1 (SVG fallback re-shown) — `#bunny` is `display:none` always; H2 (drawSprite double-invoked) —
the split appears on a **single** `drawImage` call (clearRect precedes each); H3 (two canvases) —
exactly 1 canvas/`#bunnySprite`/`#figure`. The true cause (frame-pitch/crop straddle) was found by
a per-frame pixel-cluster read and confirmed by screenshot (`debug-assets/Bunny-runtime-repro-frame4.png`
before, `Bunny-AFTER-fix-frame4.png` after). Regression gate added to e2e-mobile: at 320×568 it
counts non-contiguous opaque column-regions in the bunny canvas (>1 == split) across 5 mid-moves
(frame 4) + idle + win frames — the exact Bunny-2 failure mode.

G2 — `tutorial.result` reworded in all three locales (da/en/de, `.md` + `INLINE_DICTS`) since it
referenced the removed RESULTAT row; `ui.result` key kept (unused, per spec). e2e-features tests
[6][12][14][15][19] updated from RESULTAT assertions to badge assertions, incl. badge-tracks-bunny
and badge-x == avatar-cell-center (shared-coords) checks.

Unit 23/23; engine-playthrough 100 campaign + 300 endless + 400 invariants ✅; e2e features, play
(campaign 1–36 + 50 endless), mobile (390×844 + 320×568, incl. split-regression gate), serve — all
0 problems.

Deploy: 3.5.0 → deploy/3.5.0/
PR: feature/iter-9-score-follows-bunny-and-split-fix → main

## Iteration 12 — goal-cell quiz + mechanical specials + tutorial (2026-06-03)

**Lesson — a green test can certify the wrong invariant.** The independent Codex review of PR #15
chained five findings; the sharpest was F4→F5. The "BONUS-not-required" test passed while only
proving BONUS cells were *value-neutral* — it deleted the special's metadata, leaving the coordinate
as floor, then checked solvability — instead of proving a BONUS-*avoiding* route exists. Strengthening
it to wall off every BONUS coordinate (the real invariant: *a goal route within `base_maxMoves` that
never steps on a BONUS cell*) immediately failed the exhaustive sweep and exposed a latent generator
bug: ~0.2% of campaign levels (e.g. campaign 47 / salt 3) placed a mystery cell flagged `offPath` that
nonetheless sat on the only within-budget route, forcing the player through its quiz. Fix: a
`bonusAvoidable()` guard in `generateCore` re-rolls those candidates. Restated: **when a test is
green, confirm it asserts the property you actually mean — a weaker assertion gives false confidence,
and the gap it hides can be a real shipped bug.**

**Lesson — when deliberate code and a formal spec disagree, fix whichever is actually wrong.** Two
findings (F1 budget formula, F2 teleport-required) were spec-vs-code contradictions resolved by
amending the **spec**, not the code: the implementation encoded real pre-existing constraints the spec
had overlooked — the `minSolutionPaths` multi-path invariant (so `maxMoves` must scale with
`minMoves`, not a flat `+GENERATOR_SLACK`), and teleport as a structural ROUTE element that may be
required. As always, the call was made with a **runtime probe**, not the reviewer's prose: F2's "~2.5%
of teleport levels required, boards wall-connected" and F5's "campaign 47 routes through the hint cell"
were both probe-confirmed before any fix.

Deploy: 3.7.0 → 3.8.0 (deploy/3.8.0/)
PR: claude/iter-12-specials-refactor → main (#15, squash-merged, Codex VERDICT PASS after 4 rounds);
release deploy/3.8.0 → main (#16)

## Iteration 18 (Part A) — installable PWA (2026-06-12)

T-304: manifest.webmanifest + sw.js emitted by build.mjs (cache-first shell, cache bmq-<version>,
build-time precache list), guarded SW registration (http(s) only — file:// double-click unchanged),
head meta + apple-touch-icon, deploy.mjs ships the sidecars and refuses version-mismatched
artifacts (assertFreshBuild, probe-verified), bump -> build -> deploy order corrected in CLAUDE.md.
Acceptance: serve-suite e2e asserts manifest validity, icon resolution (3x200 + apple 200), SW
active + shell precached, OFFLINE reload renders the menu; features [47] asserts zero SW
registrations on file://. Lighthouse >=12 removed its PWA category — installability criteria are
asserted directly in e2e instead. Codex out of credits; local multi-agent review stand-in, 4
findings fixed (docs/reviews/feat-iter18-pwa.md). Visual sign-off: Torben approved (icons + PWA).

Deploy: 3.8.7 -> 3.8.8 (deploy/3.8.8/)
PR: feat/iter18-pwa -> main (#37, squash-merged after visual sign-off); release deploy/3.8.8 -> main

_(DONE withdrawn 2026-08-06: T-311 — landscape/free-form + edge-to-edge hardening for the Play
release — reopens the queue. Re-add DONE as the last non-empty line only when T-311 lands and
the criteria are green.)_

_(2026-11-18: T-311 landed in #48 and every executable row is green in CI (lint, build with unit suite, five e2e suites). T-305 (music) remains an open feature task and does not gate shippability. The `DONE` signal is restored as the withdrawal note above required.)_

DONE
