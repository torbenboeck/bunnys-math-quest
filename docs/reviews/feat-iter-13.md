# Codex Adversarial Review — feat/iter-13-playtest-fixes

Target: branch diff against `main` · Scope: branch · Date: 2026-06-05

## Round 1 — Verdict: needs-attention (FAIL)

**No-ship:** the F5 guard did not actually make dev jumps non-persistent, and the
added test missed the persistent lock bypass.

### [high] Dev jump persists locked campaign state despite the progress-suppression guard
`devJump()` set `gameState.devJump` then loaded the locked level as a normal campaign ref.
`loadLevelRef()` still advanced the persisted quiz counter (`nextQuizBase`), set
`progress.campaignCurrent = ref.n`, wrote `LAST_KEY` via `setLastPlayed(ref)`, and called
`saveProgress()`. Because `shouldShowContinue()` treats any last campaign level not in
`completedLevels` as resumable, a user who triple-taps the shipped version tag and jumps to a
locked level could later use **Continue** to reopen that locked level persistently. Winning the
dev-jumped level also still recorded a highscore via `recordBest` (before the `!gameState.devJump`
guard). The original F5 test only checked `campaignReached`, missing this data pollution.

**Resolution (commit after round 1):** confined the dev jump on every persistence path —
- `loadLevelRef`: read the quiz counter without advancing it when `devJump`; skip
  `campaignCurrent`, `setLastPlayed`, and `saveProgress` for dev loads.
- `onWin`: skip `recordBest` for a dev-jumped win (`sc.isBest = false`).
- e2e: assert localStorage is **byte-identical** before/after a dev jump AND after driving the
  jumped level to a win (progress, last-played, quiz-attempts, highscore), `campaignReached`/
  `campaignCurrent` unchanged, level not marked completed, and no Continue trail.

## Round 2 — Verdict: needs-attention (FAIL)

Round-1 finding confirmed fixed (no more progress/highscore/Continue leak). New high finding:

### [high] Dev-jumped special flows still persist real-player state
- `dismissIntro()` → `markIntroSeen(key)` writes `bunnys-math-quest-intro-mystery-seen` /
  `-teleport-seen` even when `gameState.devJump` is true → a dev jump that dismisses a mechanic
  intro can suppress that first-time explanation during normal play.
- `applyFlavor()` writes `THEME_KEY` (and mutates `gameState.theme`) during a dev jump → a
  dev-activated flavor cell persists the theme.
- The round-1 F5 e2e jumps level 3 (no specials) and snapshots only 4 keys, so it cannot catch this.

**Severity in practice:** dev-only (obscure triple-tap tool), cosmetic/tutorial impact — no
progression, score, or locked-level exposure (those were the round-1 items, now fixed).

**Recommendation:** guard `markIntroSeen()` + `applyFlavor()` persistence behind `!gameState.devJump`
(keep the in-memory/visual effect), and extend the F5 e2e to dev-jump a locked special level,
trigger the intro + flavor, win, and assert the FULL localStorage set is unchanged.

Per `/ship`: one automated fix+re-review cycle is spent → escalated to the user. User chose
"apply the fix + re-review".

### Resolution (commit after round 2)
- `markIntroSeen()`: no-op when `gameState.devJump` (the intro still shows in-session).
- `applyFlavor()`: applies the board theme visually but skips `gameState.theme` + `THEME_KEY` when `devJump`.
- New e2e `[34b]`: dev-jumps a flavor-special level, asserts the mystery intro still shows, the theme is
  visually applied, and `intro-mystery-seen` / `intro-teleport-seen` / `theme` localStorage are
  byte-identical before/after. Adds `cqTest.setDevFlag` for deterministic coverage.

## Round 3 — Verdict: approve (PASS)

No ship-blocking issue. Static review traced dev-jump load/win/intro/flavor/restart/next/menu paths
and found no remaining persistent-state leak; F1/F2/F3 consistent with intent. (Codex's own
`node --test` / e2e runs were rejected by its read-only sandbox; the full suite was run locally —
47/47 unit, playthrough 400/400, all 4 e2e suites green.)
