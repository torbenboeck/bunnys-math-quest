# Bunny's Math Quest — Iteration 4 (Playtest fixes + code review findings)

## Mission

This iteration addresses **10 findings**: 2 player-observed runtime bugs from
the v3.2.0 playtest (A1, A2) **plus** 8 findings from a third-party Codex
code review (R1–R8). Apply them as a single autonomous session via the PR
workflow established in iteration 3.3 (read `iteration-3.3-prompt.md` for
the full PR loop and self-review protocol).

A-findings have player impact and prioritize ahead of R-findings. R1 is a CI
portability blocker that prevents PR validation. The remaining R-findings
are docs/tests/process hygiene.

**Deploy required:** A1 and A2 modify `src/index.src.html`, so a bump to
`3.3.0` + `node scripts/deploy.mjs` IS required at the end of this iteration.
Do not bump in between fixes — bump once after all are merged into the build.

Current package version is `3.2.0`. End of iteration 4 must show `3.3.0` in
`package.json`, built `index.html` (`BMQ_VERSION`), and `deploy/3.3.0/`.

## Required reading

1. `CLAUDE.md`
2. `iteration-3.3-prompt.md`
3. `.github/workflows/ci.yml`
4. `.github/CODEOWNERS`
5. `.github/pull_request_template.md`
6. `src/index.src.html`
7. `build.mjs`
8. `tests/helpers.mjs`, `tests/e2e-features.mjs`, `tests/e2e-play.mjs`, `tests/e2e-mobile.mjs`, `tests/e2e-serve.mjs`
9. `tests/README.md`
10. `AGENTS.md`
11. `docs/bunny-reference.md`
12. `verification.md`
13. `tasks.md`

## Hard constraints (do not violate)

- Use the PR workflow from `iteration-3.3-prompt.md`: feature branch, self-review before commit, push branch, open PR, wait for green CI, user approval before squash merge.
- Edit `src/index.src.html` only if runtime code truly needs to change. Do not hand-edit `index.html`; rebuild it with `npm run build` if runtime source changes.
- Preserve engine anchors in `src/index.src.html`: exactly one `// @@ENGINE_START@@` and exactly one `// @@ENGINE_END@@`.
- Dict `.md` files and `INLINE_DICTS` in `src/index.src.html` must stay identical if any dict key is touched.
- Any identifier exposed via `window.*` must appear in `build.mjs` `RESERVED`.
- Preserve localStorage migration chain: `i-a-number-*` -> `cipher-quest-*` -> `bunnys-math-quest-*`, idempotent, copy before delete.
- Built `index.html` must remain static-hostable and self-contained except relative `assets/` references. No CDN/runtime dependency.
- Do not add runtime dependencies. `package.json` `dependencies` must stay empty.

## Playtest findings (player-observed, must-fix runtime)

These two issues were observed by the user during a manual playtest of the
v3.2.0 deploy. They are runtime/UI bugs the player sees; fix them ahead of
the docs/process findings below. Both modify `src/index.src.html`.

### A1 — Bunny head clipping from cover-fit

**Severity:** High
**Where:** `src/index.src.html` → `drawSprite()` (the function the iteration 3.2
P2 spec rewrote with `Math.max(scaleW, scaleH)` cover-fit strategy)
**What's wrong:** The cover-fit + bottom-anchor combo zooms the source until
it fills the cell on its longest axis. For the 7-frame ChatGPT sheet's
tall-narrow bunny frames, that means vertical overflow → top of the bunny
(ears/head) gets clipped above the cell. Claude Code flagged this trade-off
in its own delivery notes ("worth a visual glance on a real device to confirm
the head isn't cut"). Confirmed cut in playtest.

**Fix:** Switch back to contain-fit but tighten the source crop in BOTH axes
so the bunny still fills the cell visually:

```js
// In drawSprite(), replace the cover-fit block with:
let sx = fi * spriteFW, sy = 0, sw = spriteFW, sh = spriteFH;
if (spriteFW / spriteFH < 0.5) {
  // Tighter vertical crop: rows 30–72% (was 28–78%)
  sy = Math.round(spriteFH * 0.30);
  sh = Math.round(spriteFH * 0.42);
  // ALSO trim horizontal padding so bunny dominates the source crop
  sx += Math.round(spriteFW * 0.08);
  sw = Math.round(spriteFW * 0.84);
}

// Switch back to contain-fit (Math.min) — guarantees NO clipping
const scale = Math.min(bufW / sw, bufH / sh);
const dw = sw * scale, dh = sh * scale;
const dx = (bufW - dw) / 2;
const dy = bufH - dh;  // still bottom-anchored
```

**Test:** Open the deployed game at 320×568 (iPhone SE 2020 viewport). The
bunny's ears must be fully visible (not cut off at the top of the cell). She
must still fill ≥60% of cell height. Verify on at least three frames
(facing-L idle, front idle, mid-hop) by triggering moves and watching across
states. If 60% height-fill is missed with these crop values, tighten further:
try `sy=0.32, sh=0.38, sx-offset=0.10, sw=0.80`. Iterate until both
"no head clip" AND "≥60% height" hold simultaneously. Document the final
values as constants near the top of the sprite section.

Add e2e coverage in `tests/e2e-mobile.mjs`: render a known frame and assert
that the canvas-rendered bunny content extends from the cell's bottom
upward by at least 60% (sample a vertical strip via `page.screenshot()` and
check non-transparent pixel coverage, or — simpler — assert `bufH - dy ≥ bufH * 0.6`
via a `window.cqTest.bunnyHeightRatio()` helper).

### A2 — Out-of-moves overlay needs PRØV IGEN as primary action

**Severity:** High
**Where:** The "Ingen træk tilbage" overlay that appears when moves are
exhausted (currently only offers a MENU link)
**What's wrong:** When the player runs out of moves on a hard level, the only
escape is to return to the main menu. That's punitive — you lose your place
in the campaign and have to navigate back. The natural action is "let me try
this level again", which already exists as the corner restart icon but isn't
promoted in the failure overlay.

**Fix:** Update the out-of-moves overlay to have TWO buttons, with PRØV IGEN
as the primary CTA:

```html
<div id="overlayOutOfMoves" class="overlay overlay-fail" hidden>
  <div class="overlay-card">
    <div class="overlay-title">[ui.outOfMoves]</div>
    <div class="overlay-actions">
      <button id="overlayRetryBtn" class="btn btn-primary">[ui.tryAgain]</button>
      <button id="overlayMenuBtn"  class="btn btn-secondary">[ui.menu]</button>
    </div>
  </div>
</div>
```

Style:

- `.btn-primary`: solid gold/yellow background (`#e8b04a`), dark text, hover
  brightens. Visually dominant.
- `.btn-secondary`: outline only (`border: 1px solid #e0e0e8`), transparent
  background, white text. Visually recessive.
- Buttons stacked vertically on narrow viewports (<360px), side-by-side
  otherwise.
- Both `≥44×44px` touch target.

Wire `overlayRetryBtn` to the same handler as the corner restart icon
(re-loads current level, resets moves to 0, restores starting value). Wire
`overlayMenuBtn` to the same handler as the menu corner icon.

Apply the same pattern to the win overlay if it lacks a similar primary CTA
("NÆSTE BANE" should be primary, "MENU" secondary — verify and align).

**Test:** Trigger out-of-moves state in a campaign level. Verify both
buttons present, PRØV IGEN is visually primary, clicking PRØV IGEN resets
the level (moves = 0, value = startValue), clicking MENU goes to start
menu. Verify on touch viewport (44×44 targets) and that buttons stack on
320×568. Add e2e coverage in `tests/e2e-features.mjs`: an out-of-moves group
that asserts both buttons exist and behave correctly.

## Codex findings

### R1 — E2E tests hardcode a Windows checkout path, so PR CI is not portable

**Severity:** Blocker  
**Where:** `tests/helpers.mjs:2-6`, `tests/e2e-features.mjs:7`, `tests/e2e-play.mjs:2`, `.github/workflows/ci.yml:37-48`  
**What's wrong:** Several e2e tests navigate to `file:///~/source/repos/bunnys-math-quest/index.html`. That works on this Windows machine, but GitHub Actions runs on Ubuntu, where that file path does not exist. The PR workflow introduced in iteration 3.3 cannot be trusted until test URLs are derived from the repository location at runtime.  
**Fix:** Make `tests/helpers.mjs` compute paths from `import.meta.url` and export `URL`; import that in every e2e file instead of duplicating hardcoded file URLs.

Use this shape:

```js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const SRC_PATH = path.join(REPO, 'src', 'index.src.html');
export const BUILT_PATH = path.join(REPO, 'index.html');
export const URL = pathToFileURL(BUILT_PATH).href;
```

Then in `tests/e2e-features.mjs` and `tests/e2e-play.mjs`, replace the local `const URL = ...` with:

```js
import { URL } from './helpers.mjs';
```

Keep `e2e-mobile.mjs` on the shared helper.  
**Test:** `npm run build`, then `cd tests && node e2e-features.mjs && node e2e-play.mjs && node e2e-mobile.mjs && node e2e-serve.mjs`. Also verify `rg -n "file:///D:|D:/Users|bunnys-math-quest/index.html" tests` returns no matches.

### R2 — Local git branch tracking still has the iteration-3.3 artifact

**Severity:** High  
**Where:** local git config (`git config --local --get branch.master.remote` returned `https://github.com/torbenboeck/bunnys-math-quest`; `branch.main.remote` was empty)  
**What's wrong:** `iteration-3.3-prompt.md` explicitly called this out as T-330, but the repo still has the orphan `branch.master.*` config and no `branch.main.remote`. That can derail the first PR workflow by making pulls/pushes target the wrong branch config.  
**Fix:** Run the exact cleanup from iteration 3.3:

```powershell
git config --local --unset branch.master.remote 2>$null
git config --local --unset branch.master.merge 2>$null
git config --local branch.main.remote origin
git config --local branch.main.merge refs/heads/main
```

Do not commit `.git/config`; just record the verification in `verification.md`.  
**Test:** `git config --local --get branch.master.remote` exits nonzero/prints nothing; `git config --local --get branch.main.remote` prints `origin`; `git config --local --get branch.main.merge` prints `refs/heads/main`.

### R3 — `AGENTS.md` still describes the old I-A-Number single-file project

**Severity:** High  
**Where:** `AGENTS.md:1-58`  
**What's wrong:** The Codex-facing instructions still say the project is "I-A-Number", that the whole game lives in `i-a-number.html`, that there is no build step, and that dicts include numbers 0-100. Those instructions directly conflict with the current source layout and can cause future agents to edit the wrong file or skip the build pipeline.  
**Fix:** Rewrite `AGENTS.md` to match current `CLAUDE.md` at a concise level: `src/index.src.html` is the readable source, `index.html` is built/obfuscated, `build.mjs` is the only artifact path, dict sync is `.md` + `INLINE_DICTS`, tests include unit plus four e2e scripts, and `verification.md` must end with `DONE`. Preserve the engine-anchor warning, but point it at `src/index.src.html`. Mention PR workflow and `iteration-3.3-prompt.md`.  
**Test:** `rg -n "I-A-Number|i-a-number.html|no build step|numbers 0" AGENTS.md` returns no matches. Read the file once as if you were a new agent and confirm it points to `src/index.src.html`.

### R4 — The contributor workflow doc required by iteration 3.3 is missing

**Severity:** Medium  
**Where:** repo root; `iteration-3.3-prompt.md:205-208`  
**What's wrong:** Iteration 3.3 requires a `CONTRIBUTING.md` that summarizes the PR workflow for future contributors and agents. The file does not exist, so the workflow lives only in an iteration prompt.  
**Fix:** Add `CONTRIBUTING.md` with a short, current workflow:

- read `CLAUDE.md`
- create a feature branch from `main`
- make scoped changes
- run `npm run build` and full e2e suite
- self-review diff before committing
- use `.github/pull_request_template.md`
- wait for CI and user approval before squash merge

Do not duplicate the full long authentication protocol; link back to `iteration-3.3-prompt.md` for that.  
**Test:** `Test-Path CONTRIBUTING.md` is true, and `rg -n "CLAUDE.md|pull_request_template|npm run build|self-review|squash" CONTRIBUTING.md` finds the expected workflow anchors.

### R5 — Current docs still encode superseded sprite and goal-cell behavior

**Severity:** Medium  
**Where:** `CLAUDE.md:3-5`, `docs/bunny-reference.md:25-35`, `docs/bunny-reference.md:46-129`, `tasks.md:28`, `verification.md:20`, `verification.md:31`  
**What's wrong:** Several docs still say the goal is a checkered finish-flag cell, the sprite strip is 10 frames, or the flag carries the score. Current code and tests use a green goal cell, a 7-frame sprite sheet, cover-fit crop (`sy=0.28`, `sh=0.50`, `Math.max` scale), and the top `RESULTAT` row as the score display. These stale docs are likely to cause regressions in the next visual polish pass.  
**Fix:** Update current-state docs to match the shipped behavior:

- `CLAUDE.md` intro: green target cell, 7-frame sprite strip, score in `RESULTAT`.
- `docs/bunny-reference.md` current render rules: canvas buffer = CSS size * DPR, vertical crop `0.28/0.50`, cover-fit via `Math.max`, bottom anchored, no score on flag.
- Either delete the long legacy 10-frame score-overlay recipe or move it under a clearly titled "Historical only - do not implement" section.
- `tasks.md` and `verification.md`: preserve history, but add notes that T-206 / iteration-2 rows were superseded by iteration 3.1/3.2. Do not rewrite historical acceptance as if it originally shipped differently.

**Test:** `rg -n "10-frame|score overlay|flag shows current value|checkered finish" CLAUDE.md docs/bunny-reference.md tasks.md verification.md` should only return explicitly historical/superseded notes, not active instructions.

### R6 — `tests/README.md` is obsolete and describes deleted behavior

**Severity:** Medium  
**Where:** `tests/README.md:1-35`  
**What's wrong:** The test README still says "I-A-Number", says unit tests extract `numberToWord` from `../i-a-number.html`, says mobile tests use D-pad taps, and lists old viewports. This is stale enough to mislead contributors when a CI failure occurs.  
**Fix:** Rewrite it for the current test suite:

- source extraction from `src/index.src.html`
- e2e against built `index.html`
- `engine.test.mjs`, `e2e-features.mjs`, `e2e-play.mjs`, `e2e-mobile.mjs`, `e2e-serve.mjs`
- mobile viewports `390x844` and `320x568`
- tap-to-move and swipe, no d-pad
- mention path-safe helpers from R1

**Test:** `rg -n "I-A-Number|i-a-number.html|numberToWord|D-pad|360x740" tests/README.md` returns no matches.

### R7 — Playwright launcher and CI browser install should agree

**Severity:** Medium  
**Where:** `.github/workflows/ci.yml:33`, `tests/e2e-features.mjs:12`, `tests/e2e-play.mjs:24`, `tests/e2e-mobile.mjs:7`, `tests/e2e-serve.mjs:45`  
**What's wrong:** CI installs Playwright's `chromium`, while each e2e script launches `chromium.launch({ channel:'chrome', headless:true })`, which asks for system Google Chrome. This passes locally because Chrome is installed here, but it makes CI depend on the runner image rather than the browser CI installs.  
**Fix:** Prefer the browser CI installs. Either remove `channel:'chrome'` from all four launch calls, or create one shared launcher helper in `tests/helpers.mjs` and use it everywhere:

```js
export async function launchBrowser() {
  return chromium.launch({ headless: true });
}
```

If you keep `channel:'chrome'`, change CI to install/use Chrome explicitly and document why. The simpler fix is to remove the channel.
**Test:** After `cd tests && npx playwright install chromium`, run all e2e scripts. CI should no longer require preinstalled system Chrome.

### R8 — `verification.md` and `tasks.md` do not reflect the current iteration state cleanly

**Severity:** Low
**Where:** `verification.md:36-57`, `verification.md:103`, `verification.md:130`, `tasks.md:18`, `tasks.md:42`
**What's wrong:** `verification.md` still has an "Iteration 3 acceptance criteria — pending" heading and says the final version was `3.0.1`, even though the repo is at `3.2.0`. It also contains multiple historical `DONE` markers. The last non-empty line is still `DONE`, so the loop exits, but the file is noisy and easy to misread. `tasks.md` similarly says iteration 3 acceptance is `v3.0.1` despite later sections shipping `3.1.0` and `3.2.0`.
**Fix:** Keep historical sections, but make current state obvious:

- Rename "Iteration 3 acceptance criteria — pending" to "Iteration 3 acceptance criteria — complete".
- Add a short "Current shipped version: 3.3.0" note at the top so readers see latest version first.
- Keep older DONE lines only where they close a real iteration; collapse any duplicate trailing DONE markers into prose and leave exactly one final DONE at the very bottom.
- Update `tasks.md` summary: iteration 3.x complete through 3.2.0; iteration 4 ships as 3.3.0.

**Test:** `verification.md` last non-empty line is exactly `DONE`; `rg -n "pending|final version 3.0.1|v3.0.1" verification.md tasks.md` returns no misleading current-state text.

## Judgment calls (from Codex)

- I did not flag engine anchors, dict sync, RESERVED names, localStorage migration, goal-lock solver behavior, sprite canvas sizing, campaign determinism, or single-file deploy integrity as findings. They matched the review brief and were covered by passing tests.
- I treated `Math.random()` in `newSalt()`, endless refs, and test random seeds as acceptable; campaign generation remains deterministic once a campaign salt is chosen.
- Local verification used the bundled Node executable because `npm`/`node` were not on PATH in this shell. Results: `node --test` passed 23/23; `e2e-features.mjs`, `e2e-play.mjs`, `e2e-mobile.mjs`, and `e2e-serve.mjs` all passed.

## Implementation order

1. Create branch `feature/iter-4-playtest-and-review` from up-to-date `main`.
2. **Fix A1 first** (bunny head-clip) — player-visible regression on current deploy.
3. **Fix A2** (out-of-moves overlay PROV IGEN) — same priority tier, same source file.
4. Fix R1 next so CI can run from any checkout path (required to validate A1/A2 in PR).
5. Fix R7 while touching e2e setup.
6. Apply R2 git config cleanup locally and record verification.
7. Rewrite `AGENTS.md` for R3.
8. Add `CONTRIBUTING.md` for R4.
9. Update stale docs for R5 and R6 (include A1's new sprite-render constants in `docs/bunny-reference.md`).
10. Clean up `verification.md` and `tasks.md` for R8.
11. `npm run build` -> set `package.json` version to `3.3.0` -> `node scripts/deploy.mjs`.
12. Run all verification commands locally.
13. Run self-review against `main`, address blockers, commit and open PR.

## Per-task deploy

A1 and A2 modify `src/index.src.html`, so the bump-and-deploy step IS required this iteration (no longer conditional). Run it ONCE at the end after all 10 fixes are applied and tests pass — not between fixes:

1. `npm run build` (passes unit tests via prebuild)
2. Edit `package.json` `version` from `3.2.0` to `3.3.0` (manually — minor bump, not patch, because A1/A2 + R5 doc changes together constitute a meaningful surface change)
3. `node scripts/deploy.mjs`
4. Verify `deploy/3.3.0/index.html` exists and `deploy/latest/` resolves to it
5. Include `index.html`, `package.json`, `deploy/3.3.0/` and the test/doc updates all in the PR

## Acceptance

1. Bunny ears/head fully visible on 320x568 viewport across all 7 frames (A1).
2. Bunny still fills at least 60% of cell height on 320x568 (A1).
3. Out-of-moves overlay shows two buttons; retry primary, menu secondary (A2).
4. Retry button resets current level cleanly (moves=0, value=startValue) without routing through menu (A2).
5. No e2e file contains a hardcoded absolute Windows file URL (R1).
6. All e2e scripts derive `index.html` location from the current repo checkout (R1).
7. Browser launch config matches CI browser install (R7).
8. `branch.master.*` local config removed; `branch.main` tracks `origin/main` (R2).
9. `AGENTS.md` matches current Bunny's Math Quest architecture (R3).
10. `CONTRIBUTING.md` exists and documents the PR workflow (R4).
11. `CLAUDE.md`, `docs/bunny-reference.md`, `tests/README.md`, `tasks.md`, `verification.md` no longer present stale instructions as current truth (R5, R6, R8).
12. `npm run build` passes; tests cover the two new behaviours (bunny height ratio, overlay buttons).
13. All four e2e scripts report 0 problems.
14. `package.json` version is `3.3.0`; `deploy/3.3.0/index.html` exists; `deploy/latest/` resolves to it.
15. Self-review has no blocking issues before commit.

## Done signal

Append to `verification.md`:

````markdown
## Iteration 4 — playtest fixes + code review (2026-05-29)

### Playtest findings (player-observed runtime bugs)

| # | Finding | Status |
|---|---------|--------|
| A1 | Bunny head clipping from cover-fit; switched to contain-fit + tighter crop | OK |
| A2 | Out-of-moves overlay now has retry primary + menu secondary | OK |

### Codex review findings

| # | Finding | Status |
|---|---------|--------|
| R1 | E2E tests hardcoded a Windows checkout path | OK |
| R2 | Local git branch tracking had iteration-3.3 artifact | OK |
| R3 | AGENTS.md still described old I-A-Number project | OK |
| R4 | Contributor workflow doc missing | OK |
| R5 | Docs encoded superseded sprite and goal-cell behavior | OK |
| R6 | tests/README.md was obsolete | OK |
| R7 | Playwright launcher and CI browser install now agree | OK |
| R8 | verification.md and tasks.md current state cleaned | OK |

Deploy: 3.3.0 -> deploy/3.3.0/
PR: feature/iter-4-playtest-and-review -> main (squash-merged, CI green, user-approved)
````

Then write `DONE` as the last non-empty line.

START NOW.
