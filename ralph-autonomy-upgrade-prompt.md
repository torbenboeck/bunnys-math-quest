# Ralph autonomy upgrade — Bunny's Math Quest

You are Claude Code in an **existing, already-Ralph-harnessed** project. This repo is **not** a
greenfield "partially automated" project — it already has a working Ralph loop, a filled-out
`CLAUDE.md`, `tasks.md`/`verification.md` with the DONE signal, and a mature **remote-PR + CI +
branch-protection + Codex-5-cycle** governance (PRs #29/#30 shipped this way). Your job is to
**reconcile/upgrade** this project to (a) adopt the genuinely-new tooling from the template at
`~\source\repos\claude-fully-autonomous-template`, and (b) switch the
governance to the **autonomous-merge-on-Codex-PASS** model below. **Do NOT touch production code in
this phase** — harness + spec/state only. **Reconcile, do not overwrite.** Spec wins; ambiguity → stop
and ask.

## The governance model (the change)
- Keep **remote PRs + CI**. For every feature PR: Claude Code sends the work to Codex itself and
  **auto-iterates up to 5 review+fix cycles**. **On Codex PASS *and* green remote CI, Claude Code
  self-merges** via `gh pr merge <n> --squash --admin --delete-branch` (the `--admin` override exists
  because branch protection blocks solo self-approval). **No human merge on the happy path.**
- **Hard gate before any auto-merge:** remote CI must be **green** (poll it — never `--admin`-merge over
  red or pending CI) AND Codex must have returned PASS. Release/deploy PRs (mechanical, no Codex review)
  auto-merge **only** if the automated **symlink check is clean** (zero `mode 120000` entries at
  `deploy/latest/`) AND CI is green.
- **The human enters the loop only when:** (1) Codex still rejects after the **5th** cycle, or (2) a
  finding/decision is a **spec/design question, not an ordinary code bug** (see stop-and-ask triggers).
  Because the human merge checkpoint is gone, these triggers are now the **only** human gate — honour
  them conservatively.
- Log each PR's Codex rounds in `docs/reviews/<branch>.md`. Update `CLAUDE.md` + `AGENTS.md` governance
  text from "the final human squash-merge is the gate" to this autonomous-merge-on-PASS model (and keep
  the global `~/.claude/commands/ship.md` in sync — note it lives outside the repo).

## Stop-and-ask triggers (conservative — this is the only human gate now)
Pause and ask the human, do **not** decide autonomously, when a task would:
- change or reinterpret the **spec** / an invariant, or a Codex finding contradicts the spec;
- involve **age-appropriateness / difficulty** judgment (e.g. raising the `[2,100]` target ceiling,
  making levels materially harder for the child audience);
- **redefine a metric** or **relax a band/threshold** (e.g. the linearity gate, HARD/SOFT classifications);
- touch **security**, persistence migration, or anything destructive (`rm -rf`, force-push, history rewrite);
- be a **design fork** with no single obviously-correct answer.
Reasonable code-level findings stay in the autonomous loop; judgment calls escalate.

---

## STEP 1 — Map the existing (change nothing; report first)
Inventory and report, before any edit:
- **Existing harness:** `scripts/ralph.sh` + `ralph.ps1` + `loop.sh`, `docs/ralph-loop.md`, `CLAUDE.md`
  (filled, 188 lines), `tasks.md`, `verification.md` (ends `DONE`), `plan.md`,
  `docs/architecture/decision-log.md`, `.claude/commands/{status,verify}.md`, `.claude/settings*.json`.
- **Existing governance:** `.github/workflows/ci.yml`, `.github/CODEOWNERS`, PR template, branch
  protection, the Codex 5-cycle policy already documented in `CLAUDE.md`/`AGENTS.md`/`CONTRIBUTING.md`.
- **Real build/test commands** (use these everywhere — do not invent): `npm run build` (prebuild runs
  unit), `cd tests && node --test`, `node engine-playthrough.mjs`, `node e2e-features.mjs`,
  `node e2e-play.mjs`, `node e2e-mobile.mjs`, `node e2e-serve.mjs`; deploy via `node scripts/deploy.mjs`.
- **Source of truth that already exists:** `verification.md`, the three `dict-*.md`, `docs/design/*`,
  `decision-log.md`, the `iteration-*-prompt.md` files.
Produce a table: **template file → already-present? → proposed action (reconcile / copy-new / skip)**.

## STEP 2 — Reconcile, do not import
- **Files Bunny already has** (`ralph.sh`/`ps1`, `loop.sh`, `CLAUDE.md`, `AGENTS.md`, `tasks.md`,
  `verification.md`, `plan.md`, `docs/ralph-loop.md`, `decision-log.md`, `.claude/`): **diff** the
  template version against the existing one and propose a **merge that keeps Bunny's tuned content and
  only adds real improvements**. Show me every diff; change nothing without my approval. Do **not**
  replace the filled `CLAUDE.md` with an EDIT-ME template.
- **Net-new tooling to copy in** (adapt to the real commands above; `templates/runtimes/dotnet.md` does
  NOT apply — this is a vanilla-JS/Node project): `scripts/run-supervised.sh`, `scripts/watch-progress.sh`,
  `scripts/smoke-perms.*`, `scripts/codex-review.sh`, and any `templates/` the loop needs. Wire the
  auto-merge step (CI-green + Codex-PASS → `gh pr merge --squash --admin`) into `run-supervised.sh` /
  the loop driver.
  - **Runtime = Git Bash.** Torben runs these via `bash scripts/run-supervised.sh` and
    `bash scripts/watch-progress.sh` in Git Bash. **Keep them as `.sh` — do NOT build PowerShell ports**
    of the new scripts (the existing `ralph.ps1` stays as-is; new scripts are bash-only).
- **CI stays.** This is local-driven *and* remote-gated: the loop runs locally and uses GitHub CI as the
  pre-merge gate. Do not strip the remote or the Actions workflow.
- `.gitignore` and similar: **merge**, show the diff.

## STEP 3 — Source of truth & work queue (build on what exists)
- **Do NOT reverse-engineer a new `spec/`.** Point the harness at the existing source of truth
  (`verification.md`, `dict-*.md`, `docs/design/*`, `decision-log.md`). Note any place code and a desired
  state diverge as a task, not as a new spec doc.
- **Reconcile `tasks.md`/`plan.md`** with the real, current backlog (preserve the T-ID idempotency rule
  and the DONE signal). Seed the queue with the known work, ordered:
  1. The `chore/iter-15-followups`: ADR for the HARD/SOFT graceful-degrade fallback decision +
     `git push` `ask`→`allow` in `.claude/settings.json` (keep force-push deny rules).
  2. Iteration 16 — the `?` rules & legend overlay (`iteration-16-rules-legend-prompt.md`).
  3. **Backlog, playtest-gated:** the L66-100 difficulty-tuning follow-up (force value non-monotonicity +
     ÷ within the `[2,100]` ceiling; do **not** raise the ceiling) — only after a human playtest confirms
     the back third feels flat.
- `verification.md` stays the executable-criteria file ending in `DONE`.

## STEP 4 — Verify the safety net, then ask before running
- `bash scripts/smoke-perms.sh` green; `CODEX_REVIEW_CMD` set; confirm the auto-merge path can reach
  branch protection (`--admin` works for the solo owner) and **gates on green CI**.
- **One `/ship` smoke test on a tiny, low-risk task** end-to-end *including the new auto-merge*:
  implement → self-verify green → push → PR → Codex PASS → **CI green → autonomous `--admin` squash-merge**.
  The followups ADR/`git push` task is a good low-risk candidate.
- Then **show me**: STEP 1 mapping, the proposed reconciled `tasks.md`, and the migration diff, and **ask
  for green light before running `bash scripts/run-supervised.sh`**.

Spec wins. Ambiguity → stop and ask. Don't touch production code in this phase.
