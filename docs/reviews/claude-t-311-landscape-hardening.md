# Review trail — T-311 landscape / free-form + edge-to-edge hardening

Branch: `claude/t-311-landscape-hardening` · ships as **3.8.14**
Policy: up to 5 adversarial review + fix cycles before pausing for the human (CLAUDE.md §Codex
review cycle cap). Each round below lists what was found and what was done about it.

## Scope (from tasks.md T-311)

Android 16+ ignores the TWA wrapper's portrait lock on large screens and the wrapper is moving to
edge-to-edge display, so the game must survive landscape / free-form windows. **HARDEN ONLY**
(Torben's scope call) — no real landscape layout is designed here.

---

## Round 1 — runtime probe before any diagnosis

Per the CLAUDE.md lesson ("runtime probes beat a reviewer's diagnosis"), the first step was a
throwaway probe (`tests/probe-landscape.tmp.mjs`, deleted afterwards) against the **shipped build**
at 900x600, 1280x800 and a 660x360 free-form window, rather than reasoning from the CSS.

Findings, all CONFIRMED against the running build:

| # | Finding | Class | Evidence (before) |
|---|---|---|---|
| R1-a | `computeCell()` fits the board to **width only** (`window.innerWidth`), so on a wide-but-short window a 12x12 grid runs ~190px below the fold. | CRITICAL (the task's core defect) | 900x600 L100: board bottom **789** vs innerHeight **600**; page `scrollHeight` 817 |
| R1-b | No `viewport-fit=cover` and no `env(safe-area-inset-*)` anywhere — in landscape the display cutout lands on the **left/right** edge, where the game has no inset at all. | CRITICAL (task acceptance) | 0 occurrences of `env(safe-area-inset-` in `src/index.src.html` |
| R1-c | The win/lose overlay is `position:absolute` over `#boardWrap`; when the board overflows, its panel goes below the fold too. | CRITICAL (unreachable primary CTA) | 660x360 L100 win: panel 413–520 vs innerHeight **360** → offscreen |

Fixes:
- `computeCell()` now takes `min(width fit, height fit)`. The height budget is measured live by
  `boardHeightBudget()`, using `#iconBar` as the ruler (it is the last chrome above the grid and
  its own position does not depend on `--cell`). The bar's `margin-bottom: calc(--cell * 0.5)`
  reserve is folded in algebraically as the `(n + 0.5)` divisor.
- `viewport-fit=cover` on the viewport meta; `env(safe-area-inset-*)` padding on `body`,
  `.modalBack` and `#splash` — the only three boxes that are pinned to the raw window
  (`body` + the two `position:fixed` elements; verified by a `position:fixed` sweep).
  `#iconBar`, `#bunnyScore` and `#overlay` are **in normal flow inside `body`**, so they inherit
  the inset from `body`'s padding — no separate `env()` on them (that would double-count).
- `renderOverlay()` ends with `elOverlayPanel.scrollIntoView({block:'nearest'})`. `nearest` is a
  no-op whenever the panel is already visible, so it only bites on windows too short for the whole
  board (where `computeCell` has already bottomed out at its 22px floor).

## Round 2 — verify the fix, don't stop at the first plausible one

Re-probed. Two **new** defects surfaced that the first fix exposed:

| # | Finding | Class | Evidence |
|---|---|---|---|
| R2-a | The CSS minifier stripped whitespace around `+`, so `calc(14px + env(...))` shipped as `calc(14px+env(...))` — **invalid calc syntax**, silently dropped by the browser. The source looked correct while the built artifact had no insets at all. | CRITICAL (build integrity — the fix didn't ship) | `minifyCss` char class `[{}:;,>~+]` in `build.mjs` |
| R2-b | The height budget was measured while the **HUD was still empty** (`loadLevelRef` ran `showGame(); buildBoard(); … render()`, and `renderHud()` only runs inside `render()`). Cold load handed the board ~48px it did not have. | CRITICAL (the fix under-applied on the first level of every session) | 900x600 L1: cell **84** instead of 73 → board bottom 620 > 600 |
| R2-c | `#board` is block-level inside `#boardWrap`; once cells got small the grid was **narrower than the icon bar** and stretched to it, painting an empty slab of board colour to the right of the last column. | correctness (visual) | 660x360 L1: board **208x154** for a square 4x4 grid |

Fixes: `+` removed from the minifier's strip set (selector combinators keep a single space —
`.a + .b` is valid, 2 bytes larger); `renderHud()` hoisted above `buildBoard()` in `loadLevelRef`
(pure text, `render()` re-runs it — a layout-order fix only); `width:max-content` on `#board`.

After: 900x600 and 1280x800 report `scrollHeight === innerHeight` at levels 1 / 36 / 100, and the
board is square at every size.

## Round 3 — adversarial self-review of the diff

| # | Finding | Class | Resolution |
|---|---|---|---|
| R3-a | New `e2e-landscape.mjs` measured the overlay panel **during** its 350ms `scale(.7 → 1)` transition. `getBoundingClientRect()` returns the *transformed* box, so every size read short and the ">=44px CTA" assertion failed spuriously — and, worse, the "inside the viewport" assertions were weaker than they looked. | CRITICAL (test would have been a false green) | Wait 450ms for the transition to settle before measuring; added the matching `>=44px` assertion to the lose case too. |
| R3-b | `padding: calc(… + env(…))` is a **single declaration** — a browser without `env()` support drops it and loses the padding entirely, rather than falling back to the old value. Same for `max-height: min(90vh, 100%)`. | correctness (graceful degradation) | Plain `padding:14px 12px 28px` / `padding:14px` / `max-height:90vh` kept as the *preceding* declaration in each rule, so the cascade falls back instead of failing open. |
| R3-c | `boardHeightBudget()` did a `getElementById` per call instead of using a hoisted ref like every other element in the file. | style / consistency | Added `const elIconBar` alongside the other DOM refs. |
| R3-d | `boardHeightBudget()` used `getBoundingClientRect().top`, which is **scroll-relative** — a rebuild triggered by a resize while the page is scrolled would mis-measure. | correctness | `r.top + window.scrollY + r.height` → document-relative. (Written this way from the start; re-verified in this round.) |

Also checked and found **not** to be problems: determinism (`computeCell`/`boardHeightBudget` sit
outside the `@@ENGINE@@` region and never touch level generation — `npm run lint`'s determinism ban
is green); dict-sync (no user-facing strings changed); the localStorage migration chain (untouched);
obfuscation/test exposure (the new e2e drives only pre-existing `window.*` / `cqTest` hooks, so
`RESERVED` needs no additions); portrait regressions (320x568 and 390x844 produce **identical** cell
sizes to `main` — width still binds there, so the height clamp is inert on phones in portrait).

## Round 4 — verification sweep

Full gate re-run against the rebuilt artifact. All green (see the PR body for the raw counts).
No new findings. No open items; nothing deferred to `docs/backlog.md`.

---

## Deliberate trade-off (logged in `docs/decisions.md`)

Fitting a 12x12 grid into a 600px-tall landscape window drives the cell to ~25px, i.e. below the
44px touch-target guideline. That is a **conscious** call: the board is a puzzle you have to read as
a whole, swipe-to-move and the keyboard both work independently of cell size, and the alternative —
keeping big cells and letting the grid run below the fold — is exactly the Play Console finding this
task exists to fix. Reversible by raising the 22px floor in `computeCell()`.

## Explicitly out of scope

- A real landscape layout (side-by-side HUD, etc.) — Torben's scope call: harden only.
- `privacy.html` / `terms.html`: plain scrolling documents opened in the **external** browser behind
  the parental gate, not inside the TWA window; they have no fixed chrome to inset.
- `maximum-scale=1, user-scalable=no` on the viewport meta (a pre-existing a11y smell) — out of this
  task's scope, not introduced here.
