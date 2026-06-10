# Iteration 15 — campaign linearity (Model A + Model B) + difficulty ceiling

Branch: `feat/iter-15-linearity` (worktree, based on `origin/main` @ v3.8.5). Combined Stage A
(metric + instrumentation) and Stage B (gate + board-opening + difficulty levers) on one branch with
the A6 inspect checkpoint between (hardening already merged, so the two-worktree coordination was moot).

## Stage A — the metric (revised after the first A6 measurement)

The originally-specified self-avoiding DFS with `minMoves + GEO_SLACK` slack **collapsed on the big
boards** (measured): L41-100 had 40/60 levels `NODE_CAP`-starved, 51/60 truncated, and genuine
backtracking optimals (e.g. L34) scored 0 because no *simple* path fits in `minMoves+2`.

**Resolution (user decision):** count **distinct shortest geometric routes**, fused into `solveLevel`'s
BFS (`opts.countRoutes`):
- A route = a distinct cell-sequence S→G of minimum length (`depth===minMoves`). Distinct
  `(opMask,value,cell)` state-paths ≡ distinct cell-paths, so the standard shortest-path count
  (saturating sum over equal-depth predecessors, `ROUTE_CAP=64`) counts geometric routes exactly,
  including backtracking optimals.
- **Junctions** from the solution DAG in the same pass: backward-sweep predecessor edges from the goal
  states; a cell is a junction when it has ≥2 distinct on-solution successor cells.
- Polynomial, never truncates, shares the solver decoding by construction. `countGeoRoutes` is a thin
  wrapper over `solveLevel({countRoutes:true})`. The default `solveLevel` path is unchanged.

Second A6 measurement (baked salt): starvation gone, L41-100 routes avg 37.8 (min 2, max 64),
**0/96 banded levels below target**. The gate is viable with the spec §5 bands as-is.

## Stage B — gate + board-opening + difficulty (no band relaxing needed)

- **B1 accept-gate** in `generateCore` (last criterion, on the final level): `bandTargets(n)` threaded
  via `params.minGeoRoutes/minJunctions`; unset for L1-4 / endless-easy/med / daily → auto-skip.
- **B2 Model B**: campaign L5+ `wallP=0.12`, `fill+=0.04` (cap 0.40) — opens boards so the gate
  rerolls less. L1-4 untouched.
- **Difficulty levers (hard bands):** band-scaled budget (`genSlack`/`slackFactor` — revives the dead
  "fewer moves" knob), an operator-mix gate (`minOpTypes:2` → no `+`-only march; `÷ OR ≥2 op types`),
  and a route-shape gate (`minReversals:2` on the optimal route). All on `solvePath`/`countGeoRoutes`,
  deterministic, maxMoves-independent, re-validated against solvability.
- **Endless Svær** raised to grid 7, campaign-floor budget (`genSlack:2`,`slackFactor:0.2`), geo gate
  (`minGeoRoutes:2`,`minJunctions:1`), `minSolutionPaths:3` — so "svær" outranks late campaign.
- **B3 branch-aware fallback**: banded levels fall back to a perimeter LOOP (2 routes, 2 op-sets, 1
  junction) instead of a straight corridor. **Measured fallback-hit rate: 0/96 campaign, 0/300
  endless-hard** — reroll (maxAttempts 1200 on opened boards) satisfies everything; the fallback is a
  pure safety net.
- **B4 invariant** in the playthrough asserts the banded targets for every banded level (campaign +
  endless-hard) → a fallback leak / over-tight band fails loudly. **Green for all 100 + endless.**

### Post-Model-B measured distribution (baked salt)

```
band      lvls  want   R avg  R min  R max  J avg  R<want
L1-4         4   1/0    2.3     1      4     1.5    0/4   (gate off)
L5-9         5   2/0    5.0     2     14     3.4    0/5
L10-40      31   2/1   10.8     2     64     4.8    0/31
L41-100     60   2/2   41.2     3     64    15.9    0/60
```
Difficulty proxy moved the right way: effSlack tightened (L66-100 6.3→3.7, Svær 3.4→2.3), spatial
reversals up (L41-65 4.0→7.0), targets higher (L41-65 22→47), ÷-share up. **No band needed relaxing.**

## Verification

- Unit: 78/78. Playthrough: campaign 100/100, endless 300/300, invariants 400/400, B4 banded targets
  all met. e2e: play + mobile + features (0 problems) + serve (0 problems). Build OK. Perf guard
  (median gen < 500ms) passes with wide margin.
- **Known cost:** worst-case single-level generation 362ms (Node, campaign n65 salt2) — a rare
  one-time-per-level load on the hardest levels (median ~5ms; endless-hard worst 69ms). The gates add
  reroll cost on the hard bands. Flagged for review; acceptable for a one-time deterministic load.

## Codex review log

### Round 1 — `needs-attention` → fixed (adversarial review, base `225b607`, branch scope)

**Finding [HIGH] — banded `fallbackLevel` violates the very band gate it exists to preserve**
(`src/index.src.html`, fallback branch). When `generateCore` exhausts its bounded accept loop it returns
`fallbackLevel(params,seed)`, which for banded params built a bare perimeter LOOP: 2 routes, **1**
junction, **one** `+k` operator type, **0** spatial reversals. That fails campaign L41-100
(`minJunctions=2`, `minOpTypes=2`, `minReversals=2`) and endless-hard (`minSolutionPaths=3`). Verified
against the live engine (extract + `fallbackLevel(campaignParams(41),123)` → `{routes:2,junctions:1}`,
`{opTypes:1,reversals:0}`; `endlessParams('hard')` fallback → `solutionCount=2`). Measured fallback-hit
rate is still **0/96 campaign, 0/300 endless-hard** (the accept loop always succeeds), so **no shipped
level is affected today** — this is a latent safety-net defect: if a future tuning ever exhausted the
loop, the net would silently ship a sub-gate level. Root cause: the accept gate and the fallback each
defined the band independently and had **drifted**.

**Fix (user-directed design — graceful-at-runtime, loud-at-build):**
1. **Single source of truth** — extracted `bandMisses(level, params, opts)`: the accept loop, the
   fallback validation, and the B4 playthrough invariant now read the SAME predicate, so they can never
   drift again. It tags each miss `HARD:` (solvable / target∈[2,100] / bonus-avoidable / requiresOperator
   — must always hold) vs `SOFT:` (routes / junctions / opTypes / reversals / valueNonMono /
   solutionPaths — the band targets). `opts.all=false` short-circuits cheap-first (hot-loop perf
   preserved; `opts.solved` reuses the post-specials solve).
2. **No runtime throw.** Campaign re-rolls a fresh salt on restart, so a runtime throw could crash a real
   player on an unlucky salt. The fallback **degrades gracefully** on a SOFT miss (ships a valid,
   more-linear level). The loud failure lives in the **B4 playthrough invariant**, asserting the full
   SOFT gate for **shipped configs only** (baked campaign salt + endless sweep; non-baked restart salts
   are exempted from SOFT) → CI catches any shipped-config band miss at build time.
3. **Enriched fallback** — the banded fallback is now a perimeter loop **plus a mid-corridor third arc**:
   three equal-length S→G arcs, one `+k` on each arc's unique segment → **3 distinct winning
   operator-sets** (so `minSolutionPaths≥3` holds — covers endless-hard, the only runtime-reachable
   banded fallback), **≥3 geometric routes, 2 junctions**, `requiresOperator` true. The optimal route
   still activates a single operator, so opTypes/reversals (campaign L41-100) remain a graceful SOFT
   degrade by design — never crash. Per the user, no guaranteed templates were built for that rare path.
4. **Tests (Codex's ask)** — direct `fallbackLevel` coverage: ALWAYS clears HARD for every band; the
   endless-hard fallback clears the FULL gate incl. `solutionCount≥3`; routes/junctions floors per band;
   and a drift guard asserting a generated banded level has empty `bandMisses` (predicate ≡ accept gate).

**Verification after fix:** unit suite green (incl. the new fallback/predicate tests); playthrough
campaign 100/100, endless 300/300, invariants 400/400 with the rewired B4 SOFT guard; e2e green
(features/mobile/serve 0 problems, play 36/36 + 50/50). Committed as `6c01155`.

### Round 2 — `approve` (re-review of the fix, base `225b607`, branch scope)

> *"Ship: I could not support a blocking defect. The Round 1 fallback drift is fixed: `bandMisses` is
> the shared gate, `opts.solved` is only reused for the already-proven solvability check after the final
> level mutation, the old hot-loop checks still short-circuit in the same material order, and the
> enriched fallback satisfies HARD plus endless-hard FULL SOFT in targeted probes. `engine-playthrough.mjs`
> passed 400/400 invariants; targeted median generation was ~1.64 ms, well below 500 ms. **No material
> findings.**"*

Codex confirmed: predicate HARD/SOFT split correct; `opts.solved` reuse sound; accept-loop
behaviour/perf unchanged; enriched 3-arc fallback solvable + requiresOperator + endless-hard
solutionPaths≥3; `bandLoud` threading + non-baked-salt SOFT exemption sound; determinism preserved
(no `Date.now()`/`Math.random()` added). (`npm test` could not spawn the Node test-runner child under
Codex's read-only sandbox — `spawn EPERM`, an environment limit, not a code defect; direct/targeted
runs were clean.) **Codex loop converged in 1 fix cycle.**
