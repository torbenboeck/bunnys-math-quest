# Bunny's Math Quest — Iteration 9 (Score-follows-bunny + video-driven split bug fix)

## Mission

Two playtest-observed issues need fixing, plus a small infrastructure chore:

1. **G1 — Bunny still splits during movement on 3.4.1.** The snap-fix in iteration 8 (E1) did NOT fully resolve it. The user has captured the bug in four annotated stills at `debug-assets/Bunny-{1,2,3,4}.png`. Use these stills as primary diagnostic evidence — do NOT theorize root cause without verifying against the actual pixels.
2. **G2 — RESULTAT row at the top of the screen forces the player to split attention between two UI zones.** This breaks the "stay on the gameboard" focus principle. Move the score from a HUD row into a floating badge attached to the bunny avatar — wherever the bunny goes, the score travels with her, always within the player's gameboard glance.
3. **G3 — Add `debug-assets/` to `.gitignore`** so video evidence and screenshots don't pollute the repo. The folder is for cross-session communication of visual issues (this is the first use of it).

Single autonomous PR via the standard workflow from `iteration-3.3-prompt.md`. Bump to `3.5.0` at the end — score-relocation is a meaningful UX change worthy of a minor bump.

## Required reading

1. `CLAUDE.md`
2. `iteration-3.3-prompt.md` (PR workflow + auth-failure protocol)
3. `src/index.src.html` — focus on:
   - `#figure` styles, the avatar element, transition declarations (post-iter-8 these should be MINIMAL)
   - `drawSprite()` and the move-render flow
   - The `RESULTAT` row markup + render path (`#hudResult`, `#resultLabel`, `#resultVal`)
   - `figHop` keyframes (preserved from iter 5 B9)
   - The `gameState.value` update path — where the running total is mutated
4. `debug-assets/Bunny-1.png` — split bug, subtle version (vertical sliver artifact in right portion of bunny's cell)
5. `debug-assets/Bunny-2.png` — split bug, dramatic version (two distinct sprite fragments rendered in same cell, with a few px gap between them — this is the KEY diagnostic image)
6. `debug-assets/Bunny-3-looks-good.png` — normal rendering between moves (confirms bug only manifests during move animation)
7. `debug-assets/Bunny-4-result-must-be-shown-on-playboard.png` — user-annotated reference for G2 (red box around current top RESULTAT row that must go, green box around the gameboard area where score must live instead)
5. `dict-da-dk.md`, `dict-en-us.md`, `dict-de-de.md` — only if you decide G2 needs any label localization (the recommended design has no label, just the number)

## Hard constraints

Same as before plus an explicit one for this iteration:

- **Three-locale alignment is non-negotiable.** Any string change touches all three locales in one commit.
- **Video-driven diagnosis required for G1.** Do not propose a fix until you have visually verified what the video actually shows. Two prior attempts (B9 scale-tightening, E1 snap-instead-of-glide) failed because diagnoses were not grounded in runtime evidence. The video IS the runtime evidence this time. Match your fix to the symptom you see in the frames.
- Edit `src/index.src.html` only; rebuild via `npm run build`
- Engine anchors + RESERVED + migration chain untouched
- No new runtime dependencies; ffmpeg (if used) is a dev/diagnostic tool only, not committed

## Visual evidence (G1 prerequisite)

Read all four screenshots in `debug-assets/` via your `Read` tool (it supports PNG natively):

- `Bunny-1.png` — split, subtle. Vertical artifact on right portion of the bunny's cell.
- `Bunny-2.png` — split, dramatic. **TWO sprite fragments rendered inside the SAME cell**, separated by a 5-8px gap of dark cell-background. The left fragment is a complete front-facing bunny; the right fragment is a partial bunny that appears to be from a different sprite frame.
- `Bunny-3-looks-good.png` — control. Bunny at rest between moves, rendering correctly. Confirms the bug is move-animation-triggered.
- `Bunny-4-result-must-be-shown-on-playboard.png` — G2 reference. Red box = where RESULTAT currently lives (must go). Green box = the playboard area (where score must live instead).

**Reviewer-validated observation (Claude in this chat):** Bunny-2 shows two sprite-fragments in ONE cell, NOT cross-cell straddling. That observation rules out the entire "position glide" / "cross-cell transition" family of causes that B9 and E1 attempted to fix. The fix must address why TWO sprite instances render simultaneously in the same cell.

## Three concrete hypotheses to probe (in priority order)

### H1 — SVG fallback bunny re-shown during animation

Iteration 4 A1 preserved the SVG bunny as a fallback when the PNG sprite asset is missing. When the canvas sprite loads successfully, the SVG bunny is hidden via `document.getElementById("bunny").classList.add("hidden")`. If `.hidden` uses `display: none`, that should be solid.

**Probe:** Inspect during the bug state — does `#bunny` (the SVG) have `display: none` resolved? Or has some animation/class-toggle inadvertently shown it again? Check `getComputedStyle(document.getElementById("bunny")).display` during a move. Also check if any CSS rule overrides `.hidden` for the duration of `figHop`.

**Probable mismatch tell:** SVG bunny and canvas bunny have different inherent dimensions, so if both render they wouldn't align perfectly — exactly matching the observed "gap between two fragments" in Bunny-2.

### H2 — drawSprite() invoked twice per animation frame without clearRect between calls

The animation interval (`setInterval` at 400ms ticks, plus `requestAnimationFrame` or similar) might double-fire during `figHop` because two sources both schedule a draw: the move handler AND the animation tick.

**Probe:** Add a temporary `console.count("drawSprite")` at the top of `drawSprite()`. Trigger a single move and count how many calls happen in the 240ms `figHop` window. Should be roughly 8-15 calls; if it's 16-30+, drawSprite is being called twice as often as expected.

**Probable mismatch tell:** If drawSprite is called twice and each call draws at slightly offset internal canvas coordinates (because `frameIndex` advanced between calls but position state is stale), we'd see overlapping fragments from different frames.

### H3 — Two canvas elements exist in DOM

Earlier iteration changes may have left a defunct second canvas in place (maybe the original per-cell `.bunny-cell > canvas` from iteration 4 was never deleted when iteration 8 moved to board-level rendering).

**Probe:** During the bug state, run `document.querySelectorAll('canvas').length` and `document.querySelectorAll('#bunnySprite').length`. Expected: 1 each. If 2+, that's the cause.

**Probable mismatch tell:** Two canvases stacked at slightly different positions would produce exactly the "two fragments with a gap" appearance.

## Diagnostic procedure (mandatory before any fix)

1. Read all four PNG screenshots first. Describe what you see in each one. This grounds your understanding in actual pixel evidence.
2. Run all three probes (H1, H2, H3) via Playwright `page.evaluate` against a freshly built local copy of v3.4.1. Capture probe output in your PR description.
3. Identify which hypothesis (or which combination) the probe data supports. If none of the three explain it, escalate with new observations rather than guess.
4. Implement the targeted fix for the confirmed hypothesis only. NOT another architectural refactor.
5. Re-run probes after fix to confirm the count is now correct (1 SVG with display:none, 1 drawSprite call per frame, 1 canvas).
6. Verify visually with Playwright screenshots at mid-move that the bug is gone.

## Fixes (G1, G2, G3)

### G1 — Bunny split-bug, take 3 (video-driven)

**Symptom (from user):** "Den deler sig hver gang man hopper til et nyt felt, og hvis man bevæger sig nedaf, står og toggler mellem at være normal og så at være delt i to."

**What we know is NOT the cause** (already ruled out):
- Re-parenting between cells — verified false in iteration 8: bunny is single board-level element
- Long CSS glide — verified removed in iteration 8: snap-on-move now in place
- B9 scale amplitude — still present at 0.96/1.04 (already tightened)

**What might be the cause** (hypothesize from video evidence ONLY):
- A residual `transition` declaration on a child element (not #figure) that we missed
- An overflow/clip-path issue on the cell ancestor that wasn't fully neutralized in B2
- The hopAnim duration being slightly longer than the position snap, so figHop animates mid-position-update creating a frame where the avatar is both scaling AND at a new coordinate
- A z-index stacking issue where cell-border CSS draws ON TOP of part of the bunny
- A double-render bug where the canvas is being painted twice per frame for some reason
- Browser-specific issue (test on iOS Safari if user is on iPhone; behavior may differ from Chrome desktop)

**Diagnostic process:**

1. **Watch the video first.** Use Option A or B above. Write a one-paragraph observation of what the split looks like in actual frames.
2. **Runtime probes.** After establishing the visual, write a small diagnostic script that you inject via `page.evaluate()` in a Playwright session (or via DevTools manually) capturing:
   - Number of bunny DOM elements present mid-move (should be exactly 1)
   - All CSS transition properties currently applied to #figure AND any of its ancestors AND any of its children
   - Computed style of #figure during a move (`getComputedStyle().transform`, `.left`, `.top`)
   - Cell `overflow` and `clip-path` on the ancestor chain from #figure up to #board
   - Animation state of `figHop` (its `animationName`, `animationPlayState`, current progress)
3. **Form hypothesis from probe data + video frames combined.** If the probes show e.g. that #figure has a CSS transition on `transform` that we never removed, that's likely the culprit. Address it directly.
4. **Implement the targeted fix.** Whatever the diagnosis reveals, the fix should be the smallest possible change. NOT another architectural refactor unless probes prove it's necessary.

**Acceptance for G1:**
- Bunny moves between cells visually without ever appearing as two pieces simultaneously
- e2e regression test in `e2e-mobile.mjs` captures 5 mid-move screenshots on a 320×568 viewport and asserts none of them show bunny content split across cell boundaries (use a pixel-count heuristic: sum non-transparent pixels in source-cell-region and dest-cell-region; if both >50% of expected bunny pixel total simultaneously, that's the split bug — fail the test)
- The fix is documented in `verification.md`'s iteration-9 section with the actual root cause (from video evidence), not a theoretical one

### G2 — Score-follows-bunny via floating badge

Remove the RESULTAT row from above the gameboard. Replace with a floating score badge fixed to the bunny avatar's position, always visible within the same glance as the gameboard.

**Design:**

```html
<!-- Inside #board, sibling of bunny avatar -->
<div id="bunnyScore" class="bunny-score-badge">12</div>
```

```css
.bunny-score-badge {
  position: absolute;
  /* Positioned by JS to match bunny's cell coordinates + a vertical offset */
  width: calc(var(--cell) * 0.55);     /* roughly half the cell width */
  height: calc(var(--cell) * 0.36);    /* compact rectangle */
  display: grid;
  place-items: center;
  background: #e8b04a;                  /* brand gold */
  color: #1a1a2e;                       /* dark navy text */
  font-weight: 800;
  font-size: clamp(14px, 3.6vmin, 22px);
  letter-spacing: 0.02em;
  border: 2px solid #1a1a2e;
  border-radius: 8px;
  box-shadow: 0 2px 4px rgba(0,0,0,0.4);
  z-index: 12;                          /* above the bunny (z-index 10) */
  pointer-events: none;
  transform: translate(-50%, -100%);    /* center horizontally on anchor; sit ABOVE it */
  transition: none;                     /* snap with bunny — NO transition (lesson from E1) */
  user-select: none;
}

/* Pulse on value-change */
.bunny-score-badge.pulse {
  animation: scorePulse 220ms cubic-bezier(0.34, 1.56, 0.64, 1);
}
@keyframes scorePulse {
  0%, 100% { transform: translate(-50%, -100%) scale(1); }
  50%      { transform: translate(-50%, -100%) scale(1.18); }
}
```

```js
function positionBunnyScoreAt(gx, gy) {
  const cs = getComputedStyle(elBoard);
  const cell = parseFloat(cs.getPropertyValue('--cell'));
  const gap  = parseFloat(cs.getPropertyValue('--gap'));
  // Anchor: top-center of the cell occupied by the bunny
  const cx = gx * (cell + gap) + (cell * 0.5);
  const cy = gy * (cell + gap) + 2;   // 2px buffer above cell top edge
  elBunnyScore.style.left = cx + 'px';
  elBunnyScore.style.top  = cy + 'px';
}

function updateBunnyScore(value) {
  elBunnyScore.textContent = String(value);
  // Pulse on change
  elBunnyScore.classList.remove('pulse');
  void elBunnyScore.offsetWidth;        // force reflow so animation restarts
  elBunnyScore.classList.add('pulse');
}

// Hook into gameState.value setter / wherever the running total is mutated
// Call positionBunnyScoreAt(newX, newY) at the same moment positionBunnyAt(newX, newY) is called.
// Call updateBunnyScore(newValue) after every operator-trigger.
```

**Removal of the top RESULTAT row:**

- Delete the `<div id="hudResult">` element (or whatever ID the row uses) from the DOM
- Delete `.result-row`, `#hudResult`, `#resultLabel`, `#resultVal` CSS rules
- Delete the JS that updates `#resultVal.textContent`
- Keep `ui.result` dict key (it's not user-facing anymore but might be reused; cheaper than re-adding later)
- Update e2e-features.mjs assertions: any test that checks for "RESULTAT" text presence on screen should be removed or replaced with an assertion that the `.bunny-score-badge` shows the expected number

**Layout consequence:** the area where RESULTAT used to be is now empty. Either:
- Tighten the top spacing so the gameboard sits higher and the user gets more vertical space
- Or leave a small breadcrumb/title there (e.g., the existing "TORBEN · Tilfældig · SVÆR" line) — currently that's below RESULTAT; promote it to fill the freed space

Pick whichever is cleaner visually. Document the choice in the PR description.

**Edge cases for the score badge:**

- **Negative values:** "-5" should fit comfortably. Test with -25, -99.
- **3-digit values:** "100", "999" should still fit. If too wide, reduce font-size by one step at this range via JS.
- **Initial spawn:** position the badge from the start of the level — no animation from corner 0,0.
- **Level transitions:** when loading a new level, snap the badge to the new start position without transitioning.
- **Resize:** on viewport change, re-call positionBunnyScoreAt with current coordinates.
- **Win celebration:** when level is won, the badge should still show the (now-target) value — it doesn't disappear.

**Acceptance for G2:**
- No RESULTAT row above the gameboard
- A `.bunny-score-badge` element is visible above the bunny avatar's cell at all times during play
- Badge position tracks the bunny on every move (verified via e2e: screenshot before move + after move, badge X-Y delta matches bunny X-Y delta)
- Badge displays the current `gameState.value`; updates pulse when value changes
- Readable on 320×568 viewport at standard glance distance — verify with the same metric we used for the RESULTAT row (clamp font-size yields ~14-16px at that viewport)
- Top of the gameboard area no longer has the RESULTAT line cluttering it

### G3 — Add debug-assets/ to .gitignore

One-line chore. Append to `.gitignore`:

```
# Debug evidence (videos, screenshots, comparison images) — cross-session communication
debug-assets/
```

The folder itself stays unversioned. The Bunny.mp4 currently inside it should NOT be committed.

Verify with `git status`: after the .gitignore change, `debug-assets/Bunny.mp4` should not appear as a tracked or untracked file in `git status`.

Also add a `debug-assets/README.md` (gitignored — won't show up in commit, but lives on disk for future sessions to find) describing the folder's purpose:

```markdown
# debug-assets/ — local-only

This folder is for cross-session visual debugging:
- Video captures of bugs on deployed builds
- Screenshots showing UI regression
- Before/after comparisons during design iteration
- ffmpeg-extracted frames from video evidence

Files here are NOT committed (see .gitignore).
Reference them in iteration prompts when filing playtest issues.
```

## Implementation order

1. `git checkout main && git pull --ff-only origin main`
2. `git checkout -b feature/iter-9-score-follows-bunny-and-split-fix`
3. **G3 first** (smallest, unblocks): add `.gitignore` entry, create `debug-assets/README.md`, verify `git status` is clean re: debug-assets
4. **G1 diagnosis phase** — watch video, runtime probes, form hypothesis, document findings in PR description draft
5. **G1 fix** — implement targeted change based on diagnosis
6. **G2 implementation** — score badge + remove top RESULTAT row
7. Run `npm run build` + full e2e suite — all must pass
8. Bump `package.json` to `3.5.0`
9. `node scripts/deploy.mjs`
10. Self-review via `/review`
11. Commit, push, open PR with detailed description (including G1 diagnosis findings)
12. Wait for CI + user approval, squash merge

## Per-task deploy

G1 and G2 both modify runtime; G3 is repo plumbing. Single deploy at end of iteration:

1. `npm run build`
2. Set `package.json` version to `3.5.0`
3. `node scripts/deploy.mjs`
4. Verify `deploy/3.5.0/index.html` exists and `deploy/latest/` resolves
5. Include `index.html`, `package.json`, `deploy/3.5.0/`, `.gitignore`, test changes, and source changes in the PR

## Acceptance

1. Watched video in `debug-assets/Bunny.mp4` (via multimodal or ffmpeg-extracted frames); diagnosis is grounded in actual observation, not theory
2. Bunny no longer splits across cells during any move direction (verified via e2e screenshot regression test + user playtest on iPhone SE viewport)
3. No RESULTAT row above the gameboard; the area is either removed or repurposed cleanly
4. `.bunny-score-badge` floating badge displays current value above the bunny, snaps with bunny on move, pulses on value change
5. Badge readable on 320×568 viewport across all value ranges (-99 to 999)
6. `.gitignore` excludes `debug-assets/`; `git status` doesn't show video file
7. `debug-assets/README.md` exists locally (not committed) describing folder purpose
8. All unit + e2e tests pass; new G1 split-regression test added; G2 score-follows-bunny test added
9. `package.json` version is `3.5.0`; `deploy/3.5.0/index.html` exists
10. Self-review has no blocking issues before commit

## Done signal

Append to `verification.md`:

````markdown
## Iteration 9 — score-follows-bunny + video-driven split fix (date)

| # | Fix | Status |
|---|-----|--------|
| G1 | Bunny split-bug, video-diagnosed and fixed: <actual root cause goes here> | OK |
| G2 | RESULTAT row removed; floating .bunny-score-badge tracks bunny on every move | OK |
| G3 | debug-assets/ added to .gitignore; README created (not committed) | OK |

Deploy: 3.5.0 → deploy/3.5.0/
PR: feature/iter-9-score-follows-bunny-and-split-fix → main
````

Then write `DONE` as the last non-empty line.

## Standing rule reinforcement

The split-bug saga (B2 → B9 → E1 → G1) is a textbook lesson. Add this to `CLAUDE.md` "Lessons learned" section (or create one if absent):

> **Runtime probes beat reviewer diagnosis.** When a third-party reviewer (Codex)
> or the iteration author proposes a fix for a runtime bug, the agent implementing
> the fix MUST verify the diagnosis against the actual running code before
> implementing. Two iterations on the split-bug (B9 scale tightening, E1 hoist
> rename) failed because the reviewer's diagnosis didn't match what runtime probes
> showed. The pattern: a plausible-sounding root cause produces a plausible-sounding
> fix that doesn't address the actual symptom. Cure: always run a probe before
> writing the fix. If the probe contradicts the spec, push back in chat and
> request a revised spec — do NOT implement a fix you have reason to doubt.

START NOW.
