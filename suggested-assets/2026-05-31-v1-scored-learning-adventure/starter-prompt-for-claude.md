# Starter Prompt To Paste Into Claude Code

Please work in:

`~\source\repos\bunnys-math-quest`

Before making any code changes:

1. Read `CLAUDE.md`, `AGENTS.md`, and the files in `suggested-assets/2026-05-31-v1-scored-learning-adventure/`.
2. Run `git status --short --branch`.
3. Do not work directly on `main`.
4. Create or switch to a scoped feature branch before editing. Suggested branch:

```bash
git switch -c claude/scored-learning-adventure
```

If the worktree is dirty or already on another feature branch, preserve the existing changes and ask before switching base branches.

Start by reading:

- `suggested-assets/2026-05-31-v1-scored-learning-adventure/visual-fix-prompt-for-claude.md`
- `suggested-assets/2026-05-31-v1-scored-learning-adventure/gameplay-improvement-prompt-for-claude.md`
- `suggested-assets/2026-05-31-v1-scored-learning-adventure/visual-concepts.html`

Then propose a short implementation plan. I want one unified Bunny's Math Quest experience, not separate audience modes. The design direction is playful and child-friendly, moving toward calm/cozy puzzle polish. Keep the bunny close to the screenshot reference: small white pixel bunny, pink ears, red scarf/bandana, and the running total badge floating directly above it. The gameplay direction is a separate points score, stronger gamification, quiz/special cells, better onboarding, clearer progression, more variation, stronger learning value, and better feedback/juice.

Important: do not confuse the bunny's running total with the new points score. The running total is still the value needed to reach the green goal cell. Quiz cells, when present, should be part of the intended objective/progression in addition to reaching the target running total. They do not need to appear on every level, and they should become part of the difficulty progression.

Important repo rules:

- Edit `src/index.src.html`, never hand-edit `index.html`.
- Rebuild with `npm run build`.
- Keep all three dictionaries and `INLINE_DICTS` in sync for any user-facing strings.
- Preserve test hooks and obfuscation reserved names.
- Run `npm run build` and `npm run test:e2e` before calling it done.
