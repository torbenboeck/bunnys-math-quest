#!/usr/bin/env bash
# watch-progress.sh — read-only live view of what Ralph is doing. Ctrl-C to quit.
# Ported from bunnys-word-quest (series §7 harness parity). Degrades gracefully:
# Tails the newest ralph-*/supervised-*.log (run-supervised.sh tees to logs/supervised-*.log).
#
# Usage: bash scripts/watch-progress.sh [interval-seconds]   (default 5)
#        bash scripts/watch-progress.sh --once               (render one frame and exit)
cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ONCE=0
if [ "${1:-}" = "--once" ]; then ONCE=1; shift; fi
INTERVAL="${1:-5}"
while true; do
  [ "$ONCE" = "1" ] || clear
  echo "================ Bunny's Math Quest — autonomous progress ================"
  date '+%Y-%m-%d %H:%M:%S'
  echo ""
  # NB: `grep -c` prints "0" AND exits 1 when nothing matches, so `|| echo 0` would emit a
  # SECOND "0" and make the count the two-line string "0\n0" — which is != "0" and lit the
  # awaiting-merge banner permanently. `|| true` keeps grep's own "0"; :-0 covers a missing file.
  done=$(grep -cE '^\- \[x\]' tasks.md 2>/dev/null || true); done="${done:-0}"
  todo=$(grep -cE '^\- \[ \]' tasks.md 2>/dev/null || true); todo="${todo:-0}"
  wait=$(grep -cE '^\- \[~\]' tasks.md 2>/dev/null || true); wait="${wait:-0}"
  echo "Tasks:  done=$done   remaining=$todo   awaiting-merge=$wait"
  echo "Next:   $(grep -m1 -E '^\- \[ \]' tasks.md 2>/dev/null | sed 's/^- \[ \] //' | cut -c1-120 || echo '(none)')"
  last=$(awk 'NF{l=$0} END{print l}' verification.md 2>/dev/null)
  echo "Verify: last line = '${last:-?}'  $( [ "$last" = "DONE" ] && echo '  <-- COMPLETE' )"
  echo ""
  # PR governance (math-quest only): a `- [~]` task means its PR is open and the loop has
  # stopped — nothing moves until Torben squash-merges it on GitHub.
  if [ "$wait" != "0" ]; then
    echo ">>> AWAITING HUMAN MERGE — squash-merge the PR, then re-run the loop:"
    grep -E '^\- \[~\]' tasks.md | cut -c1-160 | sed 's/^/    /'
    echo ""
  fi
  # Only a real `## NEEDS-HUMAN:` entry is an escalation. The file always carries an
  # explanatory header (which mentions the marker in prose), so test for the heading at
  # line-start — not merely a non-empty file — to avoid a permanent false alarm.
  if grep -qE '^## NEEDS-HUMAN' docs/escalations.md 2>/dev/null; then
    echo ">>> ESCALATION raised — needs your attention (docs/escalations.md):"
    awk '/^## NEEDS-HUMAN/{f=1} f' docs/escalations.md | head -n 20 | sed 's/^/    /'
    echo ""
  fi
  echo "---- recent commits -------------------------------------------"
  git log --oneline -8 2>/dev/null || echo "(no commits yet)"
  echo ""
  echo "---- latest log tail ------------------------------------------"
  newest=$(ls -t logs/ralph-*.log logs/supervised-*.log 2>/dev/null | head -1)
  if [ -n "$newest" ]; then echo "($newest)"; tail -n 12 "$newest"; else echo "(no log yet)"; fi
  echo ""
  [ "$ONCE" = "1" ] && exit 0
  echo "[refresh ${INTERVAL}s — Ctrl-C to exit]"
  sleep "$INTERVAL"
done
