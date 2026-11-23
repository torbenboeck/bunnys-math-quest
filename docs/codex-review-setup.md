# Adversarial review on the local change set

`scripts/codex-review.sh` runs **an independent adversarial reviewer directly against the
codebase**: the diff against a base ref plus the full content of untracked new files. It is the
pre-PR gate in this repo's `/ship` flow. Fix until `VERDICT: PASS`, then open the PR on `main`
(see `CLAUDE.md` → *PR workflow* and the 5-cycle Codex cap). It complements CI and the human
squash-merge; it does not replace them.

Adapted from bunnys-word-quest's `docs/codex-review-setup.md`. The script and
`scripts/personal-paths.mjs` are shared between the two repos.

## Running it

```bash
REVIEW_CMD='codex exec --sandbox read-only -' bash scripts/codex-review.sh --base main
```

- `--base <ref>` reviews `git diff <ref>` (use `main` for a feature branch). Without it, the
  uncommitted changes against `HEAD` are reviewed. The ref must resolve to a commit; anything
  else, or any other argument, aborts with FAIL **before** the reviewer runs.
- Untracked files are included as `=== NEW FILE: <path> ===`, except `docs/reviews/`, `logs/`,
  lockfiles and `*.log`. Files over 200 kB are skipped, binaries are named but omitted, and
  empty files are listed as `(empty)`. Names come NUL-delimited (`git ls-files -z`), so
  non-ASCII names such as `ændring.md` are read, not C-quoted into a path that doesn't exist.
  An untracked file that can't be read is a FAIL, never silently "omitted".
- Output: `docs/reviews/<timestamp>.md` (override the directory with `REVIEW_LOG_DIR`, which
  the tests use), and the verdict on stdout. Exit 0 = PASS, 1 = FAIL or any error.

## The log: header + final message only

The saved log is a short header (timestamp, base, reviewer command and its exit code) plus the
reviewer's **final message**, never its transcript. Codex prints every loaded skill, instruction
file and command it ran; that is private and the repo is public. The script exports
`REVIEW_LAST_MESSAGE_FILE`. For a `REVIEW_CMD` starting with `codex exec` it inserts
`--output-last-message "$REVIEW_LAST_MESSAGE_FILE"` itself. Any other reviewer may write its
final message there; if the file stays empty, stdout is taken as the final message
(`claude -p` prints only that). Transcript and stderr go to a temp dir that is deleted on exit.

## The contract (fail closed)

The verdict is **PASS only if all of these hold**, and FAIL otherwise:

1. the reviewer exited 0;
2. exactly one line of its final message starts with `VERDICT:`;
3. that line is exactly `VERDICT: PASS` or `VERDICT: FAIL` (no suffix such as "PASS with …");
4. a PASS is the last non-empty line; a FAIL may be followed by its numbered blocking items.

A git capture that fails, a missing reviewer CLI, or a log that cannot be redacted also ends
in FAIL. `tests/codex-review.test.mjs` drives the real script with a fake reviewer
(`tests/fixtures/fake-reviewer.mjs`) through each of these cases. The reviewer runs
**read-only**: it reviews and never edits.

## Reviewer command

- **Default (unset `REVIEW_CMD`):** Claude Code headless,
  `claude -p --disallowedTools "Write,Edit,NotebookEdit,Bash,Task"` (Read/Grep stay available).
- **Codex (this repo's usual reviewer):** `REVIEW_CMD='codex exec --sandbox read-only -'`; the
  trailing `-` reads the prompt from stdin. Needs `codex` on PATH, authenticated (`codex login`
  or `OPENAI_API_KEY`), with credits.
- The legacy `CODEX_REVIEW_CMD` is deliberately **ignored**: it lingers in shell profiles from an
  older setup and would silently re-route the gate.

## Review logs are public: redaction

`docs/reviews/` is tracked and the repo is public. Reviewer output carries the real user-profile
path (Codex `workdir:` banners, tool/permission warnings, quoted paths), so after saving, the
script runs `node scripts/personal-paths.mjs <log>`, which replaces the username segment of every
user-profile path with `<profile-dir>`. It **fails closed**: if redaction cannot run, the verdict
is FAIL and the log must not be committed.

`tests/no-personal-paths.test.mjs` is the backstop. It scans every tracked file under `android/`
and `docs/` with the same `findPersonalPath()` definition plus the literal path markers it lists,
with no exemption for `docs/reviews/` (an exemption is how leaks hid in word-quest). Before
committing a log, also check it for anything the helper cannot know about: a bare username in
prose, or the literal markers quoted by the reviewer. Reword those by hand and say so in the log.

## Escalation (per `CLAUDE.md`)

- Up to **5** review+fix cycles per PR, each summarised in `docs/reviews/<branch>.md`; then stop
  and ask the human.
- A **spec/design** question (not a code bug) means pause and ask, whatever the cycle count.
- Don't expand scope mid-loop.
