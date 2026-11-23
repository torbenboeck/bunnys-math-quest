#!/usr/bin/env bash
# codex-review.sh — adversarial review DIRECTLY ON THE CODEBASE (no PR).
# Captures the change set (tracked diff + UNTRACKED new files, since git diff omits
# those) and pipes it to a reviewer CLI, enforcing a deterministic VERDICT.
#
# Default reviewer: Claude Code headless (`claude -p`), read-only via --disallowedTools.
# Override with REVIEW_CMD, e.g. to use OpenAI Codex:
#   export REVIEW_CMD='codex exec --sandbox read-only -'
# The legacy CODEX_REVIEW_CMD is deliberately IGNORED: it lingers in shell profiles
# from the Codex era and would silently re-route the gate to a dead reviewer.
#
# Usage:   bash scripts/codex-review.sh [--base <git-ref>]
# Output:  docs/reviews/<timestamp>.md (header + the reviewer's FINAL message only);
#          prints the final VERDICT line. Exit 0 = PASS, 1 = FAIL (or any error).
# FAIL-CLOSED: a bad --base, a failed git capture, a reviewer that exits non-zero, a
# missing/duplicate/non-exact verdict, or a failed log redaction all end in FAIL.
# Test hook: REVIEW_LOG_DIR overrides docs/reviews (tests/codex-review.test.mjs).
# See docs/codex-review-setup.md.

set -uo pipefail
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)" || exit 1

fail() { # fail <reason>: one place that prints the FAIL verdict and exits 1.
  echo "ERROR: $1" 1>&2
  echo "VERDICT: FAIL  ($1)"
  exit 1
}

# 0) Arguments: only `--base <ref>`. Anything else is an error, not silently ignored.
BASE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --base)
      [ $# -ge 2 ] && [ -n "$2" ] || fail "--base needs a git ref"
      BASE="$2"; shift 2 ;;
    *) fail "unknown argument: $1 (usage: codex-review.sh [--base <git-ref>])" ;;
  esac
done
if [ -n "$BASE" ] && ! git rev-parse --verify --quiet "${BASE}^{commit}" >/dev/null; then
  fail "--base '$BASE' is not a valid commit"
fi

LOG_DIR="${REVIEW_LOG_DIR:-docs/reviews}"
mkdir -p "$LOG_DIR" || fail "cannot create $LOG_DIR"
ts="$(date +%Y%m%d-%H%M%S)"
out="${LOG_DIR}/${ts}.md"

# 1) Tracked changes vs base (or vs HEAD, or everything if there is no commit yet).
#    A failed capture aborts: reviewing an empty diff would approve nothing at all.
if [ -n "$BASE" ]; then
  base_diff="$(git diff "$BASE")" || fail "git diff $BASE failed"
elif git rev-parse --verify --quiet HEAD >/dev/null; then
  base_diff="$(git diff HEAD)" || fail "git diff HEAD failed"
else
  base_diff="$(git diff && git diff --cached)" || fail "git diff failed"
fi

# 2) Include UNTRACKED files — git diff omits them, but scaffolding creates new files,
#    and reviewing without them produces false "missing/incomplete" findings.
#    Skip review logs, run logs, lockfiles, and anything large/binary.
#    NUL-delimited (-z): without it git C-quotes non-ASCII names ("\303\246ndring.md"), the
#    quoted string isn't a real path, and the file would silently drop out of the review.
#    Any file that can't be read is a FAIL, never "omitted".
tmpdir="$(mktemp -d)" || fail "mktemp failed"
trap 'rm -rf "$tmpdir"' EXIT
git ls-files -z --others --exclude-standard > "$tmpdir/untracked" || fail "git ls-files failed"
untracked=""
while IFS= read -r -d '' f; do
  case "$f" in
    docs/reviews/*|logs/*|*.lock|*.log) continue ;;
  esac
  [ -r "$f" ] || fail "cannot read untracked file: $f"
  sz=$(wc -c < "$f") || fail "cannot size untracked file: $f"
  sz="${sz//[[:space:]]/}"
  if [ "$sz" -eq 0 ]; then
    untracked+=$'\n'"=== NEW FILE (empty): $f ==="
  elif [ "$sz" -gt 200000 ]; then
    untracked+=$'\n'"=== NEW FILE (skipped, ${sz} bytes): $f ==="
  elif LC_ALL=C grep -qI . "$f"; then
    body="$(sed 's/^/+/' "$f")" || fail "cannot read untracked file: $f"
    untracked+=$'\n'"=== NEW FILE: $f ==="$'\n'"$body"
  else
    untracked+=$'\n'"=== NEW BINARY FILE (omitted): $f ==="
  fi
done < "$tmpdir/untracked"

DIFF="${base_diff}${untracked}"
[ -z "$DIFF" ] && DIFF="$(git status --porcelain; echo '(no diff captured; review the working tree files directly)')"

# 3) Adversarial review prompt (deterministic verdict required).
read -r -d '' PROMPT <<'PROMPT_EOF'
You are a strict, adversarial code reviewer. Review the change below against the
project's CLAUDE.md and any spec/ for MERGE-READINESS on the local main line.
Verify: correctness, that tests actually cover the change, no regressions, no
security or edge-case holes, and that project invariants (see CLAUDE.md) hold.
Prefer the strictest reasonable reading of any ambiguous invariant.
NOTE: the change set below includes both tracked diffs AND the full content of new
(untracked) files, shown under "=== NEW FILE: <path> ===". Treat those new files as
part of the change — do NOT flag them as missing.
Your reply must contain EXACTLY ONE verdict line, and nothing may follow it except
the numbered list of a FAIL:
  "VERDICT: PASS"  as the very last line, if there are no blocking or major issues;
  "VERDICT: FAIL"  followed by a numbered list of the blocking items, otherwise.
--- CHANGE UNDER REVIEW ---
PROMPT_EOF

# Reviewer command: REVIEW_CMD if set, else Claude Code headless. The reviewer must
# stay read-only — for claude -p that is enforced by denying all mutating tools
# (Read/Grep stay available for context). Legacy CODEX_REVIEW_CMD is ignored (see header).
DEFAULT_REVIEW_CMD='claude -p --disallowedTools "Write,Edit,NotebookEdit,Bash,Task"'
REVIEW_CMD="${REVIEW_CMD:-$DEFAULT_REVIEW_CMD}"

if ! command -v "${REVIEW_CMD%% *}" >/dev/null 2>&1; then
  fail "reviewer CLI '${REVIEW_CMD%% *}' not found (see docs/codex-review-setup.md)"
fi

# The reviewer's FINAL message is what gets judged and saved — never its transcript
# (Codex prints loaded skills, instruction files and every command it ran: private, and
# the repo is public). Reviewers that can write it to a file get REVIEW_LAST_MESSAGE_FILE;
# `codex exec` is wired to it via -o/--output-last-message. If the file stays empty,
# stdout is the final message (claude -p prints only that).
export REVIEW_LAST_MESSAGE_FILE="$tmpdir/last-message.md"
: > "$REVIEW_LAST_MESSAGE_FILE"
cmd="$REVIEW_CMD"
case "$cmd" in
  "codex exec"|"codex exec "*) cmd="codex exec --output-last-message \"\$REVIEW_LAST_MESSAGE_FILE\"${cmd#codex exec}" ;;
esac

printf '%s\n%s\n' "$PROMPT" "$DIFF" | eval "$cmd" > "$tmpdir/stdout" 2> "$tmpdir/stderr"
rc=$?
if [ -s "$REVIEW_LAST_MESSAGE_FILE" ]; then
  REVIEW="$(cat "$REVIEW_LAST_MESSAGE_FILE")"
else
  REVIEW="$(cat "$tmpdir/stdout")"
fi
REVIEW="${REVIEW//$'\r'/}"

# 4) Save header + final message, then redact user-profile paths before anything can commit
#    it (docs/reviews/ is tracked, the repo is public). Fail closed if redaction can't run.
{
  printf '# Adversarial review — %s\n\n' "$ts"
  printf -- '- base: `%s`\n' "${BASE:-HEAD (uncommitted changes)}"
  printf -- '- reviewer: `%s` (exit %s)\n' "$REVIEW_CMD" "$rc"
  printf -- '- saved: reviewer final message only\n\n'
  printf '%s\n' "$REVIEW"
} > "$out" || fail "cannot write $out"
if ! node scripts/personal-paths.mjs "$out" >/dev/null; then
  fail "personal-path redaction failed for $out — do not commit it"
fi
echo "Saved review to $out"

# 5) Verdict. PASS only if ALL hold: reviewer exited 0; exactly one line starts with
#    "VERDICT:"; it is exactly "VERDICT: PASS" or "VERDICT: FAIL"; and a PASS is the
#    last non-empty line. Everything else (no verdict, two verdicts, "PASS with …",
#    text after PASS, a crashed reviewer) is FAIL.
if [ "$rc" -ne 0 ]; then
  # Diagnosable failure: show the reviewer's stderr tail on the TERMINAL (redacted, never in the
  # log) before the temp dir is deleted, so a crashed reviewer isn't a silent empty FAIL.
  tail -n 20 "$tmpdir/stderr" > "$tmpdir/stderr-tail"
  node scripts/personal-paths.mjs "$tmpdir/stderr-tail" >/dev/null 2>&1
  { echo "--- reviewer stderr (last 20 lines, profile paths redacted) ---"
    cat "$tmpdir/stderr-tail"; echo "---"; } 1>&2
  fail "reviewer exited $rc"
fi
verdicts="$(printf '%s\n' "$REVIEW" | grep -E '^[[:space:]]*VERDICT:' || true)"
n=0; [ -n "$verdicts" ] && n="$(printf '%s\n' "$verdicts" | wc -l | tr -d ' ')"
[ "$n" -eq 1 ] || fail "expected exactly one VERDICT line, found $n"
verdict="$(printf '%s' "$verdicts" | sed -E 's/^[[:space:]]+//; s/[[:space:]]+$//')"
last="$(printf '%s\n' "$REVIEW" | sed -E 's/[[:space:]]+$//' | grep -v '^$' | tail -n1)"
case "$verdict" in
  "VERDICT: PASS")
    [ "$last" = "VERDICT: PASS" ] || fail "text after VERDICT: PASS"
    echo "VERDICT: PASS"; exit 0 ;;
  "VERDICT: FAIL")
    echo "VERDICT: FAIL"; exit 1 ;;
  *) fail "malformed verdict line: $verdict" ;;
esac
