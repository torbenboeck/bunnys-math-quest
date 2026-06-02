# Future Features — Bunny's Math Quest

Documented-but-unimplemented ideas. Each section is a feature with enough detail to pick
up later. Append new ideas as `## H2` sections; do not implement from this file without a
corresponding task in `tasks.md`.

## Ekspert-mode (multiple-choice difficulty)

A new difficulty tier in **Endless** mode (and a post-Mester campaign branch). When the bunny
is adjacent to an operator cell, the cell's operator is **hidden**; the player must mentally
compute the post-operator value. The UI presents 3–4 number choices (one correct, the others
plausible-wrong, derived by ±1 or sign-flip of a sub-step). Tapping the correct choice applies
the operator and moves the bunny onto the cell. A wrong choice does nothing: no movement, no
penalty, just a subtle shake. Pedagogically this forces actual mental arithmetic instead of
walk-and-discover.

### Implementation hooks (document only — do not implement yet)

- `gameState.expertMode` — boolean flag, set when starting an Ekspert level.
- Operator-cell render mode — hide vs. show the operator symbol on `op` cells (a CSS class
  toggled off `op` rendering when `expertMode`, plus a "?" glyph).
- New component: a **choice-bar** with 3–4 buttons (touch + click), shown when the bunny is
  adjacent to a still-active operator cell and `expertMode` is on.
- Choice generator — given the bunny's value and the adjacent operator, build 1 correct result
  plus 2–3 plausible distractors (±1 on the operand, or a sign/▢operation flip of a sub-step),
  shuffled deterministically per level seed.
- Move gating — in `move()`, when `expertMode` and the target is an active operator cell, defer
  the value change to the choice-bar instead of applying it on step.
- New dict keys (all three locales + `INLINE_DICTS`): `mode.expert`, `mode.expert.desc`,
  `mode.expert.locked`.
- Engine: `solveLevel` is unchanged (the math is identical); only the *input modality* differs,
  so the existing solver/generators can produce Ekspert levels as-is.

### Open questions

- Unlock gate: after completing campaign Mester band, or a standalone Endless tier?
- Distractor difficulty curve — how far from the correct answer should wrong choices sit?
- Accessibility: keyboard mapping for the choice-bar (1–4 number keys).

## Quiz cells (path-gate, forgiving, generative)

The **authoritative spec** for the quiz-cell / special-cell feature (iteration 10, PR-B). This
section is the contract: implement B1–B5 against it. It **supersedes** any earlier quiz wording
(the deprecated "bounce-back + 1-move penalty" model from iteration-9 context is **not** used).
Distinct from *Ekspert-mode* above: Ekspert hides operators on existing `op` cells; quiz cells are
a **new cell type** that pauses movement to ask a standalone arithmetic question and gates the win.

Design pillars: **path-gate** (a required quiz must be solved to win), **forgiving** (wrong answers
never punish the player), **generative** (questions are produced by a deterministic seeded function,
not authored per level).

### Enforcement model

- **New cell type.** Quiz cells are encoded in `level.layout` with their own token, alongside a
  parallel `level.quizzes` map keyed by `"x,y"` carrying `{ required: bool }` (and any per-cell
  generation hints). `required` cells gate the win; optional cells do not.
- **The bunny is a number; a quiz cell does not change her value** — it is a gate, not an operator.
- **Solver bitmask (mirrors the operator-spent mask).** Each *required* quiz cell is assigned a bit.
  `solveLevel()` carries a `quizMask` in its BFS state exactly like the existing operator mask: the
  goal is a winning state **only when every required-quiz bit is set**. A path that reaches the goal
  cell with the correct running total but an **incomplete** required-quiz mask is **not** a valid
  solution. The solver assumes a required quiz, once *visited*, can always be answered correctly
  (questions are always solvable), so **visiting a required quiz cell sets its bit** — this keeps
  solvability decidable without simulating question text.
- **Optional quiz cells** get no bit and never affect the win condition; solving them is purely for
  points.
- **Runtime win check** mirrors the solver: `onWin`/move-time win detection requires the goal, the
  matching running total, **and** all required-quiz cells solved.
- Generation must guarantee the level stays solvable with the required quiz on (or reachable from) a
  real solution path — the generator/solver/test layer is quiz-aware so a level can never silently
  require a quiz that no path can satisfy.

### Question generation

Pure, deterministic function (unit-testable):

```
genQuizQuestion(cellId, attemptNumber, levelId, rngSeed) → {
  text:         string,                 // e.g. "What is 3 × 2?"
  options:      [int, int, int(, int)], // 3–4 choices
  correctIndex: int                     // index of the correct option in `options`
}
```

- **Deterministic** given its inputs. **Reuse the engine's existing `makeRng`** (already a
  mulberry32-style seeded PRNG) — do not add a new RNG. Derive the per-question seed from
  `(rngSeed, cellId, attemptNumber)` so each retry yields a *fresh but reproducible* question.
- **Curriculum by `levelId`** (campaign level number):
  | Levels | Category |
  |---|---|
  | 8–10 | addition within 1–10 |
  | 11–15 | subtraction within 1–20 |
  | 16–25 | multiplication tables 2–5 |
  | 26–50 | mixed +/− with numbers up to 50 |
  | 51–100 | multiplication 6–10, division, mixed operations |
- **Distractors:** the correct answer plus 2–3 *plausible* wrong options — off-by-one, sign-flip, or
  close-but-wrong-times-table. Avoid absurd options; wrong choices should make the player **think**,
  not be trivially dismissable. Options are shuffled deterministically and `correctIndex` points at
  the correct one. No duplicate option values.

### Interaction flow

1. The player steps toward an **unsolved** quiz cell → the quiz modal opens. **The bunny does NOT
   enter the cell** — she waits on her previous cell.
2. The player selects an option.
3. **Correct:** the chosen option flashes green briefly, the modal dismisses, the bunny **enters**
   the cell, its required-quiz bit flips to *solved*, the cell transitions to a **"completed"**
   visual state (distinct from the operator-spent look), and a **points bonus** is awarded (per the
   A1 scoring rules / a quiz-bonus constant).
4. **Wrong:** the chosen option flashes red, the **modal stays open**, and a **new** question is
   generated via `genQuizQuestion(cellId, attempt+1, …)`. The bunny does **not** move, **no move is
   consumed**, and **the streak is not affected**.
5. The player may **dismiss** the modal at any time (Esc / a Cancel button): the bunny stays on her
   previous cell, no penalty, and the quiz remains unsolved and revisitable.
6. Once solved, a quiz cell is solved for the **rest of the level** — the bunny walks through it
   freely on later steps.

### Budget & streak (no penalties)

- **`maxMoves`:** quiz levels use the **same** `maxMoves` formula as quiz-free levels. Because
  retries cost no moves, the generator does **not** budget extra moves for quizzes. (This reverts the
  earlier "+2–3 moves per quiz" idea.)
- **Streak:** entirely **unaffected** by quiz attempts. The streak only resets when the player
  **fails the level** (runs out of moves).
- **Modes:** **Campaign only.** By default there are **no quizzes in Endless or Daily** — those modes
  are "a fresh random level every time", where a gating quiz would feel arbitrary. (Revisit only on
  an explicit future decision.)

### Edge cases

- **Cancel mid-attempt** → the bunny stays put, the quiz is still required, and there is **no state
  change** (bit unchanged, no move, no points, no streak effect).
- **Reach the goal with unsolved required-quiz cells** → the level is **NOT won** (enforced by both
  the solver's quiz bitmask and the runtime win check). The goal behaves as locked until the running
  total matches *and* all required quizzes are solved.
- **Optional (non-required) quiz cell** → identical UX, but it does **not** count toward the win
  condition; solving it may still award points.
- **Endless mode** → **no quizzes** (default).
- **Daily mode** → **no quizzes** (default).

### Testing strategy

- **Unit — `genQuizQuestion`:** deterministic for fixed inputs; exactly one correct option;
  `correctIndex` valid and points at the correct value; options are distinct; the question's category
  matches the `levelId` curriculum band; `attempt+1` yields a *different* question than `attempt`.
- **Unit — solver:** a level with a required quiz cell is **rejected** as a win along any path that
  reaches the goal without visiting that cell (bit unset), and **accepted** along a path that visits
  it; deliberately construct a goal-reaching path that skips a required quiz and assert it is not a
  valid solution. Optional quiz cells do **not** affect solvability.
- **Unit — generation:** generated quiz levels stay solvable with required quizzes on; no quizzes on
  campaign levels 1–3; quizzes first appear at level 8+; quizzes never generated for Endless/Daily;
  deterministic per `(levelId, salt)`.
- **e2e:** stepping into a quiz cell opens the modal with the bunny still on the previous cell; a
  correct answer enters the cell, marks it completed, and awards points; a wrong answer re-asks with
  **no** move consumed and **no** streak change; Cancel/Esc leaves all state unchanged; reaching the
  goal with an unsolved required quiz does **not** win; works on touch/mobile.

### Implementation order (B1–B5)

1. **B1 — data model:** quiz-cell token + `level.quizzes` map + `required` flag; `genQuizQuestion`.
2. **B2 — solver awareness:** quiz bitmask in `solveLevel()` + runtime win check.
3. **B3 — generator placement:** required quiz on the natural solution path (multi-path levels may
   keep costlier alternates that skip it); campaign-only; none on 1–3; first at 8+; curriculum bands.
4. **B4 — quiz UI:** modal (reuse the bubble/card styling), correct/wrong flashes, completed-cell
   visual, points bonus, Cancel/Esc.
5. **B5 — tests + dict sync + build/deploy.**

## CI: skip e2e for docs-only PRs via path-filters (backlog)

Docs-only PRs (e.g. `*.md`-only changes) currently still run the full build + unit + e2e CI job,
which is wasteful. Add GitHub Actions `paths`/`paths-ignore` filters (or a changed-files guard) so
the heavy `Build, unit tests, e2e` job is skipped when a PR touches only docs/markdown. Not urgent —
filed here so we remember it; do not action without a task.
