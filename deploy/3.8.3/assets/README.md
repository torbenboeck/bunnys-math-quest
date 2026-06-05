# Assets — Bunny's Math Quest

Static assets shipped with each deployment of the game. The build pipeline
(`scripts/deploy.mjs`) copies this entire directory into every
`deploy/<version>/assets/` folder.

## Files

| File | Dimensions | Role |
|------|-----------|------|
| `bunny-spritesheet.png` | 1536 × 1024 px | 10-frame horizontal sprite strip for the player bunny |

## `bunny-spritesheet.png`

Horizontal sprite strip with **10 equal-width frames** (each frame ≈ 153.6 px
wide × 1024 px tall, though the bunny art occupies only the central
horizontal band — roughly the middle 40-50% of each frame's height).

### Frame map (left → right, 0-indexed)

| # | State | Used for |
|---|-------|----------|
| 0 | Side-facing idle, looking left | `facing = "L"` idle pose |
| 1 | Front-facing, eyes-down (shy) | `facing = "D"` breath frame B (or pose B) |
| 2 | Front-facing, neutral | `facing = "D"` breath frame A (or pose A) |
| 3 | Hop apex (mid-air, curled body) | Move-in-progress, apex |
| 4 | Hop landing / forward lean | Move-in-progress, transition |
| 5 | Happy small (eyes closed smile) | Post-move success, mild reward |
| 6 | Celebration with sparkles | Win-screen idle |
| 7 | Happy mouth-open, flag raised | Win-screen alt frame |
| 8 | Front-facing happy | Tutorial / menu hover |
| 9 | Side-facing idle, looking right | `facing = "R"` idle pose |

`facing = "U"` reuses frame 2 or 8 (no back-view exists by design).

### Render approach

- Load once at game start (`<img>` element + `load` event)
- Slice via canvas `ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)` or
  via `<img>` with `object-fit: none` + dynamic `object-position`
- Always apply `image-rendering: pixelated` to preserve crisp pixel edges
- Frame width in source pixels: `img.naturalWidth / 10` (allow for sub-pixel
  rounding by using floor or canvas drawImage with float sx)

### Score overlay on the flag

The red flag occupies approximately the right 30-35% of each frame, vertically
centered. The flag stays roughly in the same position across all frames (small
tilt variance in celebration frames 6-7 is acceptable).

Render the current value as a DOM element positioned absolutely over the
flag area. See `docs/bunny-reference.md` for the suggested CSS.

### Fallback

If `bunny-spritesheet.png` fails to load (missing, network error, file://
restriction in some browsers), the game falls back to the existing SVG bunny
defined inline in `src/index.src.html`. Tests cover both code paths.

### Future frames (not in this strip)

- Crouch-before-jump
- Tail wiggle
- Eye-blink (could be cobbled from frames 1-2 swap)
- Direction-change preparation

When adding new frames, append to the right of the existing strip and update
this README + `docs/bunny-reference.md` together.

## License / attribution

Artwork created by the project owner specifically for Bunny's Math Quest.
No external attribution required.
