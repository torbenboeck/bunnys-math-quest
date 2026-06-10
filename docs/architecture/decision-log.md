# Architecture Decision Log — Cipher Quest

Lightweight ADR log. One entry per real decision. No retroactive entries for things that were never seriously contested.

Format: short title, date, status, context, decision, consequences.

---

## ADR-001 — Vanilla HTML, single-file deliverable

**Date:** 2026-05-26
**Status:** Accepted

**Context.** The game is for a 10-year-old, opened by double-click. We needed to decide between a static SPA framework (Next/Vite/etc.) vs. plain HTML. Frameworks bring tooling friction and don't add value when the deliverable is a single file.

**Decision.** Single `index.html` (originally `i-a-number.html`) with inline `<style>` and `<script>`. Vanilla JS, ES6+, no imports. Dictionaries live in `.md` files (source of truth) and as `INLINE_DICTS` in the HTML (runtime).

**Consequences.**
- No build step required for development (until iteration 2's obfuscation pipeline — see ADR-003).
- Dict-sync is a discipline, not a tooling guarantee. `assertDictSync` runs at startup to catch drift.
- Engine modifications use idempotent anchor-comment regions (`@@ENGINE_START@@` / `@@ENGINE_END@@`) so build scripts can re-run without breaking the file.

---

## ADR-002 — Ralph loop for autonomous execution

**Date:** 2026-05-26
**Status:** Accepted

**Context.** The project has large generative phases (procedural level generation, multi-language dict population) that don't fit in a single Claude context window.

**Decision.** Use the Ralph loop pattern: `scripts/ralph.{sh,ps1}` drives `claude -p` iterations, with state in `tasks.md` + `verification.md`. Exit signal is the last non-empty line of `verification.md` being exactly `DONE`.

**Consequences.**
- Each iteration must re-read `CLAUDE.md`. That file is kept tight.
- `tasks.md` follows the idempotency rule (each T-ID appears once across Tasks + Done).
- `verification.md` uses a machine-readable table schema so `/verify` can mechanize the acceptance pass.
- Ralph runs `--dangerously-skip-permissions`. Project-scoped `.claude/settings.json` rules are documentation, not enforcement, during the loop. The user's global `~/.claude/hooks/` is the actual safety net.

---

## ADR-003 — Build pipeline + obfuscation for deploy

**Date:** 2026-05-28
**Status:** Accepted

**Context.** The game needs to be deployable as a static website (Netlify, GitHub Pages). The original single-file design serves both source AND deploy from the same file — fine for local dev, but exposes mechanics and level data to anyone with View Source.

**Decision.** Adopt a two-file structure: `src/index.src.html` is the readable source (the editor edits this), `index.html` at repo root is the built artifact (deploy-target, obfuscated). Build pipeline uses `terser` + `javascript-obfuscator` with moderate settings (stringArray, hex identifiers, selfDefending; control-flow-flattening off to keep runtime sane).

**Consequences.**
- Adds a build step (`npm run build`) before deploy.
- E2E tests run against `index.html` (the deploy artifact) — catches obfuscation regressions.
- Unit tests still run against `src/index.src.html` (engine extraction via anchor regions).
- Anti-RE protection is moderate — defeats casual snooping, not determined reverse-engineers. Documented trade-off; revisit if level designs leak.

---

## ADR-004 — Campaign stays procedural (100 locked levels), not curated

**Date:** 2026-05-28
**Status:** Accepted

**Context.** The iteration-2 prompt assumed a hand-curated "Begyndelsen" pack of 8 campaign levels existed and asked to redesign levels 4–8 for multiple solution paths. The actual codebase (v3) had no curated levels — campaign was fully procedural (`d = 1..∞`). When the premise mismatch was surfaced, the user chose a direction rather than hand-authoring curated content.

**Decision.** Campaign ("Rejsen") is **100 procedural levels** of rising difficulty, deterministic per a per-journey *salt*. Locked progression: only level 1 is unlocked initially; completing level N unlocks N+1. **Restarting** the campaign re-locks all but level 1 **and re-rolls fresh levels** (new salt). **Endless** mode generates a brand-new level on every start, so replaying the same difficulty twice yields different boards. The multi-solution-path requirement (`minSolutionPaths`) is enforced where it's cheap and meaningful — endless easy/medium/hard (1/2/3 paths) and small-board campaign levels — verified by the solver enumerating distinct winning operator-sets.

**Consequences.**
- No hand-authored levels to maintain; the generator is the single source of difficulty.
- Campaign levels are stable within a journey (deterministic per salt) so the picker and replay are consistent, but a restart gives a genuinely new journey.
- Acceptance criterion "curated levels 4–8 have ≥2 solutions" was reinterpreted as "campaign multi-path bands + 50 random hard levels have ≥the required paths," verified in unit tests.
- `numberToWord` and the worded target were removed: the target is shown as digits on a checkered finish-flag goal cell, and the avatar is a pixel-art bunny carrying a flag with her current value.

---

## ADR-005 — Goal/special quiz answer decoupled from the level target (forward-generated)

**Date:** 2026-06-04
**Status:** Accepted

**Context.** The goal/special quiz pinned its correct answer to `level.target` (backward operand derivation, `quizAnswer(a,b,op) === target` by construction). But the target is printed on the always-visible goal cell — so a child could read the answer straight off the board. The quiz added no challenge (iter 12.2 playtest #3/#4).

**Decision.** Forward-generate the quiz: pick operands within the level's own operator **category** and **difficulty band**, then `ans = a ∘ b`, **independent of the target**. Removed the "hit the target" derivation and the addition-`fallback` concept entirely (`genQuizQuestion` dropped the `target` parameter and the `.fallback` return field). Constraints: `ans` is a non-negative integer; `−` keeps `a ≥ b`; `÷` keeps divisor `≥ 2` with exact division and shows the true quotient. The goal **value-lock** (arrive with `value === target` for the quiz to open) is unchanged.

**Consequences.**
- The goal quiz changes meaning from "compute the target" to "solve a problem in this level's math category to pass the gate" — better pedagogy, removes the read-off-the-cell exploit.
- Distractors are rebased on the new answer. The engine-playthrough instrumentation switched from a fallback-rate metric to a goal-quiz **well-formedness audit** (now a real gate).
- No user-facing string change: the `{q}` placeholder carries the equation, so the three locales are untouched.

---

## ADR-006 — Dual-review topology (internal /review + external Codex) validated on iter 12

**Date:** 2026-06-04
**Status:** Accepted

**Context.** Each PR passes two independent reviews before merge: the internal `/review` pass and an external Codex review via `/ship`. Is the redundancy worth the extra cycle?

**Decision.** Keep both. On iter 12, Codex caught the **F3 cache-mutation bug** — the per-run level was aliasing the shared `getLevel` cache, so the `+2` off-path detour bonus compounded `maxMoves` on every revisit/replay — which the internal `/review` pass had missed.

**Consequences.**
- Two reviewers with different failure modes catch more than either alone; for a child-facing game, silent scoring/state bugs are exactly the class a human glances past.
- The `/ship` one-fix-cycle-per-finding-set gate keeps the cost bounded (no open-ended review loops).

---

## ADR-007 — Playtest is QA, not a /ship gate

**Date:** 2026-06-04
**Status:** Accepted

**Context.** iter 12 shipped through the full automation stack — unit tests, **1200/1200** engine-playthrough invariant coverage, e2e suites, and Codex review — yet **5 distinct findings** surfaced only in live human playtest (the 12.1 and 12.2 rounds).

**Decision.** Treat human playtest as a first-class QA stage that the automated `/ship` gate does **not** replace. Playtest findings feed back as scoped fix iterations (12.1, 12.2).

**Consequences.**
- Automation gates *correctness / regression*; playtest gates *experience* ("the answer is readable off the board", "the same equation repeats on re-entry"). Neither subsumes the other.
- Budget a playtest pass after each feature iteration before calling a milestone done; 100% invariant coverage is necessary, not sufficient.

---

## ADR-008 — The /ship contradiction-rule fires on phantom pivots, not just instruction conflicts

**Date:** 2026-06-04
**Status:** Accepted

**Context.** iter 12.1 #1 — a prescribed fix ("clear `tutorial-seen` so the tutorial replays") rested on a false premise: `markTutorialSeen` was dead code and the tutorial was gated by `hintsEnabled()`, not `tutorial-seen`. Implemented verbatim it would have been a no-op.

**Decision.** The pause-and-ask / contradiction rule applies when a prescribed fix contradicts the **live code's actual behaviour** (a "phantom pivot"), not only when two user instructions conflict. Runtime-probe the diagnosis before implementing a confident-sounding fix.

**Consequences.**
- Probing the runtime first costs one turn and prevents no-op or wrong builds — the cost asymmetry favours it (reinforces the "runtime probes beat reviewer diagnosis" lesson already in `CLAUDE.md`).
- The real iter-12.1 #1 fix was a one-shot in-memory `replayTutorialOnce` flag, found only after probing what actually gates the tutorial.

---

## ADR-009 — A generator safety net degrades gracefully at runtime, fails loud at build time

**Date:** 2026-06-10
**Status:** Accepted

**Context.** iter-15 Codex review (HIGH) found that `generateCore`'s bounded-accept escape hatch,
`fallbackLevel`, built a banded level that could not satisfy the very band gate the accept loop enforces
(campaign L41-100 junctions/op-types/reversals; endless-hard `minSolutionPaths≥3`). Root cause: the accept
gate and the fallback each defined the band **independently** and had drifted. The fallback is measured
**never reached** for shipped content (0/96 campaign, 0/300 endless-hard), so this was a latent defect — but
a safety net that emits an out-of-spec level is not a safety net. The remediation forked on a real question:
should an unreachable-but-incorrect net **throw loudly** (the repo's hardening-#6 pattern) or **degrade**?
A runtime throw is unsafe here because **campaign re-rolls a fresh salt on restart**, so the build-time seed
sweep only proves unreachability for the *baked* salt — a throw could crash a live player who restarts into
an unlucky salt.

**Decision.** Split the band gate into **HARD** invariants (solvable / target ∈ [2,100] / bonus-avoidable /
requiresOperator — must hold on *any* emitted level) and **SOFT** invariants (the linearity + difficulty band
targets: routes / junctions / op-types / reversals / value-non-mono / solution-paths). A single shared
predicate, `bandMisses(level, params, opts)`, is the **only** definition of the gate — read by the accept
loop, the fallback validation, and the B4 playthrough invariant, so they can never drift again. At runtime
the fallback **must** satisfy HARD and **degrades gracefully** on a SOFT miss (ships a valid, more-linear
level rather than throwing). The **loud** failure lives in the build-time B4 invariant, which asserts the full
SOFT gate for **shipped configs only** (the baked campaign salt + the endless runtime sweep); non-baked restart
salts are exempt from SOFT. The banded fallback was also enriched (perimeter loop + a mid-corridor third arc)
so endless-hard — the one genuinely runtime-reachable banded fallback — satisfies the FULL gate
(`minSolutionPaths≥3`) with no degradation.

**Consequences.**
- No runtime crash path in level generation; a real player always gets a solvable, math-requiring level.
- A sub-gate (more-linear) level can *theoretically* ship after an unlucky campaign restart salt — accepted as
  graceful degradation (still valid and age-appropriate; the iter-14 worked-example + path-hint are the net).
- CI catches any **shipped-config** band miss loudly at build time, where a crash is the right signal.
- One predicate ⇒ no future drift between the accept gate and its fallback; "fail loud at build, degrade at
  runtime" is now the house rule for generator safety nets (cf. hardening-#6's build-time seed sweep).

---

## Template

When adding a new ADR, copy this:

```
## ADR-XXX — <decision>

**Date:** YYYY-MM-DD
**Status:** Proposed | Accepted | Superseded by ADR-YYY | Deprecated

**Context.** What problem are we solving? What constraints apply?

**Decision.** What did we choose?

**Consequences.** What follows from this — both the upside and the trade-offs we accept?
```
