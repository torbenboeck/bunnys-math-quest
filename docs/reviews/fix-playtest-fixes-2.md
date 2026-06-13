# Review log — fix/playtest-fixes-2 (playtest fixes 2 + splash polish, ships as 3.8.9)

> Codex still out of credits (see memory note / PR #37 log) — per Torben's standing instruction the
> gate is **human merge after visual sign-off**. Self-review + full suite below; no Codex cycle.

## Scope (5 playtest findings, one patch PR)

1. **Hint solves from current position.** `showHint()` passed no origin to `solvePath`, so the
   amber route started at the level START. Now seeds from
   `{x: px, y: py, value, spent}` exactly like `finishRescue`. Regression: features **[48]** —
   off-optimal bunny at (0,1), glow starts AT (0,1), START cell NOT glowed.
2. **Mystery tiles fill the cell.** Replaced both PNGs with the alpha-bbox-cropped versions from
   `suggested-assets/mystery-trim/` (320² / 354², filenames unchanged — the versioned SW cache
   makes installed clients re-fetch on the 3.8.9 deploy). `assets/README.md` dimensions updated;
   trim sources committed.
3. **Rules on startup with opt-out.** After the splash (or directly when the splash is skipped),
   the iter-16 rules overlay auto-opens unless `bunnys-math-quest-rules-at-startup` is `"0"`
   (default = show; suppressed while the first-run name gate is up — no modal stacking). New
   checkbox inside the overlay (da "Vis regler ved opstart" / en "Show rules at startup" /
   de "Regeln beim Start zeigen"), three locales + INLINE_DICTS, dict-sync green; wording distinct
   from the "Vis hints ved ny rejse" toggle (asserted in the test). The rules focus trap now
   includes inputs (Tab no longer locks on the close button). Regression: features **[49]** —
   default-show, opt-out persists across reload, manual triggers untouched. All four e2e suites
   opt out in their base init scripts (same pattern as `tutorial-seen`).
4. **Splash no longer flashes the menu/board.** `splashFade` faded the whole overlay IN from
   `opacity:0`, revealing the content behind for ~200 ms. The overlay now stays opaque from first
   paint and only fades OUT at the end; the fade-in moment moved to the logo (`#splash img`).
5. **Splash hold lengthened to 2.5 s** — CSS animation and JS dismiss timer updated together
   (single source of drift removed by a comment pointing at each other); reduced-motion path stays
   600 ms. Test [45]'s 4 s wait window still covers it.

## Verification

- `npm run build` green (unit suite 84/84 incl. dict-sync + playthrough 400/400 via prebuild).
- All four e2e suites green, including new [48]/[49].
- Visual evidence in `docs/reviews/screenshots/playtest-2/`: hint glow starting at the off-route
  bunny; both mystery tiles filling their cells (opened + unopened); splash mid-hold (opaque);
  rules overlay after splash; checkbox + credits footer.
