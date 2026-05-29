# Bunny's Math Quest — Iteration 5 (Bandana sprite + hop-clip fix)

## Mission

Integrate the new 7-frame bunny sprite sheet (red bandana around neck, no flag)
and fix the "bunny hops out of cell" animation clip observed in v3.3.0
playtest. Small scope, runtime-only. Single autonomous session via the PR
workflow from `iteration-3.3-prompt.md`.

`assets/bunny-spritesheet.png` has already been replaced with the new 7-frame
art (still 1536 × 1024 PNG dimensions). The art changed; the dimensions
didn't.

## Required reading

1. `CLAUDE.md`
2. `iteration-3.3-prompt.md` (PR workflow + auth-failure protocol)
3. `iteration-4-prompt.md` A1 (context for current sprite render code)
4. `src/index.src.html` — focus on:
   - `drawSprite()` function
   - `spriteFrameIndex()` function
   - `@keyframes figHop` CSS block (the source of the clipping bug)
   - `.bunny-cell`, `.bunny-sprite`, `.bunny-score` CSS + DOM
5. `docs/bunny-reference.md`

## Hard constraints

Same as iteration 4. In short:

- Edit `src/index.src.html` only; rebuild `index.html` via `npm run build`
- Preserve engine anchors, dict sync, RESERVED, migration chain
- No new runtime dependencies
- PR workflow: feature branch → self-review → push → PR → CI green → user-approval → squash merge

## Fixes (B1–B5)

### B1 — New 7-frame bandana sprite: frame map + CSS mirror for R-facing

The new sheet has 7 frames in the SAME pixel-layout as the previous 7-frame
sheet (1536 × 1024, 219.4 × 1024 per frame). The frame-count auto-detection
in `inferFrameCount()` already returns 7 for this case (`Math.abs(w-1536) < 32
&& Math.abs(h-1024) < 32` → default 7), so no code change there.

Verify and update `spriteFrameIndex()` to map states cleanly:

| Frame | Pose (new art) | Game state |
|------:|----------------|-----------|
| 0 | Side facing LEFT, calm idle | `facing === "L"` idle frame A |
| 1 | Side facing LEFT, alternate breath pose | `facing === "L"` idle frame B (cycle) |
| 2 | Front-facing neutral happy | `facing === "D"` / `"U"` idle A |
| 3 | Front-facing blink/closed eyes | `facing === "D"` / `"U"` idle B (cycle) |
| 4 | Front-facing soft smile | Move-in-progress (hop apex) |
| 5 | Front-facing big smile | Win-screen frame A |
| 6 | Front-facing celebration + sparkles | Win-screen frame B |

**R-facing:** No dedicated R-frame in the new sheet. Render frame 0 (or 1
for breath cycle) with `ctx.scale(-1, 1)` horizontal flip. This logic is
already in `drawSprite()` from iteration 4 A1 — verify it still works after
B2's animation change.

If you find `spriteFrameIndex()` returning frames that don't match the new
art (e.g., return 9 for old 10-frame logic), update it to the table above
exactly.

### B2 — Fix "bunny hops out of cell" clip (the actual playtest bug)

**Root cause:** The CSS `@keyframes figHop` translates the sprite `-16%` on
the Y axis at the 30% mark of the hop animation. The bunny is bottom-anchored
in the cell with zero top headroom, so the upward translate pushes her head
above the cell's overflow boundary → she appears 3/4 visible during the apex.

**Fix:** Two-part approach.

(a) Reduce the hop amplitude so apex stays within the cell:

```css
@keyframes figHop {
  0%   { transform: translateY(0)    scale(1, 1); }
  30%  { transform: translateY(-8%)  scale(0.92, 1.10); }  /* was -16% / .9 / 1.12 */
  62%  { transform: translateY(0)    scale(1.08, 0.92); }  /* was 1.1 / .9 */
  100% { transform: translateY(0)    scale(1, 1); }
}
```

(b) Allow visual overflow from the cell so the head can still poke up a few
pixels without being cropped:

```css
.bunny-cell {
  position: absolute;
  inset: 0;
  overflow: visible;   /* was implicitly hidden via parent or unset — make explicit */
  z-index: 2;          /* keep the bunny above adjacent cells when overflowing slightly */
}
```

Verify on iPhone SE 2020 viewport (320×568) that during a series of moves on a
6×6 board, the bunny's ears stay fully visible at every animation frame.

If the cell's PARENT container clips overflow, also set its containing element
to `overflow: visible` — trace up the DOM until clipping is resolved.

### B3 — Remove the now-unused `.bunny-score` DOM element + CSS

`.bunny-score` overlay was deprecated in iteration 3.1 F2 (score moved to top
RESULTAT row). The DOM `<span id="bunnyScore" class="bunny-score">` and its
CSS rules may still be in `src/index.src.html` as dead weight. Verify and:

1. Delete the `<span id="bunnyScore" ...>` element from the DOM
2. Delete the `.bunny-score { ... }` CSS rule
3. Delete any JS that writes to `elBunnyScore.textContent`
4. Delete `bunnyScore` exposure on `window.cqTest` if present
5. Remove `bunnyScore` from `RESERVED` in `build.mjs` (it's no longer test-driven)

Skip 1–4 individually if grep shows they're already gone.

### B4 — Documentation update

Update `docs/bunny-reference.md`:

- Change "10-frame" or "8-frame" stale mentions to "7-frame"
- Replace flag references with red bandana mention
- Document the new frame map (table from B1 above)
- Document the new hop-amplitude constraint (translateY ≤ 8% so head stays
  within cell on 320×568)
- Add a note that R-facing uses CSS mirror, not a dedicated R-frame

If `CLAUDE.md` mentions the flag carrying the score, update that too — even
historically. Find via `rg -n "flag.*score|carries her current value" CLAUDE.md`.

### B5 — Add e2e coverage for the new behaviours

In `tests/e2e-features.mjs` (or a new group within it):

- Assert `.bunny-score` element does NOT exist in DOM after page load
- Assert `RESULTAT` row IS the value display

In `tests/e2e-mobile.mjs`:

- Add a hop-clip regression test: take a screenshot mid-hop on 320×568, sample
  the pixel row at `cellTop - 2px` (just above the cell), and verify no bunny
  pixels are clipped at the boundary. Easier alternative: use `getComputedStyle()`
  on `.bunny-sprite` during animation and assert `translateY` is within the
  expected range, plus visual diff if Playwright supports it.

If the screenshot-based test is too flaky, fall back to asserting the
keyframe CSS values match B2's spec (parse the stylesheet — Playwright can
read it via `page.evaluate(() => getComputedStyle(...))`).

## Per-task deploy

B2 modifies runtime CSS in `src/index.src.html`, so bump-and-deploy IS
required. ONE deploy at the end:

1. `npm run build` (prebuild runs unit tests)
2. Edit `package.json` version: `3.3.0` → `3.4.0` (minor — visible UI/animation change)
3. `node scripts/deploy.mjs`
4. Verify `deploy/3.4.0/index.html` exists, `deploy/latest/` resolves to it
5. Include refreshed `index.html`, `package.json`, `deploy/3.4.0/`, and the
   test/doc updates in the PR

## Implementation order

1. `git checkout main && git pull --ff-only origin main`
2. `git checkout -b feature/iter-5-bandana-sprite-and-hop`
3. B1 frame map confirm/update (small)
4. B2 hop animation fix (small but careful — verify on mobile viewport)
5. B3 cleanup dead `bunny-score` code
6. B4 docs update
7. B5 e2e coverage
8. `npm run build && cd tests && node e2e-features.mjs && node e2e-play.mjs && node e2e-mobile.mjs && node e2e-serve.mjs`
9. Bump version + deploy
10. Self-review via `/review`, address blockers
11. Commit, push, open PR
12. Wait for CI + user approval, squash-merge

## Acceptance

1. New `assets/bunny-spritesheet.png` renders correctly (7 frames, bandana visible, no flag in art)
2. Frame mapping in `spriteFrameIndex()` matches the table in B1
3. R-facing produced via CSS `ctx.scale(-1, 1)` on frame 0/1; no dedicated R-frame fetched
4. During hop animation on 320×568 viewport, bunny ears remain visible (no top-clip)
5. `figHop` keyframe maximum `translateY` is `-8%` (not `-16%`)
6. `.bunny-cell` (or its ancestor) has `overflow: visible` so the hop apex isn't cropped
7. `.bunny-score` DOM element and CSS rule are absent
8. `bunnyScore` references removed from JS, `window.cqTest`, and `RESERVED`
9. `docs/bunny-reference.md` updated for 7-frame layout + bandana + hop amplitude
10. `npm run build` passes; all four e2e scripts report 0 problems
11. `package.json` version is `3.4.0`; `deploy/3.4.0/index.html` exists; `deploy/latest/` resolves to it
12. Self-review has no blocking issues before commit

## Done signal

Append to `verification.md`:

````markdown
## Iteration 5 — bandana sprite + hop-clip fix (2026-05-30)

| # | Fix | Status |
|---|-----|--------|
| B1 | New 7-frame bandana sprite map; CSS mirror for R-facing | OK |
| B2 | figHop translateY reduced to -8% + overflow:visible on cell — no more head clip on 320×568 | OK |
| B3 | Removed dead .bunny-score DOM + CSS + JS + RESERVED entry | OK |
| B4 | docs/bunny-reference.md updated for 7-frame bandana + hop amplitude | OK |
| B5 | e2e coverage for hop-clip regression + .bunny-score absence | OK |

Deploy: 3.4.0 → deploy/3.4.0/
PR: feature/iter-5-bandana-sprite-and-hop → main (squash-merged, CI green, user-approved)
````

Then write `DONE` as the last non-empty line.

START NOW.
