# Escalations — Bunny's Math Quest (autonomous loop)

The worker/supervisor appends entries here when a task is blocked. Contract:

- An entry whose heading (at line start) reads `NEEDS-HUMAN: ...` prefixed by two hashes
  halts the loop and waits for Torben's decision.
- Any other two-hash entry is picked up by the supervisor for triage (resolve / defer /
  escalate) — see scripts/run-supervised.sh.
- Resolve an entry by acting on it and DELETING it from this file; the loop resumes on
  the next round. `watch-progress.sh` surfaces open NEEDS-HUMAN entries live.

_(No open entries.)_
