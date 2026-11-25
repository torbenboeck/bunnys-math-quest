# Review trail — chore/release-hygiene

## Round 1 — `20261123-131928.md` (Codex, `--base main`): VERDICT: FAIL

| # | Finding | Probe | Action |
|---|---|---|---|
| 1 | `.codex/hooks/pre_tool_write.sh`: relative `.git/config` and a `\u002e`-escaped traversal pass | Reproduced: rc=0 for `.git/config`, `.git`, `C:/proj/\u002e\u002e/outside.txt`. Same holes in time-tiles' and word-quest's `.claude` hooks. | **Fixed, then superseded** by word-quest `9d451f5`, now `11b0696`, copied verbatim into `.codex/` and the new `.claude/hooks/`: one JSON-object payload with at most one `file_path`, no JSON escape except the `\\` separator, secrets and `.git` matched case-insensitively incl. relative `.git`. My first fix (block any `\u`) also wrongly blocked `C:\\proj\\users\\a.ts`; the reference does not. Smoke: 59 checks across both hook sets. |
| 2 | `.codex/hooks/pre_tool_bash.sh` is substring-based: `rm -r -f .git` and `printf x > ../outside.txt` pass | Reproduced: rc=0 for `rm -r -f .git`. | **Escalated (design)**: the hook is time-tiles' verbatim, and the same in every `.claude/hooks` copy. Moving from a substring denylist to real filesystem enforcement is a policy change across the repos, not a bug fix in this branch. |
| 3 | `codex-review.sh` summarises deletion-only files, so the reviewer cannot see removed code | By design in word-quest `7ce5195` (decision log 2026-11-23). | **Escalated (design)**: word-quest is the reference, so this needs a change there first, then a copy here. |

## Round 2 — `20261123-151724.md` (Codex, `--base main`): VERDICT: FAIL

| # | Finding | Probe | Action |
|---|---|---|---|
| 1 | Both write hooks: Windows path aliases bypass the `.git` protection (`.git./config` resolves to `.git/config`, since Win32 strips trailing dots and spaces from path segments) | Reproduced: both hooks return 0 for `.git./config`, `.git /config`, `.GIT./hooks/x` and `.env ` (trailing space); plain `.git/config` is blocked. The OS-level resolution was not re-probed here (Git Bash keeps the dot; the PowerShell probe was refused by the permission check), so that part rests on Codex's read-only probe and documented Win32 behaviour. | **Routed through word-quest** (the reference), per Torben: fixed there in `9d451f5`, both hooks copied verbatim and folded into the hooks commit. |

## Between rounds — word-quest reviews (not math-quest rounds)

Word-quest's own Codex reviews found more gaps in the shared tooling; each was fixed there and
copied here verbatim (no math-quest review ran in between):

- `20261123-155504`: **NTFS alternate data streams** (`.env::$DATA`, `private.key::$DATA`,
  `a.ts:x`) passed both write hooks: any colon except the drive letter is now refused.
  **Summarised hunks were unreadable** to a reviewer without Bash (`claude -p`): each
  summarised file's full diff is now written to `tmp/review/summarised/<path>.patch` and named
  in the summary line; the fixed directory doubles as a run lock (word-quest `9700e0d`).
- `20261123-160458`: **the write hooks pattern-matched raw JSON**, so an escaped key name
  (`"file\u005fpath":"C:/outside/…"` next to a decoy `"file_path":"src/a.ts"`) and
  invalid JSON (`{garbage "file_path":"src/a.ts" garbage}`) were allowed; reproduced in both
  copies here. Torben's call: "hooks parse, they do not grep". Word-quest `9d451f5` parses the
  payload with node (`JSON.parse`, only `tool_input.file_path`, decoded) and blocks every write
  if node is missing. Copied verbatim into both hook sets; smoke cases for both (89 checks).
- `20261125-114130` (on `9d451f5`/`9700e0d`): FAIL, one finding in **`pre_tool_bash.sh`**
  (escaped commands such as `"git\tpush origin main"` pass). Reproduced here; recorded in
  `docs/backlog.md` with the accepted bash-hook item. Fixed in word-quest `11b0696` (the bash
  hook parses with the shared `payload.mjs` and normalises the command), copied here; the backlog
  item is closed as resolved.

## Round 3 — `20261125-115349.md` (Codex, `--base main`): VERDICT: FAIL

Run in order after word-quest (`20261125-114130`, FAIL) and time-tiles (`20261125-115139`, FAIL).

| # | Finding | Probe | Action |
|---|---|---|---|
| 1 | Both write hooks check the path's spelling, not its destination: an in-repo symlink/junction pointing outside (or into `.git`) passes containment, and a relative path is resolved against nothing, so with a working directory outside the root it passes too | Reproduced in both hooks: a junction `tmp/outlink` → the user temp dir lets `<repo>/tmp/outlink/escape.txt` through (exit 0), and `escape.txt` with the working directory outside the repo passes (exit 0). Junction removed after the probe. | **Open — route through word-quest** (the reference for both hooks): resolve relative paths against the tool's working directory, resolve existing ancestors physically, then apply containment and the protected-path rules to the real destination; regression cases for links and a differing working directory. |

Codex also noted that the node tests could not run inside its sandbox (its node shim reports a
missing installation); the suite passes locally (129 unit tests, playthrough, lint).

Round 3's finding 1 is fixed in word-quest `2e1358c` (links and junctions resolved, relative paths
against the root) and `65e3e0f` (protected names on the resolved target, hard links), and copied
here from `a50928c` with the rest of word-quest's Bash-hook rounds. The Bash hook is a tripwire,
not a sandbox (`docs/decisions.md`, 2026-11-25); the stop rule is in `docs/backlog.md`.

## Round 4 — `20261125-201408.md` (`claude -p`, `--base main`): VERDICT: PASS

The reviewer was the default `claude -p`, because Codex was unavailable (usage limit until
22:18). It ran after word-quest (last verdict `20261125-181657`, FAIL, fixed in `a50928c`) and
time-tiles (PASS). The reviewer could not run commands, so it judged from the code; the suite
passes locally (smoke 206/206, 135 unit tests plus playthrough, lint).

Five non-blocking observations, recorded here and not acted on yet (waiting for Torben):
1. The 3.8.15 deploy came before a passing review.
2. `scripts/smoke-perms.sh` is out of date about repo-local hooks and doesn't run the hook smoke.
3. The headers in `scripts/codex-review.sh:23` and `tests/codex-review.test.mjs` name the wrong
   repo.
4. A test in `tests/codex-review.test.mjs` fails if `tmp/review/summarised` exists, so it collides
   with a review that is running.
5. `scripts/lint.mjs` doesn't lint the hooks' `payload.mjs`.
