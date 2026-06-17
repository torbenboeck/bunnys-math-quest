# Assets — Bunny's Math Quest

Static assets shipped with each deployment of the game. The build pipeline
(`scripts/deploy.mjs`) copies this directory — **except `assets/_src/`** — into every
`deploy/<version>/assets/` folder, and the service-worker precache list (`build.mjs`)
is generated from the same tree, also excluding `_src/`.

> **`assets/` is ship-only, minus `assets/_src/`.** Everything outside `_src/` lands in
> every deploy and the SW precache, so keep it to the finished files the game serves at
> runtime. Authoring/source — raw masters, exports, image-gen prompts, concept files,
> style refs, design scratch — lives under `assets/_src/` (e.g.
> `assets/_src/2026-06-10-bluestar-games-logo/`) and is **never shipped**. Rule of thumb:
> if the running game doesn't load it, it belongs in `assets/_src/` (or `docs/`). See
> `docs/series-conventions.md` §3.

## Files

| File | Dimensions | Role |
|------|-----------|------|
| `bunny-spritesheet.png` | 1536 × 1024 px | 7-frame horizontal sprite strip for the player bunny (red bandana, no flag) |
| `bluestar-logo-on-dark.png` | 600 × 440 px | Bluestar Games studio logo, light ink for dark surfaces (rules-overlay credits footer) |
| `bluestar-logo-on-dark-menu.png` | 600 × 440 px | Studio logo, light ink — discreet menu-footer studio mark (iter-17 / T-303) |
| `bluestar-logo-on-dark-splash.png` | 900 × 659 px | Studio logo, light ink — launch splash on cold load (iter-17 / T-303) |
| `bluestar-logo-on-light.png` | 600 × 440 px | Bluestar Games studio logo, dark ink for light surfaces |
| `bluestar-logo-on-light-menu.png` | 600 × 440 px | Studio logo, dark ink — menu-sized light-surface variant |
| `bluestar-logo-on-light-splash.png` | 900 × 659 px | Studio logo, dark ink — splash-sized light-surface variant |
| `mystery-tile.png` | 320 × 320 px | Pixel-art mystery `?` tile, cropped to alpha bbox (3.8.9) — unopened mystery cells + the rules-legend icon (iter-19 §4) |
| `mystery-tile-opened.png` | 354 × 354 px | Pixel-art solved/done tile, cropped to alpha bbox (3.8.9) — `.done` mystery cells (iter-19 §4) |
| `icons/bunny-icon-master.png` | 1024 × 1024 px | Opaque app-icon master with the bunny mascot |
| `icons/bunny-icon-192.png` | 192 × 192 px | Derived app icon |
| `icons/bunny-icon-512.png` | 512 × 512 px | Derived app icon |
| `icons/bunny-icon-maskable-512.png` | 512 × 512 px | Derived maskable app icon with extra safe-zone padding |
| `icons/apple-touch-icon.png` | 180 × 180 px | Derived Apple touch icon |

## Mystery tiles

`mystery-tile.png` and `mystery-tile-opened.png` are pixel-art UI assets for
quiz/mystery cells. They were generated on a pure magenta `#FF00FF`
chroma-key background, then keyed to RGBA PNGs with hard 0/255 alpha so the
transparent area has no checkerboard or magenta remnants. The original 512×512
exports carried ~19% baked-in transparent margin which rendered the art inset;
since 3.8.9 the shipped files are cropped to the alpha bounding box and padded
square so the tile fills the cell like the operator tiles (sources:
`assets/_src/mystery-trim/`).

Keep future variants in the same 16-bit/SNES-style family as the bunny sprite:
chunky pixels, limited flat palette, dark pixel outline, hard edges, and
nearest-neighbour scaling.

## App icons

The `icons/` files are derived from `icons/bunny-icon-master.png`. App icons are
opaque by design because iOS icons cannot contain alpha. The master is a
front-facing pixel-art bunny with the red bandana, composited onto a flat
blue/teal game background.

## `bunny-spritesheet.png`

Horizontal sprite strip with **7 frames**. The bunny wears a **red bandana**
(the old flag-carrying art is retired). The bunny art occupies only the central
horizontal band of each frame — roughly the middle 40-50% of the height
(`SPRITE_CROP` in `src/index.src.html`).

**The 7 bunnies are NOT evenly tiled** (`naturalWidth / 7 = 219.43 px` is a
non-integer pitch and their true x-centers drift). The authoritative per-frame
crop boxes are the **measured `FRAME_X` table** in `src/index.src.html` (see the
G1 / iteration-9 comment there) — that table, not `naturalWidth / 7`, is the
source of truth for slicing. The "bunny splits in two" bug came from cropping at
the even pitch; do not reintroduce it.

### Frame map (left → right, 0-indexed) — mirrors `FRAME_X`

| # | State | Used for |
|---|-------|----------|
| 0 | Side idle A (faces left) | `facing = "L"` idle (mirrored for `"R"`) |
| 1 | Side idle B | side idle breath frame |
| 2 | Front idle A | `facing = "D"` / `"U"` idle pose A |
| 3 | Front idle B | front idle breath frame B |
| 4 | Mid-hop | shown while moving |
| 5 | Win A (eyes-closed cheer) | win-screen idle |
| 6 | Win B (waving arm + sparkles; widest) | win-screen alt frame |

`facing = "U"` reuses a front-idle frame (no back-view exists by design).

### Render approach

- Load once at game start (`<img>` element + `load` event)
- Slice via canvas `ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)` using the
  measured `FRAME_X[frame]` x/width fractions × `naturalWidth` (NOT an even pitch)
- Always apply `image-rendering: pixelated` to preserve crisp pixel edges

### Score badge (not a flag)

The running total rides in a floating **score badge** (`#bunnyScore`) pinned just
above the bunny that snaps with her on every move — it is a DOM element, not part
of the sheet. (The SVG fallback bunny still carries a small flag with the value,
used only when this PNG can't load.) See `docs/bunny-reference.md` for details.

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
