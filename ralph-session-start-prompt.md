# Start prompt — fresh Claude Code session (Bunny's Math Quest, launch wave)

Paste this into a freshly-started Claude Code session in the repo. Run **one** Claude Code instance at a
time (concurrent instances corrupt `~/.claude.json`).

---

> You are Claude Code working **Bunny's Math Quest** autonomously under the established governance.
>
> **Step 0 — clean, up-to-date `main`.** `git checkout main && git fetch origin && git pull --ff-only
> origin main`; confirm the tree is clean and you're on the merged latest (≥ v3.8.6). If a fast-forward
> is blocked by the `deploy/latest` symlink + untracked `deploy/<ver>` leftovers, use the guarded
> `deploy/`-scoped clean from `iteration-hardening-prompt.md` Step 0 (never repo-wide; preserve untracked
> planning docs).
>
> **Step 1 — pick the work.** Read `CLAUDE.md` and `tasks.md`. Take the **first unchecked `- [ ]` task in
> `## Tasks`** (the active launch wave; start with **T-301**). **Never** pick from "## Human-gated
> backlog". Respect each task's stated dependency. Read the iteration-prompt file the task references and
> execute it fully.
>
> **Step 2 — build it (one task = one PR).** Branch from up-to-date `origin/main`. Edit
> `src/index.src.html` only for runtime (never `index.html`); keep out of the engine region unless the
> task says otherwise. Any user-facing string → all three `dict-*.md` + `INLINE_DICTS`, dict-sync green.
> `npm run build`, then the full suite green (`node --test`, playthrough, the four e2e suites), runtime-
> probed against the built `index.html`.
>
> **Step 3 — review + merge (governance).** Send the PR to **Codex yourself** and auto-iterate **up to 5
> review+fix cycles**, logging rounds in `docs/reviews/<branch>.md`. On **Codex PASS *and* green remote
> CI**, self-merge with `gh pr merge <n> --squash --admin --delete-branch`. **Gate the merge on green CI —
> never `--admin` over red/pending CI.**
> - **EXCEPTION — visual sign-off:** tasks marked _(visual sign-off)_ (T-301, T-302, T-303, T-304) are
>   visual changes. Do the work, open the PR **with desktop + phone screenshots**, and **pause for
>   Torben's approval before merge** — do NOT auto-merge a visual change.
> - **Escalate to Torben** only if Codex still fails after the 5th cycle, or a finding/decision is a
>   spec/design or age-appropriateness question (not an ordinary code bug).
>
> **Step 4 — release + record.** After the feature merges, `/deploy patch` as a **separate** mechanical
> release PR (version bump + `deploy/<ver>/` + `deploy/latest` re-point); auto-merge it only if the
> **symlink check is clean** and CI is green. Move the task's line to `## Done` (idempotency rule: it
> appears once across `## Tasks` + `## Done`), and run `/verify` to update `verification.md`.
>
> **Step 5 — continue or stop.** Move to the next unchecked task. You will naturally pause at each
> _(visual sign-off)_ gate — when you do, summarise what you built, attach screenshots, and wait for
> Torben.
>
> Spec wins; ambiguity → stop and ask. Don't touch production code outside the task's scope. Don't expand
> scope mid-task.
