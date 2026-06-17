# Suggested Assets v1: Scored Learning Adventure

Created: 2026-05-31

This folder contains prompt material for a Claude Code implementation pass. The direction is based on the interview:

- Audience: children practicing math, adult puzzle players, and parents/teachers.
- Product shape: one unified game, not separate modes.
- Visual tone: playful and bunny-forward, moving toward calm/cozy puzzle polish.
- Gameplay direction: add a points score layer, stronger gamification, quiz/special cells, better onboarding, clearer progression, more variation, stronger learning value, and more feedback/juice.
- Bunny/game-board direction: keep the current running total as a small badge floating directly above the bunny, as in the reference screenshot. Do not confuse this running total with the new points score.
- Quiz direction: quiz cells are not throwaway bonus decorations. On levels that contain quiz cells, they should be part of the intended objective/progression in addition to reaching the goal with the required running total.

## Files

| File | Purpose |
| --- | --- |
| `visual-fix-prompt-for-claude.md` | Claude Code prompt for making the current front page and visual system more polished. |
| `gameplay-improvement-prompt-for-claude.md` | Claude Code prompt for designing and implementing score, special cells, quiz interactions, progression, and learning feedback. |
| `visual-concepts.html` | Static visual concept board with suggested menu, HUD, tile, quiz, and overlay directions. |
| `starter-prompt-for-claude.md` | Short starter prompt to paste into Claude Code first. |

## Branch Requirement

Claude Code must work on a feature branch before editing files. The prompts instruct Claude to:

1. Inspect `git status --short --branch`.
2. Avoid direct changes on `main`.
3. Avoid overwriting existing local changes.
4. Create or switch to a scoped branch before implementation, for example:

```bash
git switch -c claude/scored-learning-adventure
```

If the current worktree is dirty or already on a feature branch, Claude should preserve the current state and ask before changing base branches.

## Implementation Reminder

Per repo rules, Claude should edit `src/index.src.html`, never hand-edit `index.html`, then run:

```bash
npm run build
npm run test:e2e
```

When runtime code changes, commit both `src/index.src.html` and rebuilt `index.html`.
