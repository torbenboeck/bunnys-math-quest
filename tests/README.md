# Bunny's Math Quest — Tests

Two layers, both runnable from this folder. Unit tests read the **readable source**
(`../src/index.src.html`); e2e tests drive the **built** artifact (`../index.html`), so run
`npm run build` from the repo root before the e2e scripts.

## 1. Unit tests (no browser, no network)

Dependency-free, built on Node's `node:test`. `helpers.mjs` extracts the engine + dicts
(`INLINE_DICTS`, `solveLevel`, `genLevel`, `genCampaignLevel`, `genEndlessLevel`,
`isLevelUnlocked`, …) **directly from `../src/index.src.html`** (the region between
`@@ENGINE_START@@`/`@@ENGINE_END@@` plus `INLINE_DICTS`) and asserts on it.

```
npm test          # node --test  → runs *.test.mjs
```

`engine.test.mjs` covers:
- dictionary sync: `INLINE_DICTS` UI keys ≡ the three `dict-*.md` files; UI-key parity across locales
- solver correctness: solvable / unsolvable / **÷ divisibility block** / **one-shot operators** /
  **goal-lock** (goal impassable until value === target)
- generators: campaign + endless/daily levels are solvable, winnable via a faithful `move()`
  replay, have **0 stranded operators**, and stay in range (target 2–100, grid 4–12)
- determinism (same campaign salt / difficulty → same level), gentle start (level 1 = 4×4, one `+`)
- generation time bound

## 2. Engine playthrough (full coverage, no browser)

`engine-playthrough.mjs` exhaustively validates the engine (same extraction as the unit
tests) — far broader than the seeded spot-checks in `engine.test.mjs`:

- **100 campaign levels** (deterministic baked salt 1): solve via `bfsPath`, replay the first
  solution path, assert it wins at the goal with `value === target` within `maxMoves`.
- **100 endless levels per difficulty** (let/mellem/svaer; seeds 1–100): same routine — 300 total.
- **Per-level invariant audit** (400 levels): `target ∈ [2,100]`, 0 stranded operators,
  winnable within `maxMoves`, and `≥ minSolutionPaths` distinct solutions where params require it.

```
npm run test:playthrough                       # or: node engine-playthrough.mjs → prints the summary line
BMQ_EXHAUSTIVE=1 node engine-playthrough.mjs   # heavier: 3 campaign salts + 300 endless seeds/diff (1200 levels)
node engine-playthrough.mjs --seed=87          # re-run a single index (campaign 87 + endless seed 87 ×3), verbose
```

It runs as part of `npm test` (and therefore `prebuild`), so **every `npm run build` validates
full engine completeness**. Default sweep ≈ 2s, exhaustive ≈ 12s. On any failure it prints the
offending level's ASCII layout, the attempted path, and the divergence, then exits nonzero.

## 3. End-to-end (real browser)

Uses `playwright-core` driving headless **Chromium** (the browser Playwright installs — the
e2e launches no longer request system Google Chrome, so CI and local agree). Loads the actual
built game and plays it through real input events.

```
node e2e-features.mjs   # name gate, menu, locked campaign, win-unlocks-next, bunny flag/facing,
                        # green goal cell + goal-lock, two-hop migration, brand strings, version,
                        # tutorial, menu button, RESULTAT row, TRÆK states, out-of-moves overlay (A2)
node e2e-play.mjs       # campaign levels 1–36 + 50 endless via real Arrow keydown events
node e2e-mobile.mjs     # phone viewports + touch: tap-to-move, swipes, board fit, bunny height ratio (A1)
node e2e-serve.mjs      # static-host smoke test over http:// — no external requests
```

- **Mobile viewports:** `390×844` (iPhone 14) and `320×568` (iPhone SE safe-area minimum).
- **Input:** tap an adjacent cell to move, plus synthetic swipes. **No d-pad** — there are no
  directional buttons; only the corner back/restart icons.
- `helpers.mjs` also exports **path-safe** constants derived from `import.meta.url`
  (`REPO`, `SRC_PATH`, `BUILT_PATH`, `URL`) so every script resolves `index.html` from the
  current checkout — works on this machine and on CI (Ubuntu). It also exports the shared
  `bfsPath()`, `replay()`, and `strandedOps()` solver helpers.

## Requirements

- Node 18+ (uses `node:test`, ESM). Verified on Node 20/22.
- For e2e: `npx playwright install chromium` once. Unit tests need neither a browser nor network.
