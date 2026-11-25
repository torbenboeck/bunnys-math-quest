# Contributing to Bunny's Math Quest

All code work flows through **pull requests on `main`** — no direct commits to `main`
(branch protection enforces this server-side). This applies to humans and agents alike.

## Before you start

1. Read [`CLAUDE.md`](CLAUDE.md) (project context, build pipeline, invariants). Agents using
   other tools: see [`AGENTS.md`](AGENTS.md).
2. Make sure you can build and test locally (Node 18+; `npm install` at the repo root and in
   `tests/`).

## The workflow

1. **Branch from up-to-date `main`:**
   ```bash
   git checkout main && git pull --ff-only origin main
   git checkout -b feature/<short-kebab-name>     # or fix/… , chore/… , docs/…
   ```
2. **Make scoped changes.** One logical change per PR. Edit `src/index.src.html` for runtime
   code — **never** hand-edit the built `index.html`.
3. **Build + test:**
   ```bash
   npm run build                  # prebuild runs the unit suite; aborts on failure
   cd tests && node e2e-features.mjs && node e2e-play.mjs && node e2e-mobile.mjs && node e2e-serve.mjs
   ```
   All suites must report 0 problems. If runtime code or assets changed, bump the version
   (`scripts/bump-version.mjs` or a manual minor bump) and run `node scripts/deploy.mjs`.
4. **Self-review your own diff before committing.** Read `git diff main` slowly; in Claude Code
   run the `/review` (or `/code-review`) slash command on the diff. Check the project invariants:
   single engine anchors, dict `.md` ↔ `INLINE_DICTS` parity, `window.*` names present in
   `build.mjs` `RESERVED`, the localStorage migration chain, and `verification.md` ending in
   `DONE`. Address every blocking issue; re-review after edits.
5. **Commit + push** (conventional, imperative, ≤72-char subject). The agent commits locally;
   **the branch push is done by the human, never the agent** (see `CLAUDE.md` → *Non-negotiable
   invariants*):
   ```bash
   git add -A && git commit -m "fix(sprite): contain-fit crop so the bunny isn't clipped"
   ALLOW_PUSH=1 git push -u origin feature/<short-kebab-name>   # human only
   ```
   The `scripts/githooks/pre-push` guard blocks any push without `ALLOW_PUSH=1` for that one
   invocation (PowerShell: `$env:ALLOW_PUSH="1"; git push -u origin <branch>; Remove-Item
   Env:ALLOW_PUSH`). Activate it once per clone: `git config core.hooksPath scripts/githooks`.
6. **Open a PR** with `gh pr create --fill --base main` and fill in
   [`.github/pull_request_template.md`](.github/pull_request_template.md) (summary, changes,
   the Verification checklist, deploy version, screenshots for UI changes).
7. **Wait for green CI and user approval, then squash-merge** (`gh pr merge --squash
   --delete-branch`). Never push or force-push directly to `main`.

## Three-locale alignment

> **Three-locale alignment is non-negotiable.** Any user-facing string change touches all three
> locales (da-DK, en-US, de-DE) in the same commit. Source-of-truth is the three dict-*.md files;
> runtime mirror is INLINE_DICTS in src/index.src.html. The dict-sync unit test enforces structural
> equality; the author is responsible for semantic equality (a key with three placeholder strings
> passes the sync test but is not done — write the real translations).

## Things never to commit

`node_modules/`, `tests/node_modules/`, `.env*` (covered by `.gitignore` — verify before commit).

## Authentication

The full GitHub authentication-failure protocol (what to do if a push or `gh` call fails with an
invalid/expired token) lives in [`iteration-3.3-prompt.md`](iteration-3.3-prompt.md). In short:
**stop, don't retry blindly, and surface the exact error** so the credential can be refreshed.
