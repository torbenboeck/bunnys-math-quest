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
