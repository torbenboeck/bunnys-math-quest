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

## Quiz cells (hidden-target, forgiving, generative)

The **authoritative spec** for the quiz-cell feature (iteration 10, PR-B). This section is the
contract. It **supersedes the earlier path-gate / solver-bitmask design** (implemented in PR #10
and now being refactored away) and every older quiz wording. Why the change: the path-gate quiz
felt *disconnected* from the puzzle — an unrelated arithmetic test bolted on as a progression gate,
and the `.unlocked` goal-visual bug exposed the seam (the goal could read "unlocked" while still
blocked by an unsolved quiz). The **hidden-target** model ties the quiz directly to the core
mechanic instead.

Design pillars: **hidden-target** (the quiz *reveals* the level's target number), **forgiving**
(wrong answers never punish the player), **generative** (questions are produced by a deterministic
seeded function, not authored per level).

### Hidden-target model

- The **goal cell shows "?"** instead of the target digits until the quiz is solved.
- A quiz cell's correct answer **exactly equals `level.target`**. Solving the quiz **reveals** the
  target on the goal cell (small fade-in + an "ah-ha" sparkle).
- Once revealed, the goal behaves **exactly as classic**: step onto it with **value === target → win**.
- The quiz is *implicitly* mandatory — a player can't sensibly win without knowing the target — but
  there is **no explicit gatekeeping**: no quiz bitmask, no AND-clause in the goal-lock, no
  "required-quiz" tracking. The gating is the reveal mechanic itself.
- **The solver is UNCHANGED.** `solveLevel` already knows the target from engine state, so its win
  condition stays a plain `value === target`. Only *rendering* differs (goal shows "?" until
  revealed). Engine-playthrough behaviour is therefore identical to a quiz-free level.

### Engine simplification (refactor away the path-gate machinery)

- **Drop** the quiz bitmask from `solveLevel`'s BFS state and the numeric state key — the visited
  key reverts to **`(cellIndex/position, value, opMask)`** (drop the `quizMask` dimension entirely).
  **Revert** the goal-lock to value-only: in **`isMoveBlocked`** the goal (`"G"`) branch drops its
  `|| !allRequiredQuizzesSolved(gs)` clause, leaving the single check `gs.value === gs.level.target`.
  Revert the `bfsPath`/`replay` test helpers likewise. (Note: the `.unlocked` goal-cell *render*
  class is **already** value-only — `gameState.value === gameState.level.target`; it is the gate,
  not the visual, that still carries the stale quiz term today.)
- **Drop** `gameState.quizSolved` (the per-cell solved set) and `allRequiredQuizzesSolved`; the goal
  no longer consults quiz state.
- **Replace** all of it with a single boolean **`gameState.targetRevealed`** (reset per level;
  starts `false` only when the level has a quiz cell, otherwise effectively `true`/not-shown).
- **Goal cell render:** show **"?"** when a quiz exists and `!targetRevealed`; show the target value
  once `targetRevealed` (and keep the existing `value === target` pulse/`.unlocked` styling, now
  driven purely by the value check — no quiz term).
- `level.quizzes` stays a map keyed by `"x,y"`, but `required` is no longer load-bearing for the win
  (every quiz reveals the target); keep the map so the renderer/UI know which cell is a quiz.

### Question generation

Pure, deterministic function (unit-testable). The answer is **pinned to `level.target`**:

```
genQuizQuestion(cellId, attemptNumber, levelId, target, rngSeed) → {
  text:         string,                 // the bare expression, e.g. "3 × 2" (UI wraps with t("quiz.prompt"))
  options:      [int, int, int, int],   // 3–4 choices; the correct one EQUALS `target`
  correctIndex: int                     // index of `target` in `options`
}
```

- **Pick the target first** (the generator already does — `level.target` is fixed when the level is
  built), then build a question whose **result equals that target**. This is the one extra
  constraint vs the old design.
- **Curriculum by `levelId`** chooses the *operation*, then operands are derived so the result is
  `target`:
  | Levels | Category | How operands hit the target |
  |---|---|---|
  | 8–10 | addition within 1–10 | `a + b = target` (pick `a`, `b = target − a`) |
  | 11–15 | subtraction within 1–20 | `a − b = target` (pick `b ≥ 1`, `a = target + b`) |
  | 16–25 | multiplication tables 2–5 | `a × b = target` when `target` factors into the table range |
  | 26–50 | mixed +/− up to 50 | as addition/subtraction above |
  | 51–100 | ×6–10, division, mixed | `a × b` / `a ÷ b = target` when expressible |
- **Fallback when the category can't express `target`** (e.g. multiplication when `target` is prime
  or out of table range): fall back to **addition** (`a + b = target`), which always works for
  `target ≥ 2`. Document this so the curriculum is "best-effort, answer-exact". Deterministic.
- **Reuse the engine's `makeRng`**; seed from `(rngSeed, cellId, attemptNumber, levelId)` so each
  retry yields a fresh-but-reproducible question whose answer is still `target`.
- **Distractors:** `target` plus 2–3 plausible wrong options (off-by-one/two, operation confusion,
  neighbour tables), all distinct, non-negative, and **≠ target**. `correctIndex` points at `target`.

### Curriculum coverage instrumentation

The addition-fallback fires whenever a curriculum band can't express `level.target` (e.g. a prime
target in a multiplication band). The refactor PR **must instrument** the 100-level Campaign sweep
in `engine-playthrough` to log how often the fallback triggers, in exactly this format:

```
quiz curriculum coverage: 87% native (in-band), 13% fallback
```

- **Acceptable threshold: ≤ 15 % fallback.** This is a **data point for future tuning, not a merge
  gate** — do **not** block the refactor merge on it.
- If the sweep reports **> 15 % fallback**, file a follow-up **chore** in this file
  (`docs/future-features.md`) to constrain generator targets so they are curriculum-expressible
  (e.g. bias multiplication-band targets toward in-range products).

### Interaction flow

1. Player enters the level. The **goal cell shows "?"**. The player can explore freely, walk
   operators, and build intuition about the value **before** knowing the target.
2. Player walks into a quiz cell → the **quiz modal** opens with the math question.
3. **Correct answer** (== target): the option flashes green, the modal dismisses, and the **target
   is revealed** on the goal cell (fade-in + sparkle). `gameState.targetRevealed = true`.
4. **Wrong answer:** the option flashes red, the modal stays open, and a **new** question is
   generated (same curriculum category, **answer still = target**). No move, no streak change.
5. The player may **dismiss** the modal (Esc / Cancel) any time: no penalty, target stays hidden,
   the quiz remains revisitable.
6. After reveal, the player navigates as usual; reaching the goal with `value === target` wins.

Keep the PR #10 **quiz modal UI, dict keys, generator placement, and the entering-the-quiz-cell
interaction** — reuse them. (The bunny may still simply enter the quiz cell on a correct answer, as
today; the only behavioural change is that solving reveals the target instead of flipping a gate
bit.)

### Budget & streak (no penalties)

- **`maxMoves`:** quiz levels use the **same** formula as quiz-free levels (retries are free).
- **Streak:** unaffected by quiz attempts; only resets when the player fails the level (out of moves).
- **Modes:** **Campaign only**, level **8+** (none on 1–7). No quizzes in Endless or Daily.

### Edge cases

- **Cancel mid-attempt** → target stays hidden ("?"), no move, no points, no streak change; the quiz
  is revisitable. (A player who never solves the quiz simply never learns the target — a soft,
  self-imposed wall, not an engine lock.)
- **Reach the goal before solving the quiz** → with the target hidden the player doesn't know the
  required value, but the engine rule is just `value === target`; if they happen to arrive with the
  correct value they still win (the quiz is a *hint/reveal*, not a hard gate). This is acceptable and
  intentional under the hidden-target model — no special-case code.
- **`target` not expressible in the curriculum category** → addition fallback (always exact).
- **Endless / Daily** → no quizzes; goal shows its value normally.

### Testing strategy

- **Unit — `genQuizQuestion`:** deterministic for fixed inputs; the correct option **equals the
  passed `target`**; `correctIndex` points at it; options distinct, non-negative, no duplicates;
  `attempt+1` regenerates; the addition-fallback still yields `target` for a prime/large target in a
  multiplication band.
- **Unit — solver/generator:** `solveLevel` is **unchanged** — a level with a quiz cell is solvable
  exactly as the same level without one (the quiz never affects solvability or `minMoves`). Quiz
  levels: Campaign-only, none on 1–7, present from 8+, deterministic per `(levelId, salt)`, and the
  placed quiz cell's generated question answers to `level.target`.
- **e2e:** on a quiz level the **goal shows "?"**; stepping into the quiz opens the modal; a correct
  answer **reveals the target** on the goal (goal now shows the number) and dismisses; a wrong answer
  re-asks with the same answer and no penalty; Cancel/Esc keeps the target hidden; reaching the goal
  with `value === target` wins. Works on touch/mobile.

### Reuse manifest (keep vs remove)

At-a-glance index of what survives the refactor vs what the path-gate PR (#10, now merged on
`main`) removes. The prose above is authoritative; identifiers in parentheses are the **actual
symbols on `main`** (some review shorthand maps onto them: "quizBitmask" → the `solveLevel`
bitmask + `gameState.quizSolved`; "requiredQuizMask" → `level.quizzes[k].required`;
"goalIsUnlocked AND-clause" → the `isMoveBlocked` goal-branch term).

| Item | Disposition |
|---|---|
| Quiz modal UI (markup, styles, open/close) — on `main` from #10 | **KEPT** |
| Quiz dict keys × 3 locales (da-DK / en-US / de-DE + `INLINE_DICTS`) | **KEPT** |
| Generator quiz-placement logic (Campaign 8+) | **KEPT, modified** — placed quiz's answer must `== level.target` |
| `genQuizQuestion` | **KEPT, modified** — gains a `target` param + addition-fallback |
| Quiz bitmask machinery (`solveLevel` `quizBit`/`quizMask`/`qbits`; `gameState.quizSolved`; `allRequiredQuizzesSolved`; `requiredQuizAt`/`quizUnsolved`) — on `main` from #10 | **REMOVED** |
| Goal-lock AND-clause (`isMoveBlocked` goal branch's `\|\| !allRequiredQuizzesSolved`) | **REVERTED** to value-only |
| Replay / `bfsPath` quiz-awareness | **REMOVED** (no longer needed) |

### Refactor plan (approach B — keep the UI, simplify the engine)

Land as a **new PR against `main`** (`refactor(quiz): hidden-target model replaces path-gate bitmask
design`) — PR #10's path-gate impl is already merged, so the refactor edits `main`, not a branch:

1. **Engine:** remove the quiz bitmask from `solveLevel` + state key; revert goal-lock to value-only;
   revert `bfsPath`/`replay` to the pre-quiz versions. Update `genQuizQuestion` to take `target` and
   pin the answer to it (operands derived backward, addition fallback).
2. **State/render:** replace `quizSolved`/gating with `gameState.targetRevealed`; goal cell renders
   "?" until revealed; add the reveal animation. Solving a quiz sets `targetRevealed = true`.
3. **Generator:** keep Campaign 8+ placement; ensure the generated quiz answers to `level.target`.
4. **Tests:** drop the path-gate solver-gating tests; add hidden-target tests (answer == target,
   solver-unchanged, goal "?" → reveal). Keep/adjust the quiz UI + timing-race e2e.
5. **Dict + build/deploy.**

## CI: skip e2e for docs-only PRs via path-filters (backlog)

Docs-only PRs (e.g. `*.md`-only changes) currently still run the full build + unit + e2e CI job,
which is wasteful. Add GitHub Actions `paths`/`paths-ignore` filters (or a changed-files guard) so
the heavy `Build, unit tests, e2e` job is skipped when a PR touches only docs/markdown. Not urgent —
filed here so we remember it; do not action without a task.
