# Design spec — worked-example tutor (quiz help button) (playtest #3 new)

**Status:** Decisions locked 2026-06-05 — ready to scope an implementation prompt.
**Scope:** a "Help" button on the quiz modal that walks the child through the *current* equation
using the standard Danish folkeskole column method (carry / borrow), one step at a time.

### Decisions (locked)
1. **Phase 1 first** — reveal the worked steps (non-interactive). Phase 2 (guided sub-questions) is
   a later follow-up.
2. **All four operators in v1** — `+`, `−`, `×`, `÷` together. (Larger correctness + translation
   surface up front — budget for it.)
3. **Help button always available** — it is a learning aid, not gated by the D1 hints toggle.
4. **Support up to 3 digits** — full hundreds-column handling (multi-step carry/borrow, short
   ×/÷ over 3 digits).

## 1. Problem / goal

The quiz asks "what is `a ∘ b`?" but offers no scaffolding. Frida (math-strong, but young) would
benefit from a guided breakdown using the column algorithm she's taught at school. Torben's example
for `21 − 7`:

1. Set it up as a column subtraction.
2. Units: "what is `1 − 7`?" → can't → **borrow a ten** → `11 − 7 = 4`.
3. Tens: one ten was borrowed, `10` remains, `10 − 0 = 10`.
4. Combine: "what is `4 + 10`?" → **14**.

Same idea for `+`, `−`, `×`, `÷`.

## 2. The four algorithms (standard / Danish folkeskole)

In-game operands are bounded (target ≤ 100; operands up to ~99; division is always clean — no
remainder). The tutor must handle up to 2 (occasionally 3) digit values.

- **Addition** (`27 + 15`): units `7 + 5 = 12` → write `2`, carry (`mente`) `1`; tens
  `2 + 1 + 1 = 4` → `42`.
- **Subtraction** (`21 − 7`): units `1 − 7` impossible → borrow (`veksle/låne`) a ten → `11 − 7 = 4`;
  tens `2 − 1(borrowed) = 1` → `14`.
- **Multiplication** (`23 × 3`, short multiplication by the level's single operand): units
  `3 × 3 = 9`; tens `2 × 3 = 6` → `69` (carry when a column exceeds 9).
- **Division** (`84 ÷ 4`, short division, clean): `8 ÷ 4 = 2`, `4 ÷ 4 = 1` → `21`.

A small **step-decomposition engine** derives these steps from the displayed `a`, `b`, `op` (pure
function — no new game state). It must be exact across the full operand range; this is the main
correctness surface.

## 3. Interaction model — two phases (scope lever)

- **Phase 1 — reveal (cheaper).** The Help button opens an overlay that *shows* the worked steps
  for the current equation, top to bottom, with a "next step" reveal. Non-interactive; the child then
  returns to the quiz and picks the answer. Lower text + UI surface, still teaches the method.
- **Phase 2 — guided (Torben's full vision).** The overlay *asks* each sub-step ("what is `1 − 7`?",
  then "we borrow a ten — what is `11 − 7`?", … "what is `4 + 10`?") with tappable answers and
  gentle correction, then hands back to the quiz. More engaging, but much larger UI + string surface.

Recommendation: ship **Phase 1** first (validate the decomposition engine + the value), then
**Phase 2** once the method reads well in a playtest.

## 4. UI integration

- A **"Hjælp"** button on the quiz modal (next to / below the options). Tapping opens the tutor
  overlay for the current question; closing returns to the still-open quiz.
- It should **not** auto-fill the answer — the child still picks in the quiz after the walkthrough
  (keeps the quiz as the check).
- Respects the existing D1 hints toggle? Decision below.

## 5. Locale considerations (non-trivial)

The *algorithm* is universal, but the **terminology and phrasing differ** per locale and must be
translated, not transliterated:

- da: "mente", "veksle/låne en tier", "enere/tiere/hundreder"
- en: "carry", "borrow a ten", "ones/tens/hundreds"
- de: "Übertrag", "einen Zehner entbündeln/borgen", "Einer/Zehner/Hunderter"

This is a sizeable, *templated* string set (per-step phrasings with placeholders), across all three
locales + `INLINE_DICTS`, with the dict-sync test enforcing structure (author owns semantics). Budget
for this explicitly — it is the bulk of the work, not the algorithm.

## 6. Test surface

- Unit tests for the decomposition engine: every `op` across the operand range, asserting the step
  list (digits, carries/borrows, partial results) and that the final step equals `a ∘ b`.
- Dict-sync: the new templated keys identical across the three locales.
- e2e: Help button opens the tutor, steps advance, closing returns to the quiz; (Phase 2) a correct
  sub-answer advances, a wrong one corrects.

## 7. Risks

- **Correctness** of multi-digit carry/borrow/short-division decomposition (the algorithm engine).
- **Translation volume** across three locales for the step phrasings (Phase 2 especially).
- **Modal-in-modal UX** (tutor over the quiz) on small phone viewports.
- Pedagogical: must teach the *method*, not just reveal the answer — keep the quiz as the check.

## 8. Decisions — resolved (see "Decisions (locked)" at top)

1. **Phase:** Phase 1 (reveal) first; Phase 2 (guided) later.
2. **Operators:** all four (`+`, `−`, `×`, `÷`) in v1.
3. **Hints toggle:** Help button always available.
4. **Operand range:** support up to 3 digits.

## 9. Implications of the locked decisions (for the implementation prompt)

- **Decomposition engine** must cover all four operators across **3-digit** operands: addition with
  carry across ones→tens→hundreds; subtraction with multi-column borrow; short multiplication by the
  level operand (carry per column); short division (clean, no remainder). This is the main
  correctness surface — unit-test each operator across the 1–3 digit range, asserting every column's
  digit + carry/borrow and the final result `== a ∘ b`.
- **Translation surface** is the bulk of the work: per-step templated strings (place/column names,
  carry/borrow phrasings) for all three locales + `INLINE_DICTS`, dict-sync enforced. Author owns
  the real translations.
- **UI:** "Hjælp" button on the quiz modal → reveal-style overlay (step-by-step "next" reveal),
  always shown, returns to the still-open quiz; never auto-fills the answer. Must fit small phone
  viewports (modal-over-modal).
- **Versioning:** its own iteration after iter-13 (e.g. iter-14) → `/ship` feature PR, then
  `/deploy patch`.
