# Future Features — Bunny's Math Quest

Documented-but-unimplemented ideas. Each section is a feature with enough detail to pick
up later. Append new ideas as `## H2` sections; do not implement from this file without a
corresponding task in `tasks.md`.

## Ekspert-mode (multiple-choice difficulty)

A new difficulty tier in **Endless** mode (and a post-Mester campaign branch). When the bunny
is adjacent to an operator cell, the cell's operator is **hidden**; the player must mentally
compute the post-operator value. The UI presents 3–4 number choices (one correct, the others
plausible-wrong, derived by ±1 or sign-flip of a sub-step). Tapping the correct choice applies
the operator and moves the bunny onto the cell. A wrong choice does nothing: no movement, no
penalty, just a subtle shake. Pedagogically this forces actual mental arithmetic instead of
walk-and-discover.

### Implementation hooks (document only — do not implement yet)

- `gameState.expertMode` — boolean flag, set when starting an Ekspert level.
- Operator-cell render mode — hide vs. show the operator symbol on `op` cells (a CSS class
  toggled off `op` rendering when `expertMode`, plus a "?" glyph).
- New component: a **choice-bar** with 3–4 buttons (touch + click), shown when the bunny is
  adjacent to a still-active operator cell and `expertMode` is on.
- Choice generator — given the bunny's value and the adjacent operator, build 1 correct result
  plus 2–3 plausible distractors (±1 on the operand, or a sign/▢operation flip of a sub-step),
  shuffled deterministically per level seed.
- Move gating — in `move()`, when `expertMode` and the target is an active operator cell, defer
  the value change to the choice-bar instead of applying it on step.
- New dict keys (all three locales + `INLINE_DICTS`): `mode.expert`, `mode.expert.desc`,
  `mode.expert.locked`.
- Engine: `solveLevel` is unchanged (the math is identical); only the *input modality* differs,
  so the existing solver/generators can produce Ekspert levels as-is.

### Open questions

- Unlock gate: after completing campaign Mester band, or a standalone Endless tier?
- Distractor difficulty curve — how far from the correct answer should wrong choices sit?
- Accessibility: keyboard mapping for the choice-bar (1–4 number keys).

## Quiz cells (hidden-target, forgiving, generative)

> **⚠️ SUPERSEDED by [Iteration 12 — goal-cell quiz + mechanical specials](#iteration-12--goal-cell-quiz--mechanical-specials--background-flavor--tutorial-hints).**
> The hidden-target model shipped in **v3.7.0** and is the *current* `main` behaviour, but iter 12
> replaces it: the target becomes visible again (no `"?"`, no `gameState.targetRevealed`), and the
> quiz triggers on **goal-cell entry** instead of revealing the target. Kept here as the historical
> record of the v3.7.0 behaviour the iter-12 refactor migrates *from*.

The **authoritative spec** for the quiz-cell feature (iteration 10, PR-B). This section is the
contract. It **supersedes the earlier path-gate / solver-bitmask design** (implemented in PR #10
and now being refactored away) and every older quiz wording. Why the change: the path-gate quiz
felt *disconnected* from the puzzle — an unrelated arithmetic test bolted on as a progression gate,
and the `.unlocked` goal-visual bug exposed the seam (the goal could read "unlocked" while still
blocked by an unsolved quiz). The **hidden-target** model ties the quiz directly to the core
mechanic instead.

Design pillars: **hidden-target** (the quiz *reveals* the level's target number), **forgiving**
(wrong answers never punish the player), **generative** (questions are produced by a deterministic
seeded function, not authored per level).

### Hidden-target model

- The **goal cell shows "?"** instead of the target digits until the quiz is solved.
- A quiz cell's correct answer **exactly equals `level.target`**. Solving the quiz **reveals** the
  target on the goal cell (small fade-in + an "ah-ha" sparkle).
- Once revealed, the goal behaves **exactly as classic**: step onto it with **value === target → win**.
- The quiz is *implicitly* mandatory — a player can't sensibly win without knowing the target — but
  there is **no explicit gatekeeping**: no quiz bitmask, no AND-clause in the goal-lock, no
  "required-quiz" tracking. The gating is the reveal mechanic itself.
- **The solver is UNCHANGED.** `solveLevel` already knows the target from engine state, so its win
  condition stays a plain `value === target`. Only *rendering* differs (goal shows "?" until
  revealed). Engine-playthrough behaviour is therefore identical to a quiz-free level.

### Engine simplification (refactor away the path-gate machinery)

- **Drop** the quiz bitmask from `solveLevel`'s BFS state and the numeric state key — the visited
  key reverts to **`(cellIndex/position, value, opMask)`** (drop the `quizMask` dimension entirely).
  **Revert** the goal-lock to value-only: in **`isMoveBlocked`** the goal (`"G"`) branch drops its
  `|| !allRequiredQuizzesSolved(gs)` clause, leaving the single check `gs.value === gs.level.target`.
  Revert the `bfsPath`/`replay` test helpers likewise. (Note: the `.unlocked` goal-cell *render*
  class is **already** value-only — `gameState.value === gameState.level.target`; it is the gate,
  not the visual, that still carries the stale quiz term today.)
- **Drop** `gameState.quizSolved` (the per-cell solved set) and `allRequiredQuizzesSolved`; the goal
  no longer consults quiz state.
- **Replace** all of it with a single boolean **`gameState.targetRevealed`** (reset per level;
  starts `false` only when the level has a quiz cell, otherwise effectively `true`/not-shown).
- **Goal cell render:** show **"?"** when a quiz exists and `!targetRevealed`; show the target value
  once `targetRevealed` (and keep the existing `value === target` pulse/`.unlocked` styling, now
  driven purely by the value check — no quiz term).
- `level.quizzes` stays a map keyed by `"x,y"`, but `required` is no longer load-bearing for the win
  (every quiz reveals the target); keep the map so the renderer/UI know which cell is a quiz.

### Question generation

Pure, deterministic function (unit-testable). The answer is **pinned to `level.target`**:

```
genQuizQuestion(cellId, attemptNumber, levelId, target, rngSeed) → {
  text:         string,                 // the bare expression, e.g. "3 × 2" (UI wraps with t("quiz.prompt"))
  options:      [int, int, int, int],   // 3–4 choices; the correct one EQUALS `target`
  correctIndex: int                     // index of `target` in `options`
}
```

- **Pick the target first** (the generator already does — `level.target` is fixed when the level is
  built), then build a question whose **result equals that target**. This is the one extra
  constraint vs the old design.
- **Curriculum by `levelId`** chooses the *operation*, then operands are derived so the result is
  `target`:
  | Levels | Category | How operands hit the target |
  |---|---|---|
  | 8–10 | addition within 1–10 | `a + b = target` (pick `a`, `b = target − a`) |
  | 11–15 | subtraction within 1–20 | `a − b = target` (pick `b ≥ 1`, `a = target + b`) |
  | 16–25 | multiplication tables 2–5 | `a × b = target` when `target` factors into the table range |
  | 26–50 | mixed +/− up to 50 | as addition/subtraction above |
  | 51–100 | ×6–10, division, mixed | `a × b` / `a ÷ b = target` when expressible |
- **Fallback when the category can't express `target`** (e.g. multiplication when `target` is prime
  or out of table range): fall back to **addition** (`a + b = target`), which always works for
  `target ≥ 2`. Document this so the curriculum is "best-effort, answer-exact". Deterministic.
- **Reuse the engine's `makeRng`**; seed from `(rngSeed, cellId, attemptNumber, levelId)` so each
  retry yields a fresh-but-reproducible question whose answer is still `target`.
- **Distractors:** `target` plus 2–3 plausible wrong options (off-by-one/two, operation confusion,
  neighbour tables), all distinct, non-negative, and **≠ target**. `correctIndex` points at `target`.

### Curriculum coverage instrumentation

The addition-fallback fires whenever a curriculum band can't express `level.target` (e.g. a prime
target in a multiplication band). The refactor PR **must instrument** the 100-level Campaign sweep
in `engine-playthrough` to log how often the fallback triggers, in exactly this format:

```
quiz curriculum coverage: 87% native (in-band), 13% fallback
```

- **Acceptable threshold: ≤ 15 % fallback.** This is a **data point for future tuning, not a merge
  gate** — do **not** block the refactor merge on it.
- If the sweep reports **> 15 % fallback**, file a follow-up **chore** in this file
  (`docs/future-features.md`) to constrain generator targets so they are curriculum-expressible
  (e.g. bias multiplication-band targets toward in-range products).

### Interaction flow

1. Player enters the level. The **goal cell shows "?"**. The player can explore freely, walk
   operators, and build intuition about the value **before** knowing the target.
2. Player walks into a quiz cell → the **quiz modal** opens with the math question.
3. **Correct answer** (== target): the option flashes green, the modal dismisses, and the **target
   is revealed** on the goal cell (fade-in + sparkle). `gameState.targetRevealed = true`.
4. **Wrong answer:** the option flashes red, the modal stays open, and a **new** question is
   generated (same curriculum category, **answer still = target**). No move, no streak change.
5. The player may **dismiss** the modal (Esc / Cancel) any time: no penalty, target stays hidden,
   the quiz remains revisitable.
6. After reveal, the player navigates as usual; reaching the goal with `value === target` wins.

Keep the PR #10 **quiz modal UI, dict keys, generator placement, and the entering-the-quiz-cell
interaction** — reuse them. (The bunny may still simply enter the quiz cell on a correct answer, as
today; the only behavioural change is that solving reveals the target instead of flipping a gate
bit.)

### Budget & streak (no penalties)

- **`maxMoves`:** quiz levels use the **same** formula as quiz-free levels (retries are free).
- **Streak:** unaffected by quiz attempts; only resets when the player fails the level (out of moves).
- **Modes:** **Campaign only**, level **8+** (none on 1–7). No quizzes in Endless or Daily.

### Edge cases

- **Cancel mid-attempt** → target stays hidden ("?"), no move, no points, no streak change; the quiz
  is revisitable. (A player who never solves the quiz simply never learns the target — a soft,
  self-imposed wall, not an engine lock.)
- **Reach the goal before solving the quiz** → with the target hidden the player doesn't know the
  required value, but the engine rule is just `value === target`; if they happen to arrive with the
  correct value they still win (the quiz is a *hint/reveal*, not a hard gate). This is acceptable and
  intentional under the hidden-target model — no special-case code.
- **`target` not expressible in the curriculum category** → addition fallback (always exact).
- **Endless / Daily** → no quizzes; goal shows its value normally.

### Testing strategy

- **Unit — `genQuizQuestion`:** deterministic for fixed inputs; the correct option **equals the
  passed `target`**; `correctIndex` points at it; options distinct, non-negative, no duplicates;
  `attempt+1` regenerates; the addition-fallback still yields `target` for a prime/large target in a
  multiplication band.
- **Unit — solver/generator:** `solveLevel` is **unchanged** — a level with a quiz cell is solvable
  exactly as the same level without one (the quiz never affects solvability or `minMoves`). Quiz
  levels: Campaign-only, none on 1–7, present from 8+, deterministic per `(levelId, salt)`, and the
  placed quiz cell's generated question answers to `level.target`.
- **e2e:** on a quiz level the **goal shows "?"**; stepping into the quiz opens the modal; a correct
  answer **reveals the target** on the goal (goal now shows the number) and dismisses; a wrong answer
  re-asks with the same answer and no penalty; Cancel/Esc keeps the target hidden; reaching the goal
  with `value === target` wins. Works on touch/mobile.

### Reuse manifest (keep vs remove)

At-a-glance index of what survives the refactor vs what the path-gate PR (#10, now merged on
`main`) removes. The prose above is authoritative; identifiers in parentheses are the **actual
symbols on `main`** (some review shorthand maps onto them: "quizBitmask" → the `solveLevel`
bitmask + `gameState.quizSolved`; "requiredQuizMask" → `level.quizzes[k].required`;
"goalIsUnlocked AND-clause" → the `isMoveBlocked` goal-branch term).

| Item | Disposition |
|---|---|
| Quiz modal UI (markup, styles, open/close) — on `main` from #10 | **KEPT** |
| Quiz dict keys × 3 locales (da-DK / en-US / de-DE + `INLINE_DICTS`) | **KEPT** |
| Generator quiz-placement logic (Campaign 8+) | **KEPT, modified** — placed quiz's answer must `== level.target` |
| `genQuizQuestion` | **KEPT, modified** — gains a `target` param + addition-fallback |
| Quiz bitmask machinery (`solveLevel` `quizBit`/`quizMask`/`qbits`; `gameState.quizSolved`; `allRequiredQuizzesSolved`; `requiredQuizAt`/`quizUnsolved`) — on `main` from #10 | **REMOVED** |
| Goal-lock AND-clause (`isMoveBlocked` goal branch's `\|\| !allRequiredQuizzesSolved`) | **REVERTED** to value-only |
| Replay / `bfsPath` quiz-awareness | **REMOVED** (no longer needed) |

### Refactor plan (approach B — keep the UI, simplify the engine)

Land as a **new PR against `main`** (`refactor(quiz): hidden-target model replaces path-gate bitmask
design`) — PR #10's path-gate impl is already merged, so the refactor edits `main`, not a branch:

1. **Engine:** remove the quiz bitmask from `solveLevel` + state key; revert goal-lock to value-only;
   revert `bfsPath`/`replay` to the pre-quiz versions. Update `genQuizQuestion` to take `target` and
   pin the answer to it (operands derived backward, addition fallback).
2. **State/render:** replace `quizSolved`/gating with `gameState.targetRevealed`; goal cell renders
   "?" until revealed; add the reveal animation. Solving a quiz sets `targetRevealed = true`.
3. **Generator:** keep Campaign 8+ placement; ensure the generated quiz answers to `level.target`.
4. **Tests:** drop the path-gate solver-gating tests; add hidden-target tests (answer == target,
   solver-unchanged, goal "?" → reveal). Keep/adjust the quiz UI + timing-race e2e.
5. **Dict + build/deploy.**

## Iteration 12 — goal-cell quiz + mechanical specials + background flavor + tutorial hints

The **authoritative spec** for iteration 12. This section is the contract; it **supersedes the
hidden-target model** shipped in v3.7.0 (above). Implemented docs-first (this PR), then a refactor PR
against `main`, then a deploy PR (single version jump). Iteration 13 is explicitly out of scope (see
**Deferred to iter 13** at the end).

Why the change: the hidden-target `"?"` placeholder made the target a *puzzle to uncover* rather than
a *goal to reach*; playtest wanted the target visible (clearer objective) with the quiz as a
**gate-on-arrival** at the goal — you do the mental math to *claim* the win. The same iteration adds
the first **mechanical special cells** (bonus/hint/teleport/flavor) and a real **tutorial/hints**
system.

Design pillars (unchanged from the quiz line): **forgiving** (wrong answers never punish),
**generative** (questions from a deterministic seeded function), **bonus-not-required** (no **BONUS**
special's points or *activation* gates the win or the star tier). Specials split into two categories
(see **Special taxonomy** in §B): **ROUTE** specials (teleport) are part of the solution space and
may be required to solve; **BONUS** specials (mystery: point-bonus / hint / flavor) are off-path and
never required. No special — ROUTE or BONUS — ever affects the (moves-only) star tier.

### A. Goal-cell quiz model (replaces hidden-target)

> **Superseded in part by iter 12.2 (Finding A, see ADR-005).** The correct answer is **no longer
> pinned to `level.target`** — it is forward-generated (pick operands in the level's category +
> difficulty band, `ans = a ∘ b`), so it is independent of the target printed on the goal cell.
> `genQuizQuestion` dropped the `target` parameter and the `.fallback` field. The value-lock
> (arrive with `value === target` to open the quiz) is unchanged.

- **Target is visible from level start.** Revert the `"?"` placeholder; **drop
  `gameState.targetRevealed`** and the reveal animation. The goal cell shows its digits as it did
  pre-3.7.0; the `.unlocked` value-match pulse stays.
- **Quiz triggers on goal-cell entry with the correct value.** When the player steps onto the goal
  while `value === target`, the quiz modal opens *before* the win is awarded. A correct answer →
  **win**. The goal is otherwise impassable when `value !== target` (unchanged value-lock).
- **Question category is derived from the level's own operators** (the math the level teaches):
  - a level whose operators are `+`/`-` → an addition/subtraction quiz;
  - a level whose operators include `×3` → a multiplication-by-3 quiz; etc.
  - **Random within that category on every attempt** (each wrong answer re-rolls a fresh question of
    the same category).
- **Active from Campaign level 4+** (levels **1–3** are quiz-free onboarding). **Active in Endless
  and Daily** (unlike the 3.7.0 model, which was campaign-only). Endless/Daily category derives from
  that generated level's operators the same way.
- **Difficulty is sourced per mode** (operand magnitude / category richness). **Campaign** takes it
  from the level number directly; **Endless** and **Daily** have no campaign level number, so they map
  to a fixed curriculum band — see **Quiz-difficulty source by mode** below.
- **Forgiving:** a wrong answer applies **no penalty** — it generates a new random question (same
  category); **Esc / Cancel** closes the modal with no move consumed and no streak change. The bunny
  stays adjacent / on the goal approach exactly as before the attempt.

**Quiz-difficulty source by mode** (resolves the "no level number" ambiguity for Endless/Daily — the
*category* still comes from the generated level's own operators; this table fixes only the
*difficulty / operand-magnitude* input that Campaign would otherwise read from the level number):

| Mode | Difficulty source | Curriculum band |
|---|---|---|
| **Campaign** | the level number directly | existing bands, levels **4–100** |
| **Endless — Let** | difficulty tier | ≈ campaign **L4–10** (addition 1–10) |
| **Endless — Mellem** | difficulty tier | ≈ campaign **L20–30** (mixed +/−/× small) |
| **Endless — Svær** | difficulty tier | ≈ campaign **L60–80** (mixed advanced) |
| **Daily** | fixed | ≈ campaign **L25** (mid-level — accessible, not trivial) |

### B. Non-standard (special) cells — 4 types this iteration

All specials are **gated by a quiz on entry** (same modal + category rules as the goal quiz). A level
has **1–2 specials**.

**Special taxonomy (review F2).** Specials fall into two categories with different solvability
invariants:

- **ROUTE specials** — currently only **teleport** (alongside the static **walls** of the layout).
  These are part of the solution space: the solver models the teleport jump, and a level **may** be
  solvable *only* by using it (the optimal — sometimes the only — route runs through the teleport).
  Teleport is on-path (D = 0) and quiz-gated like any special, but it is **not** an optional bonus you
  can skip. (Confirmed empirically: ~2.5% of generated teleport levels are unsolvable without the jump
  even though the board is wall-connected — teleport is required by the *value* puzzle, not by layout.)
- **BONUS specials** — the **mystery** cells (**point-bonus / hint / flavor**), always placed
  **off-path**. These are **never required**. **Canonical invariant:** *a winning route exists that
  reaches the goal within `base_maxMoves` without ever stepping on any BONUS cell* (with ROUTE
  specials kept in place). This is stronger than "solvable once BONUS effects are removed" — because
  a route that merely *crosses* a BONUS cell would trigger its quiz at runtime, so the cell would
  still gate the win. The generator enforces it by walling off every BONUS coordinate and re-solving
  within budget (`bonusAvoidable`); candidates that fail are re-rolled (~0.2% of campaign levels).
  BONUS specials exist solely for the optional detour-bonus trade-off below.

The "winnable while ignoring specials" guarantee therefore applies to **BONUS specials only**. The
binding solvability guarantee is the **bonus-free solve with teleport modeled**, not a fully
specials-free solve. (Star tier is moves-only and unaffected by *either* category — see the
**Star-tier rule** below.)

**Move-budget formula (formalized).** Let `minMoves` be the optimal solve length, `params.slack`
the per-mode slack (3 in every current band), and `GENERATOR_SLACK` a small floor constant (= 3):

```
base_maxMoves = minMoves + max(params.slack, GENERATOR_SLACK, round(0.3 * minMoves))
```

`base_maxMoves` is computed from the optimal solve, so **every level is always winnable while
ignoring the off-path (mystery) specials** — point-bonus, hint, and flavor cells are never needed
to finish within budget.

**Why the slack scales with `minMoves`.** A flat `minMoves + GENERATOR_SLACK` (the original
formalization) is incompatible with the pre-existing **multi-path invariant** (`minSolutionPaths ≥ 2`
for campaign, `≥ 3` for endless-hard). The *alternative* winning routes a multi-path level must
offer are longer than the optimal route, and the gap grows **super-linearly with board size**: a
larger grid has more operators to route around, so the second- and third-best solves drift further
from optimal. A constant `+3` budget would exclude those alternatives, collapsing every level to a
single route and failing the solution-count check. The `round(0.3 * minMoves)` term funds the
alternatives so the multi-path guarantee holds at every board size, with `GENERATOR_SLACK` as the
small-board floor. The detour-bonus math below is measured **relative to the optimal solve**, so the
strategic trade-off is unchanged; a looser total budget only makes deep detours less punishing — a
deliberate lean toward the forgiving, kid-facing design.

**Detour-bonus.** Activating an **off-path** special grants **+2 `maxMoves`** at activation time.
Reaching a special **D** cells off the solver path and rejoining it costs **2D** moves (out and
back), so the **net** move cost of activating it is **2D − 2**:

| D (cells off path) | detour moves (2D) | activation bonus | net cost (2D − 2) |
|---|---|---|---|
| 1 | 2 | +2 | **0** (free) |
| 2 | 4 | +2 | 2 |
| 3 | 6 | +2 | 4 |
| 4 | 8 | +2 | 6 |

**Only D = 1 is free (net 0); every off-path special at distance D ≥ 2 costs the player (2D − 2) net
moves to activate, growing with depth. This is intentional** (design decision — strategic trade-off):
the player chooses whether the reward (points, hint, flavor) is worth the move cost; a deeper special
is a bigger gamble against both the move budget and the (moves-only) star tier. Teleport is **on-path** (D = 0), so it carries no detour cost. The
generator funds detours **only** via this per-activation +2 — it does **not** inflate `base_maxMoves`
to pre-cover BONUS specials, which is what keeps the **bonus-free solve (teleport modeled)** the
binding solvability guarantee.

| # | Type | Marker / placement | Reward on activation |
|---|---|---|---|
| 1 | **Point bonus** | mystery `"?"`, **off-path** | **+50–150** random points |
| 2 | **Hint reveal** | mystery `"?"`, **off-path** | optimal path **glows 3 s** + **30** pts |
| 3 | **Teleport** | **visible icon**, **ON** the solver path | pair-jump to its partner + **20** pts. **Path-required** (on the solver path — the player passes through it). Quiz-gated on entry like all specials. **Does NOT affect star tier.** |
| 4 | **Background flavor** | mystery `"?"`, **off-path** | swap a **CSS theme class** for the rest of the level + **25** pts (variants: **forest**, **meadow**, **twilight**) |

- **Mystery cells** (`"?"`) hide their type until activated; **teleport** shows a visible icon (it is
  on the path, so it is not a surprise).
- **Two independent concepts — do not conflate them:**
  - **Path-requirement** = must the player walk *through* the cell to complete the level? **Teleport
    is path-required** (it sits on the solver path — the player passes through it). **Mystery cells
    are NOT path-required** (they are off-path; the level is completable without ever visiting them).
  - **Star-tier impact** = does the cell affect the 3★/2★/1★ thresholds? **NO special cell affects
    star tier — for *every* cell type, including teleport, the star tier is computed from moves used
    only.**
- **Star-tier rule:** the star tier (3★/2★/1★) is computed from **moves used only** — **no special
  cell affects it, including teleport.** Teleport may be *path-required* to complete the level, but
  its activation is **not required for any star tier**. ("Bonus-not-required" = star-tier-irrelevant
  + points-only, true of all specials; "path-required" is a separate, layout-level property that only
  teleport has.)

### C. Progression bands (revised — flavor introduced from level 10)

| Level-band | Adds |
|---|---|
| **1–3** | Pure onboarding (no quiz, no specials) |
| **4–9** | Goal-cell quiz |
| **10–15** | + Background flavor (sparse, small intro) |
| **16–25** | + Point bonus + Teleport |
| **26–40** | + Hint reveal |
| **41–100** | Density gradually increases (more specials per level toward the cap of 2) |

### D. Tutorial / hints system (NEW)

Two **independent** mechanisms.

**D1 — General hints on "Ny rejse" (new-journey only):**
- localStorage key **`bunnys-math-quest-hints-enabled`** (boolean, **default `true`**).
- On **"Ny rejse"** (new journey) start: if `hints-enabled`, show the existing **iter-3.1 F4 tutorial
  bubble sequence**; if `false`, skip it.
- On **"Fortsæt rejsen" / "Fortsæt din rejse"** (continue): **NEVER** show the tutorial.
- The menu link **"Vis introduktion igen"** becomes a **TOGGLE** of `hints-enabled`, with a
  **dynamic label**: shows **"Vis introduktion næste gang"** when hints are **off**, and **"Skjul
  introduktion"** when **on**. All three locales updated (strings in **§E**).
- **Migration (idempotent, runs once):** on first load with the new version, if the user already has
  **`bunnys-math-quest-tutorial-seen`** set (from iter 3.1), set **`hints-enabled = false`** — they
  have already seen the intro; don't bug them.

**D2 — First-time mechanic intros (per-mechanic, fire REGARDLESS of the D1 hints toggle):**
- The **first** time the player encounters a special type, show a brief **intro modal** explaining
  its mechanic (info-only — no question), then mark it seen. These are *independent* of
  `hints-enabled`.
- Keys: **`bunnys-math-quest-intro-mystery-seen`** (set after the first mystery-cell intro dismissed)
  and **`bunnys-math-quest-intro-teleport-seen`** (set after the first teleport intro dismissed).
- The intro modal reuses the quiz-modal infrastructure in a new **"intro" mode** (see §F).

### E. New dictionary keys (3-locale sync mandatory)

Per the standing rule, every key below lands in all three `.md` dicts **and** `INLINE_DICTS`, with
real translations (not placeholders), enforced structurally by the dict-sync unit test.

| key | da-DK | en-US | de-DE |
|---|---|---|---|
| `tutorial.hintsOn` (toggle label when hints ON) | Skjul introduktion | Hide intro | Anleitung ausblenden |
| `tutorial.hintsOff` (toggle label when hints OFF) | Vis introduktion næste gang | Show intro next time | Anleitung nächstes Mal zeigen |
| `intro.mystery.title` | Hemmelige felter | Mystery cells | Geheime Felder |
| `intro.mystery.body` | Felter med ? gemmer en bonus. Tryk for at åbne — du skal svare på et matematik-spørgsmål først. | Cells with a ? hide a bonus. Tap to open — but you must answer a math question first. | Felder mit ? verbergen einen Bonus. Tippe zum Öffnen — aber du musst zuerst eine Matheaufgabe lösen. |
| `intro.teleport.title` | Teleporter | Teleporter | Teleporter |
| `intro.teleport.body` | Træd på teleporter-feltet — du bliver flyttet til dets parring. Du skal stadig svare på et matematik-spørgsmål først. | Step on the teleporter — you'll be moved to its pair. You still have to answer a math question first. | Betritt das Teleporter-Feld — du wirst zu seinem Paar versetzt. Du musst trotzdem zuerst eine Matheaufgabe lösen. |
| `intro.dismiss` (intro-modal button) | OK | OK | OK |

(The existing `quiz.*` keys are kept; the menu uses `tutorial.hintsOn`/`tutorial.hintsOff` in place
of the old static `tutorial.replay` label — keep `tutorial.replay`'s confirm string or repurpose it;
the implementer reconciles, keeping the key set identical across locales.)

### F. Engine / state changes

- **`gameState.specials`** — array of `{ id, type, x, y, completed: bool }` (runtime activation
  state for the current level).
- **`level.specials`** — configured at generation time per the progression band (type, coordinates,
  teleport pairing, off-path distance).
- **Generator** places specials and **ensures the `maxMoves` budget covers the worst-case detours**
  (base = bonus-free optimal solve with teleport modeled; the per-activation +2 detour-bonus is
  granted at runtime, but generation must still keep the level winnable without ever touching a
  **BONUS** special — ROUTE specials like teleport may be required).
- **`isMoveBlocked`** — entry onto a special cell triggers a quiz **like the goal quiz** (defer the
  entry/activation until a correct answer; Esc cancels with no move).
- **Remove** `gameState.targetRevealed` and the `"?"` goal-placeholder rendering; the goal renders
  its digits from level start.
- **Quiz modal extended with an "intro" mode** — no question, just title + body + a single dismiss
  button (§D2). Reuses the existing modal DOM/CSS; distinct from "quiz" mode (a small mode flag on
  the modal state). This is the only structural change to the modal.
- **Generative question function KEPT, modified** to take a **category param derived from the level's
  operators** (instead of the campaign-level curriculum band alone) and to roll a **random** question
  within that category per attempt. Keep the addition fallback + curriculum-coverage instrumentation.

### G. Reuse manifest (keep / remove / add)

| Item | Disposition |
|---|---|
| Quiz modal UI (markup, styles, open/close, timing-race guards) | **KEPT, extended** for "intro" mode |
| Quiz dict keys × 3 locales (`quiz.*`) | **KEPT**; new `intro.*` + `tutorial.hints*` keys **ADDED** (§E) |
| Generative question fn (`genQuizQuestion` / `quizOperands`) | **KEPT, modified** — category derived from level operators; random-within-category per attempt |
| Curriculum-coverage instrumentation (engine-playthrough) | **KEPT** — keep logging % native vs fallback |
| Forgiving wrong-answer loop (no penalty, re-roll, Esc/Cancel) | **KEPT** |
| `gameState.targetRevealed` | **REMOVED** — target visible from start |
| Goal `"?"` placeholder rendering + reveal animation (`revealTarget`, sparkle, `goalDisplayText`) | **REMOVED** |
| Hidden-target trigger logic (`quizPendingAt` on quiz-cell entry; quiz reveals target) | **REMOVED / REPLACED** — quiz now triggers on **goal/special entry**, gating the win/activation |
| `gameState.specials` / `level.specials` + special-cell placement + detour budget | **ADDED** |
| Tutorial bubble sequence (iter-3.1 F4) | **KEPT, re-gated** behind `hints-enabled` (new-journey only) |

### H. Testing strategy

- **Unit:** quiz **category derivation** from level operators; **special-cell placement** per band
  (counts, on/off-path, teleport pairing); **detour budget** (`maxMoves` covers worst-case, level
  still winnable ignoring all **BONUS** specials — teleport/ROUTE specials kept); **BONUS-avoidable
  invariant** (a goal route within `maxMoves` exists that never steps on a BONUS cell — bonus coords
  walled off, not just floored); **point-bonus rolls** (deterministic, within 50–150);
  **hints-enabled migration** (tutorial-seen → hints-enabled=false, idempotent); **intro-seen
  idempotency** (each intro fires once, key persists).
- **e2e:** goal-quiz on Campaign 4+ (and in Endless/Daily); each special type activation; **teleport
  pair-jump**; **background-flavor** CSS class application persists for the level; **intro modals
  fire once + persist** across reloads; **hints toggle** behaviour in the menu (dynamic label, skip
  on continue, show on new journey when enabled).
- **engine-playthrough:** extend to verify **400+ levels solvable with specials present**, the
  **worst-case `maxMoves` holds**, and the **quiz-trigger rate is logged**. Keep the curriculum-
  coverage line (% native vs fallback).
- Run the **multi-agent `/review`** before opening the refactor PR (the dimensions → adversarial-
  verify process that caught the setTimeout race in the original quiz PR).

### I. Deferred to iter 13 (NOT this iteration)

- **Skinning** flavor cells (need alt-color bunny sprite assets).
- **Characters** flavor cells (need NPC sprite assets).
- **Per-flavor first-time intros** (same pattern as the mystery + teleport intros in §D2).
- **Earlier specials cadence (playtest signal from 3.8.1).** Per §C, the first special cell appears at
  campaign level 10 (flavor), so the first-encounter mechanic intros aren't seen until level 10
  (teleport not until 16). The per-type intro trigger is correct (first-encounter, verified) — this is
  purely a *cadence* question: to a new player the early levels read as a long featureless stretch.
  Candidate for iter-13: introduce a first special earlier (e.g. a sparse flavor/bonus in the 4–9
  band) so mechanics surface sooner. **Do not fix the numbers now** — tune against a real playtest
  reaction (Frida on 3.8.1), not adult evaluation.

## CI: skip e2e for docs-only PRs via path-filters (backlog)

Docs-only PRs (e.g. `*.md`-only changes) currently still run the full build + unit + e2e CI job,
which is wasteful. Add GitHub Actions `paths`/`paths-ignore` filters (or a changed-files guard) so
the heavy `Build, unit tests, e2e` job is skipped when a PR touches only docs/markdown. Not urgent —
filed here so we remember it; do not action without a task.

## Campaign linearity (playtest #1)

Campaign boards feel linear: generateCore builds one self-avoiding `randomWalk` thread, and
`solutionCount` dedupes by operator-set (`nmask`) not geometry, so `minSolutionPaths>=2` never
forces a distinct route. Full design spec with options (route-distinctness gate / open boards /
branching generator), success metric, banding, and invariants: `docs/design/campaign-linearity.md`.
Do not implement without a `tasks.md` entry and a chosen model.
