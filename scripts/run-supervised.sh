#!/usr/bin/env bash
# run-supervised.sh — super-autonomous build for Bunny's Math Quest (T-310, adapted from
# bunnys-word-quest's worker+supervisor harness — REWRITTEN for math-quest's PR governance).
#
# GOVERNANCE DIFFERENCE vs word/history-quest: math-quest has NO local-commit model. All
# code work flows through pull requests on `main` (branch protection, human squash-merge).
# The worker therefore: branches from main -> implements -> runs the 5-cycle adversarial
# review -> pushes ONLY its feature branch -> opens a PR -> marks the task `- [~]` ->
# STOPS. This wrapper then exits cleanly ("awaiting human merge"). After you merge on
# GitHub, re-run this script: the worker reconciles (moves the task to ## Done) and
# continues with the next task. It NEVER pushes main and NEVER merges a PR.
#
# Policy (low-interruption): up to 5 fix+re-review cycles per task; decide trivial/under-spec
# calls yourself (log to docs/decisions.md); defer non-critical dead-ends to docs/backlog.md
# and keep going; escalate to the human ONLY when genuinely stuck AND consequential.
#
# Usage:   bash scripts/run-supervised.sh
# Watch:   bash scripts/watch-progress.sh   (second terminal)
set -uo pipefail
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Private Claude profile: keep Ralph/vibe sessions off the work gateway (work config
# lives in ~/.claude; private auth+settings in .claude-private). Respects an explicit
# pre-set CLAUDE_CONFIG_DIR. USERPROFILE wins on Git Bash so claude.exe gets a Windows path.
export CLAUDE_CONFIG_DIR="${CLAUDE_CONFIG_DIR:-${USERPROFILE:-$HOME}/.claude-private}"

command -v claude >/dev/null 2>&1 || { echo "ERROR: 'claude' CLI not on PATH."; exit 1; }

MAX_SUPERVISOR_ROUNDS="${MAX_SUPERVISOR_ROUNDS:-12}"
export MAX_ITERATIONS="${MAX_ITERATIONS:-150}"

# --- worker prompt: one task -> one branch -> one PR per iteration wave -------------------
export LOOP_PROMPT='Read CLAUDE.md for the full operating contract (authoritative). GOVERNANCE — math-quest is PR-based, unlike its sibling repos: every task = one scoped feature branch + one pull request on main. Branch protection is server-side. You may push ONLY your feature branch (never main, never --force). You NEVER merge or close a PR — the human squash-merges after green CI and approval. Do NOT auto-merge.

STEP 0 — RECONCILE. If tasks.md has a `- [~]` line with a PR reference: run `gh pr view <number> --json state,mergedAt`. If MERGED: git checkout main && git pull --ff-only, flip the line to `- [x] ... — DONE (PR #<n>, merged)` and move it to ## Done (idempotency rule: each T-ID appears exactly once across ## Tasks + ## Done; dedupe instead of re-moving), leave this queue-state edit UNCOMMITTED in the working tree, then continue to STEP 1. If the PR is still OPEN (or closed unmerged — then ask via escalation): make NO other changes, print AWAITING-HUMAN-MERGE and the PR url, and stop immediately.

STEP 1 — pick the first `- [ ]` task in ## Tasks. NEVER pick from "## Human-gated backlog". Branch from up-to-date main: git checkout main && git pull --ff-only && git checkout -b claude/<t-id>-<short-slug>.

STEP 2 — implement fully, honoring the invariants in CLAUDE.md — in particular: edit src/index.src.html ONLY (never hand-edit the built index.html, manifest.webmanifest or sw.js); engine changes replace the whole @@ENGINE_START@@..@@ENGINE_END@@ region idempotently; determinism (levels are a pure function of their seed inputs; no wall-clock in generation); trilingual dict-sync (dict-da-dk/en-us/de-de.md are source of truth AND INLINE_DICTS mirrors them — all three locales in the same change, dict-sync test green); preserve the localStorage migration chain; anything a test drives is exposed on window.* and listed in RESERVED in build.mjs (never rewrite a test around missing exposure). If the change ships runtime code/assets: bump BEFORE build — node scripts/bump-version.mjs, then npm run build (prebuild = unit suite, never bypass), then node scripts/deploy.mjs. Self-verify GREEN, in this order: npm run lint (the series §7 lint gate — determinism ban on the engine region + Node-module hygiene; it is the same gate CI runs first, so a red lint is a red PR), npm run build, npm run test:e2e (e2e drives the built index.html — rebuild first). Never proceed red. Never weaken tests, hooks, .claude/settings, CI, or the review gate.

STEP 3 — adversarial review, UP TO 5 fix+re-review cycles for this task; summarise each round'\''s findings + fixes in docs/reviews/<branch>.md so the human can audit the trail. CLASSIFY every finding. CRITICAL = correctness, determinism, security, engine invariants (solvable within maxMoves, no stranded operators, goal-lock rule), dict-sync breakage, migration-chain breakage, obfuscation/test-exposure breakage, or invalid/contradictory accessibility markup — ALWAYS blocking: fix, never defer, never waive. TRIVIAL / LOW-STAKES under-determined calls (colour shade, copy wording, minor layout, naming): do NOT escalate — pick the reasonable option, one-line rationale in docs/decisions.md, proceed. If a non-critical finding still cannot reach PASS after 5 cycles and is reversible + non-blocking: append it to docs/backlog.md and continue. SPEC SILENCE OR CONTRADICTION: provisional-decision-first — take the defensible default, log it [PROVISIONAL]/[REVISIT] in docs/decisions.md, continue; do not halt for an upcoming freeze. ESCALATE (append "## NEEDS-HUMAN: <crisp either/or>" to docs/escalations.md and stop) ONLY if BOTH: you genuinely cannot choose responsibly (user-facing product/values call, not a code detail) AND it is hard to reverse / high blast-radius or blocks all remaining work.

STEP 4 — on green: commit the branch with EXPLICIT paths only. NEVER commit the queue-state files (tasks.md, verification.md, docs/escalations.md) to a feature branch unless the task itself is about them. Push the feature branch. Open the PR: gh pr create --base main --title "<T-ID>: <summary>" --body with: what/why, gate evidence (lint/unit/e2e results), the review trail (docs/reviews/<branch>.md), and screenshots for tasks marked _(visual sign-off)_ — state in the body that merge waits for Torben'\''s visual approval. Then edit tasks.md in the working tree: flip the task line to `- [~] T-NNN ... — PR #<n> open, awaiting human merge` (leave it uncommitted), print AWAITING-HUMAN-MERGE, and stop. Do NOT start another task. State lives in files; do not rely on memory from previous turns.'

# --- supervisor/arbiter prompt: resolve or defer; escalate only when stuck AND consequential ---
RESOLVER_PROMPT='You are the SUPERVISOR/ARBITER for an autonomous build of Bunny'\''s Math Quest. The worker recorded a blocker in docs/escalations.md (the newest open entry has a "## " heading). Read it, the cited docs/reviews/ file(s), CLAUDE.md, the git diff and any open PR (gh pr view / gh pr diff). Unblock the build with MINIMAL human involvement.

RESOLVE-YOURSELF whenever possible: tooling artifacts, review false positives, clear correctness fixes, and trivial/aesthetic/ambiguous-but-reversible choices the docs under-determine (pick the reasonable option; the adversarial review remains the gate). Apply the minimal change ON THE WORKER'\''S FEATURE BRANCH (never main), record the decision + rationale in docs/decisions.md, and DELETE the resolved entry from docs/escalations.md so the build continues.

DEFER when a finding is non-critical, does not break the playable game, is reversible later without large blast-radius, and does not block other tasks: move it to docs/backlog.md (with context + suggested fix), record the call in docs/decisions.md, DELETE the escalations entry, and let the loop continue.

ESCALATE-TO-HUMAN (rewrite that entry heading to start with "## NEEDS-HUMAN:" and stop) ONLY if it is genuinely blocking AND either deciding now is hard to reverse / high blast-radius, OR it blocks all other remaining tasks. When unsure, prefer DEFER.

CRITICAL correctness/determinism/security/engine-invariants/dict-sync/migration-chain findings and invalid-a11y-markup are NEVER deferred. Never weaken tests, hooks, .claude/settings, CI, or the review gate. GOVERNANCE: never push main, never --force, never merge or close a PR — feature branches only; the human squash-merge is the final gate. Make no changes beyond resolving the escalation.'

open_escalation() { [ -f docs/escalations.md ] && grep -qE '^## ' docs/escalations.md; }
needs_human()     { [ -f docs/escalations.md ] && grep -qE '^## NEEDS-HUMAN' docs/escalations.md; }
is_done()         { [ "$(awk 'NF{l=$0} END{print l}' verification.md 2>/dev/null)" = "DONE" ]; }
awaiting_merge()  { grep -qE '^- \[~\]' tasks.md 2>/dev/null; }

ts="$(date +%Y%m%d-%H%M%S)"; log="logs/supervised-$ts.log"; mkdir -p logs docs
echo "== Supervised autonomous build — Bunny's Math Quest (PR governance, low-interruption policy) =="
echo "Log: $log   (follow: tail -f $log  |  dashboard: bash scripts/watch-progress.sh)"

# Everything below is tee'd to the log — including the preflight, so an aborted run leaves a
# record of WHY. `set -o pipefail` (above) propagates the brace group's exit code through tee.
{
bash scripts/smoke-perms.sh || { echo "Preflight failed — aborting."; exit 1; }

for round in $(seq 1 "$MAX_SUPERVISOR_ROUNDS"); do
  echo ""; echo "############ supervised round $round / $MAX_SUPERVISOR_ROUNDS ############"
  bash scripts/ralph.sh
  rc=$?
  if is_done; then echo ">> BUILD COMPLETE — verification.md ends with DONE."; exit 0; fi
  if [ "$rc" = "5" ] || awaiting_merge; then
    echo ">> PR OPEN — awaiting your squash-merge on GitHub:"
    grep -E '^- \[~\]' tasks.md | sed 's/^/   /'
    echo ">> After merging, re-run: bash scripts/run-supervised.sh  (it reconciles and continues)."
    printf '\a'; exit 0
  fi
  if open_escalation; then
    if needs_human; then
      echo ">> NEEDS-HUMAN escalation — stopping for your decision. See docs/escalations.md."; printf '\a'; exit 3
    fi
    echo ">> Escalation detected — invoking supervisor to triage..."
    claude --dangerously-skip-permissions -p "$RESOLVER_PROMPT" || echo "WARN: supervisor invocation exited non-zero."
    if needs_human; then
      echo ">> Supervisor escalated to you (NEEDS-HUMAN). Stopping. See docs/escalations.md."; printf '\a'; exit 3
    elif open_escalation; then
      echo ">> Supervisor left an unresolved entry — stopping for safety. See docs/escalations.md."; printf '\a'; exit 3
    else
      echo ">> Supervisor resolved/deferred it (see docs/decisions.md + docs/backlog.md). Resuming worker..."; continue
    fi
  fi
  echo ">> Worker stopped (rc=$rc) without DONE, PR-wait or escalation — see the log above."; exit "$rc"
done
echo ">> Hit MAX_SUPERVISOR_ROUNDS ($MAX_SUPERVISOR_ROUNDS) — stopping so this can't ping-pong forever."; exit 4
} 2>&1 | tee "$log"
