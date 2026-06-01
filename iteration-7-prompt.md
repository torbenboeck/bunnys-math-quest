# Bunny's Math Quest — Iteration 7 (Full engine playthrough coverage)

## Mission

Add an automated full-campaign + full-random playthrough test that validates
the engine on **all 100 campaign levels + 100 random endless levels per
difficulty (Let/Mellem/Svær)**, running purely against the engine (no
browser, no Playwright). Existing `e2e-play.mjs` only covers 36 campaign +
50 endless in a real Chrome — sufficient for visual regression, but not for
exhaustive math/generator coverage.

This iteration adds the missing exhaustive coverage. Test runs in CI as part
of `prebuild` (so every build verifies engine completeness).

Single autonomous session via the PR workflow. No version bump required —
this is test-only (no runtime change). Skip the deploy step.

## Required reading

1. `CLAUDE.md` (build pipeline + engine anchors)
2. `iteration-3.3-prompt.md` (PR workflow)
3. `src/index.src.html` — engine code between `@@ENGINE_START@@` and `@@ENGINE_END@@`. Specifically:
   - `solveLevel(level, options)` — returns solution paths or null
   - `getLevel(modeId, levelId)` — returns a level object for a given campaign id
   - `loadLevelRef(ref)` — alternative loader for endless seeds
   - `makeRandomRef(difficulty, salt)` — generates endless level refs
   - Campaign salt + 100-level generation logic
4. `tests/engine.test.mjs` — existing unit tests (engine extracted from src via anchors)
5. `tests/helpers.mjs` — engine extraction helper
6. `.github/workflows/ci.yml` — to confirm new test gets picked up by `cd tests && node --test`

## Hard constraints

- Edit `src/index.src.html` only if engine identifiers need to be exposed differently. Most likely no changes there are needed — work entirely in `tests/`.
- New test file must be `tests/engine-playthrough.mjs` (or similar), runnable via `node --test` (so it executes as part of `prebuild`).
- Test runtime ≤ 60 seconds on CI. If full coverage takes longer, split into a "smoke" subset (default) plus an opt-in "exhaustive" run via env var.
- No new runtime dependencies. No new test-only dependencies either (use only Node built-in `node:test`, `node:assert`, and what's already imported in helpers.mjs).
- PR workflow: feature branch → self-review → push → PR → CI green → user approval → squash merge.
- Three-locale alignment still applies if you touch any UI string (you probably won't in this iteration).

## Fix (D1 — one item)

### D1 — Add tests/engine-playthrough.mjs with full 100+300 coverage

**Where:** new file `tests/engine-playthrough.mjs`, plus a small entry in `tests/README.md` describing it.

**What to build:**

1. **Campaign coverage:** For each of the 100 campaign levels (use the deterministic campaign salt baked into the source):
   - Load level via `getLevel('campaign', N)` where N ∈ 1..100
   - Call `solveLevel(level)` — assert it returns at least one solution path
   - Simulate the moves from the FIRST solution path: track current value, apply each operator, verify final position equals goal position AND final value equals level.target
   - On any failure: print `Campaign N: <reason>` with the level layout, the attempted path, and the divergence point

2. **Endless coverage:** For each of three difficulties (`let`, `mellem`, `svaer`):
   - Generate 100 distinct levels via `makeRandomRef(difficulty, seedN)` for seedN ∈ 1..100 (or however the seeding API works — read `loadLevelRef` to figure out)
   - For each: same solve + simulate + assert routine as campaign
   - 300 endless levels total

3. **Engine invariant audit (as part of the same run):**
   - Every operator cell is reachable from start within `maxMoves` moves (BFS from start, check all OP cells are visited)
   - All `target` values lie within [2, 100]
   - Solution path uses `≤ maxMoves` moves
   - For multi-path levels: `solveLevel` returns at least the expected `minSolutionPaths` count

4. **Output format:** On success, print a summary line like:

   ```
   playthrough: campaign 100/100 ✅ | endless let 100/100 ✅ | endless mellem 100/100 ✅ | endless svaer 100/100 ✅ | invariants 400/400 ✅
   ```

   On any failure, exit nonzero and print enough detail to reproduce locally (level layout as ASCII, attempted path, divergence).

5. **Runtime budget:** Aim for under 30 seconds. If solveLevel is slow on hard 6×6 boards, the test may exceed 60s — in that case:
   - Default run = 50 campaign + 50 endless per difficulty + invariants
   - `BMQ_EXHAUSTIVE=1` env var triggers the full 100+300 run (used in nightly CI or manual local validation)
   - Document both modes in `tests/README.md`

**Test (meta — how to verify D1 works):**

- `cd tests && node engine-playthrough.mjs` (direct invocation) exits 0 and prints the summary line
- `cd tests && node --test engine-playthrough.mjs` (test-runner invocation) also passes if the file is structured with `test()` blocks instead of standalone script
- `cd tests && BMQ_EXHAUSTIVE=1 node engine-playthrough.mjs` runs the full coverage and still exits 0
- Deliberately break the engine (e.g., temporarily change `target` range to [50, 200] in src) and verify the playthrough test FAILS with a clear message pointing at the regressed level

**Optional but valuable:** add a `--seed=N` CLI flag so the user can re-run a specific failing seed in isolation when debugging.

## Why this matters

The existing test coverage has three gaps:

1. `node --test` engine.test.mjs covers correctness invariants on a handful of seeded levels — but not exhaustively across all 100 campaign + a sweep of endless seeds.
2. `e2e-play.mjs` plays campaign 1–36 + 50 endless in a real browser — visual regression coverage, but only ~37% campaign coverage and limited endless coverage.
3. There's no test that catches "level 87 is unsolvable due to a generator edge case" until a player encounters it. Engine-playthrough closes that gap.

After this iteration, any PR that touches the engine, generator, or solver gets validated against the full 100+300 playthrough before merge.

## Per-task deploy

NONE. This iteration touches `tests/` only. No `src/index.src.html` runtime
change, no version bump, no `deploy/<v>/` folder. The PR's CI run is itself
the proof — when CI green for this branch, the new exhaustive coverage is
running on every future PR.

If you discover during implementation that a runtime change IS needed (e.g.,
an engine identifier must be exposed differently for the test to reach it),
that's still test-driven scope, but it would force a version bump. In that
case: bump to `3.5.1` and deploy. Document the rationale in the PR description.

## Implementation order

1. `git checkout main && git pull --ff-only origin main` (after iter 5 PR has merged)
2. `git checkout -b feature/iter-7-engine-playthrough`
3. Read the engine extraction logic in `tests/helpers.mjs` to understand how to call solveLevel/getLevel/makeRandomRef from a Node test
4. Draft `tests/engine-playthrough.mjs`: start with 5 campaign + 5 endless to confirm the pattern works
5. Scale up to full 100 + 300 once the pattern is correct
6. Tune for runtime budget; introduce BMQ_EXHAUSTIVE if needed
7. Add `tests/README.md` entry describing the new test + how to invoke
8. Run all existing tests + new playthrough — all must pass
9. Self-review via `/review`
10. Commit, push, open PR
11. Wait for CI + user approval, squash merge

## Acceptance

1. `tests/engine-playthrough.mjs` exists and is runnable
2. Default run covers at least 100 campaign + 100 endless per difficulty + 400 invariant checks within 60 seconds wall-clock on CI
3. `BMQ_EXHAUSTIVE=1` mode does the full 100 + 300 sweep
4. Test is wired into `prebuild` (runs automatically before every `npm run build`)
5. Test catches a deliberately broken engine (smoke test: revert one generator constraint, run, confirm failure with clear message)
6. `tests/README.md` documents the new file and both run modes
7. No runtime source change (`src/index.src.html` untouched)
8. CI green on the PR
9. Self-review has no blocking issues

## Done signal

Append to `verification.md`:

````markdown
## Iteration 7 — engine playthrough coverage (date)

| # | Item | Status |
|---|------|--------|
| D1 | tests/engine-playthrough.mjs covers 100 campaign + 300 endless + 400 invariants | OK |

No version bump (test-only). CI gate added.
PR: feature/iter-7-engine-playthrough → main (squash-merged, CI green, user-approved)
````

Then write `DONE` as the last non-empty line.

START NOW.
