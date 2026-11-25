#!/usr/bin/env bash
# smoke-perms.sh — preflight for unattended runs of Bunny's Math Quest (T-310 item 4).
#
# The repo-local safety hooks (.claude/hooks write hook, .codex/hooks bash + write hooks, copied
# from bunnys-word-quest) are exercised by scripts/smoke-codex-hooks.sh, which this preflight runs
# (check 6). The other guardrails are the PR governance: branch protection on main, human
# squash-merge, the pre-push guard, and the worker never pushing. This preflight checks:
#   1. claude CLI on PATH
#   2. gh CLI on PATH and authenticated (the worker opens PRs with it)
#   3. Node major version matches .nvmrc        (override: SMOKE_SKIP_NODE=1)
#   4. the series §7 lint gate runs green — `npm run lint` is the first CI step and the
#      first thing the worker must self-verify, so a red gate before the run means every
#      PR it opens is red                          (override: SMOKE_SKIP_LINT=1)
#   5. near-clean working tree — queue-state files (tasks.md, verification.md, docs/,
#      logs/) may be dirty between merges; anything else fails
#                                                  (override: SMOKE_ALLOW_DIRTY=1)
#   6. the hook smoke passes: every .claude/ and .codex/ hook is wired and fail-closed
#      (scripts/smoke-codex-hooks.sh; no override: an unattended run never starts with a
#      broken safety net)
set -uo pipefail
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
fail=0

# 1. claude
if command -v claude >/dev/null 2>&1; then echo "PASS  claude CLI on PATH"; else echo "FAIL  'claude' CLI not on PATH"; fail=1; fi

# 2. gh + auth WITH ACCESS TO THIS REPO (lesson 2026-08-07: gh was authed as the
# a second GitHub account that cannot see torbenboeck/* — "authenticated" alone
# let the run proceed and T-311 stranded at `gh pr create`).
if command -v gh >/dev/null 2>&1; then
  if gh repo view >/dev/null 2>&1; then
    echo "PASS  gh CLI authenticated with access to this repo ($(gh api user -q .login 2>/dev/null || echo '?'))"
  else
    echo "FAIL  gh cannot access this repo — wrong/no account? (gh auth status; gh auth switch --user torbenboeck; or gh auth login)"; fail=1
  fi
else
  echo "FAIL  'gh' CLI not on PATH (the PR flow needs it)"; fail=1
fi

# 3. Node major vs .nvmrc
if [ "${SMOKE_SKIP_NODE:-0}" = "1" ]; then
  echo "SKIP  Node version check (SMOKE_SKIP_NODE=1)"
elif command -v node >/dev/null 2>&1; then
  # First integer in .nvmrc, with or without a leading "v" (`tr -d 'v[:space:]'` looked like a
  # character class but is a literal char set — it would mangle any non-numeric .nvmrc).
  want="$(sed -n 's/^[[:space:]]*v\{0,1\}\([0-9][0-9]*\).*/\1/p' .nvmrc 2>/dev/null | head -1)"
  have="$(node -v | sed -n 's/^v\{0,1\}\([0-9][0-9]*\).*/\1/p')"
  if [ -n "$want" ] && [ "$have" = "$want" ]; then
    echo "PASS  Node major $have matches .nvmrc"
  else
    echo "FAIL  Node major is '$have', .nvmrc wants '$want' (nvm use; or SMOKE_SKIP_NODE=1 to override)"; fail=1
  fi
else
  echo "FAIL  'node' not on PATH"; fail=1
fi

# 4. lint gate (T-309 landed `npm run lint`; CI runs it before the build, so the worker
# must too — catching a red gate here beats discovering it in the first PR of the run).
if [ "${SMOKE_SKIP_LINT:-0}" = "1" ]; then
  echo "SKIP  lint gate (SMOKE_SKIP_LINT=1)"
elif ! node -e 'process.exit(require("./package.json").scripts?.lint ? 0 : 1)' 2>/dev/null; then
  echo "FAIL  no \"lint\" script in package.json — the series §7 lint gate is missing"; fail=1
elif lint_out="$(npm run --silent lint 2>&1)"; then
  echo "PASS  npm run lint green"
else
  echo "FAIL  npm run lint is red — fix it before an unattended run:"
  printf '%s\n' "$lint_out" | tail -n 20 | sed 's/^/      /'
  fail=1
fi

# 5. near-clean tree (queue-state files are expected to be dirty between merges)
dirty="$(git status --porcelain 2>/dev/null | grep -vE '^.. (tasks\.md$|verification\.md$|docs/|logs/)' || true)"
if [ -z "$dirty" ]; then
  echo "PASS  working tree clean (ignoring queue-state: tasks.md, verification.md, docs/, logs/)"
elif [ "${SMOKE_ALLOW_DIRTY:-0}" = "1" ]; then
  echo "WARN  dirty tree allowed by SMOKE_ALLOW_DIRTY=1:"; printf '%s\n' "$dirty" | sed 's/^/      /'
else
  echo "FAIL  working tree has non-queue changes (commit/stash them, or SMOKE_ALLOW_DIRTY=1):"
  printf '%s\n' "$dirty" | sed 's/^/      /'
  fail=1
fi

# 6. hook smoke (the safety net the unattended run relies on)
if hook_out="$(bash scripts/smoke-codex-hooks.sh 2>&1)"; then
  echo "PASS  hook smoke: $(printf '%s
' "$hook_out" | grep -c '^PASS') checks, hooks wired and fail-closed"
else
  echo "FAIL  hook smoke (scripts/smoke-codex-hooks.sh) failed:"
  printf '%s
' "$hook_out" | grep -E '^FAIL' | head -n 20 | sed 's/^/      /'
  fail=1
fi

echo ""
if [ "$fail" = "0" ]; then
  echo "ALL PREFLIGHT CHECKS PASSED — PR-flow tooling is ready."
else
  echo "PREFLIGHT FAILED — fix the items above before an unattended run."
  exit 1
fi
