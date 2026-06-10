# Iteration 15 — campaign linearity, Phase 1 (route metric + open boards)

Implements **Model A** (geometric route-distinctness metric + accept-gate) and **Model B** (open
boards via tuning) from `docs/design/campaign-linearity.md`. **Model C (branching generator) is NOT
in scope.** Campaign-only this round (Endless/Daily unchanged).

> **Discipline — measure before you gate.** Do **Stage A** (metric + instrumentation, read-only),
> run the playthrough, and **inspect the printed per-band distribution** before doing **Stage B**
> (enable the gate + tuning). The thresholds must be confirmed against real measured data, not
> assumed — small early boards may genuinely not host 2 routes. Ship as **two PRs** (Stage A, then
> Stage B), or one branch with an explicit stop-and-inspect checkpoint.

## Standing rules (do not violate)
- Branch from **up-to-date `origin/main`** — NOT stale local; `origin/master` is stale.
- Edit **`src/index.src.html` only** for runtime; engine changes stay between
  `@@ENGINE_START@@` (L646) / `@@ENGINE_END@@` (L1349). `index.html` is built, never hand-edited.
- **Determinism is non-negotiable:** no `Date.now()`, no `Math.random()` in generation/metrics.
- **Test-exposure:** any new engine function must be added to the export list at `@@ENGINE_END@@`
  **and** to `extractEngine`'s return list in `tests/helpers.mjs` (~L19), or tests can't see it.
- `/ship` per PR (Codex gate). **New policy:** Claude Code sends to Codex itself and auto-iterates
  **up to 5 review+fix cycles** before pausing for the human (set by the hardening PR; pause earlier
  only if a finding raises a spec/design question). `/deploy patch` for the release.
- Solo merge override: `gh pr merge <n> --squash --admin --delete-branch`.

## Status: hardening already merged — branch straight from current `main`
The `chore/hardening` pass is **merged** (PR #27 + release #28; `origin/main` is at **v3.8.5**), so the
earlier worktree / parallel / rebase coordination no longer applies. **Branch from up-to-date
`origin/main`** and run Stage A → Stage B in sequence on one branch, with the A6 inspect checkpoint
between. Two things hardening already did that this PR must respect:
- **Engine line numbers shifted** (a +4-line insert in `solveLevel`, plus ~+53 lines before
  `@@ENGINE_END@@`). The anchors in this prompt are against `origin/main` @ **v3.8.5**; if one looks
  off, navigate by the **named function**, not the number — and note Stage A itself will shift Stage B's
  numbers again, so re-grep before Stage B.
- **`countGeoRoutes` is fused into the `solveLevel` BFS** (shortest-path counting, see A1), so it shares
  the solver's decoding by construction. **Read the current solver first** so the fused count respects
  any decoding the hardening pass changed.

---

# Stage A — metric + instrumentation (read-only; no behaviour change)

> **Metric revised after the first A6 measurement (decision recorded).** The original self-avoiding
> DFS with `minMoves + GEO_SLACK` slack was measured and **collapsed on L41–100**: 40/60 levels
> `NODE_CAP`-starved and 51/60 truncated on grid-8–10 boards, plus genuine-backtracking optimals
> (e.g. L34) scored 0 because no *simple* path fits in `minMoves+2`. Slack-bounded **walk** counting
> also over-counts trivial there-and-back wiggles, making the gate trivially satisfiable. Decision:
> **count shortest-length geometric routes only (slack = 0), fused into the solver's BFS** — see A1.

### A1. `countGeoRoutes(level, opts)` — distinct **shortest** geometric routes (fused into the BFS)
- **Count shortest solutions, not bounded walks.** A "distinct route" = a distinct ordered sequence of
  visited cells S→G of **minimum length** (`depth === minMoves`) that reaches G with `value===target`.
  No `GEO_SLACK` — shortest paths carry no spare move for trivial wiggles, and they are simple in the
  `(cell,value,opMask)` state space by construction. (Drop the `const GEO_SLACK` plan; if a symbol is
  wanted keep it at 0 and unused.)
- **Implementation: fuse the count into the existing `solveLevel` BFS — do NOT add a separate DFS.**
  `solveLevel` is already a layered BFS keyed on `(opMask, value, cell)`; the number of shortest routes
  is the standard **shortest-path count = saturating sum over predecessors at the minimal layer**. Add
  one field to each BFS state: `pc` (path-count), seeded `pc=1` at S. When a neighbour state is first
  reached (new minimal depth) set its `pc`; when reached again **at the same minimal depth** from
  another predecessor, `pc = min(pc + pred.pc, ROUTE_CAP)`. Read `routes` off the goal state(s) with
  `value===target`. This is ~one extra field on the hot path — same complexity as one `solveLevel`,
  **no `NODE_CAP`, no truncation, no starvation.** Because `value`/`opMask` are deterministic functions
  of the cell sequence, distinct state-paths ≡ distinct cell-paths — no double-counting.
- **Reuse the solver decoding verbatim** (`opRe`/`opBit`/`opInfo`, teleport `tele`, `VMAX/VMIN`, goal
  value-lock, one-shot operator mask, division block). Cleanest is to extend `solveLevel` with an opt
  (e.g. `opts.countRoutes`) so it returns the count alongside `minMoves`, or factor the shared BFS into
  a helper both call — either way, **one BFS**, not a mirror that can drift.
- **Bounded + deterministic:** `ROUTE_CAP = 64` (saturate; report `>=64`). BFS over a fixed state order
  is order-independent for the count (sum over predecessors), so it's deterministic by construction —
  no `dirs`-order dependence, no per-run truncation flag.
- **Return `{ routes, junctions, minMoves }`** (drop `truncated` — it can no longer occur). Accept a
  precomputed `opts.minMoves` if the caller already solved.

### A2. Junctions (same BFS)
- Derive the **solution DAG** from the same pass: a state is *on-solution* if it is forward-reachable
  from S at its minimal depth **and** backward-reachable to a winning goal state within the remaining
  budget (one backward sweep from the goal states over predecessor edges). Project to cells: a cell is
  on-solution if any on-solution state sits on it.
- A **junction** = an on-solution cell where the solution DAG **branches** — i.e. it has ≥2 distinct
  on-solution successor cells (equivalently ≥3 open-floor neighbours that are themselves on-solution).
  A pure corridor cell has exactly one forward continuation → scores 0, matching the spec. Return the
  junction count in the same object.

### A3. Banding helper (single source of truth)
- Add `bandTargets(n)` in the engine (export it): returns `{routes, junctions}` per the spec §5
  banding — **L1–4 → {1,0}** (gate off), **L5–9 → {2,0}**, **L10–40 → {2,1}**, **L41–100 → {2,2}**.
  Both the gate (Stage B) and the playthrough invariant import this so they can never disagree.

### A4. Instrumentation in `engine-playthrough.mjs` (read-only)
- Import `countGeoRoutes` + `bandTargets` (add to `extractEngine` return list, L19; import in
  `engine-playthrough.mjs` L20 and `engine.test.mjs` L7–12).
- In the campaign loop (~L114–120), after `run(...)`, compute `countGeoRoutes(L)` per campaign level
  and accumulate. Print a summary near the existing specials/quiz lines (~L169), **per band**:
  `geoRoutes avg/min/max`, `junctions avg`, and `levels with geoRoutes==1 && junctions==0: K/100`.
  Keep the difficulty proxy (effective slack, ops-used, op-type count, ×/÷ share, target, reversals,
  value-non-monotonicity). **Campaign only** — do NOT run it over the 300 endless levels (perf + scope).

### A5. Unit tests (Stage A)
- Route-counter micro-boards (mirror the `solveLevel` micro-tests ~L339–376): a pure corridor →
  `routes===1, junctions===0`; a fork-and-rejoin of equal length → `routes===2, junctions>=1`; an open
  grid → `routes===64` (saturates, returns promptly, **no `truncated`**); determinism (two calls
  identical). **Backtracking-optimal test:** a level whose only shortest solution revisits a cell (a
  forced loop through an operator) → `routes>=1` (the old simple-path metric scored this 0 — guard the
  regression). **No-wiggle test:** a level with one spare-move neighbour must NOT report extra routes
  from a there-and-back detour (proves slack=0 / shortest-only).

### A6. STOP — inspect the distribution (second checkpoint, post-revision)
- Run `npm run build` + `cd tests && node --test` + `node engine-playthrough.mjs`. **Read the new
  per-band linearity summary** under the revised shortest-route metric and show it before any Stage B
  work. Expect the L41–100 starvation/truncation to be gone and the L34-style backtracking levels to
  report `routes>=1`. **Re-fit the band thresholds to these numbers** — some L5–40 "2 routes" may have
  come only from `+1/+2` alternatives and now read lower; if a band chronically can't hit its target,
  adjust the band boundary in Stage B, not the metric.
- **Carry the back-third difficulty with the levers, not the route count.** The first measurement
  showed L41–100's real problem is loose `effSlack` (~5–6) and ÷-usage falling to 9% — not route
  scarcity. Plan Stage B to raise top-band difficulty via the operator-mix gate, the route-shape gate,
  and band-scaled `GENERATOR_SLACK`, rather than pushing `routes>=N` higher.

---

# Stage B — enable the gate + open the boards (uses Stage A's measured data)

### B1. Accept-gate in `generateCore`
- Add the geo check as the **LAST** accept criterion in `generateCore` — after `requiresOperator`
  (call at L963) and `bonusAvoidable` (call at L962) pass and after the final specials placement +
  `maxMoves` recompute (~L951), just before `return level;` (~L964). It must run on the **final** level (teleport
  + final `maxMoves` define the routes/depth), and only on candidates that cleared every cheaper gate
  (perf):
  ```
  const want = bandTargets(/* campaign n — thread it into generateCore or pass via params */);
  if(want.routes > 1 || want.junctions > 0){
    const g = countGeoRoutes(level, { minMoves: r2.minMoves });   // shortest-route count, no slack
    if(g.routes < want.routes) continue;
    if(want.junctions > 0 && g.junctions < want.junctions) continue;
  }
  ```
- Thread the banding in via `params` (cleanest): set `p.minGeoRoutes`/`p.minJunctions` in
  `campaignParams` from `bandTargets(n)` (after the `minSolutionPaths` line, L1044). Leave them unset
  for L1–4 and for endless/daily params → gate auto-skips. (L1/L2 are fixed clones before
  `generateCore`; L3–4 stay gentle per spec.)

### B2. Model B — open the boards (so the gate rerolls less)
- **`wallP`:** campaign currently falls through to `N<=4?0.16:0.22` (L922). Set `p.wallP = 0.12` for
  **L5+** in `campaignParams` (between endless's 0.10 and the old 0.22). Leave L1–4 untouched.
- **`fill`:** after `difficultyParams` in `campaignParams`, for L5+ do `p.fill = Math.min(p.fill +
  0.04, 0.40)` (longer primary path → more branch-off cells). The `N*N-2` clamp (L896) still bounds it.
- **No connector-carve in Phase 1** (it risks `requiresOperator`/`bonusAvoidable` and is Model C's
  job). The two knobs feed through the existing wall-fill (L923) + `reachableCleanup` (L924) +
  invariant re-checks unchanged, so they're safe.

### B3. Fallback (don't let rejects re-introduce linearity)
- `fallbackLevel` (~L997) is a straight corridor (`geoRoutes==1`). For banded levels, first **raise
  `maxAttempts`**: it's `need>1 ? 700 : 200` (L898) — add `if(params.minGeoRoutes>1 ||
  params.minJunctions>0) maxAttempts = 1200;`.
- If Stage-A/early Stage-B measurement shows a **non-trivial fallback-hit rate** for banded levels,
  add a deterministic **branch-aware fallback** (a perimeter corridor + a parallel inner arm forming
  one loop, seeded `makeRng((seed^…)>>>0)`, operators on both arms) used when `minJunctions>0`. Do
  **not** silently exempt the fallback from the invariant.

### B4. Playthrough invariant (Stage B)
- In the campaign loop (where `n` is in scope, ~L116–119), assert the banded targets via
  `bandTargets(n)` + `countGeoRoutes`: fail (non-zero exit, reuse `failures.push`/`report`) if a
  banded level is under target. This turns a fallback leak or over-tight band into a test failure
  instead of a silent linear level.

### B5. Tests (Stage B)
- `campaignParams` banding: `minGeoRoutes`/`minJunctions` unset for n≤4; `2/0` n5–9; `2/1` n10–40;
  `2/2` n41–100.
- Generated-level gate (fast mirror of the playthrough): for n=6, 20, 60 across a couple of salts,
  `countGeoRoutes(genCampaignLevel(n,salt))` meets the band.
- "Has teeth" negative test (match the L258/L284 pattern): a hand-built single-route level →
  `countGeoRoutes(...).routes===1` so the gate would `continue`.

### B6. Performance
- The geo count is **fused into the BFS** and runs **only on accept-candidates** (last gate) — once per
  *successful* generation, not per attempt. One BFS yields `minMoves` + routes + junctions together (no
  separate traversal, no `NODE_CAP`); the saturating `ROUTE_CAP=64` bounds the count arithmetic. Cost is
  ~one `solveLevel`. Must stay within the iter-12.2-C median perf guard (`engine.test.mjs` ~L490). If the
  median creeps from the higher `maxAttempts`,
  lower it and lean on the branch-aware fallback (B3) instead of brute rerolling. No geo counting in
  endless/daily.

---

# Adjacent finding — hard levels feel too easy (difficulty ceiling)

Playtest: the hard end of the journey (and Endless **Svær**) is too easy. This is a difficulty-curve
concern, distinct from linearity but **synergistic** (more routes = more decisions = harder) — fold
it into the same measure-then-tune flow.

### Root cause (probed against current code)
- **The campaign difficulty params plateau ~2/3 of the way in.** `difficultyParams(d)` (L1012):
  `grid` caps at 12 (d≥33), `nOps` caps at 7 (d≥18), palette is all-four from d≥8, `fill` caps at
  0.32 (d≥20), `slack` floors at 2 (d≥17). `campaignD(n)` (L1033) maps n 1..100 → d 1..50, so by
  roughly **L66 every lever is already maxed** → L66–100 are parametrically near-identical. The back
  third stops getting harder.
- **"Fewer moves" is a dead knob.** The budget recompute uses
  `maxMoves = minMoves + max(params.slack, GENERATOR_SLACK, round(0.3·minMoves))` — `GENERATOR_SLACK = 3`
  (and the 0.3·minMoves term) **floors the slack**, so lowering the `slack` param below 3 does nothing.
- **Endless Svær is parametrically easier than mid/late campaign.** `endlessParams("hard")` (L1078) =
  `grid 6, nOps 6, slack 3, minSolutionPaths 3` — a *smaller* board (6 vs campaign's 12) and *more*
  spare moves (slack 3 vs campaign floor 2). No wonder "svær" feels soft.
- **Hard constraint:** the fast solver caps `nbits ≤ 24` (L745) and `nOps + nDecoys ≤ 10` (L1021), so
  you **cannot** crank operator/decoy counts much higher. Added difficulty must come from levers that
  don't blow the bitmask.

### Measure first (extend Stage A instrumentation)
Add a per-band **difficulty proxy** to the playthrough summary alongside the linearity metrics:
`minMoves`, the **effective move slack** (`maxMoves − minMoves`), the count of operators the optimal
solution actually **uses**, target magnitude, and the ×/÷ share. Also report the two axes the
playtest called out:
- **Required operator type/mix** — which operators the *winning* operator-set actually uses (read the
  winning `nmask`), e.g. "uses ÷", "uses ≥2 distinct op types". A level that's solvable with only `+`
  is easy regardless of board size.
- **Route shape (back-and-forth)** — how non-linear the *optimal* route is, two sub-metrics on
  `solvePath`: **spatial reversals** (moves that increase Manhattan distance to the goal — i.e. you
  must step *away* before converging) and **value non-monotonicity** (the running value must move
  away from the target before reaching it — e.g. the screenshot level: 8→14→…→1→5). A straight march
  scores ~0 on both; a winding required route scores high.

This makes the L66–100 plateau, the Endless-Svær softness, *and* "easy because the route is a
straight line with only +" visible as numbers before tuning.

### Tune (Stage B) — levers within the bitmask budget
- **Lower `GENERATOR_SLACK` (or make it band-scaled) for hard bands** so tight-budget levels are
  actually possible — this is the highest-leverage fix; today nothing below +3 can exist. Keep every
  level solvable + multi-route (re-validate via the existing gates).
- **Keep the curve rising past the plateau:** extend the ramps so late campaign keeps changing —
  e.g. push **targets higher / require more *used* operators** (longer `minMoves`), bias the palette
  toward **×/÷** (harder mental math), and lean on the **route count** (the iter-15 banding already
  asks for ≥2 routes + junctions at L41–100 — push these higher for the top band).
- **Gate on required operator type/mix (the playtest's first axis).** Today `requiresOperator` (def L974, call L963)
  only checks that *some* operator is used. For hard bands, add a stronger gate: the winning
  operator-set must include the harder types (e.g. require ÷ from band X, and/or ≥2 distinct op types
  used in the solution). This forces real arithmetic, not a `+`-only walk — and it's free w.r.t. the
  `nOps+nDecoys ≤ 10` cap because it constrains *which* placed operators the solution must use, not
  how many exist.
- **Gate on route non-linearity (the playtest's second axis).** For hard bands require a minimum
  **spatial-reversal** and/or **value-non-monotonicity** score on the optimal route (from the Stage-A
  metric) so the solution genuinely makes you go back and forth, not march straight to the goal. This
  is the difficulty that survives even when grid/nOps are maxed, and it dovetails with the linearity
  gate (route *shape*, not just route *count*). Keep it deterministic and re-validate solvability.
- **Endless Svær:** raise `grid` (e.g. 7–8), drop its slack toward the campaign floor, and raise
  `minSolutionPaths`/`minGeoRoutes` so "svær" actually outranks late campaign.
- **Keep it age-appropriate.** Frida is the player — the goal is a *rising* curve, not brutal. The
  iter-14 help mechanisms (worked-example tutor + the rescue path-hint) are the safety net that makes
  raising the ceiling acceptable; tune difficulty up only as far as the metric shows a real plateau,
  and confirm with a playtest.

### Scope note
This is a difficulty-curve change adjacent to linearity. It's fine to fold the **measurement** into
Stage A and the **tuning** into Stage B, but if Stage B grows too large for one Codex review, split
the difficulty tuning into its own follow-up PR after the linearity gate lands.

## Build + verify (both stages)
- `npm run build` (prebuild runs unit suite). Full suite: `cd tests && node --test` ·
  `node engine-playthrough.mjs` · `node e2e-features.mjs` · `node e2e-play.mjs` ·
  `node e2e-mobile.mjs` · `node e2e-serve.mjs`. All green.
- **Runtime-probe:** the playthrough's per-band linearity summary improves after B2 vs. the Stage-A
  baseline, and the banded invariant (B4) passes.

## Ship → deploy
1. `/ship` **Stage A** (metric + instrumentation + unit tests; no behaviour change). Merge on green +
   Codex PASS.
2. Inspect the distribution, tune Stage-B thresholds, then `/ship` **Stage B** from updated `main`.
3. `/deploy patch` → release PR (patch bump + `deploy/<new>/` + `deploy/latest/` re-point). Verify no
   `mode-120000` symlink entries staged at `deploy/latest/`. NO auto-merge — squash-merge after the
   symlink check.

## Decisions recorded (update `docs/design/campaign-linearity.md` §8)
- Phase 1 = Model A (metric+gate) + Model B (knob tuning only, no carve). **Campaign-only**
  (Endless/Daily unchanged). Banding per spec §5, **boundaries tunable against the Stage-A
  measurement** (esp. L5–9 on 4×4 boards). Model C deferred.

## Out of scope
- Model C (branching generator) · the connector-carve · Endless/Daily linearity targets.
