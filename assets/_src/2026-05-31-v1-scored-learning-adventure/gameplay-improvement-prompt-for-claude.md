# Claude Code Prompt: Gameplay And Gamification Pass

You are working in `~\source\repos\bunnys-math-quest`.

Before editing:

1. Read `CLAUDE.md`, `AGENTS.md`, `tasks.md`, and `verification.md`.
2. Run `git status --short --branch`.
3. Do not work directly on `main`.
4. If you are not already on an appropriate feature branch, create one before editing:

```bash
git switch -c claude/scored-learning-adventure
```

If the worktree is dirty or already on another feature branch, do not overwrite or revert anything. Preserve existing changes and ask before switching base branches.

## Product Direction

Bunny's Math Quest should stay one unified game for:

- Children practicing math.
- Adult puzzle players who enjoy compact logic puzzles.
- Parents and teachers who want a safe, explainable learning game.

Do not split the product into separate audience modes. Instead, add adaptive framing, score, rewards, and learning moments that serve all audiences.

Target feeling:

- Playful and child-friendly, moving toward calm/cozy puzzle.
- More gamified and rewarding.
- Still simple enough to understand immediately.
- More strategic and replayable for adults.
- More educationally transparent for parents/teachers.

## Main Gameplay Goals

Design and implement an incremental gamification layer around the existing grid puzzle.

Important vocabulary:

- Running total: the arithmetic value the bunny currently has. It must stay visually attached to the bunny as a small floating badge, and the player still wins by reaching the green goal cell with the required running total.
- Points score: the new gamification score awarded for efficient play, fast answers, quiz correctness, streaks, and completion. This is separate from the running total and must not replace the target-number mechanic.

Include:

1. Score
   - Award points for completing a level. This is a points score, not the bunny's running total.
   - Add bonuses for efficient play, such as:
     - Fewer moves than max.
     - Fast decisions / fast answers.
     - Correct quiz answers.
     - Streaks across levels.
   - Persist meaningful best scores where appropriate.
   - Keep scoring understandable, not casino-like or noisy.

2. Special cells
   - Introduce one or more special cell types that enrich play without overwhelming the base rules.
   - Suggested first special type: quiz cell.
   - A quiz cell pauses movement and asks a multiple-choice math question.
   - Example question types:
     - `What is 3 x 2?` with answers `3`, `7`, `6`.
     - `Which equation is correct?` with options such as `3+2=5`, `3+7=8`, `2+6=9`.
   - Quiz cells do not need to appear on every level.
   - When a level contains quiz cells, they must be meaningful and should be part of the intended objective/progression, not optional decorative bonuses.
   - Treat quiz cells as an additional requirement or strategic step in addition to reaching the goal with the required running total.
   - Correct answers can award points score, bonus moves, unlock a tile, or activate a helpful effect.
   - Wrong answers should give useful feedback and a manageable penalty, not hard frustration.
   - The generator/solver/test layer must know whether quiz cells are required, so generated levels cannot ignore them accidentally.

3. Onboarding and help
   - Teach score and special cells gradually.
   - Use the existing tutorial/speech bubble style where possible.
   - Early levels should introduce exactly one new concept at a time.

4. Progression and rewards
   - Make completion feel more rewarding.
   - Consider stars, score bands, streaks, "best score", or level medals.
   - Avoid adding account systems, stores, currency, or complex meta-progression.
   - Use quiz cells as part of difficulty progression:
     - No quiz cells in the very first onboarding levels.
     - Occasional simple quiz cells in early campaign levels.
     - More strategic or equation-choice quiz cells later.
     - Keep them sparse enough that the grid puzzle remains the core game.

5. More variation
   - Add enough variety that the game feels less repetitive.
   - Keep generation solvable and testable.
   - Preserve the core identity: the player is a number changed by operator cells on the way to a target.

6. Learning value
   - Make the math strategy clearer.
   - Let players learn why a move or quiz answer worked.
   - Use concise feedback, not long instruction panels.

7. Juice and feedback
   - Add better feedback for:
     - Score gain.
     - Correct quiz answer.
     - Wrong quiz answer.
     - Streak.
     - New best score.
     - Level win.
   - Keep motion light, interruptible, and mobile-friendly.

## Implementation Expectations

Work incrementally. Prefer a small, coherent first implementation over a giant feature dump.

Recommended first slice:

1. Score state and display.
2. Level completion score calculation.
3. A small quiz-cell data model.
4. One quiz-cell interaction.
5. Tutorial/help copy.
6. Unit/e2e tests for scoring and quiz behavior.

Then, if safe:

7. Streak/best score persistence.
8. Level picker score/medal state.
9. More special-cell generation.

## Technical Constraints

- Vanilla JS only.
- No runtime dependencies.
- Edit `src/index.src.html`, never hand-edit `index.html`.
- Rebuild `index.html` with `npm run build`.
- If adding user-facing strings, update all dictionaries:
  - `dict-da-dk.md`
  - `dict-en-us.md`
  - `dict-de-de.md`
  - `INLINE_DICTS` in `src/index.src.html`
- Preserve two-hop localStorage migration.
- Preserve exposed test hooks such as `cqTest`, `gameState`, `progress`, `getLevel`, `loadLevelRef`.
- If e2e needs a new helper, expose it on `window` and add it to `RESERVED` in `build.mjs`.
- Preserve the engine anchors:
  - exactly one `@@ENGINE_START@@`
  - exactly one `@@ENGINE_END@@`

## Testing

Add or update tests for:

- Score calculation is deterministic.
- Completing a level awards score.
- Faster/fewer-move completion gets a bonus.
- Quiz cell presents valid multiple choice.
- Levels with required quiz cells cannot be completed while ignoring those quiz cells.
- Correct quiz answer applies the expected reward.
- Wrong quiz answer applies the expected penalty/feedback.
- Quiz behavior works on touch/mobile.
- Existing campaign/endless/daily playthroughs still pass.

Run:

```bash
npm run build
npm run test:e2e
```

Also inspect small mobile:

- 390x844
- 320x568

## Success Criteria

The game should still be immediately understandable, but feel more like a complete game:

- Players see a clear score.
- Players get rewarded for skillful and fast play.
- The running total still floats above the bunny and remains the win-condition value.
- Quiz/special cells add educational moments and extra objectives without derailing the puzzle.
- The UI remains compact and mobile-first.
- The code remains testable and consistent with the existing single-file architecture.
