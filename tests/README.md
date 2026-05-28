# I-A-Number — Tests

Two layers, both runnable from this folder.

## 1. Unit tests (no browser, no network)
Dependency-free, built on Node's `node:test`. They extract the engine
(`numberToWord`, `INLINE_DICTS`, `solveLevel`, `genLevel`, …) **directly from the
shipped `../i-a-number.html`** and assert on it.

```
npm test          # node --test  → runs *.test.mjs
```

`engine.test.mjs` covers:
- `numberToWord` spot values + full 0–100 coverage (da/en/de, incl. vigesimal compounds)
- dictionary sync: `INLINE_DICTS.numbers` ≡ `numberToWord` ≡ the `dict-*.md` files; UI-key parity
- solver correctness: solvable / unsolvable / **÷ divisibility block** / **one-shot operators**
- generator: campaign d=1..40 + random levels are solvable, **winnable via a faithful `move()` replay**, have **0 stranded operators**, and stay in range (target 2–100, grid 4–12)
- determinism (same `d` → same level), gentle start (d=1 = 4×4/one `+`), widening palette
- generation time bound (<400ms/level)

## 2. End-to-end (real browser)
Uses `playwright-core` driving the **system-installed Google Chrome** (no browser
download). Loads the actual `file://` game and plays it through real input events.

```
npm run e2e          # campaign levels 1..36 + 50 random, via real keydown events
npm run e2e:mobile   # phone viewports (390x844, 360x740): board fit + D-pad taps + swipes
npm run all          # unit + both e2e
```

- `e2e-play.mjs` — for each level: reads the level from the page, computes a solution,
  dispatches `ArrowUp/Down/Left/Right`, asserts the win overlay + figure value === target.
- `e2e-mobile.mjs` — mobile viewport + touch: asserts the 12×12 board fits with no
  horizontal overflow, then completes levels using **D-pad taps** and **synthetic swipes**.

`helpers.mjs` — shared: `extractEngine()`, `bfsPath()`, `replay()`, `strandedOps()`.

## Requirements
- Node 18+ (uses `node:test`, ESM). Verified on Node 22.
- Google Chrome installed (for the e2e scripts only). Unit tests need neither Chrome nor network.
