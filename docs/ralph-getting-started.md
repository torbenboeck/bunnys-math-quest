# Getting started with the Ralph loop — exact steps

Run everything in **Git Bash** (repo path `~/source/repos/bunnys-math-quest`).
**Run ONE Claude Code instance at a time** — two at once corrupt `~/.claude.json`.

## 0. One-time prerequisites
- [ ] **Git Bash** installed.
- [ ] **`claude` CLI** authenticated (or `ANTHROPIC_API_KEY` set in the shell).
- [ ] **`gh` CLI** authenticated → check: `gh auth status` (needed for PRs + `--admin` merge).
- [ ] The **Codex review command** available (the `/ship` flow uses it).
- [ ] Close every other Claude Code window.

## 1. Get onto clean, up-to-date `main`
```bash
cd ~/source/repos/bunnys-math-quest
git checkout main && git fetch origin && git pull --ff-only origin main
git status   # should be clean (commit/stash the planning docs first if you want them tracked)
```
The new planning files (`iteration-16..20-*.md`, `tasks.md`, `docs/…`) are currently untracked. Either
commit them yourself on a small branch, or let the first session commit them as part of its work.

## 2. Start now — supervised, one task at a time (recommended for this wave)
Every task T-301…T-306 needs your **visual sign-off**, so drive them human-paced:
1. Open **one** fresh Claude Code session in the repo: `claude`
2. Paste the full contents of **`ralph-session-start-prompt.md`**.
3. It syncs, takes the first unchecked task (**T-301**), builds it, runs the suite, opens a **PR with
   screenshots**, and **pauses**.
4. You review the screenshots. If good, tell it to merge → it `--admin` squash-merges on green CI, runs
   `/deploy patch`, and moves the task to `## Done`.
5. Repeat (same or a new session) for **T-302**, then T-303… Each pauses for your sign-off.

That *is* the loop for this wave — just with you as the merge gate, which is exactly what visual/branding
changes need.

## 3. Later — full hands-off loop (once non-visual tasks remain)
1. Open one fresh Claude Code session and paste **`ralph-autonomy-upgrade-prompt.md`**. It imports/recon-
   ciles the harness (`scripts/run-supervised.sh`, `watch-progress.sh`, `smoke-perms`, `codex-review.sh`),
   wires the auto-merge step, runs `smoke-perms` + a `/ship` smoke test, then asks for your green light.
   (Keep the scripts as `.sh` — you run them in Git Bash; no PowerShell ports.)
2. Then start the loop and watch it, in two Git Bash terminals:
   ```bash
   bash scripts/run-supervised.sh      # terminal 1 — the loop
   bash scripts/watch-progress.sh      # terminal 2 — watch what Claude is doing
   ```
3. The loop works the queue autonomously: branch → build → Codex (up to 5 cycles) → auto-merge on PASS +
   green CI → deploy → next task. It **pauses for you** only on a visual sign-off, a >5-cycle Codex
   failure, or a spec/design question.

## 4. While it runs
- **One instance only** — don't run an interactive `claude` session and the loop at the same time.
- **Watch:** `bash scripts/watch-progress.sh` (or `tail -f` the loop log).
- **Stop:** Ctrl-C in the loop terminal; state lives in `tasks.md` + `verification.md`, so you can resume.
- **It will pause** and ask you for: visual sign-offs (every task this wave), the app-icon master, the
  music track, the hosting/legal inputs — those are the human-gated items in `tasks.md`.

## TL;DR
Clean `main` → open `claude` → paste `ralph-session-start-prompt.md` → approve T-301's PR → repeat down
the queue. Switch to `bash scripts/run-supervised.sh` for unattended runs once the visual wave is done.
