# Bunny's Math Quest — Iteration 3.3 (GitHub workflow + agent etiquette)

## Mission

The project now has a GitHub remote (`origin = https://github.com/torbenboeck/bunnys-math-quest`).
From this iteration onward, **all code work flows through pull requests on `main`** —
no direct commits to `main`. Branch protection enforces this server-side. CI must
pass. Code review happens locally via Claude Code's `/review` slash command
before each commit (no API key, no GitHub Action — uses your existing
subscription).

This iteration teaches Claude Code that workflow and applies it for the first time.

## Required reading (before writing any code)

1. `CLAUDE.md` — project context
2. `.github/workflows/ci.yml` — what CI runs
3. `.github/CODEOWNERS` — review routing
4. `.github/pull_request_template.md` — what each PR must contain
5. `scripts/setup-github.ps1` — context: how the GitHub setup was done

## Branch + PR workflow (NON-NEGOTIABLE)

Every code-change session follows this loop:

```
1. git checkout main
2. git pull --ff-only origin main
3. git checkout -b feature/<short-kebab-name>      # e.g. feature/iter-3.3-resultat-fix
4. <do the work — edit src/index.src.html, run tests, build>
5. Run the SELF-REVIEW protocol below before committing
6. git add -A && git commit -m "<conventional commit msg>"
7. git push -u origin feature/<branch-name>
8. gh pr create --fill --base main --head feature/<branch-name>
9. Wait for CI green
10. gh pr merge --squash --delete-branch (after the user approves the PR)
```

## Self-review protocol (replaces auto-review)

There is no GitHub Action calling Claude for review on this repo (the user
explicitly chose not to set up an Anthropic API key). Instead, YOU self-review
your own diff before committing. The user can also re-trigger this manually
later via `/review` in a Claude Code session.

**Before `git commit` on a feature branch:**

1. Run `git diff main` to see the full set of changes you're about to commit.
2. Invoke the `/review` slash command on that diff. The review skill checks:
   - Correctness vs. the iteration prompt that drove the work
   - Project invariants (engine anchors, dict-sync, RESERVED list, migration chain)
   - Test coverage for new behaviour
   - Mobile responsiveness if UI changed
   - No user-facing strings out of sync across the three locales
3. Address every BLOCKING issue the review surfaces. Re-run `/review` after edits.
4. SUGGESTIONS are optional but worth considering — bias toward applying them if
   they're under 5 minutes of work.
5. Once `/review` returns no blocking issues, proceed to commit.

If `/review` is unavailable in your environment, do the equivalent manually:

- Read your full diff slowly
- Check each item on the PR template's "Verification" checklist
- Run the full test suite (`npm run build && cd tests && node e2e-features.mjs && ...`)
- Verify `verification.md` reflects your changes

**Rules:**

- **NEVER** push directly to `main`. Branch protection rejects it, but don't even try.
- **NEVER** force-push to `main`. Don't force-push to your feature branch either if
  the PR has CI runs queued.
- **NEVER** commit `node_modules/`, `tests/node_modules/`, or `.env*` files.
  `.gitignore` covers these — verify before commit.
- One PR per logical change. Don't bundle "fix the bug" + "rename a thing" + "add
  a feature" into one PR. Smaller PRs review faster and revert cleaner.
- Branch names: `feature/...`, `fix/...`, `chore/...`, `docs/...`. Short, kebab-case.
- Commit messages: imperative mood, ≤72 chars first line, optional body.
  Examples:
    - `fix(sprite): use cover-fit + tighter crop so bunny fills cell`
    - `feat(ui): replace back-arrow with house-icon menu button`
    - `chore(deps): bump terser to 5.32.0`
- The `prebuild` script runs unit tests automatically when you `npm run build`. If
  tests fail there, the build aborts. Fix the test, don't disable it.

## Authentication failure protocol

The user's GitHub Personal Access Token is stored in **Windows Credential Manager**
via Git Credential Manager. The first push to `origin` should "just work" — Windows
silently provides the token to `git`.

**If you see ANY of these errors:**

- `remote: Invalid username or password`
- `fatal: Authentication failed for 'https://github.com/...'`
- `gh: To get started with GitHub CLI, please run: gh auth login`
- `error: authentication required`
- `403 Forbidden` on a push
- `Permission to ... denied` from git

**STOP. Do not retry.** The PAT has either:
- expired (PATs have a max lifetime — fine-grained ≤1 year, classic configurable)
- been revoked (check https://github.com/settings/tokens)
- never been entered for this Windows user (credential manager empty)
- has insufficient scope (e.g., missing `Contents: write` for fine-grained, or `repo` for classic)

**What to do — exact protocol:**

1. **Halt your current operation.** Do NOT keep retrying.

2. **Report to the user with this exact format:**

   ```
   ⚠️  GitHub authentication failed.

   Symptom: <paste the literal error from git/gh>
   Operation that failed: <what you were trying to do — e.g. "git push -u origin feature/foo">

   Likely cause: PAT expired, revoked, or has wrong scopes for the requested operation.

   To unblock, please run ONE of these:

   A) Re-paste your PAT (if you have a fresh one):
      cd ~\source\repos\bunnys-math-quest
      cmdkey /delete:git:https://github.com 2>$null
      git fetch origin     # Windows will prompt — username + paste PAT as password

   B) Generate a new fine-grained PAT:
      Open https://github.com/settings/personal-access-tokens/new
      Repository access: Only select repositories -> bunnys-math-quest
      Permissions needed for what I was doing:
        - Contents: Read and write
        - Metadata: Read-only
        - Pull requests: Read and write
      Then use option (A) with the new token.

   C) Log me in interactively via gh CLI:
      gh auth logout --hostname github.com
      gh auth login --hostname github.com --git-protocol https --web
      # Browser opens. Authenticate. Returns to terminal.

   May I retry the operation once you've completed one of (A)/(B)/(C)? Reply "yes" or "no".
   ```

3. **Wait for the user's confirmation.** Do not assume they fixed it — they say
   "yes, retry" or "no, abort". If "no", roll back uncommitted changes and stop
   the session cleanly.

4. **Retry once.** If it fails again with the same error, halt completely and
   tell the user the credential is still broken — do not keep looping.

## CI failure protocol

If CI fails on your PR:

1. Look at the failing step in the `Actions` tab on GitHub
2. Reproduce locally: `npm run build && cd tests && node e2e-features.mjs` (etc.)
3. Fix the actual problem — don't disable the test
4. Push the fix to the same feature branch. CI re-runs automatically.

If a flaky test is the issue (passes locally, fails on CI sporadically):
- Re-run the workflow once via `gh workflow run` or the Actions UI
- If it fails twice, the test IS flaky and needs investigation — don't merge

## Review interaction

There is no auto-reviewer GitHub Action on this repo. Review happens in two places:

1. **Self-review** (you, before commit) — via the `/review` slash command on your
   own diff. See "Self-review protocol" above. This is mandatory for every PR.

2. **User review** (Torben, on the PR) — the user reads the diff on GitHub before
   approving and squash-merging. The PR template's verification checklist is the
   contract you both work against.

If the user requests changes:
- Read the request carefully
- Address each item with a commit on the same branch
- Push the commit; CI re-runs automatically
- Reply on the PR when done

## What this iteration changes (tasks)

Even though this iteration is mostly process-focused, there ARE three small code
tasks to land WHILE flowing through the new PR workflow:

### T-330 — Clean up `branch.master.remote` config artifact

The repo currently has `branch.master.remote = <URL>` instead of a proper named
`origin` remote. `scripts/setup-github.ps1` already adds origin correctly, but
verify and remove the orphan branch config if it persists:

```powershell
git config --local --unset branch.master.remote 2>$null
git config --local --unset branch.master.merge 2>$null
git config --local branch.main.remote origin
git config --local branch.main.merge refs/heads/main
```

### T-331 — Update `AGENTS.md` (currently references defunct "I-A-Number")

`AGENTS.md` still says brand "I-A-Number" and references `i-a-number.html`. Rewrite
it to match `CLAUDE.md` for current Bunny's Math Quest. Same architecture sections,
just current names.

### T-332 — Add `CONTRIBUTING.md`

Short doc summarizing the PR workflow for any future contributor (including future
Claude Code sessions). Reference `CLAUDE.md` and `.github/pull_request_template.md`.

## Execution order for this iteration

```
1. git checkout main && git pull --ff-only origin main
   (If you cannot, the user hasn't pushed yet — see "Bootstrap" below.)

2. git checkout -b feature/iter-3.3-github-workflow

3. Apply T-330, T-331, T-332

4. npm run build
   cd tests && node e2e-features.mjs && node e2e-play.mjs && node e2e-mobile.mjs && node e2e-serve.mjs
   All must pass.

5. Update verification.md with a new section:
   ## Iteration 3.3 — GitHub workflow

   | # | Task | Status |
   |---|------|--------|
   | T-330 | branch.master.remote cleanup | OK |
   | T-331 | AGENTS.md rebranded | OK |
   | T-332 | CONTRIBUTING.md added | OK |

   No version bump for this iteration (no runtime change).

6. git add -A
   git commit -m "chore(repo): adopt PR workflow + rebrand AGENTS.md"
   git push -u origin feature/iter-3.3-github-workflow

7. Run self-review: `/review` on the diff against main. Address blockers.

8. gh pr create --fill --base main --head feature/iter-3.3-github-workflow

9. Wait for CI. Wait for the user to approve. Then squash-merge.
```

## Bootstrap (if `origin/main` doesn't exist yet)

If `git pull origin main` fails with "couldn't find remote ref main", the user
hasn't done the first push yet. In that case:

1. **Halt and ask the user to run `scripts/setup-github.ps1` first.** That script
   sets up the remote, renames master to main, and configures branch protection.
2. After they confirm, ask them to make the first push to `main` themselves
   (this seed-commit can't go through a PR because there's nothing to PR against):
   ```powershell
   git add -A
   git commit -m "chore: import iteration 3.x state"
   git push -u origin main
   ```
3. THEN you can start your feature branch from main and proceed normally.

## Acceptance for iteration 3.3

- `feature/iter-3.3-github-workflow` branch merged to main via PR
- CI green on that PR
- Self-review (`/review`) ran clean before commit (no blocking issues)
- User approved the PR on GitHub before merge
- `AGENTS.md` no longer references "I-A-Number"
- `CONTRIBUTING.md` exists and references the PR workflow
- `git config --local branch.master.remote` returns empty
- Subsequent iterations follow the same PR loop

## Done signal

Append to `verification.md`:

```
## Iteration 3.3 — GitHub workflow (DATE)

| # | Task | Status |
|---|------|--------|
| T-330 | branch.master.remote cleanup | OK |
| T-331 | AGENTS.md rebranded | OK |
| T-332 | CONTRIBUTING.md added | OK |

PR: feature/iter-3.3-github-workflow → main (squash-merged, CI green, user-approved)
```

Then write `DONE` as last non-empty line.

START NOW.
