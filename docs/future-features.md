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
