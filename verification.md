# Cipher Quest — Verification (Iteration 2)

Brand: **Cipher Quest** (folder stays `i-a-number`). Source of truth is
`src/index.src.html`; the deploy artifact `index.html` is built + obfuscated by
`build.mjs`. Unit tests extract the engine from `src/index.src.html`; e2e tests
drive the built `index.html` in real Chrome.

All `Check` commands run from the **repo root**. `node --test` runs are wrapped
as `cd tests && node --test`.

## Acceptance criteria

| # | Criterion | Check | Status | Last output |
|---|-----------|-------|--------|-------------|
| 1 | `index.html` exists in repo root (the built/obfuscated artifact) | `node -e "process.exit(require('fs').existsSync('index.html')?0:1)"` | ✅ | exit 0 |
| 2 | `src/index.src.html` exists as readable source with `@@ENGINE_START@@`/`@@ENGINE_END@@` | `node -e "const s=require('fs').readFileSync('src/index.src.html','utf8');process.exit(s.includes('@@ENGINE_START@@')&&s.includes('@@ENGINE_END@@')?0:1)"` | ✅ | exit 0 |
| 3 | `build.mjs` + `package.json` exist; `npm run build` produces `index.html` without error | `npm run build` | ✅ | build: wrote index.html (75.1 kB) |
| 4 | Game opens to a start menu (not a level) when a name exists; menu has 3–4 mode cards | `cd tests && node e2e-features.mjs` | ✅ | FEATURE PROBLEMS: 0 |
| 5 | First-load without a name shows the name-input modal before the menu | `cd tests && node e2e-features.mjs` | ✅ | FEATURE PROBLEMS: 0 |
| 6 | `cipher-quest-name` is saved and used in HUD + win-screen | `cd tests && node e2e-features.mjs` | ✅ | FEATURE PROBLEMS: 0 |
| 7 | Target shown as digits on the goal cell with checkered-flag background; no word representation in code | `node -e "const s=require('fs').readFileSync('src/index.src.html','utf8');process.exit(/numberToWord/.test(s)?1:0)"` | ✅ | exit 0 (no numberToWord in source) |
| 8 | Dict `.md` files have no Numbers section; `INLINE_DICTS` has no `numbers` key; dict-sync test green | `cd tests && node --test` | ✅ | tests 20 / pass 20 / fail 0 |
| 9 | Campaign is procedural: 100 locked rising-difficulty levels; harder levels have ≥2 solution paths | `cd tests && node --test` | ✅ | tests 20 / pass 20 / fail 0 |
| 10 | Generator honours `minSolutionPaths`; 50 random `hard` levels each have ≥3 solution paths | `cd tests && node --test` | ✅ | tests 20 / pass 20 / fail 0 |
| 11 | `localStorage` migration `i-a-number-*` → `cipher-quest-*` implemented and idempotent | `cd tests && node e2e-features.mjs` | ✅ | FEATURE PROBLEMS: 0 |
| 12 | Built `index.html` works served from a static host (http://), not just `file://` | `cd tests && node e2e-serve.mjs` | ✅ | SERVE PROBLEMS: 0 |
| 13 | JS in built `index.html` is obfuscated (string-array + hex identifiers visible) | `node -e "const s=require('fs').readFileSync('index.html','utf8');process.exit(/_0x[0-9a-f]{4,}/.test(s)?0:1)"` | ✅ | exit 0 (_0x… hex identifiers present) |
| 14 | All unit + e2e tests green | `cd tests && node --test && node e2e-play.mjs && node e2e-mobile.mjs && node e2e-features.mjs && node e2e-serve.mjs` | ✅ | unit 20/20; play/mobile/features/serve exit 0 |
| 15 | Level picker shows locked levels with padlock; only level 1 unlocked initially; `isLevelUnlocked` unit-tested | `cd tests && node --test` | ✅ | tests 20 / pass 20 / fail 0 |
| 16 | After winning level 1, level 2 is clickable; level 3 is still locked | `cd tests && node e2e-features.mjs` | ✅ | FEATURE PROBLEMS: 0 |
| 17 | Pixel-art bunny figure implemented; circle figure removed from code | `node -e "const s=require('fs').readFileSync('src/index.src.html','utf8');process.exit(/id=\"bunny\"/.test(s)&&!/border-radius:\s*50%/.test(s.slice(s.indexOf('#figure'),s.indexOf('#figure')+400))?0:1)"` | ✅ | exit 0 (id="bunny"; no circle figure) |
| 18 | Bunny flag shows current value and updates on operator trigger | `cd tests && node e2e-features.mjs` | ✅ | FEATURE PROBLEMS: 0 |
| 19 | Bunny has facing-state; rotation animates only on direction change | `cd tests && node e2e-features.mjs` | ✅ | FEATURE PROBLEMS: 0 |

## Context notes (carried from v3 history)

- v1 = 8 hand levels; v2 = campaign + endless; v3 = fully procedural, one
  difficulty number `d`. Iteration 2 keeps the procedural engine but reshapes the
  surface: brand → Cipher Quest, start menu, name entry, flag goal cell (digits,
  no words), locked 100-level campaign, pixel-art bunny, multi-path generator,
  obfuscated static build.
- **Campaign design (user decision, 2026-05-28):** campaign is *not* curated.
  100 procedural levels of rising difficulty, deterministic per a campaign salt.
  Restarting re-locks all but level 1 and re-rolls fresh levels (new salt).
  Endless mode generates a fresh level on every start (replaying the same
  difficulty twice gives different boards). See decision-log ADR-004.
- Engine invariants preserved: every operator reachable (no stranded ops), all
  levels solvable within `maxMoves`, targets ∈ [2,100], gentle start (level 1 =
  4×4, one `+`), determinism in the campaign generation path (no wall-clock).

## Run — 2026-05-28 16:32
- Passing: 19
- Failing: 0
- Skipped: 0
- Failures: none

Unit: 20/20. e2e: play (campaign 1–36 + 50 endless), mobile (390×844 & 360×740),
features (8 groups, 36 checks), serve (static http, no external requests) — all 0 problems.

DONE
