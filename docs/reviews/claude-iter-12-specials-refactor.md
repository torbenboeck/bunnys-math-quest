# Codex adversarial review — PR #15 (iter-12 specials refactor)

- **Branch:** `claude/iter-12-specials-refactor` → `main`
- **PR:** #15
- **Diff target:** branch diff against `main` (merge-base `67707f09`)
- **Review tool:** `codex:adversarial-review` (read-only, structured-output schema)
- **Codex thread:** `019e8d2d-b764-7e21-9d37-68d6af9eab30`
- **CI:** "Build, unit tests, e2e" SUCCESS on HEAD `263651e`
- **Branch protection:** requires 1 approving review + code-owner review + conversation resolution; `enforce_admins=false` (admin can bypass the missing GitHub review).

## VERDICT: FAIL

Codex returned `verdict: needs-attention` (mapped to FAIL). Summary:

> No-ship: the branch knowingly violates the formal move-budget spec and does not test the
> strongest specials-free solvability invariant the review target asks for.

Both blocking findings are spec/design questions, not crashes — and both fall in the area the
user reserved for their own decision. Escalated rather than auto-fixed.

---

## Finding F1 — Move-budget formula deviates from spec §B (HIGH, confidence 0.97)

**Where:** `src/index.src.html:841-849`

**Codex decision on the deviation (as requested):** *"a blocker unless the spec is explicitly
changed."*

- Spec §B (`docs/future-features.md:282-308`): `base_maxMoves = solverPath.length + GENERATOR_SLACK`,
  and the generator must **not** inflate `base_maxMoves` to pre-cover specials — keeping the
  specials-free solve the binding solvability guarantee.
- Implementation (`:849`): `level.maxMoves = r2.minMoves + Math.max(params.slack, GENERATOR_SLACK, Math.round(r2.minMoves*0.3))`.
- Codex: preserves basic winnability, but breaks the spec **intent** that the specials-free solve
  is the binding budget, and weakens the detour/star trade-off by pre-funding longer routes before
  any +2 detour bonus is earned.

**Codex recommendation:** either (a) set `maxMoves` from the specials-free optimal solve +
`GENERATOR_SLACK` and handle multi-path validation separately, **or** (b) update §B + tests to
ratify the looser budget. Do not merge while code and formal spec disagree.

**In-code justification (already present, `:841-848`):** the tight `minMoves + 3` budget conflicts
with the pre-existing multi-path invariant (campaign `minSolutionPaths>=2`, endless-hard `>=3`
distinct winning sets within `maxMoves`) — alternative routes are longer than optimal+3 and would
fall outside that budget, failing the solution-count tests.

---

## Finding F2 — Teleport not covered by the "ignore all specials" invariant (HIGH, confidence 0.84)

**Where:** `src/index.src.html:838-849` (generation) + the specials unit test.

`maxMoves` is derived from `r2.minMoves`, which is solved **with teleport modeled**. The unit test
removes off-path mystery specials but keeps teleport in the solve, so it cannot catch a level that
is unsolvable once the teleport is also removed.

**Codex recommendation:** after `placeSpecials`, solve a `specials:[]` clone and assert
`minMoves <= maxMoves` before returning the level; add unit/playthrough coverage that removes every
special, including teleport.

### Runtime verification (probe against the live engine)

Generated 1200 levels (campaign salts `[1,2,7,12345,99999,0xC0FFEE]` × 100, plus endless
easy/medium/hard × 200) and solved a `specials:[]` clone (teleport dropped) of each:

| metric | value |
|---|---|
| levels generated | 1200 |
| levels with teleport | 312 |
| levels unsolvable once teleport removed | **30** (all teleport levels) |

For the 30 failures, `specials:[]` is **completely unsolvable** (not merely over budget). A wall
flood-fill shows the boards are **physically connected** without the teleport
(`wallConnected(noTele): true`), so teleport is **not** "path-required by layout" (the spec's
stated defense) — it is required by the **value/operator puzzle**: no walking route reaches the
target value within budget.

Examples: `campaign n=55 salt=1` (tele 9,6↔7,9; with-tele min 11, maxMoves 14, no-tele unsolvable),
`n=72 salt=1`, `n=33 salt=2`, `n=36 salt=2` — all wall-connected, all teleport-required.

**Player impact:** none directly. The teleport quiz is forgiving (re-rolls until correct), so the
player always passes it and completes the level. This is a spec-conformance gap
(the "specials are never needed to finish" pillar is violated for ~2.5% of levels) and a test gap,
not a softlock or crash.

---

## Root cause (shared by F1 and F2)

The spec treats teleport as an *ignorable* special for both the budget formula and the winnability
guarantee ("winnable ignoring every special", `docs/future-features.md:289-290`), while also calling
it "path-required by layout" (`:239`) — an internal contradiction. The implementation resolves it by
treating teleport as a **structural/route element folded into the solve** (`r2` models the jump).
Both findings are different faces of that unresolved spec ambiguity. Resolution requires a design
decision, not a mechanical fix.

## Next steps (from Codex)

1. Reconcile the move-budget formula with `docs/future-features.md` §B before merge.
2. Add generated-level tests for `specials:[]` solvability within `maxMoves`, including teleport levels.

## Disposition (round 1)

Not merged. Both blocking findings are spec/design questions in the area the user explicitly
reserved ("I want your decision before merge on the budget-formula deviation… don't just merge over
it"). Per the `/ship` rule "spec/design questions raised by Codex (not bugs) → pause and ask",
escalated to the user for the design decision before spending the single auto-fix+re-review cycle.

---

## Round 2 — re-review after the F1 fix (commit `6993ce8`)

User decision on F1: amend spec §B to ratify the looser, `minMoves`-scaled budget (docs + code
comment), keep the §H detour-budget test. Implemented and pushed; then re-ran the same Codex review.

**VERDICT: FAIL** (`needs-attention`). Codex summary:

> No-ship. The budget-formula finding F1 is resolved: docs/future-features.md §B now matches
> src/index.src.html:849, including the scaled slack rationale for preserving minSolutionPaths.
> A separate scoring invariant still blocks merge: activating off-path specials can change
> persisted star results even though the iter-12 spec says no special affects star tier.

- **F1 — RESOLVED.** Code and formal spec now agree on the budget formula.
- **F2 — still open**, deferred to a separate user decision per instruction (not re-reviewed).

### Finding F3 — Off-path specials inflate the star tier via the score denominator (HIGH, conf 0.92) — NEW

**Where:** `src/index.src.html:1873-1916` (`activateSpecial` → `onWin` → `scoreLevel`).

`activateSpecial` does `gameState.level.maxMoves += DETOUR_BONUS_MOVES` for off-path specials
(`:1876`). `onWin` then passes that mutated `maxMoves` into `scoreLevel` (`:1912`), and `scoreLevel`
computes stars as `moves / maxMoves` (`:965-968`). So a bonus/hint/flavor activation raises the
scoring denominator, which can improve or preserve a star tier and persist an inflated medal via
`recordBest`. This violates the spec rule that the star tier is moves-only and unaffected by any
special.

Verified statically (the data flow is unambiguous). Worked example M=10, base solve 5, STAR_2≈0.6:
detour to a D=1 special → 7 moves; spec moves-only/fixed-budget = 7/10 = 0.70 → 1 star, but the
implementation scores 7/12 = 0.583 → 2 stars.

**Codex recommendation:** keep separate values for the runtime failure budget and the star-scoring
budget — store the generated/base `maxMoves` at load, use the mutable budget only for the lose
condition, pass the immutable base into `scoreLevel`/`recordBest`. Add a test showing identical move
counts earn identical stars with and without an off-path activation.

### Disposition (round 2)

Single auto-fix+re-review cycle is now spent. F1 is resolved; F3 (a real scoring bug, not a design
question) and F2 (deferred design question) both remain. Per the `/ship` hard rule (at most one
fix+re-review cycle, then escalate) and the user's instruction to decide F2 separately, escalated to
the user with options for F3 and F2. Not merged.

User decisions: **F3** → fix by snapshotting `gameState.baseMaxMoves` at load and scoring against it.
**F2** → **Path A** (treat teleport as a legitimate ROUTE special; restructure the spec into ROUTE
vs BONUS categories; teleport may be required, BONUS never). User reset the one-cycle limit for these
user-directed fixes: "implement both, rebuild, re-review, merge on PASS."

---

## Round 3 — re-review after F3 + F2/Path A (commits `9a681c7`, `a9c577c`)

**VERDICT: FAIL** (`needs-attention`). F1, F3, and the F2/Path A spec+taxonomy were all accepted.
Sole blocker:

### Finding F4 — BONUS-only invariant test too weak (MEDIUM, conf 0.9)

The test removed BONUS metadata but left those coordinates as floor and only asserted solvability —
so a level whose only within-budget route *crosses* a BONUS cell would pass, even though the runtime
forces that cell's quiz. It proved BONUS cells *value-neutral*, not *avoidable*. Codex: wall off
every BONUS coordinate (or assert the path avoids them), in both unit and playthrough.

### Finding F5 — generator can place a BONUS cell on the only within-budget route (discovered while fixing F4)

Strengthening the test to BONUS-as-walls immediately failed the **exhaustive** sweep at campaign
47/salt 3: a `hint` cell flagged `offPath` sits on the only ≤18-move route (avoiding route = 20).
Runtime probe confirmed ~0.2% of campaign levels (4/1940 over 20 salts; 0 in endless). No softlock
(forgiving quiz), but it violates Path A's "BONUS never required". Escalated as a new question.

User decision: **fix the generator (strong invariant), no override.** Canonical invariant: *a goal
route within `base_maxMoves` exists that never steps on any BONUS cell.*

### Disposition (round 3)

Escalated F4/F5 to the user (F5 a newly-surfaced design question, per instruction). Not merged.

---

## Round 4 — re-review after F4/F5 (commit `5a147fc`)

Implemented: `bonusAvoidable(level)` + a `generateCore` guard that re-rolls candidates lacking a
BONUS-avoiding route within `maxMoves`; strengthened unit + playthrough tests to BONUS-as-walls plus
a crafted negative case; canonical invariant documented in §B. Verified locally: unit 40/40, default
playthrough 400/400, **exhaustive 1200/1200**, 0/2910 BONUS-required across 30 salts, all four e2e
suites 0 problems.

**VERDICT: APPROVE** (PASS). Codex summary:

> Ship-ready from this read-only re-review: F4/F5 appear resolved, the BONUS-as-walls invariant is
> enforced in generator and tests, teleport remains intentionally modeled as ROUTE, and I found no
> defensible new blocker.

(Codex noted its sandbox blocked test execution, so its verdict is from diff/source inspection; the
full suite was run locally and is green — see above.)

### Final disposition

All five findings resolved (F1 spec amend, F3 scoring fix, F2 ROUTE/BONUS taxonomy, F4 test
strengthening, F5 generator guard). CI green on `5a147fc`; Codex verdict PASS. Squash-merged to
`main` (admin merge to satisfy the required-review rule, since the Codex review is external and not a
GitHub approval). Deploy handled by a follow-up version-bump PR (3.7.0 → 3.8.0).
