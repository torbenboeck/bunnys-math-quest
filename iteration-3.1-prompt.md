# Bunny's Math Quest — Iteration 3.1 (Polish & Feedback Fixes)

## Mission

Iteration 3 shipped (v3.0.0). User has playtested on desktop. This iteration
addresses 8 specific issues found during playtest. Single autonomous session,
NO Ralph loop. Read this file, fix everything, deploy a new version.

## Required reading

1. `CLAUDE.md` — project context
2. `src/index.src.html` — current state (the only source file you edit)
3. `dict-da-dk.md`, `dict-en-us.md`, `dict-de-de.md` — UI string source of truth
4. `tasks.md` — append a `## Iteration 3.1` section if you want to track
5. `docs/bunny-reference.md` — sprite render approach

## Hard constraints

- Edit `src/index.src.html` only. Never edit `index.html`.
- Tests must stay green at end. Add new tests where behaviour changes.
- Dict `.md` files and `INLINE_DICTS` must stay byte-equivalent for all locales.
- No new runtime dependencies.

## Fixes (F1–F8 — all required before deploy)

### F1 — Menu copy changes

Update these UI strings in all 3 dict `.md` files AND in `INLINE_DICTS`:

| Key | da-DK (NEW) | en-US (NEW) | de-DE (NEW) |
|-----|-------------|-------------|-------------|
| ui.modeCampaign | Kampagne | Campaign | Kampagne |
| ui.descCampaign | Tag på et matematisk eventyr | Go on a math adventure | Auf ein Mathe-Abenteuer gehen |
| ui.modeEndless | Tilfældig | Random | Zufällig |
| ui.descContinue | Fortsæt hvor du slap | Continue where you left off | Weiter wo du aufgehört hast |

Leave `ui.descEndless` and `ui.descDaily` unchanged. Verify dict-sync unit test
still passes (UI keyset identical across locales).

### F2 — Replace "JEG ER: X" with prominent "RESULTAT: X" display (flag becomes decorative only)

**Design decision (post-playtest):** The flag-as-score concept was abandoned —
the flag is too small in any sprite that fits a mobile cell to render a 1-3
digit number legibly. The flag stays as part of the bunny sprite (decorative,
narrative cue that she carries something), but **the score is rendered as a
prominent text display at the top of the play view**, not on the flag.

Replace the `JEG ER: <value>` HUD row with a new row using the dict key
`ui.result`:

- Visual: large bold text, centered above the board. Color uses brand accent
  (gold/yellow `#e8b04a` for the number; off-white for the label)
- Font size: `clamp(22px, 6vmin, 40px)` — bigger than other HUD lines
- Layout position: directly above the gameboard, replacing where "JEG ER" was

Dict updates (add new key, keep old):

| Key | da-DK | en-US | de-DE |
|-----|-------|-------|-------|
| ui.result | RESULTAT | RESULT | ERGEBNIS |

`ui.iAm` is retained in dicts (do not delete) but is no longer rendered in-game.

Update any e2e test that asserted on "JEG ER" / "I AM" / "ICH BIN" presence to
assert on "RESULTAT" / "RESULT" / "ERGEBNIS" instead.

### F3 — Remove WASD / arrow control hint footer

The footer line currently shown at the bottom of the play screen reading
something like `⌨ WASD / ↕ ← → · 👆` must be removed entirely. Controls are
communicated via the tutorial speech bubbles (F4), not a persistent footer.

Strip from DOM + CSS. No tooltip, no help button — clean.

### F4 — Tutorial: speech bubbles from the bunny (replaces modal popups)

Replace the iteration-3 modal popup tutorial with **speech-bubble overlays**
that visually emanate from the bunny on the board.

Three sequential bubbles:

1. Device-variant text:
   - touch: `tutorial.move.touch` — "Tryk på en celle ved siden af mig for at flytte"
   - pointer: `tutorial.move.pointer` — "Klik på en celle ved siden af mig — eller brug piletasterne"
2. `tutorial.flag` — "Mit flag viser dit tal. Gå på de gule felter for at ændre det."
3. `tutorial.goal` — "Nå målet med det rigtige tal på mit flag!"

(Update existing tutorial dict keys to match these phrasings — first-person
"mig / mit" instead of "kaninen / kaninens", because they're spoken by the
bunny.)

Visual style for each bubble:

- White rounded rectangle (8px border-radius), thin dark navy border (1px #1a1a2e)
- Subtle drop shadow for depth
- Small triangular tail pointing toward the bunny (CSS clip-path or SVG triangle)
- Tail anchored at bunny's head/mouth area
- Position bubble above-right of bunny (or above-left if no room — auto-flip)
- Bubble text: ~13–16px, dark navy, comfortable line height
- Small "Næste" button bottom-right of bubble (3rd bubble = "Færdig")
- Small "Spring over" link bottom-left of first bubble only

Behavior:

- Triggered on entering Kampagne level 1 ONLY when `localStorage['bunnys-math-quest-tutorial-seen']` is absent
- Click outside bubble: no dismiss (must use Næste / Færdig / Spring over)
- Last bubble's "Færdig" or first bubble's "Spring over" sets the localStorage key to `"1"`
- Bubbles do not block the bunny from being seen (positioned to the side)

Add new dict keys (NEW):

| Key | da-DK | en-US | de-DE |
|-----|-------|-------|-------|
| tutorial.move.touch | Tryk på en celle ved siden af mig for at flytte | Tap a cell next to me to move | Tippe auf eine Zelle neben mir um zu ziehen |
| tutorial.move.pointer | Klik på en celle ved siden af mig — eller brug piletasterne | Click a cell next to me — or use the arrow keys | Klicke auf eine Zelle neben mir — oder benutze die Pfeiltasten |
| tutorial.flag | Mit flag viser dit tal. Gå på de gule felter for at ændre det. | My flag shows your number. Step on yellow cells to change it. | Meine Flagge zeigt deine Zahl. Tritt auf gelbe Felder um sie zu ändern. |
| tutorial.goal | Nå målet med det rigtige tal på mit flag! | Reach the goal with the right number on my flag! | Erreiche das Ziel mit der richtigen Zahl auf meiner Flagge! |
| tutorial.next | Næste | Next | Weiter |
| tutorial.done | Færdig | Done | Fertig |
| tutorial.skip | Spring over | Skip | Überspringen |

(Some of these may already exist — keep idempotency, don't duplicate.)

### F5 — Tutorial re-trigger from menu + reset for next playtest

The "Vis introduktion igen" link already exists in the start-menu footer. Verify
that clicking it:

1. Removes `localStorage['bunnys-math-quest-tutorial-seen']` (use `removeItem`)
2. Optionally redirects to Kampagne level 1 immediately, or just shows a small
   confirmation "Introduktion vises næste gang du starter Kampagne" / "Intro will
   show next time you start the Campaign" / "Anleitung wird beim nächsten Start
   der Kampagne gezeigt"

Add the confirmation as new dict keys `tutorial.replayConfirm.{da,en,de}`.

**Force tutorial ON for next playtest:** as part of the iteration 3.1 deploy
process, manually clear `localStorage['bunnys-math-quest-tutorial-seen']` in the
user's browser by adding a one-time auto-reset on version bump:

- New localStorage key: `bunnys-math-quest-last-tutorial-version`
- On page load: if stored value !== current `window.BMQ_VERSION` AND the
  current version is `3.1.0`, then `removeItem('bunnys-math-quest-tutorial-seen')`
  and set `bunnys-math-quest-last-tutorial-version = BMQ_VERSION`
- Hardcode the version check to `3.1.0` (one-time mechanism for this fix)

This ensures the user sees the new bubble tutorial on the next test without
manually clearing storage.

### F6 — Back-to-menu and restart buttons anchored to the gameboard

Currently both icons sit at the viewport edge (top-left of page), which is
awkward on mobile. Anchor them to the **gameboard corners** instead:

- Back-to-menu icon: top-left of the gameboard container (just inside or
  slightly overlapping the board's top-left corner)
- Restart icon: top-right of the gameboard container
- Both move with the board when it re-flows for different viewports
- Visual size: ~28×28 px icon, ≥44×44 px touch target (with transparent padding)
- Styling: semi-transparent dark background circle (`rgba(15, 15, 26, 0.7)`)
  with the icon in white, hover slightly brightens

Implementation: position both icons inside the same flex/grid container as the
board, using `position: absolute` relative to the board container, with
`top: -14px; left: -14px;` (and `right: -14px;` for restart) so they straddle
the corner edge.

### F7 — Sprite render: CRITICAL bug fix + 7-frame layout + bottom-anchor

**Diagnosis of the v3.0.1 "flat bunny" bug.** The current code in `src/index.src.html`
(approx. line 877-908) does this:

```js
// BROKEN — produces a flat horizontal smear:
spriteFW = Math.floor(img.naturalWidth / SPRITE_FRAMES);  // 154
spriteFH = img.naturalHeight;                              // 1024
elBunnySprite.width  = spriteFW;                          // canvas buffer = 154
elBunnySprite.height = spriteFH;                          // canvas buffer = 1024

// CSS forces .bunny-sprite { width:100%; height:100% } so the 154×1024 buffer is
// CSS-stretched to cell dimensions (e.g. 80×80) — vertical squash 12.8×, horizontal
// squash 1.9× → bunny becomes a flat horizontal smear.

ctx.drawImage(img, fi*spriteFW, 0, spriteFW, spriteFH, 0, 0, spriteFW, spriteFH);
// No aspect preserve, no crop, no centering, no bottom-anchor.
```

**The fix has THREE essential elements:**

1. **Canvas pixel buffer must match the displayed cell size**, not the source frame
   size. Otherwise CSS-stretching destroys aspect ratio. Use `devicePixelRatio` (cap at 2)
   for crisp rendering on retina.
2. **Crop the source vertically** to the central band where the bunny actually sits
   (skip the empty top and bottom of the tall ChatGPT frame).
3. **Use aspect-preserving drawImage** with bottom-anchor (feet sit on cell floor) and
   horizontal centering.

**Replace the broken code with this implementation:**

```js
const SPRITE_FRAMES = inferFrameCount();   // dynamic, see below
let spriteImg = null, spriteLoaded = false, spriteFW = 0, spriteFH = 0;

function inferFrameCount(img){
  if(!img) return 7;                       // default for new ChatGPT sheet
  const w = img.naturalWidth, h = img.naturalHeight;
  if (Math.abs(w - 1536) < 32 && Math.abs(h - 1024) < 32) return 10;  // original
  if (Math.abs(w - 1024) < 32 && Math.abs(h - 128)  < 32) return 8;   // ideal compact
  return 7;                                                            // ChatGPT sheet
}

function loadSprite(){
  const img = new Image();
  img.onload = () => {
    if(!img.naturalWidth) return;          // fall back to SVG
    spriteImg = img;
    const frames = inferFrameCount(img);
    spriteFW = img.naturalWidth / frames;
    spriteFH = img.naturalHeight;
    spriteLoaded = true;
    document.getElementById("bunny").classList.add("hidden");
    elBunnySpriteWrap.classList.remove("hidden");
    drawSprite();
  };
  img.onerror = () => { spriteLoaded = false; };
  img.src = "assets/bunny-spritesheet.png";
}

function drawSprite(){
  if(!spriteLoaded) return;
  const wrap = elBunnySpriteWrap;
  const cssW = wrap.clientWidth, cssH = wrap.clientHeight;
  if(!cssW || !cssH) return;               // not laid out yet

  // (1) Canvas pixel buffer matches display size × DPR (cap DPR at 2)
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bufW = Math.round(cssW * dpr);
  const bufH = Math.round(cssH * dpr);
  if(elBunnySprite.width !== bufW || elBunnySprite.height !== bufH){
    elBunnySprite.width = bufW;
    elBunnySprite.height = bufH;
  }

  const ctx = elBunnySprite.getContext("2d");
  ctx.imageSmoothingEnabled = false;        // crisp pixel art, no blur
  ctx.clearRect(0, 0, bufW, bufH);

  // (2) Source crop: keep only the central band where the bunny actually sits
  const fi = spriteFrameIndex();
  let sx = fi * spriteFW, sy = 0, sw = spriteFW, sh = spriteFH;
  if(spriteFW / spriteFH < 0.5){
    // Tall frame (lots of empty top/bottom): crop to central ~65%
    sy = Math.round(spriteFH * 0.20);
    sh = Math.round(spriteFH * 0.65);
  }

  // (3) Aspect-preserving fit, bottom-anchored, horizontally centered
  const scale = Math.min(bufW / sw, bufH / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = (bufW - dw) / 2;               // center horizontally
  const dy = bufH - dh;                     // bottom-anchor (feet on floor)

  // R-facing: horizontal flip (no dedicated mirror frame in 7-sheet)
  if(gameState.facing === "R"){
    ctx.save();
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(spriteImg, sx, sy, sw, sh, 0, 0, dw, dh);
    ctx.restore();
  } else {
    ctx.drawImage(spriteImg, sx, sy, sw, sh, dx, dy, dw, dh);
  }
}

// Re-render on viewport resize (canvas buffer needs to track cell dimensions)
window.addEventListener("resize", () => { if(spriteLoaded) drawSprite(); });
// And re-render after buildBoard() finishes (cell sizes just changed)
// — call drawSprite() at the end of buildBoard
```

**CSS update — remove the drop-shadow filter** (it adds subpixel blur to pixel art):

```css
.bunny-sprite{
  position:absolute; inset:0; width:100%; height:100%;
  image-rendering: pixelated;
  image-rendering: crisp-edges;            /* fallback for Firefox */
  /* DELETE: filter: drop-shadow(...); — blurs pixels, makes bunny look soft */
}
```

If you want a shadow, render it via a separate `box-shadow` on the wrap div (which won't blur the pixels), not via `filter` on the canvas.

**Frame map (7-frame ChatGPT sheet, 0-indexed):**

| Frame | Pose | Game state |
|-------|------|-----------|
| 0 | Side facing LEFT, calm | `facing = "L"` idle frame A |
| 1 | Side facing LEFT, alternate pose | `facing = "L"` idle frame B (breath cycle) |
| 2 | Front, neutral happy | `facing = "D"` / `"U"` idle frame A |
| 3 | Front, blink / eyes closed | `facing = "D"` / `"U"` idle frame B |
| 4 | Front, soft smile | Move-in-progress / mid-hop |
| 5 | Front, big smile | Win-screen frame A |
| 6 | Front, celebration with sparkles + raised paws | Win-screen frame B |

`spriteFrameIndex()` updated mapping (replace existing function):

```js
function spriteFrameIndex(){
  if(gameState.status === "won"){
    const seq = [5, 6, 5, 6];
    return seq[animTick % seq.length];
  }
  if(performance.now() < moveAnimUntil) return 4;   // mid-hop
  const f = gameState.facing;
  if(f === "L" || f === "R") return (Math.floor(animTick / 2) % 2) === 0 ? 0 : 1;
  return (Math.floor(animTick / 2) % 2) === 0 ? 2 : 3;
}
```

**No score is rendered on the flag.** The flag is purely decorative (the bunny carries
it because it's part of her identity, but the score lives at the top of the play view
per F2). Remove the `.bunny-score` overlay span from the DOM and the related
`elBunnyScore.textContent = ...` updates.

**Sanity check (must hold after fix):** when running on iPhone SE 2020 (320×568) with
a 6×6 board, the bunny sprite must visually fill at least 60% of the cell's height,
with feet touching the cell's bottom edge. If it doesn't, the crop bounds (sy, sh)
or the aspect math is wrong — investigate before declaring done.

Update `docs/bunny-reference.md` to reflect the 7-frame layout, CSS-mirror approach
for R-facing, and the canvas-buffer-equals-display-size rule.

**New sheet:** `assets/bunny-spritesheet.png` has been replaced. The new sheet
has **7 frames** in horizontal arrangement (not 8 — ChatGPT's image gen could
not reliably produce 8 equal tiles, so we standardize on 7). The bunny content
sits in the central horizontal band of the sheet; significant empty space
above and below the bunny in each frame is expected and handled via crop +
aspect-preserving render below.

**Frame map (new sheet, 0-indexed):**

| Frame | Pose | Game state |
|-------|------|-----------|
| 0 | Side facing LEFT, calm | `facing = "L"` idle |
| 1 | Side facing LEFT, alternate pose / slightly different | `facing = "L"` idle frame B (breath cycle) |
| 2 | Front, neutral happy | `facing = "D"` (or `"U"`) idle frame A |
| 3 | Front, blink / eyes closed | `facing = "D"` idle frame B (breath cycle) |
| 4 | Front, soft smile | Move-in-progress / mid-hop |
| 5 | Front, big smile | Win-screen frame A |
| 6 | Front, celebration with sparkles + raised paws | Win-screen frame B |

**R-facing rendering (no dedicated frame):** Use CSS `transform: scaleX(-1)`
on frame 0 (or frame 1) to produce right-facing pose. The renderer's facing
state machine maps `facing === "R"` → render frame 0 with horizontal flip
applied.

**(a) Auto-detect frame count (robust to future sheets):**

On image load, infer frame count from heuristic + manifest:

```js
function inferFrameCount(img) {
  const w = img.naturalWidth, h = img.naturalHeight;
  // Known sheets table (extend over time)
  const known = [
    { w: 1024, h: 128, count: 8 },           // ideal compact sheet
    { w: 1536, h: 1024, count: 10 },          // original sheet (iteration 2)
    // current sheet: ~1500-ish × ~1000-ish from ChatGPT — use 7 frames
  ];
  for (const k of known) {
    if (Math.abs(w - k.w) < 32 && Math.abs(h - k.h) < 32) return k.count;
  }
  // Default: assume 7 frames (current sheet)
  return 7;
}
```

If easier: just hardcode `const FRAME_COUNT = 7;` as a constant, with a
comment that the value depends on the asset. Auto-detection is nice-to-have,
not critical.

**(b) Render with aspect-preserving "contain" + bottom-anchor:**

```js
// Source: full frame from the strip
const frameW = img.naturalWidth / FRAME_COUNT;
const frameH = img.naturalHeight;
const sx = frameIndex * frameW, sy = 0, sw = frameW, sh = frameH;

// Destination: scale-to-fit inside cell, preserve aspect, anchor bottom
const cellW = cell.clientWidth, cellH = cell.clientHeight;
const scale = Math.min(cellW / sw, cellH / sh);
const dw = sw * scale, dh = sh * scale;
const dx = (cellW - dw) / 2;
const dy = cellH - dh; // bottom-anchor so feet sit on cell floor

// Optional horizontal flip for R-facing
if (gameState.facing === "R") {
  ctx.save();
  ctx.translate(dx + dw, dy);
  ctx.scale(-1, 1);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  ctx.restore();
} else {
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}
```

**(c) Vertical crop for tall frames (optional polish):** if `frameW / frameH < 0.5`
(frames much taller than wide — i.e., the new ChatGPT sheet has lots of empty
space above/below the bunny), apply a vertical crop to focus on the central
band:

```js
if (frameW / frameH < 0.5) {
  // Crop to central 60% vertically
  sy = frameH * 0.2;
  sh = frameH * 0.6;
}
```

This makes the bunny larger in the cell when the source has wasted vertical
space. Skip for square or short frames.

**No score is rendered on the flag.** The flag is purely decorative as part of
the sprite. Score lives at the top of the play view per F2.

Update `docs/bunny-reference.md` to reflect the 7-frame layout and the CSS
mirror approach for R-facing.

### F8 — Polish the top-bar "RESULTAT" display

(F2 already specifies the new RESULTAT row replacing JEG ER. This section
ensures it is polished and works across viewports.)

Implementation:

- Row layout: `RESULTAT: <number>` on one line, centered above the board
- Label color: off-white `#e0e0e8`, letter-spacing slightly increased
- Number color: gold/yellow brand accent `#e8b04a`, bold (700 weight)
- Number font-size: `clamp(28px, 7vmin, 48px)` — visibly the BIGGEST element
  on the play view (more prominent than mode/level breadcrumb)
- Label font-size: `clamp(14px, 3vmin, 20px)` — smaller than the number
- Pulse animation on value change: number scales `1.0 → 1.15 → 1.0` over 200ms
  with `cubic-bezier(0.34, 1.56, 0.64, 1)` for a satisfying snap
- Negative values render with minus sign (`-25`); same font + color treatment

Mobile (320×568): row remains a single line; if `RESULTAT: -999` is too wide,
allow label to wrap above the number on extra-narrow viewports via flex-column
fallback at `@media (max-width: 360px)`.

Remove all "score on flag" rendering code from the sprite render path —
sprite is decorative-only as established in F7.
- For negative values: minus sign included in width budget — verify -25 to -99 fit

Verify legibility at 320×568 viewport (iPhone SE safe area). If the current
sprite still makes it hard to read (flag too small), the issue resolves when the
new sprite sheet arrives — but the styling must already be ready.

## Deploy

After all 8 fixes are implemented and tests pass:

```bash
npm run build
# Bump package.json version to 3.1.0 manually (this is a minor release, not patch)
# Edit package.json: "version": "3.1.0"
node scripts/deploy.mjs
```

`deploy/3.1.0/` must exist with refreshed `index.html` + dict-*.md + assets/.

## Acceptance

1. Menu: Fortsæt ("Fortsæt hvor du slap") / Kampagne ("Tag på et matematisk eventyr") / Tilfældig ("Tilfældige baner") / Dagens ("Dagens udfordring") — all 3 locales updated
2. In-level: NO "JEG ER" line; "RESULTAT: X" row visible above board as largest HUD element; NO WASD/arrow footer; back-to-menu + restart icons anchored on board corners
3. First Kampagne level 1 entry shows 3 bubble tutorials emanating from the bunny; device-variant text on touch vs pointer; Spring over + Færdig dismiss
4. Menu "Vis introduktion igen" clears the tutorial-seen key; confirmation text shown
5. One-time auto-reset on load when version === 3.1.0 clears tutorial-seen (so user sees fresh tutorial without manual clear)
6. Bunny sprite renders preserving aspect ratio (no flat stretching); R-facing produced via CSS `transform: scaleX(-1)` mirror of frame 0
7. Frame count = 7 (current ChatGPT sheet); auto-detect / hardcoded constant works; vertical crop applied when frame aspect < 0.5
8. NO score text rendered on flag (flag is decorative only); RESULTAT row at top is the sole running-total display, readable on 320×568
9. `deploy/3.1.0/index.html` exists and is hostable

## Done signal

Append to `verification.md`:

```
## Iteration 3.1 — playtest fixes (2026-05-29)

| # | Fix | Status |
|---|-----|--------|
| F1 | Menu copy (Kampagne/Tilfældig/Fortsæt-caption) | OK |
| F2 | JEG ER line removed | OK |
| F3 | WASD/arrow footer removed | OK |
| F4 | Bubble tutorial from bunny | OK |
| F5 | Tutorial re-trigger + one-time auto-reset | OK |
| F6 | Back/restart icons anchored on board | OK |
| F7 | Sprite aspect preserved + auto-detect | OK |
| F8 | Flag score readability | OK |

Deploy: 3.1.0 → deploy/3.1.0/
```

Then write `DONE` as last non-empty line of `verification.md`.

START NOW.
