# Ralph loop — what it is, when to use it

Ralph is the autonomous-execution pattern this project uses. Named after the recursive Ralph Wiggum meme, the loop calls `claude -p "<prompt>"` repeatedly until a file-based exit signal appears. **State lives in files, not in Claude's context.** Each iteration starts fresh.

## Why this pattern

Claude Code's context is finite. Long tasks that require many steps blow it up. By:

1. Storing tasks in `tasks.md` (checklist format)
2. Storing acceptance in `verification.md` (last non-empty line is `DONE` when satisfied)
3. Re-launching Claude with a fresh context each iteration

you get unbounded execution time without context pressure. The trade-off: every iteration must re-read `CLAUDE.md` + `tasks.md` to know what's going on, so those files must be tight.

## The contract

The driver (`scripts/ralph.sh` — canonical — or `scripts/ralph.ps1`, kept at parity) does exactly this in a loop:

```pseudo
for i in 1..MAX_ITERATIONS:
    if docs/escalations.md has a "## " entry:      exit 2   # human decision needed
    if last_non_empty_line(verification.md) == "DONE":  exit 0
    run: claude --dangerously-skip-permissions -p "<LOOP_PROMPT>"
        on failure: count it; after MAX_CONSEC_FAILS in a row, exit 1
    if tasks.md has a "- [~]" line:               exit 5   # PR open, awaiting merge
    sleep 2
exit 1  # max iterations hit
```

| Exit code | Meaning |
|---|---|
| 0 | `verification.md` ends with `DONE` — the build is complete |
| 1 | Hard error, or `MAX_CONSEC_FAILS` consecutive `claude` failures, or max iterations |
| 2 | Open escalation in `docs/escalations.md` — resolve it and re-run |
| 5 | A PR is open (`- [~]` in `tasks.md`) — squash-merge it, then re-run |

The DONE check inspects only the **last non-empty line**. A stale `DONE` somewhere mid-file (e.g. from an earlier completed run summary) does not stop the loop.

### PR governance — the math-quest difference

Unlike its sibling repos (word-quest / history-quest), math-quest has **no local-commit model**. All work flows through pull requests on `main`, branch protection is server-side, and **the human squash-merges**. So the loop cannot run to completion unattended: it opens one PR and stops.

The default `LOOP_PROMPT` encodes that:

> Read CLAUDE.md for project context (math-quest is PR-governed: every task = one feature branch + one PR on main; you never push to main and never merge). If tasks.md has a `- [~]` line with a PR reference, check the PR with gh: merged → move the line to ## Done (idempotency rule) and continue; still open → print AWAITING-HUMAN-MERGE and stop without changes. Otherwise pick the first unchecked task in ## Tasks (never from ## Human-gated backlog), implement it on a branch per CLAUDE.md, self-verify GREEN (`npm run lint`, `npm run build`, `npm run test:e2e` — never proceed red, never weaken a gate), open a PR, mark the task `- [~] … PR #<n> open, awaiting human merge`, and stop.

`scripts/run-supervised.sh` passes a much longer, fully-specified version of this prompt (the 4-step worker contract) via `LOOP_PROMPT`.

### The supervised harness

| Script | Role |
|---|---|
| `scripts/smoke-perms.sh` | **Preflight** — run before any unattended session: `claude` on PATH, `gh` authenticated *with access to this repo*, Node major matches `.nvmrc`, `npm run lint` green, working tree near-clean, hook smoke (`scripts/smoke-codex-hooks.sh`) green. Overrides: `SMOKE_SKIP_NODE=1`, `SMOKE_SKIP_LINT=1`, `SMOKE_ALLOW_DIRTY=1`. |
| `scripts/run-supervised.sh` | **Worker + supervisor.** Runs the preflight, then `ralph.sh` in rounds. On exit 5 it reports the open PR and stops. On an escalation it invokes a supervisor pass that resolves / defers (`docs/backlog.md`) / escalates (`## NEEDS-HUMAN` in `docs/escalations.md`), logging every call in `docs/decisions.md`. Tees to `logs/supervised-<ts>.log`. |
| `scripts/watch-progress.sh` | **Read-only dashboard** for a second terminal: task counts (incl. `awaiting-merge`), the DONE signal, open PR-waits, `## NEEDS-HUMAN` escalations, recent commits, and the tail of the newest log. `--once` renders a single frame. |

No script in this harness ever pushes `main`, force-pushes, or merges/closes a PR. The human squash-merge is the only way work reaches `main`.

## What goes in `tasks.md`

- `- [ ]` lines are pending work
- `- [x]` lines are completed (Ralph moves them to `## Done` section)
- `- [~]` lines are **awaiting a human squash-merge** — the task's PR is open. The loop stops on this state (exit 5) and reconciles on the next run once the PR is merged. This edit is deliberately left **uncommitted** in the working tree: queue state never rides along in a feature branch.
- Task IDs `T-NNN` are monotonic and never reused
- **Idempotency rule**: each T-ID appears exactly once across `## Tasks` + `## Done` combined. Before marking a task done, Ralph must:
  1. Search both sections for the T-ID.
  2. If the T-ID exists in `## Done` already (e.g. a previous iteration moved it but then crashed before removing from Tasks), delete the duplicate in `## Tasks` instead of marking and re-moving.
  3. Otherwise: mark `- [x]` in place, then move the line to `## Done`.

  This prevents the failure mode where an iteration marks a task done, fails before the move, and the next iteration sees both an unchecked entry and a Done entry.

A good task:
- Imperative ("Add X endpoint", not "Look into Y")
- Has a verifiable outcome ("the test for X passes")
- Fits in one iteration (if too big, split it)

## What goes in `verification.md`

- Table with columns: `# | Criterion | Check | Status | Last output`
- Each `Check` cell is either an executable command (wrapped in backticks) or the literal token `manual`
- Status cells get updated by `/verify`, not by Ralph itself
- The literal `DONE` line as the last non-empty line is the exit signal

A good criterion:
- Has an executable check where possible
- Has manual fallback only when there's no other choice
- Doesn't change just because tasks change — tasks are *how*, criteria are *what*

## Common pitfalls

1. **Tasks too coarse.** If a single `- [ ]` takes more than one iteration to complete, Ralph either gives up or loops on the same task. Fix: split.

2. **`CLAUDE.md` too long.** Every iteration re-reads it. Aim for under ~200 lines.

3. **State not file-backed.** Anything Claude needs to remember across iterations must be written to a file. The classic mistake: marking a task done in memory but forgetting to update `tasks.md`.

4. **DONE signal noise.** The check inspects only the last non-empty line — it must be exactly `DONE`, no punctuation, no whitespace. Stale DONE earlier in the file is ignored.

5. **No safety rails — read this carefully.** Ralph invokes `claude --dangerously-skip-permissions`. This flag bypasses Claude Code's permission system (`settings.json` `deny` / `ask` / `allow` rules **do not fire**). Hooks defined under `hooks:` in settings (PreToolUse, PostToolUse, etc.) **still fire** — they're a separate enforcement layer. So the actual safety story for Ralph is:

   - **What still protects you:** the global `~/.claude/hooks/pre_tool_bash.sh` and `pre_tool_write.sh` from the user's expected harness — they block secrets reads, `.env` writes, dangerous resets, force-pushes via Bash patterns, etc. They fail-closed.
   - **What does not protect you:** every `deny` and `ask` entry in `.claude/settings.json`. They are inert under `--dangerously-skip-permissions`. Treat them as documentation, not enforcement.

   If you don't want the permission-bypass, edit `scripts/ralph.{sh,ps1}` to drop `--dangerously-skip-permissions`. Trade-off: every tool call that would have triggered Ask interrupts the loop.

## Tuning

| Knob | Default | When to change |
|---|---|---|
| `MAX_ITERATIONS` | 60 (150 under `run-supervised.sh`) | Increase for very large batches; decrease for tight feedback loops |
| `MAX_CONSEC_FAILS` | 5 | Lower it if a broken `claude` install should abort sooner |
| `MAX_SUPERVISOR_ROUNDS` | 12 | Caps worker↔supervisor ping-pong in `run-supervised.sh` |
| `LOOP_PROMPT` | see above | Override to add domain-specific guidance |
| `CLAUDE_CONFIG_DIR` | `$USERPROFILE/.claude-private` | Both drivers default to the private profile so loop runs stay off the work gateway; pre-set it to override |
| `sleep 2` | 2s between iterations | Increase if you're rate-limited |

## Running it

From a separate terminal (not from inside Claude Code itself). The harness runtime is **Git Bash** — the `.sh` scripts are canonical; only `ralph.ps1` has a PowerShell twin.

```bash
bash scripts/smoke-perms.sh              # preflight — always run this first
bash scripts/run-supervised.sh           # worker + supervisor (recommended)
bash scripts/watch-progress.sh           # dashboard, second terminal
bash scripts/ralph.sh                    # bare loop, one task per PR
MAX_ITERATIONS=20 bash scripts/ralph.sh  # tighter loop
pwsh scripts/ralph.ps1                   # Windows PowerShell twin of ralph.sh
```

`run-supervised.sh` exits 0 when a PR is waiting for you. Squash-merge it on GitHub, then re-run the same command — the next round reconciles `tasks.md` and picks up the following task.

When it exits, type `/status` inside Claude Code to see what happened.
