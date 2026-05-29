# Bunny's Math Quest — Iteration 3.2 (UX Polish)

## Mission

Iteration 3.1 shipped (v3.1.0). User has playtested and identified 5 UX issues
that hurt readability and usability. This iteration addresses them. Single
autonomous session, no Ralph. Read this file, apply all 5 fixes, deploy 3.2.0.

## Required reading

1. `CLAUDE.md`
2. `src/index.src.html` (current state)
3. `dict-da-dk.md`, `dict-en-us.md`, `dict-de-de.md`
4. `iteration-3.1-prompt.md` (for context on previous fixes — do not re-apply)

## Hard constraints

- Edit `src/index.src.html` only. Never edit `index.html`.
- Tests must stay green at end.
- Dict `.md` files and `INLINE_DICTS` byte-equivalent across locales.
- No new runtime dependencies.

## Fixes (P1–P5)

### P1 — RESULTAT label and number same visual weight

The current display has the number roughly 2-3× larger than the label,
creating typographic imbalance. Make them visually balanced — same font-size,
same weight. Color hierarchy alone communicates which is data vs. label.

**Before (iteration 3.1):**
```css
.result-label { font-size: clamp(14px, 3vmin, 20px); }
.result-value { font-size: clamp(28px, 7vmin, 48px); }
```

**After:**
```css
.result-row {
  display: flex; align-items: baseline; justify-content: center;
  gap: 0.4em;
  font-size: clamp(22px, 5.5vmin, 36px);
  font-weight: 700;
  letter-spacing: 0.02em;
}
.result-label { color: #e0e0e8; }
.result-value { color: #e8b04a; }
```

Both spans inherit the row's `font-size` — equal visual weight. Only color
distinguishes them. Maintains the pulse animation on value change.

### P2 — Bunny fills the cell properly (≥70% of cell height)

Iteration 3.1's F7 sprite render is still rendering the bunny too small.
The crop bounds (sy=20%, sh=65%) over-conservatively keep too much padding
from the source frame. Tighten them and add a sanity check that throws a
visible warning if the rendered bunny is smaller than the target ratio.

**Updated crop logic in `drawSprite()`:**

```js
function drawSprite(){
  if(!spriteLoaded) return;
  const wrap = elBunnySpriteWrap;
  const cssW = wrap.clientWidth, cssH = wrap.clientHeight;
  if(!cssW || !cssH) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bufW = Math.round(cssW * dpr);
  const bufH = Math.round(cssH * dpr);
  if(elBunnySprite.width !== bufW || elBunnySprite.height !== bufH){
    elBunnySprite.width = bufW; elBunnySprite.height = bufH;
  }

  const ctx = elBunnySprite.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, bufW, bufH);

  const fi = spriteFrameIndex();
  let sx = fi * spriteFW, sy = 0, sw = spriteFW, sh = spriteFH;

  // TIGHTER vertical crop — focus on the bunny content only.
  // For the 7-frame ChatGPT sheet (tall narrow frames), the bunny + flag
  // occupies roughly the central 40-50% of each frame's height.
  if(spriteFW / spriteFH < 0.5){
    sy = Math.round(spriteFH * 0.28);   // skip top 28% (mostly empty)
    sh = Math.round(spriteFH * 0.50);   // keep central 50%
  }

  // "cover"-style fit: scale so bunny FILLS the cell width OR cell height,
  // whichever requires more zoom — then center horizontally, bottom-anchor.
  // This makes the bunny look BIG in the cell.
  const scaleW = bufW / sw;
  const scaleH = bufH / sh;
  const scale = Math.max(scaleW, scaleH);    // changed from min to max
  const dw = sw * scale, dh = sh * scale;
  const dx = (bufW - dw) / 2;                // center horizontally
  const dy = bufH - dh;                      // bottom-anchor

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
```

**Key change:** `Math.max(scaleW, scaleH)` instead of `Math.min`. This is
the "cover" strategy — the bunny will be cropped slightly at top OR sides
to fill the cell entirely. Combined with the tighter source crop, the bunny
becomes the dominant visual element in its cell (≥70% effective coverage).

If the bunny ends up clipping at the top (head cut off), revert to `Math.min`
and tighten the source crop further (e.g., sy=0.30, sh=0.45).

**Sanity check:** add a one-time `console.info` log on first sprite render
showing computed dw/dh vs bufW/bufH — makes debugging the next iteration
faster if proportions are still off.

### P3 — Goal cell: green with prominent target number (replace checkered flag)

The black-and-white checkered flag pattern reads as "race finish line",
not "mathematical goal". Replace with a clean green cell + large target
number. Communicate the goal-lock state via color:

| State | Background | Number color | Behavior |
|-------|-----------|--------------|----------|
| Locked (current ≠ target) | Muted green `#3a5a3a` with subtle dashed border | Off-white `#e0e0e8` | Standard rendering, no animation |
| Unlocked (current === target) | Vibrant green `#5cb85c` with solid bright border `#7cd87c` | White `#ffffff`, bold | Soft pulse glow animation invites the player |

**CSS:**

```css
.cell.goal {
  background: #3a5a3a;
  border: 2px dashed rgba(255, 255, 255, 0.25);
  display: grid; place-items: center;
  transition: background 200ms ease, border-color 200ms ease;
}
.cell.goal .goalNum {
  font-size: clamp(20px, 5vmin, 36px);
  font-weight: 800;
  color: #e0e0e8;
  text-shadow: 0 1px 2px rgba(0,0,0,0.4);
  letter-spacing: -0.02em;
}
.cell.goal.unlocked {
  background: #5cb85c;
  border: 2px solid #7cd87c;
  animation: goalPulse 1.6s ease-in-out infinite;
}
.cell.goal.unlocked .goalNum { color: #ffffff; }
@keyframes goalPulse {
  0%, 100% { box-shadow: 0 0 0 rgba(124, 216, 124, 0); }
  50%      { box-shadow: 0 0 18px rgba(124, 216, 124, 0.7); }
}
```

**JS:** in the render path that updates cells, toggle `.unlocked` class on
the goal cell whenever `gameState.value` changes:

```js
function updateGoalLockClass(){
  if(!gameState.level) return;
  const goalCell = cells[gameState.goal.y][gameState.goal.x];
  if(!goalCell) return;
  const isUnlocked = (gameState.value === gameState.target);
  goalCell.classList.toggle("unlocked", isUnlocked);
}
```

Call `updateGoalLockClass()` whenever the running value changes (after
operator-trigger, after move, after level-load).

Remove the checkered SVG background entirely from the goal-cell render
path — green flat fill replaces it.

### P4 — Replace ambiguous back-arrow with clear "Menu" affordance

The `<` chevron is too cryptic. Replace with either:

**Option A (recommended):** A house icon + small "MENU" text label below it
on hover/focus, with `aria-label="Menu"` and `title="Tilbage til menu"` for
accessibility tooltips.

```html
<button id="btnBack" class="board-icon-btn" aria-label="Menu" title="Tilbage til menu">
  <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
    <path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
      d="M3 11.5L12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1z"/>
  </svg>
</button>
```

CSS:
```css
.board-icon-btn {
  position: absolute; top: -14px; left: -14px;
  width: 36px; height: 36px;
  background: rgba(15, 15, 26, 0.85);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 8px;
  display: grid; place-items: center;
  color: #e0e0e8;
  cursor: pointer;
  /* Touch target padding */
  padding: 6px;
}
.board-icon-btn:hover { background: rgba(30, 30, 50, 0.9); }
.board-icon-btn:active { transform: scale(0.95); }
.board-icon-btn:focus-visible {
  outline: 2px solid #e8b04a; outline-offset: 2px;
}
```

Apply same treatment to the restart icon top-right — keep the circular-arrow
icon (it reads well universally for "restart") but match the new button
chrome (rounded rectangle, dark fill, clear hover state).

Move both buttons 14px outside the board corner (currently flush with edge
— easy to mis-tap on mobile). The `top: -14px; left: -14px` positions in
the CSS above already does this.

### P5 — TRÆK counter more prominent

The move-counter is currently small low-contrast text. Make it more visible
without competing with RESULTAT for hierarchy:

```css
.moves-row {
  font-size: clamp(14px, 3.2vmin, 18px);
  font-weight: 600;
  color: #b8b8c4;        /* lighter than current */
  letter-spacing: 0.04em;
}
.moves-row .moves-value { color: #e0e0e8; }
.moves-row.warning .moves-value { color: #e8b04a; }   /* yellow when < 3 left */
.moves-row.danger .moves-value  { color: #d44a4a; }   /* red when ≤ 1 left */
```

JS: add `.warning` class when `(maxMoves - moves) < 3`, `.danger` when
`(maxMoves - moves) <= 1`. Gives the player progressive feedback they're
running out of moves.

## Acceptance

1. RESULTAT label and value same font-size; only color distinguishes them
2. Bunny fills at least 70% of cell height when measured on 320×568 viewport, 6×6 board
3. Goal cell is green (muted when locked, vibrant + pulse when current === target); target number prominent
4. Menu button replaces back-arrow chevron; uses house icon with aria-label "Menu"; clear hover/focus states
5. TRÆK counter has progressive color states (normal / warning / danger) based on remaining moves
6. All 3 locales updated where dict touched
7. `deploy/3.2.0/index.html` exists and is hostable
8. e2e tests cover: goal-cell unlocked class toggle, menu button click behavior, RESULTAT row layout

## Deploy

```bash
npm run build
# Manually set package.json version to 3.2.0 before deploy
node scripts/deploy.mjs
```

## Done signal

Append to `verification.md`:

```
## Iteration 3.2 — UX polish (2026-05-29)

| # | Fix | Status |
|---|-----|--------|
| P1 | RESULTAT same-size label and value | OK |
| P2 | Bunny fills ≥70% cell height (cover-fit + tighter crop) | OK |
| P3 | Goal cell green; unlocked-pulse when value === target | OK |
| P4 | Back-arrow replaced with house/menu icon button | OK |
| P5 | TRÆK counter has warning/danger color states | OK |

Deploy: 3.2.0 → deploy/3.2.0/
```

Then write `DONE` as last non-empty line.

START NOW.
