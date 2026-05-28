# I-A-Number — Test report

**Date:** 2026-05-27
**HTML file:** `i-a-number.html` — **no changes made this run.** All suites passed on the
existing engine; the only edits were the four requested test-coverage extensions (test
files only). No assertions were weakened.

## Unit tests (`node --test`)

- **Total: 14 passed, 0 failed.**
- **Campaign d=1..60:** ✅ (extended from d=1..40). Every level solvable, winnable via a
  faithful `move()` replay, 0 stranded operators, target ∈ [2,100], grid ∈ [4,12].
- **Random 300 levels:** ✅ (extended from 125 → 60 × 5 minimums `[1,8,18,30,42]`). All
  solvable, winnable, 0 stranded operators, target ∈ [2,100].
- **Dict sync:** ✅ `INLINE_DICTS.numbers` ≡ `numberToWord` ≡ `dict-*.md` (meta, UI, 0–100)
  for da-DK / en-US / de-DE; UI-key parity across locales.
- **Other unit coverage:** `numberToWord` spot values + full 0–100; solver correctness
  (solvable / unsolvable / ÷-divisibility block / one-shot operators); determinism per
  difficulty; gentle start + widening palette.
- **Generation time (worst):** **130ms** (d=45) — threshold 700ms. ✅

## E2E browser tests (`e2e-play.mjs`)

Real Google Chrome (system browser via `playwright-core`), driving the actual `file://`
game with real `keydown` events.

- **Campaign d=1..36: 36/36 passed.**
- **Random 50 levels: 50/50 passed.**
- **Language toggle:** ✅ — switched en-US → de-DE → da-DK with no errors.
- **Page errors:** none (the run now fails loudly on any `assertDictSync` failure,
  unhandled exception, or `console.error`).
- Exit code: 0.

Each of the 86 levels is **played to completion in real Chrome** (solution computed,
dispatched as real keydown events) and passes only if **all** hold:
- the game's own `gameState.status === 'won'` AND win overlay shown AND figure value === target,
- the level was **not already finished at load** (fresh `status==='playing'`, overlay clear) —
  guards the per-level state reset,
- the game's **own move counter `gameState.moves` ≤ `maxMoves`** (page-side budget check).

### Randomness of random levels
`makeRandomRef()` draws difficulty `d = randomMin + ⌊rand·14⌋` (uniform over a 14-wide band
≥ the chosen minimum) and a fresh 32-bit `seed = ⌊rand·2³²⌋`; the layout is then deterministic
from `(d, seed)`. Empirical check (2000 draws per minimum):

| min | distinct seeds | distinct levels | d range |
|-----|----------------|-----------------|---------|
| 1   | 2000 / 2000    | 2000 / 2000     | [1..14] (≈uniform) |
| 18  | 2000 / 2000    | 2000 / 2000     | [18..31] (≈uniform) |

→ **Effectively random**: every draw produced a unique seed and a unique level, with
difficulty spread uniformly across the band. It is pseudo-random (`Math.random` + a
mulberry32-seeded generator), not cryptographic — appropriate for a game; a level repeats
only if the exact `(d, seed)` recurs, which does not happen through normal play.

## E2E mobile tests (`e2e-mobile.mjs`)

- **Result:** ✅ — 0 problems on both viewports.
  - iPhone 12 (390×844): 12×12 board = 351px (fits, no horizontal overflow), cell 26px,
    d-pad 58×58. D-pad taps → WON; swipes → WON.
  - Small Android (360×740): board = 327px (fits), cell 24px, d-pad 58×58. D-pad taps →
    WON; swipes → WON.
- Exit code: 0.

## Fixes applied

No game (HTML) bugs were found; no `i-a-number.html` changes were made.

Test-file changes (the four requested coverage extensions):
1. `tests/engine.test.mjs` — campaign sweep `d<=40` → `d<=60`.
2. `tests/engine.test.mjs` — random levels `25` → `60` per minimum (125 → 300 total).
3. `tests/e2e-play.mjs` — added end-of-run page-error gate (`process.exit(1)` if any
   `pageerror`/`console.error` captured).
4. `tests/e2e-play.mjs` — added language-toggle smoke test (en-US / de-DE / da-DK) that
   fails on any error.
5. `tests/e2e-play.mjs` — added two per-level assertions (requested): (a) level is **not
   already finished at load** (fresh `status==='playing'`, overlay clear), (b) the game's
   **own `gameState.moves` ≤ `maxMoves`**; also tightened the win check to require
   `gameState.status==='won'`. Re-ran: campaign 36/36, random 50/50 still green.

## Verdict

**ALL PASS ✅** — unit 14/14, browser e2e (campaign 36/36 + random 50/50 + language
toggle + 0 page errors), mobile e2e (both viewports, 0 problems).
