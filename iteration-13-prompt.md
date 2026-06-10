# Iteration 13 — playtest fixes (theme, teleport, bonus budget, toast, dev-mode, messages)

Fresh playtest findings on live 3.8.2. One feature PR via `/ship`, then a release PR via
`/deploy patch` to the next patch version (e.g. 3.8.3). Worked-example tutor is **out of scope**
(separate spec: `docs/design/worked-example-tutor.md`).

## Standing rules (do not violate)
- Branch from **up-to-date `origin/main`** — NOT stale local; `origin/master` is stale.
- Edit **`src/index.src.html` only**; engine changes stay between `@@ENGINE_START@@`/`@@ENGINE_END@@`.
  `index.html` is built, never hand-edited.
- **Three-locale alignment is non-negotiable.** Findings F6 + F7 add user-facing strings → update
  `INLINE_DICTS` (runtime mirror) **and** all three `dict-*.md` files in the same commit, keep the
  UI key set identical across da-DK / en-US / de-DE, then run the dict-sync unit test.
- **Runtime probes beat reviewer diagnosis** — root causes below were probed against live code;
  re-verify against the built `index.html` before declaring done.
- Feature PR via `/ship` (Codex gate, ONE fix-cycle per finding-set). Release PR via `/deploy patch`
  (mechanical, NO auto-merge, Windows symlink check at `deploy/latest/`).
- Solo code-owner override for merges: `gh pr merge <n> --squash --admin --delete-branch`.

This is a large finding-set across engine + UI. If Codex review gets noisy, it is acceptable to
split into two PRs (F2/F3 engine first, then F1/F4/F5/F6/F7 UI) — but one sectioned PR is fine.

---

## F1 — flavor theme: persist + distinct colours (playtest #1 prev + #4 new)

**Symptoms:** (a) the theme barely changes anything and resets every level; (b) "the theme is
always green."

**Root cause (probed):** `applyFlavor(variant)` adds `theme-<variant>` to `#board` (~L2042), but
`loadLevelRef` clears it on every level load (~L1828). And `FLAVOR_VARIANTS = ["forest","meadow",
"twilight"]` (~L589) maps to CSS `theme-forest #16271a` + `theme-meadow #21341c` (both dark green) +
`theme-twilight #211a36` (~L191–193) — two of three are green, all near-identical to the dark board.

**Fix:**
1. **Persist** the active theme until a new flavor cell changes it: store the active variant in
   `gameState` + a new localStorage key `bunnys-math-quest-theme` (follow the `bunnys-math-quest-*`
   namespace + the migration/save patterns), and re-apply it in `loadLevelRef` instead of clearing
   it (~L1828). A flavor cell sets + persists the new variant.
2. **Distinct, brighter-but-still-dark palette.** Replace the variants with four clearly different
   hues: `FLAVOR_VARIANTS = ["forest","ocean","sunset","twilight"]` and CSS backgrounds e.g.
   `theme-forest #1c3a24` (green), `theme-ocean #16273f` (blue), `theme-sunset #3a2616` (amber),
   `theme-twilight #2a1a3a` (purple). Tune so each reads as visibly different yet keeps tile
   contrast. (Changing the array length is cosmetic: `ri()` consumes one rng() call either way, so
   layout/solvability determinism is unchanged — but re-run the suite to confirm no snapshot drift.)

No engine/solver impact. No new UI strings (the existing `toast.flavor` already fires).

## F2 — teleport: render the portal art + enforce a minimum gap (playtest #3 prev)

**Symptoms:** the teleporter is boring (jumps to the cell right next to it) and visually unclear.

**Root cause (probed):** `placeSpecials` picks two operator-free interior **path** cells `a`,`b`
with only `b !== a` (~L611–625) — no minimum separation, so endpoints can be adjacent. Rendering is
just the CSS `.cell.special.teleport` purple tile + a pulsing `.specialMark` (~L167–168) — no portal.

**Fix:**
1. **Min-gap:** require a meaningful index gap between the two path cells, e.g.
   `Math.abs(a - b) >= Math.max(3, Math.round(path.length * 0.33))`. If no candidate pair satisfies
   it, **skip** the teleport that level (place no trivial teleport). Keep it deterministic (rng).
2. **Art:** an asset already exists — `assets/portal-pair-sheet.png` (512×256 RGBA, two 256×256
   frames: **frame A teal-cyan** at x=0, **frame B violet-magenta** at x=256). Render **frame A** at
   the `(x,y)` endpoint and **frame B** at `(x2,y2)` (the pair). Simplest: CSS
   `background-image:url(assets/portal-pair-sheet.png); background-size:200% 100%;` with
   `background-position:0 0` for A and `100% 0` for B on the special marker; keep a gentle
   `telePulse`. Mirror however `bunny-spritesheet.png` is already referenced so it works both
   `file://` and served. `deploy.mjs` copies `assets/` wholesale, so the sheet ships automatically.

**Tests:** add an assertion that a placed teleport's endpoint index gap ≥ the threshold; existing
teleport solver-modelling invariants (engine.test / engine-playthrough) must still pass.

## F3 — bonus detour budget: full 2×D refund (playtest #4 prev — option B)

**Symptom:** taking an off-path `?` cell can strand you (you run out of moves and can't finish).

**Root cause (probed):** off-path mystery cells (bonus/hint/flavor) are placed at any distance `D`
from the path, but the runtime refund is a **flat** `DETOUR_BONUS_MOVES = 2` (~L592) granted in
`activateSpecial` (~L2002) regardless of `D`. A cell `D` steps off costs `2D` moves round-trip but
refunds only 2 → net `−(2D−2)`. `bonusAvoidable` only guarantees a *bonus-avoiding* win exists, not
that taking it still wins.

**Fix (option B — full refund, chosen):**
1. In `placeSpecials`, **store the path-distance** on each off-path special: `sp.dist = D[k]` (the
   BFS distance already computed in `D`).
2. In `activateSpecial`, grant `2 * (sp.dist | 0)` extra `maxMoves` instead of the flat 2, so the
   full round-trip is always refunded → no stranding at any depth. The reward toast (`toast.extraMoves`)
   shows the actual number.
3. Stars/efficiency are unaffected — they already score against the immutable `baseMaxMoves` (F3 from
   iter 12), so the inflated `maxMoves` only extends the lose-budget. This **preserves** the
   points-vs-stars trade-off (a deep detour costs stars but never the level).
4. `DETOUR_BONUS_MOVES` can be removed or repurposed; the refund is now `2×dist`.

**Tests:** the existing bonus/special e2e (which hand-set `dist:1`) and any unit test asserting a
flat +2 must be updated to assert refund `== 2 × dist`. Add a regression: a `dist:2` off-path bonus
grants +4 and the level stays winnable after taking it.

## F4 — toast lingers too short (playtest #5 prev)

**Root cause:** `.toast.show{ animation:toastPop 1.8s ease-out forwards; }` (~L183) + keyframe
(~L184–187). Too quick for a reading-behind 10-year-old.

**Fix:** lengthen to ~**3.5s** and hold full opacity longer — adjust the keyframe so it stays at
`opacity:1` until ~80% and only fades at the end. CSS-only.

## F5 — developer mode: triple-tap the version → level jump + salt (playtest #7 prev)

**Goal:** let Torben jump to any campaign level (bypassing locks) and read the `campaignSalt`,
hidden from Frida's normal flow.

**Hooks:** `startCampaign(n, fresh)` exists (~L1851); the version is injected as `window.BMQ_VERSION`
and shown in the UI. **Activation: triple-tap the version element** (3 taps within ~600ms) opens a
small dev panel.

**Panel contents:**
- A number input / prev-next buttons to jump to campaign level **1–100**, bypassing the lock. Load
  the level for inspection **without** advancing progress (do not mutate `campaignReached`
  /`completedLevels` from a dev jump — guard `onWin`'s progress writes behind a `gameState.devJump`
  flag, or load via a non-progress path).
- Display the current `campaignSalt` as selectable text (so a level can be reproduced offline).

Keep it lightweight and obscure (no persistent visible UI). Expose a minimal `cqTest` hook (e.g.
`cqTest.devJump(n)`) and add its name to `RESERVED` in `build.mjs` if an e2e test needs it. Add a
minimal e2e that the triple-tap reveals the panel and a jump loads the target level.

## F6 — division: explain why it fails (playtest #1 new)

**Root cause:** an impossible division in `move()` only does `flashRed` + `shake` (~L1914) — no text.

**Fix:** show a toast (reuse `showToast`) with a new templated string. New dict keys (all three
locales + `INLINE_DICTS` + dict-*.md):
- `toast.divNo` — da `"{n} går ikke op i {v}"` · en `"{n} doesn't divide {v}"` · de
  `"{n} geht nicht in {v} auf"` (where `{n}` = the divisor, `{v}` = the bunny's current value).

## F7 — quiz: textual right/wrong feedback (playtest #2 new)

**Root cause:** `answerQuiz` (~L2090) gives only a green/red flash, no words.

**Fix:** show a short feedback line **in the quiz modal** (not a board toast — the modal covers the
board): on correct → "Rigtigt!", on wrong → "Prøv igen" (the modal then re-rolls the question as
today). Add a small feedback element to the quiz modal markup. New dict keys (all three locales +
`INLINE_DICTS` + dict-*.md):
- `quiz.correct` — da `"Rigtigt!"` · en `"Correct!"` · de `"Richtig!"`
- `quiz.retry` — da `"Prøv igen"` · en `"Try again"` · de `"Nochmal"`

---

## Build + verify
- `npm run build` (prebuild runs the unit suite). Then run the full suite:
  `cd tests && node --test` · `node engine-playthrough.mjs` · `node e2e-features.mjs` ·
  `node e2e-play.mjs` · `node e2e-mobile.mjs` · `node e2e-serve.mjs`. All green before proceeding.
- Run the **dict-sync** unit test after F6/F7 (and verify the real translations, not placeholders).
- **Runtime-probe** against the built `index.html`: theme persists across a level change and shows a
  visibly different colour (F1); a teleport renders the portal art with separated endpoints (F2);
  taking a `dist≥2` bonus still lets you finish (F3); the toast stays ~3.5s (F4); triple-tap reveals
  the dev panel and a jump works (F5); an impossible division shows the message (F6); the quiz shows
  Rigtigt!/Prøv igen (F7).

## Ship → deploy
1. `/ship` the feature branch (Codex gate, one fix-cycle per finding-set). Squash-merge after green
   CI + Codex PASS: `gh pr merge <n> --squash --admin --delete-branch`.
2. `/deploy patch` on updated `main` → release PR (patch bump + `deploy/<new>/` + `deploy/latest/`
   re-point). **Verify no `mode-120000` (symlink) entries staged at `deploy/latest/`** before merge.
   NO auto-merge — Torben squash-merges the release PR after the symlink check.

## OUT OF SCOPE this round
- **Worked-example tutor** (playtest #3 new) — its own design spec at
  `docs/design/worked-example-tutor.md`. Do not implement here.
- **Campaign linearity** (`docs/design/campaign-linearity.md`) — still pending a chosen model.
