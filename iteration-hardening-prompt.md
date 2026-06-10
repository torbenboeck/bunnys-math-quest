# Hardening pass — full-codebase Codex audit → hardening PR (before iter-15 linearity)

Pay down debt before the next big feature. Sync `main`, run a **thorough whole-codebase Codex review
(code quality AND functional/behavioural)**, then land a focused **hardening PR**. This must merge
**before** the linearity work (`iteration-15-prompt.md`).

## New review policy (applies here and going forward)
- **Claude Code sends the work to Codex itself and iterates autonomously: up to 5 Codex
  review+fix cycles per PR before pausing for human input.** Only stop and ask the user if Codex
  still rejects after the 5th cycle, or if a finding raises a spec/design question (pause-and-ask
  still applies to design contradictions, not to ordinary code findings).
- Summarise each round's findings + fixes in `docs/reviews/feat-hardening.md` so the human can audit
  the trail before the squash-merge.
- Make this permanent: update the cycle cap in `CLAUDE.md` + `AGENTS.md` standing rules from "ONE
  fix-cycle" to "up to 5 cycles before blocking" (include this doc change in THIS PR), and update the
  global `~/.claude/commands/ship.md` accordingly (manual — it lives outside the repo).
- Trade-off to respect: 5 autonomous rounds means up to 5 rounds of changes the human hasn't seen —
  so the per-round summary + the final human squash-merge are the safety net. Don't expand scope mid-loop.

## Standing rules (unchanged)
- Branch from up-to-date `origin/main` (NOT stale local; `origin/master` is stale). Edit
  `src/index.src.html` only for runtime; `index.html` is built. Three-locale alignment (semantic, not
  just structural). Deterministic generation (no wall-clock). `/deploy patch` is mechanical, no
  auto-merge, symlink check at `deploy/latest/`. Solo merge override: `--admin`.

---

## Step 0 — sync local `main` (after PR #26 is squash-merged)
```bash
git checkout main
git fetch origin
git log --oneline origin/main..main     # expect EMPTY (nothing local-only to lose)
git status                               # note uncommitted/untracked (planning docs are intentional)
git pull --ff-only origin main
```
If the fast-forward is blocked again by the `deploy/latest` symlink + untracked `deploy/<ver>`
leftovers (as in the 3.8.3 sync), use the guarded reset — **scope the clean to `deploy/` only** so the
untracked planning docs/prompts survive, and preserve the tracked future-features note:
```bash
cp docs/future-features.md /tmp/ff-note.md
git reset --hard origin/main
git clean -fd deploy/        # ONLY deploy/ — never repo-wide (protects untracked docs/prompts)
cp /tmp/ff-note.md docs/future-features.md   # restore the linearity pointer if reset reverted it
```

## Step 1 — full-codebase Codex review (code + functional)
Send Codex the prompt below, against current `main` (whole codebase, not a single diff).

> **Codex — thorough whole-codebase audit of Bunny's Math Quest (`main`), both code quality and
> functional/behavioural correctness.** Review `src/index.src.html` (the source of truth), `build.mjs`,
> `scripts/*.mjs`, the `tests/` suite, the three `dict-*.md`, and `deploy.mjs`. Go beyond static
> smells — reason about whether the *behaviour* matches the documented spec (`CLAUDE.md`,
> `verification.md`, `docs/`). Audit at least:
> 1. **Engine invariants:** every operator reachable (no stranded ops); all levels solvable within
>    `maxMoves`; targets ∈ [2,100]; gentle start (L1 = 4×4, one `+`); fully deterministic generation
>    (no `Date.now()`/`Math.random()` in gen); `minSolutionPaths` honoured. Find any seed/band where
>    these can break.
> 2. **Mode behaviour:** campaign lock-progression + restart re-lock/re-roll (new salt); Endless
>    freshness (different board each start); Daily UTC-date seeding + streak math across day
>    boundaries; Continue visibility logic.
> 3. **Quiz (post iter-12.2/13):** correct answer is decoupled from the visible target; per-open
>    reseed (different equation on re-entry); forgiving wrong-answer loop; small-space resample
>    fallback.
> 4. **Specials:** ROUTE/BONUS taxonomy; `bonusAvoidable` + `requiresOperator` always hold; the
>    2×D detour-move refund never strands a player; teleport min-gap.
> 5. **Dev-mode (F5):** triple-tap jump must NOT pollute progress/score/highscore/intro-seen/theme
>    (the `devJump` gating) — hunt for any ungated persistence write.
> 6. **Path-hint rescue (W2):** solves from the CURRENT state (not pristine start); reveals/charges
>    only when the remaining route fits the remaining move budget; `stars=0` when used; resets per
>    level.
> 7. **Worked-example (W1):** `explainEquation` column method correct across 1–3 digits for + − × ÷
>    (carry chains, multi-borrow, short ×/÷, results crossing powers of ten); never reveals/fills the
>    quiz answer.
> 8. **i18n:** da-DK / en-US / de-DE are **semantically** equal (not just structurally) — flag
>    placeholder/untranslated/mismatched strings, missing `{placeholders}`, and any key present in
>    `INLINE_DICTS` but not the `.md` files (or vice-versa).
> 9. **Persistence:** the `localStorage` migration chain is idempotent and safe; graceful handling of
>    corrupt/absent values.
> 10. **Security (client-only static game):** no `eval`; no untrusted `innerHTML`/XSS via dict or
>     user name; safe `localStorage` parsing; no injection through URL params (incl. `?dev`).
> 11. **Build/obfuscation:** the test API (`RESERVED`) stays exposed/stable; no dead code; the
>     built `index.html` corresponds to the source.
> 12. **Performance:** generation stays within the robust perf guard; no accidental wall-clock or
>     O(n!) paths in the solver/generators.
> Report findings ranked by severity (correctness/security/functional first, then robustness, then
> cosmetic), each with file+location and a concrete fix. Be adversarial.

## Step 2 — hardening PR
- Branch `chore/hardening` from synced `main`. Address the findings, **prioritising correctness /
  security / functional first**; defer purely cosmetic/large-refactor items to
  `docs/future-features.md` rather than bloating this PR. Keep it a *hardening* pass, not a rewrite.
- Any user-facing string fix touches all three locales + `INLINE_DICTS` (run dict-sync).
- Add/extend tests for every real bug fixed (regression coverage), keep the full suite green
  (unit + playthrough + 4 e2e + dict-sync), and runtime-probe behavioural fixes against the built
  `index.html`.
- Include the standing-rule cycle-cap doc update (CLAUDE.md + AGENTS.md) in this PR.
- Log the review rounds in `docs/reviews/feat-hardening.md`.

## Step 3 — ship + deploy
- `/ship` `chore/hardening`: run the Codex gate, auto-iterate up to **5** review+fix cycles, merge on
  PASS (`gh pr merge <n> --squash --admin --delete-branch`). Only pause for the human if Codex still
  fails after 5 cycles or a finding raises a design question.
- `/deploy patch` → release PR (3.8.4 → 3.8.5 + `deploy/3.8.5/` + `deploy/latest/` re-point). Verify
  no `mode-120000` symlink entries. NO auto-merge — the human squash-merges after the symlink check.

## Then, and only then
Proceed to `iteration-15-prompt.md` (linearity), branched from the post-hardening `main`.

## Out of scope
- Linearity (iter-15) and W1 Phase 2 — separate iterations. Large refactors surfaced by the audit →
  backlog them in `docs/future-features.md`, don't do them here.
