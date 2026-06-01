# Claude Code Prompt: Visual Polish Pass

You are working in `~\source\repos\bunnys-math-quest`.

Before editing:

1. Read `CLAUDE.md` and `AGENTS.md`.
2. Run `git status --short --branch`.
3. Do not work directly on `main`.
4. If you are not already on an appropriate feature branch, create one before editing:

```bash
git switch -c claude/visual-polish-scored-learning
```

If the worktree is dirty or already on another feature branch, do not overwrite or revert anything. Preserve existing changes and ask before switching base branches.

## Goal

Make Bunny's Math Quest feel more beautiful, playful, and polished while preserving the current vanilla JS/no-framework architecture and mobile-first constraints.

The target feeling is:

- Playful and child-friendly first.
- Moving toward calm/cozy puzzle polish so adult players do not feel like it is only a children's app.
- Bunny-forward, warm, readable, and tactile.
- The current in-game bunny sprite, rendering pipeline, and score badge are FROZEN as shipped in v3.5.0 — do not modify them. Design all other visual changes around them.
- Still compact enough for 320x568 mobile.

## Current Issues To Fix

Use the existing rendered state and `suggested-assets/2026-05-31-v1-scored-learning-adventure/visual-concepts.html` as direction, not as code to copy blindly.

Key current observations:

- The 320x568 menu barely overflows vertically.
- The mobile topbar takes too much height because `BMQ` falls onto its own row.
- The endless difficulty row wraps at 320px, making the center card too tall.
- Menu cards are functional but feel heavy and a little flat.
- Desktop has a lot of unused vertical space, while mobile is cramped.
- Some transitions use `transition: all`.
- Press states are subtle (`scale(.99)`) instead of tactile.

## Required Visual Improvements

1. Mobile fit
   - Keep the full front page usable on 320x568.
   - Prevent horizontal overflow.
   - Keep touch targets at least 40x40, preferably 44x44 for primary controls.
   - Keep the difficulty buttons on one row on 320px if possible.

2. Topbar
   - Make mobile header more compact.
   - Preserve player name, language toggle, and brand identity.
   - Consider hiding or integrating `BMQ` on very small screens instead of giving it a separate tall row.

3. Menu cards
   - Use a warmer, more dimensional card style.
   - Keep cards at 8px radius or less only if the existing design requires it; otherwise maintain current rounded game feel without making nested radii mismatched.
   - Improve icon tiles with subtle depth and optical alignment.
   - Use `text-wrap: balance`/`pretty` where useful.
   - Make card rhythm responsive: slightly denser on 320px, calmer on desktop.

4. Game HUD preview for scoring and running total
   - Keep two concepts visually distinct:
     - Running total: the number/value the bunny currently is. This should remain a compact badge floating directly above the bunny, like the screenshot reference.
     - Points score: the new gamification score for speed, efficiency, quiz correctness, streaks, and completion.
   - Add visual affordances that can support the future points score system:
     - Points/streak/time bonus styling.
     - Room for quiz/special-cell state without crowding the board.
   - Do not implement the full gameplay score system in this visual-only pass unless you decide to merge this with the gameplay prompt.

5. Interaction polish
   - Replace `transition: all` with explicit properties.
   - Use `scale(0.96)` press feedback for buttons/cards where appropriate.
   - Add `font-variant-numeric: tabular-nums` for dynamic numbers.
   - Keep animations interruptible and light.
   - Avoid decorative gradient blobs/orbs and avoid making the palette one-note purple/dark-blue.

## Files And Constraints

- Edit `src/index.src.html` only.
- Rebuild with `npm run build`.
- Do not hand-edit `index.html`.
- Keep dictionaries in sync if any user-facing strings change.
- Preserve localStorage migration.
- Preserve the existing bunny sprite rendering rules and the `cqTest` hooks.
- Keep no runtime dependencies.

## Verification

After changes:

```bash
npm run build
npm run test:e2e
```

Also manually inspect or screenshot:

- Desktop menu around 1440x900.
- Mobile 390x844.
- Mobile 320x568.
- A game level with the bunny near top and bottom rows.

Success means the menu feels more inviting, fits small phones, keeps the game readable, and leaves a clear visual foundation for score and quiz mechanics.
