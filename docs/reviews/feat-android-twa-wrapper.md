# Review trail — `feat/android-twa-wrapper`

Codex review cycles for this branch (`bash scripts/codex-review.sh --base main`,
`REVIEW_CMD='codex exec --sandbox read-only -'`), per the 5-cycle cap in `CLAUDE.md`.

## Round 1 — 2026-11-18 (`20261118-172230.md`, FAIL)

- **Blocking:** the docs claimed the assetlinks fingerprint was fixed while the branch still
  carried `2A:D4`. **Fix:** rebased onto `main` after the assetlinks fix (`9753084`) landed.
- **Blocking:** `codex-review.sh` called the missing `scripts/personal-paths.mjs` and
  `docs/codex-review-setup.md`. **Fix:** both added.
- **Non-blocking, all fixed:** `gradlew` exec bit; `patch-sdk36` unit test; CLAUDE.md files
  table; upload-key date wording; Phase 5 version-bump note.

## Round 2 — 2026-11-18 (log discarded: full Codex transcript, private, FAIL)

- **P1:** the gate accepted failed or ambiguous reviews (ignored reviewer exit code; took the
  last `VERDICT:` anywhere; accepted any `VERDICT: PASS…` prefix).
- **P2:** an invalid `--base` silently reviewed an empty diff.
- **Fix:** the script fails closed (exit code, exactly one exact verdict, PASS last; `--base`
  validated, git errors abort) and saves only the reviewer's final message; covered by
  `tests/codex-review.test.mjs`.

## Round 3 — 2026-11-18 (log discarded: empty, reviewer exited 1)

- Codex exited 1 with no final message; the gate correctly failed closed, but the script had
  deleted Codex's stderr, so the cause is unknown (a direct re-probe of `codex exec -o` succeeded).
- **Fix:** on a non-zero reviewer exit the script prints the redacted stderr tail on the terminal
  (never in the log); tested.

## Round 4 — 2026-11-23 (`20261123-101547.md`, FAIL)

- **Blocking:** untracked files with non-ASCII names were C-quoted by `git ls-files` and silently
  dropped from the review (reported as binary).
- **Fix:** NUL-delimited enumeration, unreadable file = FAIL, empty files labelled `(empty)`;
  regression test asserts a real `ændring-øvelse-*.md` reaches the reviewer.

## Round 5 — 2026-11-23 (`20261123-102812.md`, PASS)

- No blocking or major issues. Codex could not run Node, e2e or the Android build in its sandbox;
  those were verified locally (lint, `npm test` 104/104, signed AAB checks) and CI stays the gate.
