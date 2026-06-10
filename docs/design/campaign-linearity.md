# Design spec — campaign levels feel linear (playtest #1)

**Status:** Proposed — decision needed before this becomes an iteration/task.
**Scope:** campaign generator + solver instrumentation. No runtime UI change, no dict change.

## 1. Problem

Playtest signal (Torben, on live 3.8.1): the campaign (Rejsen) boards feel very linear — there's
one obvious corridor from start to goal and little sense of *choosing* a route.

## 2. Root cause (probed against `src/index.src.html`)

Two independent mechanisms, both confirmed in code:

1. **One generative thread.** `generateCore` (~L803) builds the board from a *single* self-avoiding
   `randomWalk` (~L746, Warnsdorff space-filling). The path is the only guaranteed floor thread;
   every other cell becomes a decoy operator or a wall (`wallP`, ~L834). There are no forks, loops,
   or second corridors — so even when the walk snakes across the board, it is still one thread with
   no branch points.
2. **`solutionCount` measures operator-sets, not geometry.** `solveLevel` dedupes wins by `nmask`
   (the bitmask of *which operator cells were activated*, ~L706). So `minSolutionPaths ≥ 2`
   (campaign L3–30, ~L951) is satisfied by *which decoy operator you step on* along the same
   corridor — it never requires a geometrically distinct route. The multi-path invariant we already
   enforce does **not** buy the thing the player perceives as "choice."

Net: the generator never produces a branching board, and the metric that would catch this measures
the wrong thing.

## 3. Success metric (define before fixing — runtime-probe rule)

Do not declare "less linear" on a plausible change; measure it. Add read-only instrumentation to
`tests/engine-playthrough.mjs` reporting, per campaign level:

- **Geometric routes** (`geoRoutes`): count of *distinct winning routes* S→G within `minMoves + s`
  (small slack), where "distinct" = distinct set of visited floor cells (or distinct edge set).
  Counted with a bounded cap (e.g. ≤ 64) to stay deterministic and fast.
- **Junctions** (`branchFactor`): number of floor cells on the solution subgraph with ≥ 3 open-floor
  neighbours. A pure corridor scores ~0.

A board is "linear" when `geoRoutes == 1` and `junctions == 0`. Target distribution (proposed,
banded — see §5): mid+ levels should show `geoRoutes ≥ 2` and `junctions ≥ 1`.

## 4. Options (graduated scope)

### Model A — route-distinctness gate (measure + reject) — *low engine churn*
Add `countRoutes(level, {cap})` (extend the existing BFS), expose a `minGeoRoutes` param, and require
it in the `generateCore` accept-gate for banded levels (alongside the existing `minSolutionPaths`).

- **Pro:** surgical; directly measures the real symptom; deterministic; reuses the solver's BFS.
- **Con / risk:** it only *rejects* single-route boards — it does not *create* routes. On tight
  boards many seeds fail the gate → more attempts → higher chance of hitting `fallbackLevel`, which
  is a **straight corridor** (~L904) and would reintroduce linearity. Distinct-route counting is
  heavier than mask-counting (combinatorial); needs a careful "distinct" definition + the 120k
  visited cap honoured.
- **Tests:** route-counter unit tests; an engine-playthrough invariant for banded levels; re-check
  the perf budget (the robust test from 12.2 C).

### Model B — open the board (tune `wallP`/`fill` + carve a connector) — *lowest effort*
Lower campaign `wallP` (currently 0.16–0.22; endless already runs 0.08–0.10), modestly raise `fill`,
and/or after laying the primary path carve **one** extra S↔G connector (open a few `?` cells to `.`)
so an alternative corridor physically exists.

- **Pro:** trivial knobs; immediately less corridor-like; cheap.
- **Con / risk:** openness ≠ meaningful choice unless the operators along each route differ; risk of
  trivial shortcuts (mitigated by the `minMoves ≥ max(minLen, N)` guard ~L842, but must re-verify);
  naive carving can create operator-avoiding wins (breaks `requiresOperator`, ~L881) or
  bonus-required routes (breaks `bonusAvoidable`, ~L894) — must re-validate every gate. Can feel
  empty if over-opened.
- **Tests:** existing invariants already cover the failure modes; tune to keep accept rates high.

### Model C — branching layout generator (fork/loop + route-specific operators) — *highest payoff*
Replace the single `randomWalk` with a small graph: primary path + 1–2 secondary branches that
diverge and rejoin (a loop/fork), placing operators so each branch is a viable, *distinct* route to
the target. This also makes the existing operator-set diversity align with geometry.

- **Pro:** fixes linearity at the source; creates genuine decision points ("up through ×3 or right
  through +7?") — the intended puzzle feel; geometric and operator-set diversity finally agree.
- **Con / risk:** most engine work; must preserve every invariant and stay within the fast-solver
  budget (`nbits ≤ 24`, `nOps + nDecoys ≤ 10`) and the perf cap; needs a **branching-aware
  fallback** (current fallback is straight); higher reroll complexity; largest test surface.
- **Tests:** new generator tests; updated engine-playthrough invariants; perf re-verify;
  determinism (branch placement rng-seeded, no wall-clock).

## 5. Banding (preserve the gentle start)

Phase complexity in by level so the onboarding invariant holds (L1 = 4×4, one `+`; CLAUDE.md):

- **L1–4:** unchanged — single path, gentle. Do **not** apply route/junction targets.
- **L5–9:** `geoRoutes ≥ 2` (palette already widens here).
- **L10–40:** `geoRoutes ≥ 2`, `junctions ≥ 1`.
- **L41–100:** `geoRoutes ≥ 2`, `junctions ≥ 2`.

(Thresholds are a starting point; tune against the §3 metric distribution.)

## 6. Invariants to preserve (regression surface)

All levels solvable within `maxMoves`; targets ∈ [2,100]; `requiresOperator`; `bonusAvoidable`;
`nbits ≤ 24`; `nOps + nDecoys ≤ 10`; deterministic generation (no wall-clock); perf within the 12.2-C
budget; fallback must not reintroduce linearity for banded levels; three-locale alignment (no string
change expected — verify). Endless/Daily: decide separately whether they adopt the same targets
(endless-hard already runs more open at `wallP 0.10`).

## 7. Recommendation

**Phase 1 (80/20): Model A instrumentation (read-only) + Model B tuning.** Land the §3 metric first
so we can *see* the linearity distribution, then open boards via B and confirm the metric improves —
then a Frida playtest. This buys most of the perceived improvement at a fraction of C's cost/risk and
respects "measure the symptom, don't stop at the first plausible fix."

**Phase 2: Model C** (branching generator) only if the metric + playtest say B+A isn't enough. C is
the real fix but carries the most regression surface; gate it behind evidence.

## 8. Decision needed

1. **Scope:** Phase 1 (A-metric + B-tuning, C later) — *recommended* — or go straight to C+A?
2. **Banding:** confirm L1–4 stay gentle and the §5 thresholds (or adjust).
3. **Endless/Daily:** in scope for the same targets, or campaign-only this round?
