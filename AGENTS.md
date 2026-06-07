# Bunny's Math Quest — Working Context (for agents)

Grid-puzzle game. The player **is** a number, reshaped by operator cells on the way to a
target shown on a **green goal cell** (it pulses vibrant green once the bunny's value matches).
The avatar is a pixel-art **bunny** (7-frame sprite sheet wearing a **red bandana**, no flag;
SVG fallback); the running total rides in a floating **score badge** (`#bunnyScore`, iteration 9)
pinned just above the bunny, snapping with her on every move (this replaced the old top `RESULTAT`
row). The SVG fallback bunny still carries a small flag with the value, used only when the sprite
PNG can't load. Vanilla JS, no framework, **no runtime dependencies**.
Mobile-first: tap an adjacent cell to move (arrows / WASD on desktop), no on-screen d-pad.

This file mirrors `CLAUDE.md` for non-Claude agents (e.g. Codex). When the two disagree,
`CLAUDE.md` is authoritative — keep them in sync.

## Files

| File | Role |
|---|---|
| `src/index.src.html` | **The readable source** — inline CSS + JS + dicts. **Edit this, never `index.html`.** |
| `index.html` | **Built, obfuscated deploy artifact.** Committed. Produced by `npm run build`. Do not hand-edit. |
| `build.mjs` | Build: minify CSS, terser + javascript-obfuscator the JS, inject `window.BMQ_VERSION`, emit `index.html`. |
| `package.json` | Root deps (terser, javascript-obfuscator — **devDeps only; `dependencies` stays empty**) + scripts. |
| `dict-da-dk.md` / `dict-en-us.md` / `dict-de-de.md` | Source-of-truth dictionaries (Meta + UI strings; **no Numbers section**). |
| `tests/` | Node unit tests (`engine.test.mjs`) + Playwright e2e (`e2e-features`, `e2e-play`, `e2e-mobile`, `e2e-serve`). |
| `verification.md` | Acceptance criteria. **Must end with `DONE`** as the last non-empty line. |
| `tasks.md` | Work queue (idempotency rule; T-1xx = iter 2, T-2xx = iter 3). |
| `assets/` | Static assets shipped per deploy (e.g. `bunny-spritesheet.png`, 1536×1024, 7 frames). |
| `scripts/bump-version.mjs`, `scripts/deploy.mjs` | Version bump + per-version deploy to `deploy/<version>/`. |
| `docs/bunny-reference.md` | Current sprite render rules (contain-fit crop) + clearly-marked historical notes. |

## Build pipeline — the core workflow

1. **Edit `src/index.src.html` only.** It is the single source of truth.
2. Run `npm run build` → produces the obfuscated `index.html` (`prebuild` runs `npm test` first
   and aborts the build on any unit-test failure).
3. Commit **both** `src/index.src.html` and the rebuilt `index.html`.

The engine (solver + generators) lives between anchor comments in `src/index.src.html`:

```
// @@ENGINE_START@@
...engine code (solveLevel, generateCore, genCampaignLevel, genEndlessLevel, …)...
// @@ENGINE_END@@
```

Keep **exactly one** `@@ENGINE_START@@` and one `@@ENGINE_END@@`. Unit tests extract the engine
from this region; replace the whole region idempotently when changing it.

### Obfuscation + test exposure

`build.mjs` runs terser then javascript-obfuscator (stringArray base64, hexadecimal identifiers,
`selfDefending`, `disableConsoleOutput`, `renameGlobals`). Any identifier the tests drive
(`getLevel`, `loadLevelRef`, `gameState`, `progress`, `isLevelUnlocked`, `cqTest`, `BMQ_VERSION`,
…) is assigned to `window.*` in the source **and** listed in `RESERVED` in `build.mjs` so it
survives obfuscation. If an e2e test can't find a function, expose it on `window` and add its
name to `RESERVED` — do not rewrite the test around missing exposure.

## Dict sync — mandatory

`INLINE_DICTS` in `src/index.src.html` and the three `dict-*.md` files must stay identical
(Meta + UI strings; **there is no Numbers section** — the target is digits on the goal cell, not
a word). When touching dictionaries: update the `.md` (source of truth) **and** `INLINE_DICTS`,
keep the UI key set identical across all three locales, then run the dict-sync unit test.

## localStorage migration

Two-hop, idempotent, copy-before-delete chain on first load:
`i-a-number-*` → `cipher-quest-*` → `bunnys-math-quest-*`. Each hop only copies when the new key
is absent, then deletes the old key. Preserve this chain.

## Running tests

```bash
npm run build                  # rebuild index.html (runs unit tests via prebuild)
cd tests && node --test        # unit: engine, dict sync, generators, solver, isLevelUnlocked
node e2e-features.mjs          # name gate, menu, locked campaign, bunny, overlays, migration
node e2e-play.mjs              # campaign 1–36 + 50 endless in headless Chromium
node e2e-mobile.mjs            # phone viewports (390×844, 320×568) + touch + sprite height ratio
node e2e-serve.mjs             # static-host (http://) smoke test, no external requests
```

E2E test paths are derived from the repo location (`import.meta.url`) via `tests/helpers.mjs`,
so they run from any checkout (including CI on Ubuntu). All suites must pass before "done".

## PR workflow

All code work flows through pull requests on `main` — no direct commits to `main`. Branch from
`main`, make scoped changes, `npm run build` + full e2e, self-review the diff, open a PR using
`.github/pull_request_template.md`, wait for green CI **and** user approval, then squash-merge.
See `CONTRIBUTING.md` for the summary and `iteration-3.3-prompt.md` for the full workflow and
the GitHub authentication-failure protocol.

**Codex review cycle cap — up to 5 autonomous cycles before blocking.** Claude Code sends the work
to Codex itself and auto-iterates **up to 5 review+fix cycles per PR** before pausing for the human
(this supersedes the old "exactly one fix-cycle then escalate" rule). Pause only if Codex still
rejects after the 5th cycle, or a finding raises a spec/design question (design contradictions still
pause-and-ask — ordinary code findings do not). Safety net: log **each round's findings + fixes** in
`docs/reviews/<branch>.md`, and the human squash-merge is the final gate. The global
`~/.claude/commands/ship.md` mirrors this cap.

## Done signal

`verification.md`'s **last non-empty line** must be exactly `DONE` (no punctuation, no trailing
whitespace). Stale `DONE` markers mid-file are ignored — keep exactly one at the very bottom.
