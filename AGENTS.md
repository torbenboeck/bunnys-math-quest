# I-A-Number — Working Context

Grid-puzzle game. Player is a number, transformed by operator cells on the way to a target.
Single self-contained HTML file. Vanilla JS. No build step. Double-click to open.

## Files

| File | Role |
|---|---|
| `i-a-number.html` | **The entire game.** Inline CSS + JS + dicts. Do not split. |
| `dict-da-dk.md` | Source of truth: Danish dictionary (UI + numbers 0–100) |
| `dict-en-us.md` | Source of truth: English dictionary |
| `dict-de-de.md` | Source of truth: German dictionary |
| `tests/` | Node unit tests (`engine.test.mjs`) + Playwright e2e (`e2e-play.mjs`, `e2e-mobile.mjs`) |
| `verification.md` | Acceptance criteria. Must end with `DONE` when complete. |
| `loop.sh` | Ralph loop driver |

## The one critical pattern — idempotent injection

The JS engine (`solveLevel`, `genLevel`, `genFromDSeed`, `difficultyParams`, etc.) lives
between anchor comments in `i-a-number.html`:

```html
// @@ENGINE_START@@
...engine code...
// @@ENGINE_END@@
```

When modifying the engine: replace the entire region between the anchors. Never use a
one-shot placeholder — the replacement must work on every run (`replaceRegion` pattern).
If the anchors are missing from the file, add them before writing engine code.

## Dict sync — mandatory

`INLINE_DICTS` in the HTML and the three `.md` files must stay identical.
The game runs `assertDictSync` at startup. If they drift, runtime errors appear.

When touching dictionaries:
1. Update the relevant `.md` file first (source of truth).
2. Update `INLINE_DICTS` in the HTML to match.
3. Run `cd tests && node --test` — the dict-sync tests will catch mismatches.

## Running tests

```bash
cd tests
node --test                    # unit tests (engine, dicts, generator)
node e2e-play.mjs              # Playwright: campaign d1–36 + 50 random
node e2e-mobile.mjs            # Playwright: mobile viewport + touch
```

All three must pass before declaring done. Update this section as more tests are added.

## Notes

- `tests/` uses Node and Playwright (already installed).
- File paths for the HTML are hardcoded in `e2e-play.mjs` and `e2e-mobile.mjs` — update them there if the repo moves.
- e2e tests call game functions via `page.evaluate()` — they require `getLevel`, `loadLevelRef`, `makeRandomRef` etc. to be exposed on `window`. If an e2e test fails because a function isn't found, add `window.fn = fn` to the HTML's script block. Do not rewrite the test to work around missing exposure.

## Done signal

`verification.md` must end with a line containing only `DONE`.
`loop.sh` checks this to exit the Ralph loop.
