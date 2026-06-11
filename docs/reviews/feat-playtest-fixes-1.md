# Review trail — feat/playtest-fixes-1

One batched PR: **iteration 19** (UI iconography, per `iteration-19-ui-iconography-prompt.md`),
**iteration 17** (Bluestar splash + menu mark, per `iteration-17-bluestar-logo-prompt.md`), and
**T-307** (score-reset bug + run-score persistence). Tasks: T-302, T-303, T-307.

## Scope summary

| Item | What changed |
|---|---|
| iter-19 §1+§2 | `#iconBar` (home / restart / rules-book / lightbulb-rescue) — a left-aligned flow row above `#board` inside `#boardWrap`; `.cornerIcon` over-board chrome and `#stuckRow` removed; rescue is a lightbulb `.hudIcon` with `help.stuck` as aria-label/title; quiz "Hjælp" text button untouched |
| iter-19 §3 | `#pathArrows` SVG layer over the board: ordered chevrons between consecutive `solvePath` cells (amber `hint` / red `rescue`), teleport jumps draw no chevron, cleared with the owning glow / level change, `aria-hidden` |
| iter-19 §4 | Mystery cells render `assets/mystery-tile.png` / `-opened.png` via `.specialMark` CSS (`image-rendering:pixelated`); no text glyph; legend reuses the same classes/asset |
| iter-19 §5 | `gameState.rescueSeed` drawn fresh (runtime `Math.random`) per press + per answered question; `genQuizQuestion*` stay pure; goal/special quizzes keep `level.quizSeed`; test seam `cqTest.setRescueSeed` |
| iter-19 §6 | Hints toggle → checkbox with static label `tutorial.hintsLabel` (da "Vis hints ved ny rejse" / en "Show hints on a new journey" / de "Hinweise bei neuer Reise zeigen"); `tutorial.hintsOn`/`hintsOff` removed from all three dicts + INLINE_DICTS |
| iter-19 §7 | `.goalNum` font is cell-relative with `d1/d2/d3` digit-count classes (set in `buildBoard`) |
| iter-17 | `#splash` (cold load only, in-memory flag, skippable by tap/key, ~1.3 s fade, `prefers-reduced-motion` → static + shorter, `BMQ_SKIP_SPLASH` test seam) + `#menuStudioMark` in the menu footer; assets `bluestar-logo-on-dark-{menu,splash}.png` copied from `suggested-assets/.../web/` and listed in `assets/README.md` |
| T-307 | `resetRunScore()` no longer runs on `startCampaign`/`startEndless`/`startDaily`/`devJump` — only `restartCampaign()` ("FORFRA"/new journey). `sessionScore`+`streak` persist under `bunnys-math-quest-session` (saved in `onWin`/`onLose`/reset, loaded in `loadAll`) |

Notable side decisions (for reviewer attention):

- The tutorial speech bubble is a `#boardWrap` child with board-relative coords; `positionBubble`
  now offsets by `elBoard.offsetLeft/offsetTop` since `#board` sits below the in-flow icon bar.
- The A3.5 balloon top-reserve moved from `#boardWrap{margin-top}` to `#iconBar{margin-bottom}`
  (same `--cell * 0.5` clearance between bar and board).
- A dev-panel jump no longer calls `resetRunScore()` (it would wipe the persisted score); a
  dev-jumped win therefore adds session points (progress/medals still untouched — test [34] holds).
- The checkbox input keeps the historic `replayTutorialLink` id so `cqTest.toggleHints()` and
  existing e2e flows stay stable.

## Test changes

- All four e2e suites set `window.BMQ_SKIP_SPLASH` at init (splash would otherwise intercept
  first clicks); the dedicated splash test ([45]) uses a no-flag context.
- e2e-features [25] rewritten for the static checkbox label; new sections [40]–[46] cover the
  icon bar, arrows, mystery tiles, random-rescue seam, goal auto-fit, splash + menu mark, and
  T-307 persistence. e2e-mobile asserts the bar sits fully above the board on a phone.

## Codex rounds

### Round 1 — FAIL → 2 fixes + 1 refuted finding

1. **[P1] Engine region "not bit-for-bit identical to main" — REFUTED by probe.** Codex reported
   114 comment-line "character/encoding substitution" diffs inside the `@@ENGINE_START@@` block.
   Direct probe (`git show main:… | sed -n '/ENGINE_START/,/ENGINE_END/p'` diffed against HEAD's
   extraction): **byte-identical, 907 lines each, empty diff**; the PR's git hunks show no change
   between the anchors (nearest hunks: INLINE_DICTS just above, SESSION_KEY below). The finding is
   an artifact of the reviewer's comparison tooling (CRLF/encoding). Per the project's
   runtime-probes-beat-reviewer-diagnosis rule, **not actioned**.
2. **[P2] Dev-jump wins persisted session score/streak — FIXED.** `onWin` now gates the streak
   bump, score accumulation, and `saveRunScore()` behind `!gameState.devJump`; `onLose` likewise
   no longer breaks/persists the streak on a dev-jumped loss. Regression: test [34] now snapshots
   `bunnys-math-quest-session` too and asserts a dev-jumped win banks 0 score / 0 streak.
3. **[P2] Test [43](a) asserted only seed difference, not question text — FIXED (amended).** The
   seam-off assertion now also checks the user-visible outcome (two consecutive presses show
   different questions). Note: adjacent-press text difference is co-guaranteed by the 12.2-B
   no-repeat guard, so the seed assertion remains the primary randomness proof — a raw text-only
   comparison (as prescribed) would pass even without the new randomness.

Gate re-run after fixes: build + unit green; e2e features 0 problems, play 36/36 + 50/50,
mobile 0, serve 0.

### Round 2 — FAIL → 2 doc-level resolutions

Codex confirmed all three round-1 resolutions (engine region CONFIRMED-IDENTICAL via git diff over
the commit range; devJump gating in `onWin`/`onLose` correct and complete; test [43](a) sound).
Two new findings:

1. **[P2] `resetRunScore()` reachable after a dev jump (picker "FORFRA") without a devJump gate —
   ACCEPTED SEMANTIC, documented.** The only reset path is `restartCampaign()` (showMenu and the
   campaign card never reset). A deliberate FORFRA is an explicit user decision to start a new
   journey — it should reset the run score regardless of any dev-jump taint; inspection itself
   never touches the persisted score. Documented at the `restartCampaign()` call site (Codex's
   option c).
2. **[P3] Seed assertion in test [43](a) has a ~2^-32 per-run collision chance — ACCEPTED**, noted
   in the test comment.

### Round 3 — PASS ✅ (loop closed, 3 of 5 cycles)

Codex verified commit `2d65e6a` is documentation-only (zero behavior change), assessed the FORFRA
semantic as fully resolved ("the only code path to `restartCampaign()` is an explicit user click on
the picker FORFRA button; there is no programmatic or inadvertent trigger"), and confirmed nothing
from rounds 1–2 remains open. Verdict: **"The PR is ready for squash-merge."**

## Release

`v3.8.7` — bump → rebuild (gate green) → `deploy/3.8.7/` (+ `deploy/latest` junction re-point,
local only; its tracked-files noise deliberately left unstaged per the symlink-hazard rule).

**Status: awaiting Torben's visual sign-off on the PR screenshots — do not merge until approved.**
