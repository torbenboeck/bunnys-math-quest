# Codex adversarial review — PR #20 (iteration 12.2)

- **Branch:** `feat/iter-12.2` → `main`  ·  **PR:** #20
- **Tool:** `codex:adversarial-review` (read-only, structured verdict)  ·  **Base:** `main`
- Four bounded playtest fixes on 3.8.1 (A quiz decoupling, B re-entry re-seed, C perf flake, D chore) + 4 ADRs. Playtest #1 (linearity) explicitly out of scope.
- Three review rounds. Rounds 1 and 2 each surfaced a real, runtime-verified flaw in Finding B; round 2's fix exceeded the autonomous one-cycle limit and was explicitly user-authorized.

## Round 1 — VERDICT: FAIL (needs-attention)

**[high] Per-open re-seed only PROBABLY differs (`src/index.src.html` renderQuiz).** The 12.2 B fix folded
`quizOpens` into the seed via `cellId`, but `quizOperands` maps into a small finite space, so adjacent
opens can collide. Codex reproduced: cat `[+]`, effLevel 25, `quizSeed=6204` → `goal:2,0@1` and `@2` both
`"2 + 4"`. The e2e [31] only required ≥2 distinct of 3 opens, so it would pass `[same, same, different]`.

Verified against the engine (runtime probe): the `@1`/`@2` = `"2 + 4"` collision is real.

## Fix round 1 (commit `9d99297`)

Bounded resample in `renderQuiz`: salt the `cellId` up to 8 times while the generated text equals
`gameState.quizLastText`. Tightened e2e [31] to seed 6204 and assert *adjacent* opens differ.

## Round 2 — VERDICT: FAIL (needs-attention)

**[high] Bounded resampling is still probabilistic; exhausts on tiny spaces.** The 8-salt loop accepts
whatever it has after 8 tries. For a tiny space the guarantee fails. Codex example, runtime-verified:
`÷5` at effLevel 5 admits only `"5 ÷ 5"`/`"10 ÷ 5"`; `quizSeed=194` → `@1`, `@2`, and all 8 salts stay
`"5 ÷ 5"`. Degenerate single-equation categories (`×99`/`÷99`) can never differ.

**Reality check (runtime probe):** the worst-case quiz option-space across *all* generated content is 59
(endless easy); campaign worst is 134 (level 4). The degenerate inputs (single `÷5` at effLevel 5;
`×99`) are not produced by the generator (division starts at level 10 → effLevel ≥10; real levels mix
operators). So the residual was theoretical in the shipped game — but the guarantee should be
deterministic, not statistical.

**Escalation.** This exhausted the one autonomous fix+re-review cycle AND the remedy Codex suggested
(fall back to addition) is a spec/design call that would contradict ADR-005. Surfaced to the user with
the empirical evidence; user authorized round 3 with a deterministic, in-category design.

## Fix round 2 (commit `9a06045`)

Refactored `genQuizQuestion` into `quizSeedRng` + `buildQuizQuestion`. Added `quizOperandSpace` (the
fixed-order set the category admits at an effLevel, mirroring `quizOperands`) and `genQuizQuestionAvoiding`:
on a collision with the previously shown equation it enumerates the category space and builds the first
equation whose text differs — **deterministic**. Guarantees a different question whenever the category
admits ≥2 equations; a true single-equation category (`×99`) correctly repeats. Stays in the level's own
category (ADR-005 unchanged). `renderQuiz` calls it against `gameState.quizLastText`. +3 unit tests
(small `÷5` space → deterministic alternate; `×99` single-equation repeats; sweep — never returns
`avoidText` when space ≥2).

## Round 3 — VERDICT: APPROVE (PASS)

> No defensible blocking or major issue in the second fix. The implementation only falls back to
> enumeration on an actual collision, `quizOperandSpace` mirrors `quizOperands` for empty, +, −, *, /,
> invalid-operand, and ×99-style single-equation cases, and `renderQuiz` compares against the last shown
> text deterministically.

(Codex's sandbox blocked running tests; verdict is static + diff inspection. Full suite run locally:
unit **45/45**, playthrough **400/400**, goal-quiz well-formedness **97/97**, all four e2e suites 0
problems. Findings A & B runtime-probed against the built `index.html`.)

## Disposition

PASS after one autonomous cycle + one user-authorized cycle. Squash-merged to `main`; release handled by
the separate 3.8.1 → 3.8.2 deploy PR.

## Finding summary

| Round | Sev | Finding | Resolution |
|---|-----|---------|------------|
| 1 | high | Per-open re-seed can repeat on adjacent opens (seed 6204 → `"2 + 4"`) | Bounded salt-resample + adjacency e2e (`9d99297`) |
| 2 | high | Bounded resample still probabilistic; exhausts on tiny spaces (`÷5`@L5, `×99`) | Deterministic `genQuizQuestionAvoiding` enumerating the category space + 3 unit tests (`9a06045`) |
