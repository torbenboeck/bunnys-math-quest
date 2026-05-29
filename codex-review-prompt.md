# Codex code review brief — Bunny's Math Quest

You are reviewing a complete vanilla-JS browser game called **Bunny's Math
Quest**. You have access to the full repository. Your output is NOT a chat
reply to a human — it is a markdown file structured as an autonomous prompt
for Claude Code (a different AI agent) to execute the fixes you find.

This is a friction-free single-HTML deploy game with a sophisticated build
pipeline and a long iteration history. Be a fresh pair of eyes — don't trust
that prior iterations got everything right.

---

## Project at a glance

- **Title:** Bunny's Math Quest (rebranded from "Cipher Quest"; folder kept
  as `bunnys-math-quest`)
- **What it is:** A calm grid-puzzle where the player IS a number, walking
  through cells that transform her value, trying to reach a goal cell with
  the right number. Inspired by Baba Is You + gangetabeller.dk.
- **Audience:** A 10-year-old Danish girl with ADHD who's strong at math but
  behind in reading. The game must work on iPhone SE 2020 (320×568 safe-area).
- **Tech:** Vanilla JS, no runtime framework. Single source file
  `src/index.src.html` → terser-obfuscated build artifact `index.html`.
  Static-host deployable (Netlify / GitHub Pages / Cloudflare Pages).
- **Modes:** Campaign (100 procedural levels, locked progression),
  Endless (Let/Mellem/Svær random), Daily (UTC-seeded), Continue.
- **Languages:** Danish (default), English, German via dual-storage dict
  system (3 `dict-xx-yy.md` source-of-truth files + an inline `INLINE_DICTS`
  JS object that must stay byte-equivalent).
- **Current version:** 3.1.0 deployed; iteration 3.2 (UX polish) was just
  applied and 3.3 (GitHub PR workflow adoption) is in flight.

---

## Files you must read

In rough priority order:

| File | Why |
|------|-----|
| `CLAUDE.md` | Architecture summary, build pipeline, dict-sync rules, localStorage migration chain, RESERVED window-exposed identifiers, Ralph-loop context |
| `src/index.src.html` | The ENTIRE game — HTML + CSS + JS + INLINE_DICTS inline. Engine code lives between `// @@ENGINE_START@@` and `// @@ENGINE_END@@` anchors |
| `dict-da-dk.md`, `dict-en-us.md`, `dict-de-de.md` | UI string source-of-truth — must stay structurally identical (same key set) |
| `build.mjs` | Minify-then-obfuscate pipeline (terser + javascript-obfuscator). `RESERVED` array protects test-exposed identifiers |
| `scripts/deploy.mjs`, `scripts/bump-version.mjs` | Per-task deploy machinery |
| `tests/engine.test.mjs` | Unit tests (engine extracted from src via anchors) |
| `tests/e2e-features.mjs`, `e2e-play.mjs`, `e2e-mobile.mjs`, `e2e-serve.mjs` | Playwright e2e against built `index.html` |
| `verification.md` | Acceptance criteria + status across iterations |
| `tasks.md` | Iteration history with `T-NNN` IDs |
| `docs/bunny-reference.md` | Sprite-sheet contract (7-frame, ChatGPT-generated, lots of empty vertical space per frame) |
| `docs/future-features.md` | Documented but not-yet-built features (Ekspert mode = multiple-choice difficulty) |
| `assets/bunny-spritesheet.png` | 1536×1024 PNG, 7 frames horizontal, score is NOT rendered on flag (top RESULTAT row is the score display) |
| `.github/workflows/ci.yml` | CI on PR |
| `iteration-3-prompt.md`, `iteration-3.1-prompt.md`, `iteration-3.2-prompt.md`, `iteration-3.3-prompt.md` | The four most recent iteration prompts. Read them — they encode the design decisions, especially the playtest reversals (e.g. "JEG ER" was removed, score moved from flag to top, sprite went from contain-fit to cover-fit) |

Skip `node_modules/`, `deploy/<version>/` (build artifacts), and anything in
`.git/`.

---

## What to look for (review priorities)

### Tier 1 — bugs and broken invariants (must-find)

1. **Engine anchors integrity**: `// @@ENGINE_START@@` and `// @@ENGINE_END@@`
   present, exactly one of each, engine code between them is what unit tests
   extract.
2. **Dict-sync drift**: every UI key present in `dict-da-dk.md` MUST appear in
   `dict-en-us.md` and `dict-de-de.md`, and in the `INLINE_DICTS` object in
   `src/index.src.html`. Check both ways (no orphan keys in any file).
3. **RESERVED identifiers**: `build.mjs` has a `RESERVED` array of identifiers
   that must survive obfuscation. Any identifier exposed via `window.*` at the
   bottom of `src/index.src.html` must appear in `RESERVED`, or tests will
   break against the obfuscated build.
4. **localStorage migration chain**: must be `i-a-number-*` → `cipher-quest-*` →
   `bunnys-math-quest-*`. Both hops idempotent. Each hop only copies when the
   destination key is absent, then deletes the source. No data loss on
   repeated loads.
5. **Goal-lock rule consistency**: goal cell impassable in `isMoveBlocked`
   when `currentValue !== target`. The solver (`solveLevel`) must respect
   this — only enqueue a goal-step when value matches target.
6. **Sprite render correctness**: canvas pixel buffer must match displayed
   cell size (with DPR scaling), not the source-frame native size. Otherwise
   CSS stretching destroys aspect ratio (this bug previously shipped — verify
   it's truly fixed in v3.2.0+).
7. **Procedural campaign determinism**: same campaign salt → same level
   sequence. No `Date.now()`, `Math.random()` without seeding, or other
   wall-clock sources in the generator path.
8. **Single-file deploy integrity**: `index.html` must have zero external
   resource references — no `<link rel>`, no `<script src>`, no `@import`,
   no CDN URLs. Assets in `assets/` are loaded as relative paths only.

### Tier 2 — code quality and maintainability

9. **Dead code / unused branches**: with 4 iterations layered, there's
   likely dead pixel-art SVG bunny code, stale CSS for removed UI elements
   (the "JEG ER" row, the WASD footer), unused dict keys, etc. Flag them.
10. **Magic numbers**: hex colors, animation durations, layout offsets — are
    any unexplained or duplicated? Suggest extraction to CSS custom
    properties or JS consts.
11. **Event listener leaks**: are listeners attached on `window`/`document`
    properly cleaned up when leaving in-level → menu transitions? Look at
    the resize listener for `drawSprite`.
12. **Race conditions**: the sprite loads async via `<img>`; ensure the
    fallback SVG bunny is hidden ONLY after the sprite confirms load (not
    on `img.onload === null` race).
13. **A11y**: are all interactive elements keyboard-reachable? Do `role` /
    `aria-label` attributes exist where appropriate? Win overlay is a button
    — does it announce as such to screen readers?
14. **Mobile viewport units**: any use of `vh`/`vw` that breaks under iOS
    Safari's dynamic toolbar? Prefer `dvh`/`svh`/`lvh` or layout via flex.

### Tier 3 — process and docs

15. **`verification.md`**: every "OK" row should have a check command that
    actually runs and exits 0 today, not aspirationally. Sample a few — do
    they pass?
16. **`tasks.md` idempotency rule**: every `T-NNN` appears exactly once
    across `## Tasks` + `## Done`. Find duplicates.
17. **CLAUDE.md accuracy**: file table reflects current repo state? Build
    pipeline section matches `build.mjs`? localStorage migration section
    matches actual code?
18. **AGENTS.md**: I believe this still references the old "I-A-Number"
    brand and stale file paths. Verify and call out.
19. **Test exposure**: every identifier driven by tests (`cqTest`,
    `getLevel`, `loadLevelRef`, etc.) is both exposed on `window` AND in
    `RESERVED`. Missing either side = silent test breakage post-obfuscation.

### Tier 4 — UX and design (optional but valuable)

20. **iPhone SE 2020 viewport (320×568)**: does the 6×6 campaign master
    board fit without scrolling? Are touch targets ≥44×44px?
21. **Color contrast**: WCAG AA at minimum for body text on dark background.
22. **Loading state**: does the game show anything while assets load, or is
    there a flash of broken layout?
23. **Error states**: what happens if `localStorage` is unavailable (Safari
    private mode), if the sprite PNG fails to load, if a malformed dict is
    inlined?

---

## Output format — the Claude Code prompt you produce

Your review IS the input to a Claude Code session. Output a single markdown
document, named conceptually `iteration-4-prompt.md`, structured like this:

```markdown
# Bunny's Math Quest — Iteration 4 (Code review findings)

## Mission

This iteration addresses N findings from a third-party code review. Apply
them as a single autonomous session via the PR workflow established in
iteration 3.3 (read `iteration-3.3-prompt.md` for the full PR loop and
self-review protocol). Bump to 3.3.0 on deploy (or 4.0.0 if any finding
introduces a breaking schema change to dict structure / localStorage / etc.).

## Required reading

[List the files Claude Code must read before starting.]

## Hard constraints (do not violate)

[Carry forward the invariants from iteration 3.x. The dict-sync, engine
anchors, RESERVED, migration chain, single-file deploy rules.]

## Findings (R1–RN)

For each finding:

### Rn — <one-line title>

**Severity:** Blocker | High | Medium | Low
**Where:** <file path>:<line range or function name>
**What's wrong:** <2-4 sentences>
**Fix:** <concrete instructions — code snippet if useful>
**Test:** <how to verify the fix works>

[Group by severity if there are many findings. Blockers first.]

## Implementation order

[Numbered list. Blockers before quality fixes before docs.]

## Per-task deploy

[Refer to existing scripts/bump-version.mjs and scripts/deploy.mjs flow.
Bump version once at the end of all fixes — no per-finding bumps for a
review iteration.]

## Acceptance

[Numbered list — what must be true when this iteration is done.]

## Done signal

Append to `verification.md`:

## Iteration 4 — code review (DATE)

| # | Finding | Status |
|---|---------|--------|
| R1 | <title> | OK |
| ... | ... | ... |

PR: feature/iter-4-review-findings → main (squash-merged, CI green, user-approved)

Then write `DONE` as last non-empty line.

START NOW.
```

Be specific. "Refactor for clarity" is useless — quote the actual lines and
suggest the actual replacement. If a finding is style-only (Tier 2-3), mark
it as Low severity so Claude Code knows it can be deferred if higher-priority
findings exceed time budget.

If you find ZERO blocking issues, say so explicitly in the Mission section —
do not invent problems to justify the review. A clean review with just
suggestions is a valid outcome.

---

## What you should NOT do

- Do NOT propose new features. Stick to what exists. Future features are
  documented in `docs/future-features.md` and are out of scope.
- Do NOT critique design decisions that were explicitly chosen by the user
  (e.g., "score on flag was abandoned in favor of top RESULTAT row" — that's
  a documented decision in `iteration-3.1-prompt.md`, don't suggest reverting).
- Do NOT introduce build-tool changes (no webpack, no vite, no TypeScript).
  Stay vanilla JS + the existing terser + javascript-obfuscator pipeline.
- Do NOT add runtime dependencies. The `package.json` `dependencies` field
  must stay empty.
- Do NOT ask the user clarifying questions. Make judgment calls and flag
  them in the output as `## Judgment calls`.

---

## Conventions to respect

- Danish UI by default (this is a Danish project). Code identifiers in English.
- Comments and PR descriptions in English (so the agent ecosystem can read them).
- 2-space indent in JS, 2-space in HTML/CSS, 2-space in markdown lists.
- No emojis in code or commit messages. Emojis OK in UI strings if dict-synced.
- Conventional commits format for any commit messages you suggest:
  `<type>(<scope>): <subject>` — types: feat / fix / chore / docs / refactor / test.

---

Begin the review now. Produce the iteration-4-prompt.md content as your
entire response. Do not preface with "Here is the review" or similar — start
with the `# Bunny's Math Quest — Iteration 4` heading directly.
