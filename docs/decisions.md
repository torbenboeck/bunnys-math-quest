# Decision log — autonomous loop (Bunny's Math Quest)

One line per decision made by the worker/supervisor during unattended runs: date, task id,
the choice, the rationale, how to reverse. Tag provisional calls `[PROVISIONAL]`/`[REVISIT]`.
(Architecture decisions live in `docs/architecture/decision-log.md` — this file is for
loop-level judgment calls, per the low-interruption policy in scripts/run-supervised.sh.)

- 2026-08-07 · **T-311** · `computeCell()` now fits the board to the SHORT axis too, which drives a
  12x12 grid down to ~25px cells in a 900x600 landscape window — below the 44px touch-target
  guideline. Chose whole-board-visible over big-cells-below-the-fold: the grid has to be readable
  as a whole to be solvable, and swipe + keyboard input are unaffected by cell size. The alternative
  (a higher cell floor) reintroduces exactly the Play Console finding this task fixes. Reverse by
  raising the `22` floor in `computeCell()`.
- 2026-08-07 · **T-311** · `env(safe-area-inset-*)` applied to `body`, `.modalBack` and `#splash`
  only — the three boxes pinned to the raw window. `#iconBar`, `#bunnyScore` and `#overlay` are in
  normal flow inside `body` and would double-count the inset if padded again. Reverse by moving the
  insets onto the individual elements.
- 2026-08-07 · **T-311** · `build.mjs`'s `minifyCss` no longer strips whitespace around `+`, because
  CSS `calc()` requires it. Selector combinators keep a single space (`.a + .b`), costing ~2 bytes
  each — cheaper than a class of silently-invalid declarations. Reverse by restoring `+` to the
  character class (and then avoiding `calc()` with `+`/`-` in the source).
