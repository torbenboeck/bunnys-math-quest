# Bunny's Math Quest — Iteration 6 (Tutorial copy realignment + hop horizontal overflow fix)

## Mission

Two small UX fixes observed after v3.4.0 ships:

1. **C1** — Tutorial speech-bubbles still reference "mit flag viser dit tal"
   even though F2 (iteration 3.1) removed the flag-as-score concept and moved
   the running value to the top RESULTAT row. The tutorial copy was never
   realigned with the score-display change.
2. **C2** — Bunny sprite occasionally bleeds horizontally into the adjacent
   cell during the hop animation, because `figHop`'s landing keyframe scales
   to `1.08` horizontally and `transform-origin` is center, projecting the
   extra 8% width into the gap between cells.

Single autonomous session via the PR workflow from `iteration-3.3-prompt.md`.
Small scope. One PR. Bump to `3.5.0` at end.

## Required reading

1. `CLAUDE.md`
2. `iteration-3.3-prompt.md` (PR workflow)
3. `src/index.src.html` — focus on:
   - `@keyframes figHop` block
   - `#figure` selector and any `transform-origin` declarations
   - The tutorial-bubble render function and the `tutorial.*` keys it pulls
4. `dict-da-dk.md`, `dict-en-us.md`, `dict-de-de.md` — tutorial keys
5. `tests/e2e-features.mjs` — tutorial test group

## Hard constraints

Same as iteration 5, plus an explicit standing rule:

- **Three-locale alignment is non-negotiable:** ANY user-facing string change
  must touch `da-DK`, `en-US`, AND `de-DE` simultaneously. Update both the
  three `dict-*.md` source-of-truth files AND the `INLINE_DICTS` object in
  `src/index.src.html`. Dict-sync unit test must pass. If a locale's
  translation feels uncertain, default to the table I provide below rather
  than improvising.

- Edit `src/index.src.html` only; rebuild `index.html` via `npm run build`
- Engine anchors, RESERVED list, migration chain untouched
- No new runtime dependencies
- PR workflow: feature branch → `/review` self-review → push → PR → CI green → user approval → squash merge

## Fixes (C1, C2)

### C1 — Tutorial copy realignment (drop flag, point to RESULTAT and green goal)

The current tutorial says (in all three locales) "my flag shows your number"
and "reach the goal with the right number on my flag" — but the flag is now
decorative and the score lives at the top of the screen as RESULTAT.

**Dict change — rename `tutorial.flag` → `tutorial.result` and update both
that key and `tutorial.goal` in all three locales:**

| Key | da-DK | en-US | de-DE |
|---|---|---|---|
| tutorial.result | Tallet du har står øverst som RESULTAT. Gå på de gule felter for at ændre det. | Your number is shown at the top as RESULT. Step on yellow tiles to change it. | Deine Zahl steht oben als ERGEBNIS. Tritt auf gelbe Felder, um sie zu ändern. |
| tutorial.goal | Nå det grønne felt med det rigtige tal — så vinder du! | Reach the green tile with the right number — and you win! | Erreiche das grüne Feld mit der richtigen Zahl — und du gewinnst! |

Also delete the old key `tutorial.flag` from all three locales AND from
`INLINE_DICTS`. Update the tutorial-bubble render JS to look up
`tutorial.result` instead of `tutorial.flag`.

`tutorial.move.touch`, `tutorial.move.pointer`, `tutorial.title`,
`tutorial.next`, `tutorial.done`, `tutorial.skip`, `tutorial.replay` —
leave unchanged (they don't reference the flag).

**Test:**
- `cd tests && node --test` (dict-sync test must pass — all three locales
  have the same keyset, no orphan `tutorial.flag` anywhere)
- `cd tests && node e2e-features.mjs` — the tutorial group asserts that
  bubble 2 contains "RESULTAT" / "RESULT" / "ERGEBNIS" (case sensitive) and
  does NOT contain the literal "flag" or "Flagge"
- `rg -n "tutorial\.flag|mit flag viser|flag.*show.*number|Flagge.*Zahl" src/ dict-*.md tests/` returns ZERO matches after the change

### C2 — Hop horizontal overflow fix

The bunny visually leaks into the right-adjacent cell during the hop
landing phase. Two-part fix that addresses root cause without removing the
charming squash-and-stretch feel:

**(a) Reduce horizontal scale amplitude in `@keyframes figHop`:**

```css
@keyframes figHop {
  0%   { transform: translateY(0)    scale(1.00, 1.00); }
  30%  { transform: translateY(-8%)  scale(0.96, 1.06); }  /* apex: less horizontal pinch */
  62%  { transform: translateY(0)    scale(1.04, 0.96); }  /* landing: less horizontal stretch */
  100% { transform: translateY(0)    scale(1.00, 1.00); }
}
```

Horizontal extension drops from `±8%` to `±4%`, halving the spillage budget
to roughly 2.2px on each side of a 56px-wide bunny — well within the inter-cell
gap on all supported viewports.

**(b) Anchor scaling at the bunny's feet via `transform-origin`:**

Add to the `#figure` selector (the element that gets the `.hop` class):

```css
#figure {
  /* ... existing styles ... */
  transform-origin: 50% 100%;   /* center horizontally, anchored at bottom (feet) */
}
```

This makes the vertical stretch grow UPWARD from the feet (consistent with
hopping physics) and reduces the lateral footprint of the scaling because
both width and height now grow from a single bottom-center point rather
than ballooning outward from the geometric center.

**Sanity check:** the `figShake` animation already uses pure translateX
(no scale), so it's unaffected by the transform-origin change. `bunnyWin`
uses scale(1.08) on `#bunnyBody` (a child element), so its origin is
inherited from #bunnyBody itself — also unaffected.

**Test:**
- Visual on 320×568 viewport: walk bunny across a row of 4-5 cells; at no
  point should the sprite visibly intrude into an adjacent cell during the
  hop animation.
- Add e2e in `e2e-mobile.mjs`: take a screenshot mid-hop (`page.waitForTimeout(120)`
  after triggering a move, when the animation is at ~50% — the landing-stretch
  phase) and sample the pixel column at `cell.right + 1px`. Assert no
  non-transparent bunny pixels there. If screenshot-pixel-sampling is too
  flaky in Playwright, the simpler test is to parse `getComputedStyle()` of
  `#figure` during animation and assert the resolved transform's scaleX is ≤ 1.06.

## Per-task deploy

C1 (dict change) and C2 (CSS change) both modify `src/index.src.html`, so
bump-and-deploy required:

1. `npm run build` (prebuild runs unit + dict-sync tests)
2. Edit `package.json` version: `3.4.0` → `3.5.0` (minor — visible UX fix)
3. `node scripts/deploy.mjs`
4. Verify `deploy/3.5.0/index.html` exists; `deploy/latest/` resolves to it
5. Include `index.html`, `package.json`, `deploy/3.5.0/`, the test changes,
   and the three dict files in the PR

## Implementation order

1. `git checkout main && git pull --ff-only origin main` (after iter 5 PR has merged)
2. `git checkout -b feature/iter-6-tutorial-copy-and-hop-overflow`
3. C1: update `tutorial.flag` → `tutorial.result` + `tutorial.goal` in all three `dict-*.md` files
4. C1: update `INLINE_DICTS` in `src/index.src.html` to mirror the three .md files
5. C1: update tutorial-bubble JS render code to read `tutorial.result` (was reading `tutorial.flag`)
6. C1: update e2e tutorial-group assertions
7. C2: update `@keyframes figHop` block per (a)
8. C2: add `transform-origin: 50% 100%` to `#figure` per (b)
9. C2: add e2e mobile overflow regression test
10. `npm run build` + run all four e2e scripts → all must pass
11. Bump version to 3.5.0, run deploy script
12. Self-review via `/review`, address blockers
13. Commit, push, open PR
14. Wait for CI + user approval, squash merge

## Acceptance

1. Tutorial bubble 2 (the one previously saying "mit flag viser dit tal") now reads "Tallet du har står øverst som RESULTAT. Gå på de gule felter for at ændre det." in da-DK, with parallel translations in en-US and de-DE
2. Tutorial bubble 3 (the goal bubble) now reads "Nå det grønne felt med det rigtige tal — så vinder du!" in da-DK, parallel in the other locales
3. The dict key `tutorial.flag` no longer exists anywhere in the codebase (rg returns zero matches in src, tests, and dict files)
4. The dict key `tutorial.result` exists in all three `dict-*.md` files and in `INLINE_DICTS`, with identical key set across locales
5. `@keyframes figHop` horizontal scale factors are `0.96/1.04` (not `0.92/1.08`); `#figure` has `transform-origin: 50% 100%`
6. During hop animation on 320×568 viewport, no bunny pixels appear in adjacent cells (visually confirmed; e2e regression test added)
7. Dict-sync unit test passes; all four e2e scripts pass with 0 problems
8. `package.json` version is `3.5.0`; `deploy/3.5.0/index.html` exists; `deploy/latest/` resolves to it
9. Self-review has no blocking issues before commit

## Done signal

Append to `verification.md`:

````markdown
## Iteration 6 — tutorial copy + hop overflow (2026-05-30)

| # | Fix | Status |
|---|-----|--------|
| C1 | Tutorial: tutorial.flag renamed to tutorial.result; copy realigned with RESULTAT row + green goal cell in all three locales | OK |
| C2 | figHop horizontal scale tightened to 0.96/1.04 + transform-origin anchored at feet — no more horizontal bleed into adjacent cells | OK |

Deploy: 3.5.0 → deploy/3.5.0/
PR: feature/iter-6-tutorial-copy-and-hop-overflow → main (squash-merged, CI green, user-approved)
````

Then write `DONE` as the last non-empty line.

## Standing rule from this iteration forward

Three-locale alignment is now an explicit hard constraint in CLAUDE.md.
After this iteration, also add this paragraph to `CONTRIBUTING.md` so future
sessions inherit the rule:

> Any user-facing string change touches all three locales (`da-DK`, `en-US`,
> `de-DE`) in the same commit. Source-of-truth is the three `dict-*.md`
> files; runtime mirror is `INLINE_DICTS` in `src/index.src.html`. The
> dict-sync unit test enforces structural equality; the author is responsible
> for semantic equality (a key with three placeholder strings passes the
> sync test but is not done — write the real translations).

Add this paragraph as a small extra task in this iteration's PR.

START NOW.
