#!/usr/bin/env bash
# Ralph loop driver -- bash / WSL / macOS / Git Bash. (Word-quest parity + math-quest's
# PR governance: the worker opens a PR and marks the task `- [~]`; this driver then
# exits 5 so the human can merge. Re-running after the merge reconciles automatically.)
# Runs claude headless (-p), one fresh context per iteration. State lives in
# tasks.md + verification.md, not in Claude's context.
# Done signal: last non-empty line of verification.md is exactly "DONE".
#
# Usage:   bash scripts/ralph.sh
# Tunable: MAX_ITERATIONS (default 60), LOOP_PROMPT (override), MAX_CONSEC_FAILS (default 5)
# Requires: claude CLI on PATH (and gh for the PR flow when using run-supervised.sh).
#
# Exit codes: 0 done/complete · 1 error/max-iterations · 2 open escalation · 5 PR awaiting merge

set -uo pipefail   # NB: not -e — a single failing iteration must not kill the loop.

# Private Claude profile: keep Ralph/vibe sessions off the work gateway (work config
# lives in ~/.claude; private auth+settings in .claude-private). Respects an explicit
# pre-set CLAUDE_CONFIG_DIR. USERPROFILE wins on Git Bash so claude.exe gets a Windows path.
export CLAUDE_CONFIG_DIR="${CLAUDE_CONFIG_DIR:-${USERPROFILE:-$HOME}/.claude-private}"

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_DIR"

MAX_ITERATIONS="${MAX_ITERATIONS:-60}"
MAX_CONSEC_FAILS="${MAX_CONSEC_FAILS:-5}"
DEFAULT_PROMPT='Read CLAUDE.md for project context (math-quest is PR-governed: every task = one feature branch + one PR on main; you never push to main and never merge). If tasks.md has a `- [~]` line with a PR reference, check the PR with gh: merged -> move the line to ## Done (idempotency rule) and continue; still open -> print AWAITING-HUMAN-MERGE and stop without changes. Otherwise pick the first unchecked task in ## Tasks (never from ## Human-gated backlog), implement it on a branch per CLAUDE.md, self-verify GREEN (npm run lint, npm run build, npm run test:e2e — never proceed red, never weaken a gate), open a PR, mark the task `- [~] ... PR #<n> open, awaiting human merge`, and stop. State lives in files; do not rely on memory from previous turns.'
LOOP_PROMPT="${LOOP_PROMPT:-$DEFAULT_PROMPT}"

[ -f verification.md ] || { echo "verification.md not found."; exit 1; }
[ -f tasks.md ]        || { echo "tasks.md not found."; exit 1; }

awaiting_merge() { grep -qE '^- \[~\]' tasks.md 2>/dev/null; }

echo "=== Ralph loop starting (PR-governed) ==="
echo "Project:        $(basename "$PROJECT_DIR")"
echo "Max iterations: $MAX_ITERATIONS   (abort after $MAX_CONSEC_FAILS consecutive errors)"
echo ""

consec_fails=0
for i in $(seq 1 "$MAX_ITERATIONS"); do
  echo "=== Iteration $i / $MAX_ITERATIONS ==="

  # Open escalation = real human gate. The loop prompt writes docs/escalations.md
  # (with a "## ..." entry) when it cannot resolve a task. Halt until it is cleared.
  if [ -f docs/escalations.md ] && grep -qE '^## ' docs/escalations.md; then
    echo "HALT: open escalation in docs/escalations.md — a task needs a decision."
    echo "      Resolve it, remove the '## ...' entry, then re-run."
    exit 2
  fi

  # DONE signal must be the LAST non-empty line; a stale/mid-file DONE doesn't count.
  last_line="$(awk 'NF{line=$0} END{print line}' verification.md 2>/dev/null)"
  if [ "$last_line" = "DONE" ]; then
    echo "verification.md ends with DONE. Exiting."
    exit 0
  fi

  if claude --dangerously-skip-permissions -p "$LOOP_PROMPT"; then
    consec_fails=0
  else
    rc=$?
    consec_fails=$((consec_fails+1))
    echo "WARN: claude exited with code $rc on iteration $i (consecutive failures: $consec_fails/$MAX_CONSEC_FAILS)."
    if [ "$consec_fails" -ge "$MAX_CONSEC_FAILS" ]; then
      echo "ERROR: $MAX_CONSEC_FAILS consecutive failures — aborting. Run 'claude --debug -p \"reply OK\"' to see the real error, then re-run (state is preserved in files + git)."
      exit 1
    fi
    echo "Retrying after a short backoff..."
    sleep 5
  fi

  # PR-governance wait state: the worker marks the in-flight task `- [~]` once its PR
  # is open. Nothing more can happen until the human merges — exit cleanly instead of
  # burning iterations on "still waiting".
  if awaiting_merge; then
    echo ""
    echo ">> PR open, awaiting human merge:"
    grep -E '^- \[~\]' tasks.md | sed 's/^/   /'
    echo ">> Merge (squash) the PR on GitHub, then re-run this script — it reconciles and continues."
    exit 5
  fi

  echo "--- Iteration $i complete ---"
  sleep 2
done

echo "Reached max iterations ($MAX_ITERATIONS) without DONE signal in verification.md."
exit 1
