# Review trail — T-310 Ralph harness modernization

Branch: `claude/t-310-ralph-harness` · base `main` @ `f4cea7c` · date 2026-08-07

**Scope.** Harness + docs only. No runtime code, no assets, no dictionaries, no engine, no
version bump, no deploy. Files touched: `scripts/ralph.sh`, `scripts/ralph.ps1`,
`scripts/run-supervised.sh`, `scripts/smoke-perms.sh`, `scripts/watch-progress.sh`,
`docs/ralph-loop.md`, `docs/decisions.md`, `CLAUDE.md`, plus the scaffolded
`docs/escalations.md` / `docs/backlog.md`.

**Starting point.** Items (2)(3)(4) of the task existed on disk as *unreviewed* hand-added work
from the 2026-08-06 Cowork thread. Per the task note they were verified/adapted, not redone.

---

## Round 1 — verify the hand-added harness against the task spec

| # | Finding | Class | Disposition |
|---|---|---|---|
| 1.1 | `npm run lint` not consumed — the worker prompt said "npm run lint (if the script exists)" and the preflight ignored the gate entirely. This was the task's explicit remaining item; T-309 landed the gate. | CRITICAL (the loop's self-verify must match CI's gate order, or every PR it opens is red) | **Fixed** — worker prompt in `run-supervised.sh` makes lint unconditional and names it as CI's first step; `ralph.sh`'s default prompt now spells out the lint/build/e2e self-verify; `smoke-perms.sh` gained check #4 which *runs* `npm run lint` (`SMOKE_SKIP_LINT=1` to skip). |
| 1.2 | `scripts/ralph.ps1` still shipped the pre-PR prompt ("complete the task, move the `- [x]` line to ## Done") and had neither the escalation halt nor the `- [~]` wait-state. Running the PowerShell driver would have driven Claude straight through the PR governance. | CRITICAL (governance breakage) | **Fixed** — PS1 brought to parity with `ralph.sh`: PR-aware default prompt, escalation halt (exit 2), PR-wait exit 5, exit-code docs. Rationale for touching a PS1 at all logged in `docs/decisions.md`. |
| 1.3 | `smoke-perms.sh` exempted the harness scripts themselves from the clean-tree check "until T-310's PR lands them" — that PR is this one, so the exemption would have permanently blinded the preflight to edits of the very scripts it guards. | CRITICAL (a gate that silently stops gating) | **Fixed** — exemption removed; only `tasks.md`, `verification.md`, `docs/`, `logs/` stay exempt, and the `tasks.md`/`verification.md` alternatives are now end-anchored (they previously also matched `tasks.md.bak`). |
| 1.4 | `watch-progress.sh` never showed math-quest's `- [~]` PR-wait state — a merged-port artifact (word-quest has no PRs). During the entire wait the dashboard would read "remaining=N" with no hint that the loop had stopped. | CRITICAL for the harness's purpose (the dashboard is the human's only view of a stopped loop) | **Fixed** — added an `awaiting-merge` counter plus a banner listing the `- [~]` lines. |
| 1.5 | `watch-progress.sh` is an infinite loop, so nothing about it was assertable. | LOW | **Fixed** — added `--once` (single frame, exit 0). Logged in `docs/decisions.md`. |
| 1.6 | `CLAUDE_CONFIG_DIR` export sat *above* each script's own header comment (`ralph.sh`, `run-supervised.sh`), so the file opened with an unrelated paragraph. | TRIVIAL | **Fixed** — moved below the banner, next to the other environment setup. |

## Round 2 — runtime probes (per CLAUDE.md: "runtime probes beat a reviewer's diagnosis")

Every claim in round 1 was re-checked by running the thing, not by reading it.

| # | Finding | Class | Disposition |
|---|---|---|---|
| 2.1 | **`watch-progress.sh` printed a permanent "AWAITING HUMAN MERGE" banner with zero `- [~]` lines.** Probe output showed a stray bare `0` line and `awaiting-merge=0` alongside the banner. Cause: `grep -c` prints `0` *and* exits 1 when nothing matches, so the ported `$(grep -c … \|\| echo 0)` idiom appended a **second** `0` — the variable was the two-line string `0\n0`, which is `!= "0"`. Inherited from the word-quest original (latent there too, on all three counters). | CRITICAL (a false human-gate alarm that never clears trains the human to ignore the real one) | **Fixed** — `\|\| true` keeps grep's own `0`; `${x:-0}` covers a missing file. Re-probed: banner absent at 0, present and correctly listing the line when a `- [~]` task is injected. |
| 2.2 | `smoke-perms.sh` Node check used `tr -d 'v[:space:]'`, which *looks* like a POSIX class but is a literal char set (`v [ : s p a c e ]`). It happens to work for a numeric `.nvmrc` only because command substitution strips the trailing newline; any non-numeric value (`lts/hydrogen`) would be mangled into a bogus "want". | LOW (latent, works for today's `.nvmrc` = `22.13.0`) | **Fixed** — replaced both sides with an explicit "first integer, optional leading `v`" `sed`. Re-probed: `PASS Node major 22 matches .nvmrc`. |
| 2.3 | `run-supervised.sh` ran the preflight **outside** the `{ … } \| tee "$log"` group, so an aborted unattended run left a log that never said why it aborted. | LOW (auditability of the exact runs the human is not watching) | **Fixed** — preflight moved inside the tee'd group. `set -o pipefail` still propagates the group's exit code through `tee`, so exit 1/3/4/5 survive. |
| 2.4 | Checked whether `exit N` inside the tee'd brace group is swallowed (a classic pipeline bug: the script would always report success). | — | **Not a defect.** `set -uo pipefail` is in force and the pipeline's status is the last non-zero component, so the brace group's code propagates. Verified by construction and left alone. |

### Probe evidence

```
$ for f in scripts/*.sh loop.sh; do bash -n "$f"; done        → all OK
$ powershell -Command [Parser]::ParseFile('scripts/ralph.ps1') → PARSE OK

$ bash scripts/watch-progress.sh --once
Tasks:  done=67   remaining=2   awaiting-merge=0             ← no banner (2.1 fixed)

$ (temporarily append "- [~] T-999 … PR #999 open, awaiting human merge")
Tasks:  done=67   remaining=2   awaiting-merge=1
>>> AWAITING HUMAN MERGE — squash-merge the PR, then re-run the loop:
    - [~] T-999 … PR #999 open, awaiting human merge          ← tasks.md restored afterwards

$ bash scripts/smoke-perms.sh
PASS  claude CLI on PATH
PASS  gh CLI authenticated with access to this repo (torbenboeck)
PASS  Node major 22 matches .nvmrc
PASS  npm run lint green
WARN  dirty tree allowed by SMOKE_ALLOW_DIRTY=1: …            ← see "Known dirt" below
ALL PREFLIGHT CHECKS PASSED — PR-flow tooling is ready.

$ SMOKE_ALLOW_DIRTY=0 SMOKE_SKIP_LINT=1 bash scripts/smoke-perms.sh
FAIL  working tree has non-queue changes …  → EXIT=1          ← fail path + both overrides work

$ (temporarily append "## NEEDS-HUMAN: probe" to docs/escalations.md)
$ bash scripts/ralph.sh   → HALT: open escalation …  EXIT=2   ← claude never invoked
$ powershell -File scripts/ralph.ps1 → HALT …        EXIT=2   ← escalations.md restored afterwards
```

### Known dirt (not introduced by this task)

`smoke-perms.sh` flags three pre-existing untracked paths: `assets/_src/store/`,
`deploy/3.8.8/bunny-math.zip`, and `docs/reviews/screenshots/mystery-trim/` (the last is
exempt via `docs/`). They are stray local artifacts from earlier sessions, unrelated to T-310
and deliberately left alone — deciding whether they get committed or ignored is Torben's call.
Until then an unattended run needs `SMOKE_ALLOW_DIRTY=1`, which is exactly what the preflight
is telling us. Logged to `docs/backlog.md`.

## Round 3 — repo-level hygiene the harness depends on

| # | Finding | Class | Disposition |
|---|---|---|---|
| 3.1 | **No `.gitattributes`, with `core.autocrlf=true`.** The entire harness is `.sh` on a Git Bash runtime (T-310's own constraint), and every `git` operation on these files warned "LF will be replaced by CRLF the next time Git touches it" — so a fresh clone on a default Windows setup can check the drivers out with CRLF. `bunnys-history-quest`, the §7 reference impl, ships exactly this guard; math-quest never got it. | CRITICAL for a harness whose only runtime is Git Bash (a CRLF driver can fail to parse; worse, it fails *after* a clone, on someone else's machine) | **Fixed** — ported history-quest's `.gitattributes` verbatim (`*.sh text eol=lf`, `*.ps1 text eol=crlf`, `* text=auto`). Probe: the index holds **0** CRLF files (`git ls-files --eol \| awk '$1=="i/crlf"'`), so `text=auto` renormalizes nothing — `git status` shows no unrelated file churn after adding it, and the attributes resolve as `eol=lf` on `ralph.sh` / `eol=crlf` on `ralph.ps1`. |
| 3.2 | Probed whether this Git Bash actually chokes on a CRLF script (3.1's premise). | — | **Premise partly falsified, fix kept.** A CRLF probe script with functions, `set -uo pipefail` and a `case` block ran fine here — msys2's bash tolerates the stray `\r`. So 3.1 is not a live failure on *this* machine; it is a portability trap for any other checkout, and the fix is free. Recorded honestly rather than overclaimed (CLAUDE.md: runtime probes beat a reviewer's diagnosis — including my own). |

## Rounds 4–5

Not spent. Round 3 found no surviving defect beyond the one it fixed, and the 5-cycle budget is
a ceiling, not a quota.

---

## Gate evidence

| Gate | Result |
|---|---|
| `npm run lint` | green (also asserted from inside `smoke-perms.sh`) |
| `npm run build` (prebuild = unit suite + engine playthrough) | green — `playthrough: campaign 100/100 ✅ \| endless let/mellem/svaer 100/100 ✅ \| invariants 400/400 ✅`, then `wrote index.html v3.8.14 (227.3 kB)`. javascript-obfuscator is **not** byte-reproducible, so rebuilding an unchanged source still rewrites the one minified line of `index.html`; the freshly built artifacts were **discarded** (`git checkout --`) so this PR carries no runtime churn. No version bump, no deploy — nothing runtime changed. |
| `npm run test:e2e` (play, mobile, features, landscape, serve) | green — run against the **committed** `index.html` (the artifact that actually ships), not a local rebuild |
| `bash -n` on all five `.sh` files + `loop.sh` | green |
| PowerShell parse of `ralph.ps1` | green |
| `bash scripts/smoke-perms.sh` | pass (with the known pre-existing dirt above) |
| `bash scripts/watch-progress.sh --once` | renders both states correctly |

Governance: no commits to `main`, no force-push, no merge. Queue-state files (`tasks.md`,
`verification.md`) are deliberately **not** in this PR.
