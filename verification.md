# Bunny's Math Quest — Verification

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
| 7 | Target shown as digits on the goal cell with checkered-flag background | grep numberToWord absent | OK | exit 0 |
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
| 18 | Bunny flag shows current value and updates on operator trigger | e2e-features.mjs | OK | FEATURE PROBLEMS 0 |
| 19 | Bunny has facing-state; rotation animates only on direction change | e2e-features.mjs | OK | FEATURE PROBLEMS 0 |

Iteration 2 acceptance: 19/19 passed at 2026-05-28 16:32 (Unit 20/20; e2e play, mobile, features, serve all 0 problems).

## Iteration 3 acceptance criteria (Bunny's Math Quest — pending)

Driven by `iteration-3-prompt.md`. T-2xx band in `tasks.md`. The DONE marker at
the bottom of this file remains absent until all rows below are green AND the
final `npm run build && node scripts/deploy.mjs` succeeds for the final version.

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

Iteration 3 acceptance: 31/31 passed at 2026-05-29 (final version 3.0.1). Unit 23/23;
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

DONE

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

DONE
