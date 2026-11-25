# Backlog — deferred findings (Bunny's Math Quest, autonomous loop)

Non-critical, reversible findings the loop deferred instead of blocking a task: task id,
finding, why deferred, suggested fix. Promote to `tasks.md` when picked up.
(Product-level ideas live in `docs/future-features.md` — this file is for review findings
parked by the 5-cycle policy in scripts/run-supervised.sh.)

- **T-310 · stray untracked artifacts trip the preflight.** `scripts/smoke-perms.sh` reports
  `assets/_src/store/` and `deploy/3.8.8/bunny-math.zip` as non-queue dirt, so unattended runs
  need `SMOKE_ALLOW_DIRTY=1` until they are resolved. They predate T-310 and are unrelated to it.
  _Why deferred:_ whether each is authoring source to commit, a build artifact to `.gitignore`, or
  scratch to delete is Torben's call, not a code detail. _Suggested fix:_ commit `assets/_src/store/`
  if it is store-listing authoring source (series convention: `assets/_src/` is authoring-only and
  is excluded from deploys), and either delete `deploy/<version>/*.zip` or add `deploy/**/*.zip` to
  `.gitignore`.

- **chore/release-hygiene · Bash hook — unmodelled shell spellings (residual class, open).**
  _Finding:_ word-quest Codex reviews `20261125-114130` to `20261125-181657` each found a new
  spelling that the Bash hook's normaliser (`.codex/hooks/payload.mjs`, copied from word-quest
  `a50928c`) did not model, and so did not block. The hook is a tripwire, not a sandbox
  (`docs/decisions.md`, Torben's decision of 2026-11-25); deliberate bypasses are contained by the
  pre-push guard, the `protect-main` ruleset and running the loop in a container/VM.
  _Stop rule:_ a new bypass is a BLOCKER only if (a) it regresses a case in
  `scripts/smoke-codex-hooks.sh`, or (b) it is a spelling an agent would plausibly type by
  accident. Otherwise log it here (the command, the review that found it, the date) and move on.
  _Logged bypasses:_ none open; the findings of `20261125-181657` (`time -p`, a download piped
  into a group) were fixed in `a50928c`.
  _Suggested fix, if one becomes a blocker:_ fix it in word-quest first (block the construct rather
  than model it), add the smoke case to both repos, then copy the hooks here.

- **chore/release-hygiene · harness hook + review-tool gaps (review 20261123-131928, findings 2–3).**
  Accepted for this branch by Torben (2026-11-23); both were fixed upstream first, then copied here.
  1. _Bash hook matched fixed strings._ **Resolved** (word-quest `11b0696`, copied here):
     `.codex/hooks/pre_tool_bash.sh` compared the raw JSON text against fixed substrings, so
     split flags (`rm -r -f .git`, exit 0 while `rm -rf .git` → 2) and JSON escapes inside the
     command (`"git\tpush origin main"`, `"git\u0020push origin main"`, `"rm\t-rf /"`, from
     word-quest review `20261125-114130`) got through. The hook now parses the payload with
     node (`payload.mjs`, shared with the write hooks) and normalises the decoded command
     before matching: whitespace split, quotes and escapes removed, combined short flags
     expanded, env prefixes and wrappers stripped, `git -C`/`-c` skipped, `+refspec` counted as
     force, `$HOME` resolved, `bash -c` and `eval` bodies recursed into; the fixed-string rules
     stay as a second layer. Word-quest review `20261125-115908` then found three gaps in the
     normaliser (quoted `$(…)`/backticks, a wrapper hiding pipe-to-shell, `if`/`while` keywords
     hiding a command); all fixed in the same commit. Smoke cases for every form in
     `scripts/smoke-codex-hooks.sh`.
  2. _Review summaries were deletion-based._ **Resolved** (word-quest `9700e0d`, copied here):
     `scripts/codex-review.sh` used to send every deletion-only file as a one-line summary, so
     the reviewer couldn't see a small removed check. Summaries are now size-only: only a file
     whose diff exceeds `REVIEW_MAX_FILE_DIFF` is summarised, and small deletions are sent in full.
