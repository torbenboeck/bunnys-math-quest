# Iteration 12.2 — playtest fixes (3.8.1 → 3.8.2)

Fresh playtest findings on the live 3.8.1 build. Scope is **four bounded fixes + ADRs + one
chore**, shipped as a feature PR via `/ship`, then a release PR via `/deploy patch` to **3.8.2**.

## Standing rules (do not violate)
- Branch from **up-to-date `origin/main`** — NOT stale local; `origin/master` is stale.
- Edit **`src/index.src.html` only**; engine changes stay between `@@ENGINE_START@@`/`@@ENGINE_END@@`.
  `index.html` is built, never hand-edited.
- **Three-locale alignment** is non-negotiable (da-DK, en-US, de-DE; INLINE_DICTS + the three
  dict-*.md files). This round expects **no** user-facing string change — verify and confirm.
- **Runtime probes beat reviewer diagnosis.** Root causes below were probed against the live code,
  but re-verify against the running build before declaring done.
- Feature PR via `/ship` (Codex gate, ONE fix-cycle per finding-set). Release PR via `/deploy patch`
  (mechanical, NO auto-merge, Windows symlink check at `deploy/latest/`).
- Solo code-owner override for merges: `gh pr merge <n> --squash --admin --delete-branch`.

---

## Finding A — quiz answer is always the level target (playtest #3 + #4, same root cause)

**Symptom:** the correct answer to both the goal-cell quiz and the `?`-cell quiz is always equal to
the level's target number, which is printed on the (always-visible) goal cell. The child reads the
target off the board and picks it — the quiz adds no challenge.

**Root cause (probed):** `quizOperands()` (~L1043–1062) derives operands *backward* so that
`quizAnswer(a,b,op) === level.target` (see the comment at ~L1081: `// === target by construction`).
`renderQuiz()` (~L2077) calls `genQuizQuestion(..., gameState.level.target, seed)` for BOTH
`a.kind==="goal"` and `a.kind==="special"`. The target is rendered on the goal cell (~L1646), so the
answer is trivially guessable.

**Fix:** decouple the correct answer from `target`. Replace the backward "hit the target" derivation
with **forward generation**:
- Pick operands `a, b` within the level's operator **category** (`quizCategory`) and **difficulty
  band** (`quizDifficulty` → `effLevel`, reuse the existing `mag = min(99, 9+L)` magnitude cap).
- Compute `ans = a ∘ b`. Constraints: `ans` is a **non-negative integer**; for `−` ensure `a ≥ b`;
  for `÷` ensure `b ≥ 2`, `a % b === 0`, display the true quotient; keep operands age-appropriate.
- Distractors: keep the plausible-distractor pool, rebased on the new `ans`, all `≥ 0` and distinct.
- The `fallback` concept (category couldn't express the target) is now moot — remove it from the
  return contract, or repurpose to a pure degenerate-guard. Update all callers/tests accordingly.
- Keep `genQuizQuestion` **pure + deterministic** in `(seed, cellId, attemptNumber, effLevel)`.

**Design note (intended trade-off):** the goal-cell quiz changes meaning from "compute the target"
to "solve a problem in this level's math category to pass the gate." This is the desired behaviour —
better pedagogy, removes the read-off-the-cell exploit. The goal **value-lock** is UNCHANGED (the
bunny must still arrive with `value === target` for the quiz to open).

---

## Finding B — re-entering the goal/special shows the SAME equation (playtest #2)

**Symptom:** enter goal → get equation → cancel → walk out → walk back in → **same** equation.

**Root cause (probed):** `openQuiz()` sets `gameState.quizAttempt = 0` (~L2064); `cancelQuiz` /
`closeQuiz` reset it to 0 (~L2118–2119); `renderQuiz` computes
`attemptNumber = quizBase + quizAttempt` (~L2076). `quizBase` only advances on level **load**
(`nextQuizBase` in `loadLevel`, ~L1763). So within one level visit, enter→cancel→re-enter yields an
identical `attemptNumber` → identical seed → identical question.

**Fix:** add a runtime **per-open counter** (e.g. `gameState.quizOpens`, init `0` on `loadLevel`,
increment in `openQuiz`) and fold it into the `genQuizQuestion` seed inputs in `renderQuiz` (extra
mix term, or into `attemptNumber`). Each fresh open then yields a different question; a single open
stays stable; wrong-answer retries (`quizAttempt++`) still advance. **Must not regress 12.1 #5**
(per-entry `quizBase` reseed, e2e test [29]) — keep `quizBase`; add `quizOpens` as an independent
term.

---

## Finding C — perf test flake (playtest #7 / release-build prebuild flake)

**Location:** `tests/engine.test.mjs` → `'generation time bounded'` (~L421–426). It measures
worst-case **single-call** wall-clock via `Date.now()` and asserts `worst < 900`, while seeding
`genEndlessLevel('hard', (Math.random()*…)>>>0)` — non-deterministic AND timing-sensitive (flaked at
959ms once during the 3.8.1 release build).

**Fix:** make it deterministic and robust.
1. Replace `Math.random()` seeds with a **fixed deterministic seed sequence**.
2. Add a **warmup** iteration (JIT).
3. Replace the brittle single-sample `worst < 900` with a tolerant guard — assert the full
   deterministic loop completes under a generous **total** budget, or assert median/amortized cost
   well under cap with a wide margin (e.g. ×3). Keep it a smoke perf-guard, not a precise benchmark.

---

## Chore D — remove local slash-command files (playtest #5)

Torben uses **global** `~/.claude/commands/ship.md` and `deploy.md`. Remove the local copies:
- Check tracked status. `git rm` the tracked one(s); plain-delete the untracked one(s)
  (`.claude/commands/ship.md` was untracked at last check).
- Confirm `/ship` and `/deploy` still resolve from the global commands afterward.

---

## Docs E — capture 3 ADRs (playtest #6)

Append to `docs/architecture/decision-log.md`, matching the existing ADR format, one per decision:
1. **Dual-review topology validated on iter 12** — Codex caught the F3 cache mutation that the
   internal `/review` missed.
2. **Playtest is QA, not `/ship`** — 5 playtest findings escaped the full automation stack,
   including 1200/1200 engine-playthrough coverage.
3. **`/ship` contradiction-rule fires on phantom pivots too** — iter 12.1 #1.

---

## Test impact (update the tests; do NOT work around them)

- **`tests/engine.test.mjs`** — rewrite the target-pinning tests (~L37–89: `answer pinned to
  target`; `answer === target across many…`; `retries… still answering target`; the fallback tests)
  to the new contract: deterministic, well-formed, `ans` is a non-negative integer equal to `a ∘ b`,
  distractors distinct & `≥ 0`, `correctIndex` valid, **and** `ans` is independent of `target` (add a
  test: fixed `target`, varied seeds → varied answers). Update the generator test (~L140–152, "goal
  quiz answers to `level.target`") to the new contract.
- **`tests/engine-playthrough.mjs`** — update any `fallback`-coverage instrumentation tied to the old
  target-pinning (import + coverage near L20).
- **`tests/e2e-features.mjs`** — tests [22]/[24]/[29] pick correct answers dynamically via `cqTest`
  (`correctIndex`), so they should still pass; re-run to confirm. **Add** an assertion (Finding B):
  re-entering the goal after a cancel yields a **different** equation.
- **Dicts** — quiz strings use the `{q}` placeholder, no target text; verify **no** 3-locale change
  is needed (expected: none). If the test/e2e API needs a new exposed symbol, add it to `window.*`
  in the source AND to `RESERVED` in `build.mjs` — do not rewrite tests to dodge missing exposure.

## Build + verify
- `npm run build` (prebuild runs the unit suite). Then run the full suite:
  `cd tests && node --test` · `node engine-playthrough.mjs` · `node e2e-features.mjs` ·
  `node e2e-play.mjs` · `node e2e-mobile.mjs` · `node e2e-serve.mjs`. All green before proceeding.
- **Runtime-probe Findings A & B against the built `index.html`** before declaring done.

## Ship → deploy
1. `/ship` the feature branch (Codex gate, one fix-cycle per finding-set). Squash-merge after green
   CI + Codex PASS: `gh pr merge <n> --squash --admin --delete-branch`.
2. `/deploy patch` on updated `main` → release PR bumping **3.8.1 → 3.8.2** + `deploy/3.8.2/`
   artifacts. **Verify no `mode-120000` (symlink) entries staged at `deploy/latest/`** before merge.
   NO auto-merge — Torben squash-merges the release PR after the symlink check.

---

## OUT OF SCOPE this round — do NOT touch
**Playtest #1 (campaign levels feel linear).** This is a generator/design change, not a mechanical
fix: `generateCore` builds a single `randomWalk` path; `minSolutionPaths` counts winning
*operator-sets*, not geometric routes; `wallP`/`fill` keep boards corridor-like. It needs a spec
decision + generated-board inspection and is deferred to a separate design pass.
