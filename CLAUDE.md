# Bunny's Math Quest — Working Context

Grid-puzzle game. The player **is** a number, reshaped by operator cells on the way to a
target shown on a **green goal cell** (the digits are the target; it pulses vibrant green once
the bunny's value matches). The avatar is a pixel-art **bunny** (7-frame sprite sheet wearing a
**red bandana**, no flag; SVG fallback) — the running total rides in a floating **score badge**
pinned just above the bunny (`#bunnyScore`, iteration 9 / G2) that snaps with her on every move,
so the number stays inside the same glance as the gameboard (this replaced the old top `RESULTAT`
row). (The SVG fallback bunny still carries a small flag with the value, used only when the sprite
PNG can't load.) Brand: **Bunny's Math Quest** (rebranded from
"Cipher Quest" in iteration 3; the repo folder is `bunnys-math-quest`). Mobile-first: tap an
adjacent cell to move (arrows / WASD on desktop), no on-screen d-pad.

Vanilla JS, no framework, no runtime dependencies. Source is one readable HTML file; the
deploy artifact is a built + obfuscated HTML file **plus PWA sidecars** (iteration 18:
`manifest.webmanifest` + `sw.js`, both emitted by `npm run build`, cache named by
`BMQ_VERSION`). Works by double-click (`file://` — the service worker registers only over
http(s), so the single file keeps working) **and** served from a static host (Netlify /
GitHub Pages / Cloudflare Pages), where it is an installable, offline-capable PWA. Versioned
via `package.json` → injected as `window.BMQ_VERSION`; each step deploys to `deploy/<version>/`.

## Files

| File | Role |
|---|---|
| `src/index.src.html` | **The readable source** — inline CSS + JS + dicts. Edit this, never `index.html`. |
| `index.html` | **Built, obfuscated deploy artifact.** Committed. Produced by `npm run build`. Do not hand-edit. |
| `build.mjs` | Build: minify CSS, terser + javascript-obfuscator the JS, emit `index.html` + `manifest.webmanifest` + `sw.js`. |
| `manifest.webmanifest`, `sw.js` | **Built PWA sidecars.** Committed. Emitted by `npm run build` (precache list + cache version injected). Do not hand-edit. |
| `package.json` | Root deps (terser, javascript-obfuscator) + scripts (build / test / test:e2e). |
| `dict-da-dk.md` | Source of truth: Danish dictionary (Meta + UI strings). |
| `dict-en-us.md` | Source of truth: English dictionary. |
| `dict-de-de.md` | Source of truth: German dictionary. |
| `tests/` | Node unit tests (`engine.test.mjs`, `patch-sdk36.test.mjs`, `no-personal-paths.test.mjs`, `codex-review.test.mjs`) + Playwright e2e (`e2e-play`, `e2e-mobile`, `e2e-features`, `e2e-serve`). |
| `eslint.config.mjs`, `scripts/lint.mjs` | Lint gate (`npm run lint`): determinism ban on the engine region + hygiene on Node modules (T-309, series §7). |
| `assets/` | Static assets shipped with each deploy (e.g. `bunny-spritesheet.png`, 1536×1024, 7 frames). |
| `scripts/bump-version.mjs` | Patch-bump `package.json` version. |
| `scripts/deploy.mjs` | Copy build + assets into `deploy/<version>/`, then copy that into `deploy/latest/` (a plain directory, never a junction/symlink; `tests/deploy-latest.test.mjs`). |
| `deploy/<version>/` | Per-version deploy artifacts (committed history of each shipped step). |
| `docs/future-features.md` | Backlog of documented-but-unimplemented features (e.g. Ekspert-mode). |
| `verification.md` | Acceptance criteria, table schema. Must end with `DONE` when complete. |
| `tasks.md` | Work queue with idempotency rule (T-1xx = iteration 2, T-2xx = iteration 3). |
| `scripts/ralph.{sh,ps1}`, `loop.sh` | Ralph loop drivers (one task → one PR → stop for the human merge). |
| `scripts/run-supervised.sh` | Supervised autonomous run: preflight → worker rounds → supervisor triage. |
| `scripts/smoke-perms.sh` | Preflight for unattended runs (claude/gh/Node/lint/clean tree/hook smoke). |
| `scripts/watch-progress.sh` | Read-only progress dashboard (`--once` for a single frame). |
| `docs/escalations.md`, `docs/decisions.md`, `docs/backlog.md` | Loop state: human gates, judgment calls, deferred findings. |
| `docs/ralph-loop.md` | Ralph mechanics. **Read before running the loop.** |
| `docs/architecture/decision-log.md` | ADR log. Append per real decision. |
| `android/` | **Google Play TWA wrapper** (Bubblewrap project, package `dk.tbjensen.bunny.mathquest`): `twa-manifest.json` + generated Gradle project, `bubblewrap-init.mjs` (scripted init), `patch-sdk36.mjs` (target SDK ≥ 36). Signed `.aab` via `scripts/android-build.mjs` (signing from gitignored `keystore.properties`). Runbook: `docs/twa-release.md`. |
| `docs/twa-release.md` | TWA runbook: recreate / build / verify / upload the wrapper; Digital Asset Links (`.well-known/assetlinks.json`). |
| `scripts/codex-review.sh`, `docs/codex-review-setup.md` | Local adversarial review (`--base main`, `REVIEW_CMD='codex exec --sandbox read-only -'`) → `docs/reviews/<timestamp>.md` + `VERDICT:`. |
| `.codex/hooks.json`, `.codex/hooks/`, `.claude/hooks/` (`pre_tool_write.sh`, `payload.mjs`, `_lib.sh`) | Safety hooks copied verbatim from bunnys-word-quest (the reference); shared files are identical in both dirs. They parse the payload with node (`payload.mjs`; no node = blocked): writes only inside the repo root, checked on the resolved target (links, junctions, hard links); the Codex bash hook normalises the decoded command before its deny rules and is a **tripwire, not a sandbox** (`docs/decisions.md` 2026-11-25; stop rule in `docs/backlog.md`). Codex side uses repo-relative commands; Claude side is wired in `.claude/settings.json` (write hook only). Smoke: `scripts/smoke-codex-hooks.sh` (run by `tests/codex-hooks.test.mjs`). |
| `scripts/personal-paths.mjs` | The one "personal path" definition: redacts review logs (used by `codex-review.sh`) and backs `tests/no-personal-paths.test.mjs`. Shared with bunnys-word-quest. |

## Build pipeline — the core workflow

1. **Edit `src/index.src.html` only.** It is the single source of truth.
2. Run `npm run build` → produces the obfuscated `index.html`. (`prebuild` runs `npm test` first.)
   `build.mjs` reads the version from `package.json` and injects `window.BMQ_VERSION`.
3. Commit both `src/index.src.html` and the rebuilt `index.html`.

### Per-task deploy

After each task that changes runtime code or assets, once tests pass **and the review is
`VERDICT: PASS`** (never before a green review; see *Non-negotiable invariants*):

```bash
node scripts/bump-version.mjs  # patch-bump package.json FIRST — build stamps this version
npm run build                  # prebuild runs the unit suite; aborts on failure
node scripts/deploy.mjs        # copy build + assets to deploy/<version>/, then a plain copy to deploy/latest/
```

> **Order matters: bump BEFORE build.** `build.mjs` stamps `package.json`'s version into
> `index.html` (`window.BMQ_VERSION`), `manifest.webmanifest`, and `sw.js` (cache name
> `bmq-<version>`). Building before bumping would deploy artifacts carrying the old version;
> `deploy.mjs` now refuses to copy artifacts whose stamped version doesn't match `package.json`.

If `npm run build` fails, do **not** bump or deploy — fix or revert first. `deploy.mjs` is
idempotent (re-running for the same version overwrites cleanly) and copies `index.html`,
`manifest.webmanifest`, `sw.js`, the dict `.md` files, `privacy.html`, `terms.html`, the whole
`assets/` dir (minus `assets/_src/`), `.well-known/`, and a `version.txt`. (Host is Cloudflare
Pages, which serves the repo root; no `netlify.toml` / `.nojekyll` — T-309.)

### PR workflow — mainline is `main`

All code work flows through **pull requests on `main`** — no direct commits, no force-push (branch
protection enforces this server-side). Branch from up-to-date `main`, make one scoped change, build
+ run the full e2e suite, self-review the diff (`/review`), commit locally, then the **human pushes
the branch** (the agent never pushes; see *Non-negotiable invariants*), a PR is opened, and it is
squash-merged after green CI **and** user approval. The full procedure (including the GitHub auth-failure protocol) is
in `CONTRIBUTING.md` / `AGENTS.md`. **`origin/master` is stale — never base or merge PRs on it.**

#### Codex review cycle cap — up to 5 autonomous cycles before blocking

Claude Code sends the work to Codex itself and **auto-iterates up to 5 review+fix cycles per PR**
before pausing for the human (superseded the old "exactly ONE fix-cycle then escalate" rule). Stop
and ask the human only if (a) Codex still rejects after the 5th cycle, or (b) a finding raises a
spec/design question rather than an ordinary code bug (design contradictions still pause-and-ask).
Safety net for the up-to-5 unsupervised rounds: summarise **each round's findings + fixes** in
`docs/reviews/<branch>.md` so the human can audit the trail, and the final **human squash-merge** is
the gate. Don't expand scope mid-loop. (Global `~/.claude/commands/ship.md` mirrors this cap.)

The engine (solver + generators) lives between anchor comments in `src/index.src.html`:

```html
// @@ENGINE_START@@
...engine code (solveLevel, generateCore, genCampaignLevel, genEndlessLevel, …)...
// @@ENGINE_END@@
```

When modifying the engine, replace the region between the anchors (idempotent / re-runnable).
Unit tests extract the engine from this region; **e2e tests drive the built `index.html`, so
rebuild before running e2e.**

### Obfuscation + test exposure

`build.mjs` runs terser then javascript-obfuscator (stringArray base64, hexadecimal identifiers,
`selfDefending`, `disableConsoleOutput`, `renameGlobals`). The test/e2e API
(`getLevel`, `loadLevelRef`, `gameState`, `progress`, `isLevelUnlocked`, `cqTest`, …) is assigned
to `window.*` at the end of the source and kept stable across obfuscation via `reservedNames`
in `build.mjs`. If an e2e test can't find a function, expose it on `window` in the source and add
its name to `RESERVED` — do not rewrite the test to work around missing exposure.

## Modes

- **Campaign (Rejsen)** — 100 procedural, rising-difficulty levels, deterministic per a campaign
  *salt*. Locked progression: only level 1 is unlocked; completing N unlocks N+1. Restart
  re-locks all but level 1 and re-rolls fresh levels (new salt). Picker shows lock / unlocked /
  done / current states.
- **Endless (Tilfælde)** — Let / Mellem / Svær. A **fresh** procedural level every start
  (replaying the same difficulty twice gives a different board).
- **Daily (Dagens)** — one level seeded by the UTC date; ✓ + streak when solved.
- **Continue (Fortsæt)** — visible only when `bunnys-math-quest-last` exists.

## Dict sync — mandatory

`INLINE_DICTS` in `src/index.src.html` and the three `.md` files must stay identical (Meta + UI
strings; **there is no Numbers section** — the target is shown as digits on the goal cell, not as a
word). When touching dictionaries: update the `.md` (source of truth) **and** `INLINE_DICTS`, keep
the UI key set identical across all three locales, then run the dict-sync unit test.

> **Three-locale alignment is non-negotiable.** Any user-facing string change touches all three
> locales (da-DK, en-US, de-DE) in the same commit. Source-of-truth is the three dict-*.md files;
> runtime mirror is INLINE_DICTS in src/index.src.html. The dict-sync unit test enforces structural
> equality; the author is responsible for semantic equality (a key with three placeholder strings
> passes the sync test but is not done — write the real translations).

## localStorage

Keys: `bunnys-math-quest-{name,lang,progress,last,daily,tutorial-seen,highscore,version}`.
`migrateLocalStorage()` runs a two-hop chain on first load, each hop copying old→new only when
the new key is absent and then deleting the old key (both idempotent):
`i-a-number-*` → `cipher-quest-*` → `bunnys-math-quest-*`.

## Running tests

```bash
npm run build                  # rebuild index.html (runs unit tests via prebuild)
cd tests && node --test        # unit (engine, dict sync, generators, solver, isLevelUnlocked)
node engine-playthrough.mjs    # headless solver run over generated levels (part of `npm test`)
node e2e-features.mjs          # name gate, menu, locked campaign, bunny/facing, goal cell, migration
node e2e-play.mjs              # campaign 1–36 + 50 endless in real Chrome
node e2e-mobile.mjs            # phone viewports + touch
node e2e-serve.mjs             # static-host (http://) smoke test, no external requests
```

`npm test` = `node --test && node engine-playthrough.mjs`; `npm run test:e2e` runs the four e2e
suites in the order above. All must pass before declaring done.

## Notes

- e2e file paths are derived from `import.meta.url` in `tests/helpers.mjs` (`REPO`/`BUILT_PATH`/`URL`), so they run from any checkout — no hardcoded paths to update when the repo moves.
- Engine invariants: every operator reachable (no stranded ops), all levels solvable within
  `maxMoves`, targets ∈ [2,100], gentle start (level 1 = 4×4, one `+`), deterministic generation
  (no wall-clock). Endless/daily/campaign use `minSolutionPaths` to guarantee multiple routes where
  it's cheap (small boards).

## Done signal

`verification.md`'s **last non-empty line** must be exactly `DONE` — no punctuation, no whitespace.
`scripts/ralph.{sh,ps1}` reads this to exit the loop. Stale `DONE` mid-file is ignored.

## Non-negotiable invariants (STOP and ASK if blocked)

These mirror the user-level auto-mode rules for this repo, so the repo's own rules are at least
as strict as `~/.claude/settings.json` (which keeps its entries).

- **Pushing is HUMAN-ONLY.** The autonomous loop commits locally and **never pushes**; `git push`
  to origin is a human action, gated by the `scripts/githooks/pre-push` guard (blocks unless
  `ALLOW_PUSH=1` is set for that one invocation; activate per clone with
  `git config core.hooksPath scripts/githooks`; tested by `tests/pre-push.test.mjs`).
- **No force-push, no history rewrite of `main`.** Never `git push --force` / `--force-with-lease`
  / a `+refspec`, and never rewrite history that `main` contains (branch protection guards the
  remote too). This holds for the human-gated push as well.
- **No deploy outside the landing sequence.** `node scripts/deploy.mjs` runs only as part of the
  documented `/ship` → self-verify → review `VERDICT: PASS` sequence; never ad hoc, never before
  a green review. Deploy publishes a runnable build.
- **`gh pr merge` is not fully automatic.** Squash-merging a PR in `torbenboeck/bunnys-math-quest`
  requires green CI **and** explicit user approval per `CONTRIBUTING.md`.

## Harness / safety

Ralph runs `claude --dangerously-skip-permissions`, so `.claude/settings.json` deny/ask rules are
documentation, not enforcement during the loop — the real net is the user's global
`~/.claude/hooks/`. State lives in files (`tasks.md` + `verification.md`), not context. Don't do
destructive things (`rm -rf src/`, force-push, delete `.git`) even though rules won't block them.

## Lessons learned

- **Runtime probes beat a reviewer's diagnosis.** When an external review's *root cause*
  contradicts what the running code actually does, verify against the live build before
  implementing — the runtime wins. Iteration-5 review finding **B10** claimed the "bunny splits
  in two" came from the avatar being re-parented into each cell's wrapper on move, and prescribed
  hoisting it to a board-level element. Runtime probes showed the bunny was *already* a single
  element under `#board`, never inside a `.cell`, moved by a `transition: left, top` **glide** — so
  B10's premise was false and its fix (which kept the same glide) would not have changed anything.
  The real cause was the glide making the tall, narrow sprite straddle the inter-cell gap mid-move;
  the real fix (iteration 8 / **E1**) was to drop that transition so the bunny snaps, keeping the
  `figHop` bounce. B10's hoist was not implemented. See `verification.md` Iteration 8.
  **Iteration 9 / G1 sequel:** E1 was *still* not the whole story — playtest showed the bunny
  splitting *inside a single cell*. Probes (H1 SVG-reshown, H2 double-draw, H3 two-canvases) were
  all falsified; a per-frame canvas pixel-cluster read found the true cause: the 7 bunnies aren't
  tiled at `naturalWidth/7 = 219.43px` (non-integer), so `sx = fi*spriteFW` drifts off the bunny
  and the mid-hop crop straddled the gap between two sheet bunnies, painting fragments of both.
  Fix: a measured per-frame crop table (`FRAME_X`). Lesson restated: **don't stop at the first
  plausible fix — verify the symptom is actually gone with a runtime probe.** The split survived
  *two* "fixes" (B9, E1) precisely because neither was probed against the real rendered pixels.
