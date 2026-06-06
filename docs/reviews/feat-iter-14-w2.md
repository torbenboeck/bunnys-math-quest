# Codex Adversarial Review — feat/iter-14-w2-path-hint (W2 rescue)

Target: branch diff vs `main` · Scope: branch

## Round 1 — Verdict: needs-attention (FAIL)

### [high] Rescue hint solved from the pristine level, not the current stuck state
`revealPathHint()` called `solvePath(gameState.level)`, which seeds the BFS from the level start
(`startValue`, empty operator mask) — ignoring `gameState.px/py/value/spent`. Since the stuck button
is available after arbitrary moves, a player who spent operators off-optimally got a red trail for the
from-start route, possibly un-followable from their current position/value — while still paying the
0-star penalty (`pathHintUsed` set unconditionally in `finishRescue`).

**Resolution (commit after round 1):**
- `solvePath(level, from?)` — optional `from = {x,y,value,spent}` seeds the BFS from the current runtime
  state (spent operators → initial mask). Omitting `from` keeps the from-start behaviour (showHint /
  generation unchanged).
- `finishRescue()` solves from the current state and only sets `pathHintUsed` + reveals when a usable
  route exists; otherwise it shows `help.noRoute` and charges nothing.
- New `help.noRoute` key (3 locales). e2e: (f) the trail glows FROM the bunny's current cell after an
  off-optimal move (a from-start solve never touches it); (g) an unsolvable current state → no reveal,
  no penalty.

## Round 2 — Verdict: needs-attention (FAIL)

Round-1 finding confirmed fixed (current-state solve). New high finding (same theme, deeper):

### [high] Rescue can reveal a route longer than the remaining move budget
`finishRescue()` seeds `solvePath()` from the current state but does not bound by remaining moves
(`gameState.level.maxMoves - gameState.moves`). `solvePath` is unbounded shortest-path, so after a
player wastes moves it can return a graph-valid route too long to finish — a misleading reveal.

**Severity note (verified against code):** the star penalty (`pathHintUsed → 0 stars`) only applies on
a WIN; an over-budget route makes the player LOSE, so no unfair star charge actually materializes. The
real harm is a *misleading* reveal — the rescue shows a red trail the player can't complete in the
remaining budget. Low–medium UX severity; no data-integrity impact.

**Recommended fix (small):** in `finishRescue`, accept only when
`path.length - 1 <= gameState.level.maxMoves - gameState.moves`; otherwise show `help.noRoute` and
charge nothing. Add a regression e2e (a current-state route exists geometrically but exceeds the
remaining budget → `help.noRoute`, no penalty).

Per `/ship`: one automated fix+re-review cycle is spent → escalated to the user.

### Resolution (commit after round 2)
`finishRescue()` accepts the reveal (and star penalty) only when `path.length - 1 <= maxMoves - moves`
(runtime maxMoves, incl. any detour bonus); otherwise `help.noRoute`, no penalty. Regression e2e (h):
maxMoves=4, 2 wasted moves → shortest route 5 > remaining 2 → no reveal, no penalty.

## Round 3 — Verdict: approve (PASS)
No material blocker. Rescue solves from current state, gates reveal/penalty on the remaining budget,
leaves pathHintUsed false on no-route, resets on loadLevelRef, devJump-independent 0-star scoring,
dict keys present across all three locales. (Codex's own test run was sandbox-blocked; full suite was
run locally — 50/50 unit, all 4 e2e, playthrough 400/400 green.)
