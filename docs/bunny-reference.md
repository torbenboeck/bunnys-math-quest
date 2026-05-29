# Bunny — Visual Reference

## Current sheet (Iteration 5) — 7-frame bandana bunny, aspect-preserving render

The live `assets/bunny-spritesheet.png` is a **7-frame** horizontal strip (1536×1024;
each frame ≈219×1024, a tall portrait frame with the bunny in the central band). The
**iteration-5 art** shows the bunny wearing a **red bandana around her neck and carries no
flag** (the running value lives in the `RESULTAT` row, not on the sprite). It kept the exact
pixel layout of the previous 7-frame sheet, so the frame map below is unchanged. Frame count
**cannot** be inferred from dimensions alone (the retired 10-frame sheet was the same pixel
size); `inferFrameCount()` returns 7 for the live sheet (and 8 only for a future ideal
1024×128 compact sheet) — effectively a hardcoded constant, which is fine.

**Frame map (0-indexed) — matches `spriteFrameIndex()`:**

| Frame | Pose (bandana art) | Game state |
|-------|------|-----------|
| 0 | Side facing LEFT, calm idle | `facing = "L"` idle A (and `"R"` via mirror) |
| 1 | Side facing LEFT, alternate breath pose | `facing = "L"` idle B (breath cycle) |
| 2 | Front-facing, neutral happy | `facing = "D"`/`"U"` idle A |
| 3 | Front-facing, blink / eyes closed | `facing = "D"`/`"U"` idle B (breath) |
| 4 | Front-facing, soft smile | move-in-progress / hop apex |
| 5 | Front-facing, big smile | win-screen frame A |
| 6 | Front-facing celebration + sparkles | win-screen frame B (loop 5→6→5→6) |

**R-facing** has no dedicated frame: render frame 0/1 and apply a horizontal mirror
(`ctx.scale(-1,1)` on the canvas, equivalent to CSS `transform: scaleX(-1)`) — there is no
right-facing frame in the sheet, this is intentional.

**Render rules (current — iteration 4 / A1 "no head clip" crop):**

1. **Canvas pixel buffer = display size × devicePixelRatio (DPR capped at 2)** — never the
   source frame size. Sizing the buffer to the frame and CSS-stretching to the cell is what
   squashed the bunny into a flat smear.
2. **Source crop tightened in BOTH axes** when `frameW/frameH < 0.5` (tall frame), via the
   `SPRITE_CROP` constant in `src/index.src.html`:
   `sy = 0.30·H`, `sh = 0.42·H` (vertical band) **and** `sx += 0.08·W`, `sw = 0.84·W`
   (trim the side padding) so the bunny dominates the crop.
3. **Contain-fit, bottom-anchored, horizontally centered**:
   `scale = min(bufW/sw, bufH/sh)`, `dw = sw·scale`, `dh = sh·scale`, `dx = (bufW−dw)/2`,
   `dy = bufH−dh` (feet on the floor). `Math.min` (contain) guarantees the whole crop fits,
   so her **ears are never clipped**. With a roughly square cell the tall crop is
   height-limited, so she still fills ~100% of cell height (`dh/bufH ≈ 1.0`).
   - **History:** iteration 3.2 (P2) used cover-fit (`Math.max`, crop `0.28/0.50`) to make
     her look big, but that zoomed past the cell on the long axis and cut off her head on
     narrow viewports (iteration-4 finding **A1**). Contain-fit + the tighter dual-axis crop
     above fixes it without shrinking her. `cqTest.bunnyHeightRatio()` exposes `dh/bufH`.
4. `imageSmoothingEnabled = false` + CSS `image-rendering: pixelated/crisp-edges`. **No
   `filter: drop-shadow` on the canvas** — it blurs pixels. Use a wrap `box-shadow` if needed.

Re-run `drawSprite()` at the end of `buildBoard()` and on `resize` (the buffer must track
the cell size). Verified on iPhone SE 2020 (320×568): the bunny fills ~100% of cell height
with feet at the bottom edge and her ears fully visible (e2e-mobile.mjs A1 height-ratio check).

**Hop animation amplitude (iteration 5 / B2).** Because the bunny is bottom-anchored with ~0
top headroom, the `@keyframes figHop` vertical lift must stay shallow or her ears get pushed
out the top of the cell on 320×568. Constraint: **max `translateY` is `-8%`** (was `-16%`,
which clipped her head). `.bunny-cell` is `overflow: visible` (with `z-index: 2`) so the small
apex overshoot pokes above the cell instead of being cropped. e2e-mobile.mjs parses the
`figHop` keyframe and asserts `|translateY| ≤ 8%` plus no overflow-clipping ancestor.

**No flag on the sprite.** The iteration-5 art wears a red bandana and carries no flag; no
score is rendered on the bunny — the running total lives in the prominent `RESULTAT` row above
the board (see iteration-3.1 F2/F8). The SVG fallback bunny (used only when the PNG can't load)
still draws a small flag bearing the value, purely as a fallback affordance.

## Historical only — DO NOT IMPLEMENT (legacy iteration-3 10-frame sheet + flag score overlay)

> Everything below describes the **retired** 10-frame sheet and the **abandoned** "score on
> the flag" overlay. The live sheet is 7 frames (see the top of this file) and the score lives
> in the `RESULTAT` row, not on the flag. Kept only as a record of the original iteration-3
> plan; none of the recipe below should be coded against.

A 10-frame horizontal sprite strip exists at `assets/bunny-spritesheet.png` (the
user provides this — save it there before running the autonomous prompt).

Each frame is approximately equal-width; total strip width / 10 = frame width.
Claude Code should detect the actual pixel dimensions by reading the file
metadata (Node `fs` + simple PNG header parse, or by sampling on canvas).

### Frame map (left to right)

| Frame | State | Use |
|------:|-------|-----|
| 1 | Side-facing idle, looking left | `facing = "L"` idle pose |
| 2 | Front-facing, eyes-down (shy) | `facing = "D"` idle pose (or breath frame B) |
| 3 | Front-facing, neutral | `facing = "D"` idle pose (or breath frame A) |
| 4 | Hop apex (mid-air, body curled) | Move-in-progress, apex of hop animation |
| 5 | Hop landing / forward lean | Move-in-progress, transition frame |
| 6 | Happy small (eyes closed smile) | Post-move success, mild reward |
| 7 | Celebration with sparkles | Win-screen idle |
| 8 | Happy mouth-open with flag raised | Win-screen alt frame |
| 9 | Front-facing happy | Tutorial / menu hover |
| 10 | Side-facing idle, looking right (mirror of frame 1) | `facing = "R"` idle pose |

`facing = "U"` reuses frame 3 or 9 (front-facing) — there is no dedicated
back-view frame; this is intentional (player rarely "looks up" mechanically).

### Rendering approach

- Use a `<canvas>` (or `<img>` with `object-fit` + `object-position`) to render
  one frame at a time, scaled with `image-rendering: pixelated` for crisp edges.
- On move: cycle frames 1 (or 10) → 4 → 5 → 3 (or 9) → idle, over ~200ms
  (matches existing hop animation cadence).
- On win: cycle frames 6 → 7 → 8 → 7 → 6 on loop.
- On operator-trigger: brief flag-pulse (CSS scale on score overlay, no frame change).
- On blocked-move: tiny x-axis shake on the canvas/img element (CSS keyframes).

### Score overlay (the flag carries the running value)

The red flag is roughly **right 30-35%, vertical middle 40-55%** of each frame
(consistent across frames, with frames 7-8 the flag tilts slightly — accept the
small misalignment, players won't notice during celebration).

Render the current value as a separate DOM element positioned absolutely over
the flag area:

```html
<div class="bunny-cell">
  <canvas class="bunny-sprite" width="..." height="..."></canvas>
  <span class="bunny-score">42</span>
</div>
```

```css
.bunny-cell { position: relative; }
.bunny-sprite { image-rendering: pixelated; width: 100%; height: 100%; }
.bunny-score {
  position: absolute;
  /* tuned per actual sprite dimensions */
  right: 12%;
  top: 42%;
  width: 22%;
  height: 16%;
  display: grid;
  place-items: center;
  font: 700 clamp(8px, 2.2vmin, 16px) 'Segoe UI', sans-serif;
  color: #ffffff;
  text-shadow: 0 1px 0 #000, 0 -1px 0 #000, 1px 0 0 #000, -1px 0 0 #000;
  pointer-events: none;
  letter-spacing: -0.5px;
}
```

Test with values 0, 1, 99, 999 — the text must fit inside the flag for all of
them. Use `font-size: clamp()` or measure width and shrink-to-fit.

### Score formatting

- Integer values only (game never has negative or fractional targets, but
  current value CAN go negative briefly mid-puzzle)
- Negative values: show with minus sign, e.g. `-5` — still fits in the flag
- Range expected in practice: -50 to 999

### What "creepy" looked like in the very first reference

The original user reference had black body fur — too dark. The new strip
(10-frame) uses cream/white body and is the correct aesthetic. Do NOT regress
to dark fur.

## Fallback if sprite asset is missing

If `assets/bunny-spritesheet.png` does not exist when the game loads:

1. Log a console warning
2. Fall back to the existing SVG bunny (`id="bunny"` in `src/index.src.html`)
3. The SVG bunny continues to work; the strip is an enhancement

The deployment artifact MUST include `assets/bunny-spritesheet.png` when present.
`scripts/deploy.mjs` copies the entire `assets/` directory if it exists.

## Future animation enhancements (NOT this iteration)

- Per-frame timing (some frames hold longer than others for natural pacing)
- Blink loop (frames 2-3 swap every ~5s)
- Tail wiggle frames (not in current strip — would need new asset)
- Crouch-before-jump (not in current strip)
