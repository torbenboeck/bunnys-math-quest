# Asset image-gen prompts — pixel-art, magenta chroma-key

All three assets must match the game's **pixel-art** look (same family as the bunny sprite sheet) and use
a **pure magenta `#FF00FF` background** for clean chroma-keying. Codex then keys out the magenta:
- **Mystery tiles** → magenta becomes **transparent** (save RGBA PNG).
- **App icon** → magenta is **replaced with an opaque background** (iOS icons must have **no alpha**).

General style line to include in each: *"pixel art, 16-bit/SNES-era game sprite, designed on a ~32×32
pixel grid then output at 512×512 with sharp nearest-neighbour scaling, crisp chunky pixels, limited flat
palette, hard edges, NO anti-aliasing, NO gradients, NO soft shadows."*

---

## 1. Mystery tile — the `?` cell (`assets/mystery-tile.png`)
> Pixel art, 16-bit/SNES-era game sprite, designed on a ~32×32 pixel grid then output at 512×512 with
> sharp nearest-neighbour scaling — crisp chunky pixels, limited flat palette, hard edges, no
> anti-aliasing, no gradients. A friendly **mystery game tile**: a rounded light-blue tile with a bold
> white **question mark "?"** centered on it, a couple of small sparkle pixels, thin darker-blue pixel
> outline. Cute, readable at small size. Centered, single subject, **no text other than the "?"**. Fill
> the entire background with **pure magenta `#FF00FF`** (flat, for chroma-key). Square 512×512 PNG.

## 2. Opened / done tile (`assets/mystery-tile-opened.png`)
> Same pixel-art style and constraints as above (32×32 grid → 512×512, nearest-neighbour, flat palette,
> no anti-aliasing). The **opened/solved** version of the mystery tile: a teal-green rounded tile with a
> bold white **checkmark "✓"** (or a small opened treasure/gift with sparkle pixels), thin darker pixel
> outline — clearly reads as "done". Centered, single subject. Fill the entire background with **pure
> magenta `#FF00FF`**. Square 512×512 PNG. *(Keep it visually consistent with tile #1 so they read as the
> closed/open pair.)*

## 3. App icon — pixel-art bunny (`assets/icons/bunny-icon-master.png`)
> Pixel art, 16-bit/SNES-era game sprite, designed on a ~64×64 pixel grid then output at **1024×1024**
> with sharp nearest-neighbour scaling — crisp chunky pixels, limited flat palette, hard edges, no
> anti-aliasing, no gradients. A single cute **rabbit mascot, front-facing**, wearing a **small red
> bandana** around its neck, big friendly eyes, matching the in-game pixel bunny. Centered with comfortable
> margin so the whole bunny sits inside the middle ~80% (icon safe zone). **No text, no numbers, no
> border.** Fill the entire background with **pure magenta `#FF00FF`** (flat). Square 1024×1024 PNG.
>
> *(After keying: Codex composites the bunny onto an **opaque** background — a flat blue/teal game color
> or simple two-tone — because app icons can't be transparent. Then I derive 192 / 512 / 512-maskable /
> 180 / 1024 from that master.)*

---

### Notes for Codex cleanup
- Key on pure `#FF00FF`; expand the key by ~1px to remove magenta fringe pixels (but keep hard pixel edges —
  do **not** anti-alias the result).
- Tiles: export RGBA with transparent background, 512×512, replace the existing `assets/mystery-tile.png`
  and `assets/mystery-tile-opened.png`.
- Icon: export the keyed bunny, composite onto the opaque icon background, save the 1024 master to
  `assets/icons/bunny-icon-master.png` (then the size set is derived).
