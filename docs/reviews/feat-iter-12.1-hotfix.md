# Codex adversarial review — PR #17 (iteration 12.1 hotfix)

- **Branch:** `feat/iter-12.1-hotfix` → `main`  ·  **PR:** #17
- **Tool:** `codex:adversarial-review` (read-only, structured verdict)  ·  **Base:** `main`
- Five playtest findings on 3.8.0. Probe-first per CLAUDE.md (two prescribed fixes were false premises, caught by live probes).

## Round 1 — VERDICT: FAIL (needs-attention)

**F1 (medium, conf 0.91) — Daily quiz attempts keyed by stale `daily.date`.** `quizKey(ref)` used the
global `daily.date` (last *solved* date, set only in `markDailySolved`) for daily mode, so the #5
per-level quiz counter drifted across daily levels and switched keys before vs after a win. The added
coverage only checked campaign level 7, so the daily path was untested.

All other paths (#1 single-fire tutorial flag, #2 `requiresOperator` guard, #4 toast/bump, #5 campaign
re-seed, dict-sync) were accepted.

## Fix (commit `c47a717`)

- `quizKey` daily branch: `daily.date` → `ref.date` (matches `scoreLevelId`/`refKey`).
- Added `cqTest.loadDaily(date)` hook + e2e test [30]: same daily date advances its own counter;
  a different date starts independent at 0 (fails under the old shared-key bug).

## Round 2 — VERDICT: APPROVE (PASS)

> No blocking issue found in the branch diff. F1 is resolved: daily quiz counters now key from
> ref.date, and the added e2e covers same-date increment plus different-date isolation. The rest of
> the hotfix paths are defensible from the inspected code.

(Codex's sandbox blocked running tests; verdict is static + diff inspection. Full suite run locally:
unit 42/42, default playthrough 400/400, exhaustive 1200/1200, all four e2e suites 0 problems.)

## Disposition

PASS within the one allowed fix+re-review cycle. Squash-merged to `main`; release handled by the
3.8.0 → 3.8.1 deploy PR.

## Finding summary (all five)

| # | Sev | Resolution |
|---|-----|------------|
| 1 | critical | False premise (clear `tutorial-seen` = no-op; gated by `hintsEnabled()`). Real fix: single-fire `replayTutorialOnce` in `restartCampaign`/`maybeShowTutorial`. |
| 2 | major | `requiresOperator()` guard re-rolls levels with a zero-operator winning route. Unit + playthrough invariants. |
| 3 | major | Verified non-bug (intro already first-encounter-per-type; specials start L10 per spec §C). Docs-only iter-13 cadence note. |
| 4 | critical | Rewards were granted but invisible. Reward toast + moves-counter bump; 3-locale strings. |
| 5 | design (B) | Persisted per-level entry counter advances the quiz seed per entry/retry; answer stays pinned to target. (F1 daily-key fix above.) |
