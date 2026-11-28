# Adversarial review on the local change set

`scripts/codex-review.sh` runs **an independent adversarial reviewer directly against the
codebase**: the diff against a base ref plus the full content of untracked new files. It is the
pre-PR gate in this repo's `/ship` flow. Fix until `VERDICT: PASS`, then open the PR on `main`
(see `CLAUDE.md` → *PR workflow* and the 5-cycle Codex cap). It complements CI and the human
squash-merge; it does not replace them.

**bunnys-word-quest is the reference** for the shared review tooling: `scripts/codex-review.sh`,
`scripts/personal-paths.mjs`, `tests/codex-review.test.mjs` and `tests/fixtures/fake-reviewer.mjs`.
Change them there first, then copy them here. The script comes from word-quest `a50928c`
(containment of `REVIEW_LOG_DIR` and `tmp/review` is checked through links and junctions). The
test comes from time-tiles `c91dc7b`, which is the `a50928c` test with the "summarised: none"
check moved into a small fixture repo (so a large pending diff in the real tree cannot fail it).
Local deviations: the script's header says this repo is a copy (word-quest's header says it
is the reference), and the `run-supervised.sh` test does not assert a `codex-review.sh` call,
because this repo's loop reviews through the PR flow.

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

## Scratch files stay in the repo

Everything the script writes while it runs (captured file lists, reviewer stdout/stderr, the
final-message file, the draft log) goes to a per-run directory under the gitignored
**`tmp/review/`**, never the OS temp directory. On exit, including every failure, the run
directory is removed, then `tmp/review/` once it is empty. The tests use the same place.
`REVIEW_LOG_DIR` (a test hook) must resolve inside the repo: an absolute path elsewhere or a
`../` escape is refused before anything is created.

**Redact, then publish.** The log is drafted in the run directory and redacted there. Only
then is it moved to `docs/reviews/`. The reviewer's stderr tail is redacted the same way before
it is printed. If redaction fails, nothing is published or printed, and the run directory
holding the unredacted copy is deleted on exit.

**Diagnosable failures.** When the reviewer exits non-zero, or a file-mode reviewer ends
without a final message, the last 20 lines of its stderr are printed to the terminal, redacted
and never in the log, so a usage-limit or authentication error is visible, not just a bare FAIL.

## Large changes: per-file summaries

Codex rejects input over 1,048,576 characters. So the diff is built per file, and a file whose
own diff exceeds `REVIEW_MAX_FILE_DIFF` characters (default 100000) is sent as one line instead
of its hunks. **Size is the only criterion:** a small deletion, such as one removed validation
check or a small deleted file, is a reviewable change and is sent in full:

```
=== SUMMARISED: docs/reviews/20261118-171641.md (+12/-2750, diff 151234 chars > 100000); full patch: tmp/review/summarised/docs/reviews/20261118-171641.md.patch ===
```

The file's full patch is written to `tmp/review/summarised/<path>.patch` and the summary line
names it, so any reviewer with read access can open it, including a deleted file, which is gone
from the working tree (`claude -p` has no Bash for `git show`). The directory is removed on exit,
after publishing. Its path is fixed, so it doubles as a lock: if it already exists, another run
is using it (or a killed run left it), and the run fails before the reviewer starts, leaving it
alone. The prompt tells the reviewer what these lines mean. The
log header lists every summarised file (`- summarised (diff not sent): …`, or `none`).

## The log: header + final message only

The saved log is a short header (timestamp, base, reviewer command and its exit code,
summarised files) plus the reviewer's **final message**, never its transcript. Codex prints
every loaded skill, instruction file and command it ran; that is private and the repo is
public. The script exports `REVIEW_LAST_MESSAGE_FILE`.

- **File mode:** `codex exec` (the script inserts `--output-last-message
  "$REVIEW_LAST_MESSAGE_FILE"` itself), or any reviewer run with `REVIEW_OUTPUT=file`. Its
  stdout is a transcript and is **never read**. If the final-message file is empty or missing,
  the verdict is FAIL whatever the exit code, and the log gets the header plus a one-line note.
- **Stdout mode:** every other reviewer (`claude -p` prints only its final message). Stdout is
  the final message, unless the reviewer wrote the file.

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
