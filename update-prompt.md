# I-A-Number — Update prompt

Paste this into Claude Code (running in the i-a-number folder).

---

This repository has just had three things added:

- `CLAUDE.md` — project context and constraints for autonomous operation
- `.claude/settings.json` — deny/ask rules protecting critical files
- `loop.sh` — fixed Ralph loop driver (was using invalid CLI flags)

Your task is to run the full test suite, extend its coverage where specified below,
fix any failures, and produce a clean test report in `test-report.md`.

---

## What to run

All commands from the `tests/` folder:

```bash
cd tests
node --test               # unit tests
node e2e-play.mjs         # Playwright: browser campaign + random
node e2e-mobile.mjs       # Playwright: mobile viewport
```

---

## Coverage extensions — do these before running

### 1. Extend unit test campaign coverage to d=1..60

In `tests/engine.test.mjs`, find the test:
```
'generator — campaign d=1..40 solvable, winnable, no stranded ops, valid ranges'
```
Change `d<=40` to `d<=60`. This catches edge cases in the difficulty ramp that the
original 40-level sweep missed.

### 2. Increase random level coverage to 300 levels

In `tests/engine.test.mjs`, find the test:
```
'generator — random levels solvable, winnable, no stranded ops'
```
Currently runs 25 levels × 5 minimums = 125 total. Change to 60 levels × 5 minimums
= 300 total. Same minimums: `[1, 8, 18, 30, 42]`.

### 3. Add a console-error test to e2e-play.mjs

At the end of `e2e-play.mjs`, before `await b.close()`, add:

```js
// Page errors captured throughout the run
if (pageErrors.length) {
  console.error('PAGE ERRORS:', pageErrors.join('\n'));
  process.exit(1);
}
```

This ensures any `assertDictSync` failures, unhandled JS exceptions, or
`console.error` calls from the game itself cause the e2e run to fail loudly.

### 4. Add language toggle smoke test to e2e-play.mjs

After the random-levels loop, before closing the browser, add:

```js
// Language toggle: verify all three locales render without error
await p.evaluate(() => setLanguage('en-US'));
await p.waitForTimeout(200);
await p.evaluate(() => setLanguage('de-DE'));
await p.waitForTimeout(200);
await p.evaluate(() => setLanguage('da-DK'));
await p.waitForTimeout(200);
const langErrors = pageErrors.slice(); // any new errors since loop
if (langErrors.length > 0) {
  console.error('Language toggle errors:', langErrors);
  process.exit(1);
}
console.log('language toggle: ✅');
```

---

## Running order

1. Make the four coverage extensions above.
2. Run `node --test` — fix any failures before continuing.
3. Run `node e2e-play.mjs` — fix any failures before continuing.
4. Run `node e2e-mobile.mjs` — fix any failures before continuing.
5. Write `test-report.md` (see format below).

---

## Fixing failures

If a test fails:
- Read the failure message carefully.
- Check whether the failure is in the test code or in `i-a-number.html`.
- If it's in the HTML (engine bug, dict mismatch, broken win condition): fix the HTML,
  re-run the failing test, confirm green, continue.
- If it's in the test code (wrong assertion, stale expectation): fix the test, explain
  why in a comment, re-run.
- Do not mark a test as passing by weakening the assertion. Fix the underlying issue.

---

## test-report.md format

```markdown
# I-A-Number — Test report

**Date:** YYYY-MM-DD
**HTML file:** i-a-number.html (note any changes made during this run)

## Unit tests (node --test)

- Total: N passed, M failed
- Campaign d=1..60: ✅ / ❌ details
- Random 300 levels: ✅ / ❌ details
- Dict sync: ✅ / ❌ details
- Generation time (worst): Xms (threshold 700ms)

## E2E browser tests (e2e-play.mjs)

- Campaign d=1..36: N/36 passed
- Random 50 levels: N/50 passed
- Language toggle: ✅ / ❌
- Page errors: none / [list]

## E2E mobile tests (e2e-mobile.mjs)

- Result: ✅ / ❌ details

## Fixes applied

(list any changes made to i-a-number.html or test files during this run, with reason)

## Verdict

ALL PASS ✅ / FAILURES ❌ (list)
```

---

## Constraints

- Do not modify `CLAUDE.md`, `.claude/settings.json`, or `loop.sh`.
- Do not add features to the game. Tests only.
- Do not weaken assertions to make tests pass — fix the underlying issue.
- If a Playwright test fails because `getLevel` or `loadLevelRef` or `makeRandomRef`
  are not exposed on `window`, add `window.getLevel = getLevel` etc. to the HTML's
  script block — do not rewrite the test to work around it.
