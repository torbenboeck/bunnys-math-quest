# Review trail — `feat/swipe-copy-t308` (PR #42, T-308)

Codex workspace is out of credits, so the local `/code-review` skill stood in for the
independent review (see `memory/codex-workspace-out-of-credits.md`).

## Context

T-308 asked to *add* swipe-to-move. Pre-implementation audit found the gesture **already
exists and is tested**:

- Handler: `src/index.src.html` `#board` `touchstart`/`touchmove`/`touchend` — single-finger
  (`e.touches.length !== 1` guard), 24px threshold, dominant-axis, one `move(±1,0)` / `move(0,±1)`
  per swipe; `touchmove` `preventDefault` scoped to the board only.
- Gating: both tap and swipe funnel through `move()`, which self-gates on
  `tutorialOpen || quizOpen` and `status !== "playing" || screen !== "game"` — so goal-lock,
  walls, operators, teleport, and modal/overlay/splash gating already apply identically.
- Tests: `tests/e2e-mobile.mjs` already drives a full swipe-only playthrough to a win and
  asserts tap coexistence + non-adjacent-tap-ignored.

Per Torben's decision, scope reduced to the one real gap — **discoverability copy**. No input or
engine code changed. Threshold left at 24px (no `--cell` term) and no redundant gating guards added.

## Round 1 — `/code-review` (high effort, recall-biased), diff-scoped

Reviewed the exact diff: 6 strings (3 locales × `tutorial.move.touch` + `rules.how.move`),
`.md` source-of-truth + `INLINE_DICTS` runtime mirror.

**Findings: none.** Diff contains only the intended values; `tutorial.move.pointer` untouched;
dict-sync unit test confirms `.md` ↔ `INLINE_DICTS` parity; build succeeded (no JSON breakage).

## Verification

- `node --test`: 84/84 pass (incl. dict-sync).
- `e2e-mobile.mjs`: 0 problems — "swipe playthrough won (fig 3/3)", "tap-to-move playthrough won".
- `npm run build` green; bumped + deployed v3.8.10 (`deploy/3.8.10/` + `deploy/latest`).

## Round 2 — CI red (Playwright infra drift, not the copy change)

First CI run failed at the e2e step: `browserType.launch: Executable doesn't exist at
.../chrome-headless-shell` ("Playwright was just installed or updated"). Diagnosis: unit tests +
engine playthrough passed (100%) and the build succeeded — only browser launch failed. Cause was
**version drift**: `tests/package.json` floated `playwright-core: ^1.60.0` while CI provisioned
browsers with `npx playwright install`, which resolves the separate `playwright` CLI and can
install a mismatched browser revision. Prior PRs passed the identical workflow; this PR changed no
deps — a new Playwright release between the last green merge and now broke the alignment.

Fix (CI/test-tooling only, no runtime change, no version bump):
- `tests/package.json`: pin `playwright-core` to exact `1.60.0` (drop the caret).
- `.github/workflows/ci.yml`: install browsers via the same package the tests import —
  `node node_modules/playwright-core/cli.js install --with-deps chromium` — so the browser
  revision can never drift from the driver.

## Open gate

Pending Torben's visual sign-off on a real phone / device-emulation: swipe moves one cell,
taps still work, no accidental page-scroll / pull-to-refresh.
