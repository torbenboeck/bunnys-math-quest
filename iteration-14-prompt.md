# Iteration 14 — quiz help: worked-example tutor (W1) + solve-the-level path hint (W2)

Two help features for a struggling player. **Depends on iter-13 being merged first** — both live in
the quiz modal that iter-13 F7 modifies, so branch from `origin/main` only after iter-13 lands.

**Recommended:** ship as **two sequential feature PRs** — W1 first via `/ship`, merge, then W2 from
updated `main` via `/ship` — then one `/deploy patch`. (Each is large; two Codex reviews stay focused.
One sectioned PR is acceptable if you prefer.)

## Standing rules (do not violate)
- Branch from **up-to-date `origin/main`** — NOT stale local; `origin/master` is stale.
- Edit **`src/index.src.html` only**; engine/pure-logic changes stay between
  `@@ENGINE_START@@`/`@@ENGINE_END@@` so the unit tests can extract them. `index.html` is built.
- **Three-locale alignment is non-negotiable.** Both features add many user-facing strings → update
  `INLINE_DICTS` **and** all three `dict-*.md` in the same commit, keep the UI key set identical
  across da-DK / en-US / de-DE, run the dict-sync test, and write **real translations** (the test
  enforces structure, you own semantics).
- **Runtime probes beat reviewer diagnosis** — verify against the built `index.html` before done.
- `/ship` per feature PR (Codex gate, ONE fix-cycle per finding-set). `/deploy patch` for the release
  PR (mechanical, NO auto-merge, Windows symlink check at `deploy/latest/`).
- Solo merge override: `gh pr merge <n> --squash --admin --delete-branch`.

---

## Integration anchors (verified against merged `main`, post iter-13)

These line numbers were re-checked after iter-13 merged — use them, not the older guesses below.

- **Engine anchors:** `@@ENGINE_START@@` L614 · `@@ENGINE_END@@` L1192. Quiz helpers: `quizCategory`
  L1085, `quizOperands` L1101, `buildQuizQuestion` L1143, `genQuizQuestion` L1158. **Place
  `explainEquation` between `quizOperands` (L1101) and `buildQuizQuestion` (L1143)**, and add it to
  the engine export list at `@@ENGINE_END@@` **and** to `extractEngine`'s return list in
  `tests/helpers.mjs` (~L19) — otherwise `engine.test.mjs` can't see it.
- **Quiz modal markup:** `#quizBack` L578, `#quizPrompt` L581, `#quizOptions` L582, **`#quizFeedback`
  L583 (added by iter-13 F7 — reuse it; do NOT add a new feedback element)**, `#quizCancel` L584.
  Feedback helper `setQuizFeedback(msg, kind)` L2288–2293 (toggles `.correct`/`.wrong`).
- **Quiz flow:** `openQuiz` L2212 · `renderQuiz` L2221 (uses `genQuizQuestionAvoiding` from iter-13;
  clears feedback) · `answerQuiz` L2251 (F7 calls `setQuizFeedback(t("quiz.correct"/"quiz.retry"))`) ·
  `cancelQuiz` L2278 · `closeQuiz` L2279.
- **Path/route + glow:** `solvePath` **L765** · `showHint` **L2119** (yellow `.hintGlow`, 3000ms) ·
  `.hintGlow` CSS L176–177. **No red variant exists** — add `.pathHintGlow` (red, ~8000ms).
- **devJump (F5):** `gameState.devJump` declared L1253, set true in `devJump(n)` L1929, false in
  `startCampaign/startEndless/startDaily` L1920–1922. It gates **progress/score/persistence only**
  (`loadLevelRef` L1875/L1908, `onWin` L2158/L2162, `applyFlavor` L2136, `markIntroSeen` L2192).
  **W2's `pathHintUsed` must NOT be gated by devJump** (it's a gameplay feature; stars=0 must apply
  even under a dev jump so it's testable).
- **Theme + reset point:** `loadLevelRef` L1866; `applyBoardTheme` L2125–2130 re-applies the
  persisted theme at L1893. **Reset `gameState.pathHintUsed=false` and clear the red trail here (L1893).**
- **Scoring hook:** `onWin` L2145 calls `scoreLevel` (L1055) at **L2154**. Force `sc.stars = 0`
  **after** `scoreLevel` returns (post-L2154) when `pathHintUsed` — `scoreLevel` itself stays unaware.
- **Specials detection:** `activateSpecial` L2076; runtime clone `gameState.specials` L1890.
  **Specials are campaign-only** — in Endless/Daily `gameState.specials` is `[]`, so W2's
  `N = 3 + (hasSpecial ? 2 : 0)` is always 3 there.
- **`build.mjs` RESERVED** (L20–24) currently:
  `getLevel, loadLevelRef, makeRandomRef, nextRef, setLanguage, gameState, progress,
  isLevelUnlocked, showMenu, startMode, cqTest, BMQ_VERSION, shouldShowContinue`. **Add**
  `explainEquation` plus any new `cqTest.*` rescue hooks (e.g. `cqTest.startRescue`,
  `cqTest.pathHintUsed`, `cqTest.rescueProgress`).

---

# W1 — worked-example tutor (playtest #3 new)

Full design + locked decisions: **`docs/design/worked-example-tutor.md`**. Summary of decisions:
**Phase 1 (reveal, non-interactive)** · **all four operators** (`+`,`−`,`×`,`÷`) · **always
available** (not gated by the D1 hints toggle) · **up to 3 digits**.

**What:** a **"Hjælp"** button on the quiz modal opens an overlay that reveals, step by step, how to
compute the *current* quiz equation using the standard Danish folkeskole column method (carry/borrow,
short ×/÷). It teaches the method; it must **not** auto-fill the answer — the child returns to the
still-open quiz and picks.

**Decomposition engine (the main correctness surface):**
- Add a pure, deterministic `explainEquation(a, b, op)` **inside the engine anchors** (so
  `engine.test.mjs` can extract it), expose it on `window`, add its name to `RESERVED` in `build.mjs`.
- It returns an **ordered list of step descriptors** — `{ kind, vals }` — that the UI renders via
  dict templates (so the math is locale-independent; only the phrasing is translated). Cover all four
  operators across **1–3 digit** operands:
  - **`+`**: per-column add ones→tens→hundreds with carry (`mente`).
  - **`−`**: per-column subtract with borrow (`veksle/låne`) across columns.
  - **`×`**: short multiplication by the level operand, carry per column.
  - **`÷`**: short division (in-game divisions are clean — no remainder).
- **Unit-test** each operator across the 1–3 digit range: assert every column's digit + carry/borrow
  and that the final step equals `a ∘ b`. Include carry-chain (`99+1`), multi-borrow (`100−7`),
  3-digit short ×/÷ cases.

**UI:**
- "Hjælp" button on the quiz modal (always shown). Opens a reveal overlay with a "næste"/"next"
  step-reveal, fits small phone viewports (modal-over-modal), and returns to the open quiz on close.

**Dict keys (all three locales + `INLINE_DICTS` + dict-*.md) — author the real translations.** Use a
templated per-step key set, e.g.:
- `help.button` — da `"Hjælp"` · en `"Help"` · de `"Hilfe"`
- `help.title` — da `"Sådan regner du det ud"` · en `"How to work it out"` · de `"So rechnest du es aus"`
- `help.setup` — da `"Stil op: {a} {op} {b}"` · en `"Set it up: {a} {op} {b}"` · de `"Stell auf: {a} {op} {b}"`
- `help.column.ones` / `help.column.tens` / `help.column.hundreds` — column labels ("enere/tiere/
  hundreder" · "ones/tens/hundreds" · "Einer/Zehner/Hunderter")
- `help.carry` — da `"{d} i mente"` · en `"carry {d}"` · de `"{d} im Übertrag"`
- `help.borrow` — da `"lån en {place}: {x} − {y} = {r}"` · en `"borrow a {place}: {x} − {y} = {r}"` ·
  de `"borge einen {place}: {x} − {y} = {r}"`
- `help.step` — generic "{x} {op} {y} = {r}" line
- `help.result` — da `"Resultat: {r}"` · en `"Result: {r}"` · de `"Ergebnis: {r}"`
- `help.next` / `help.close` — reveal controls.

(Add whatever additional step keys the decomposition needs; keep the key set identical across the
three locales.)

**Tests:** decomposition unit tests (above); dict-sync; an e2e that the Hjælp button opens the tutor,
steps advance, and closing returns to the quiz without filling the answer.

---

# W2 — solve-the-level path hint (rescue)

**What:** an always-visible **"Sidder du fast?"** button. Tapping it starts a rescue flow: the player
must answer **3 quiz questions correctly** (**+2 more if the level has any special cell → 5 total**),
generated in the level's category/difficulty (`genQuizQuestion`, forgiving re-roll on wrong, like the
goal quiz). On reaching the required count, the **optimal route lights up as a red glowing trail**.
Using it forfeits the level's **stars** (see scoring). Available in **all modes**.

**Reuse what exists:**
- `solvePath(level)` (**L765**) already returns the optimal route (models operators + teleport) as an
  ordered `{x,y}` list — use it directly. If multiple shortest routes exist it returns one; that's
  fine ("one of them").
- The path-glow mechanism exists: `showHint()` (**L2119**) glows `solvePath` cells with `hintGlow`
  (yellow, 3s) for the `hint` special. **Add a RED variant** (`.pathHintGlow` or a `hintGlow.red`
  modifier) for W2 and a connecting feel along the route.

**Cost / counting:**
- Required correct answers `N = 3 + (gameState.specials && gameState.specials.length ? 2 : 0)`.
- Reuse the quiz modal in a "rescue" mode: show progress `help.progress` ("Spørgsmål {i} af {n}"),
  count correct answers, re-roll on wrong (forgiving, no penalty). A cancel returns to play with no
  reveal and no cost.

**Reveal:**
- After `N` correct, clear the rescue modal and light the optimal route in **red** for a generous
  duration — persist until the level ends (won/lost) or a long timeout (~8s), longer than the 3s
  special hint, so a stuck player can act on it. Clear on `loadLevel`.

**Scoring penalty (no stars):**
- Set `gameState.pathHintUsed = true` when the reveal fires; reset it in `loadLevelRef`.
- In the win path (`onWin`/`scoreLevel` consumption), when `pathHintUsed` is true force the level's
  **stars to 0** for that win (points may stand; the medal is the integrity cost). Show a small note
  via `help.noStars`.

**Availability:** always-visible button during play, in campaign / endless / daily. (It is the
player's choice to pay the quiz cost.)

**Dict keys (all three locales + `INLINE_DICTS` + dict-*.md):**
- `help.stuck` — da `"Sidder du fast?"` · en `"Stuck?"` · de `"Steckst du fest?"`
- `help.progress` — da `"Spørgsmål {i} af {n}"` · en `"Question {i} of {n}"` · de `"Frage {i} von {n}"`
- `help.revealed` — da `"Her er vejen!"` · en `"Here's the way!"` · de `"Hier ist der Weg!"`
- `help.noStars` — da `"Ingen stjerner denne gang"` · en `"No stars this time"` · de `"Keine Sterne diesmal"`

**Tests:**
- e2e: the "Sidder du fast?" button is visible in each mode; answering `N` correct reveals the red
  route (assert the route cells gain the red-glow class); a level with a special requires `N=5`;
  cancelling reveals nothing and costs nothing.
- unit/e2e: a win after `pathHintUsed` scores **0 stars** (and a normal win is unaffected).
- Expose any needed hook on `window` + `RESERVED` (e.g. `cqTest.pathHintUsed()`, `cqTest.startRescue()`).

---

## Build + verify (both)
- `npm run build` (prebuild runs unit suite). Full suite: `cd tests && node --test` ·
  `node engine-playthrough.mjs` · `node e2e-features.mjs` · `node e2e-play.mjs` ·
  `node e2e-mobile.mjs` · `node e2e-serve.mjs`. Run **dict-sync**. All green.
- **Runtime-probe** the built `index.html`: W1 Hjælp button reveals correct worked steps for each
  operator (try `21−7`, `27+15`, `23×3`, `84÷4`, and a 3-digit case) without filling the answer;
  W2 button appears in all modes, 3 (or 5 with a special) correct answers light the route **red**,
  and the subsequent win shows **0 stars**.

## Ship → deploy
1. `/ship` **W1** (Codex gate). Squash-merge after green CI + Codex PASS:
   `gh pr merge <n> --squash --admin --delete-branch`.
2. `/ship` **W2** from updated `main`. Squash-merge the same way.
3. `/deploy patch` → release PR (patch bump + `deploy/<new>/` + `deploy/latest/` re-point). Verify no
   `mode-120000` (symlink) entries staged at `deploy/latest/` before merge. NO auto-merge — Torben
   squash-merges after the symlink check.

## Out of scope
- W1 Phase 2 (guided sub-questions) — later follow-up per the spec.
- Campaign linearity (`docs/design/campaign-linearity.md`) — still pending a chosen model.
