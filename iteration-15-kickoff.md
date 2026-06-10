# Iteration 15 — kickoff (linearity PR) + housekeeping

Hardening is **merged** (`origin/main` @ **v3.8.5**), so the linearity PR is a normal single-session
job branched from current `main` — no worktree/parallel/rebase dance. Paste the **Kickoff message**
into a fresh Claude Code session. The **Housekeeping** items are short separate tasks.

---

## Before you start
Make sure local `main` is the merged v3.8.5 (the linearity branch must sit on the hardened engine):
```bash
git checkout main
git fetch origin
git log --oneline origin/main..main     # expect EMPTY
git pull --ff-only origin main           # should land #27 (hardening) + #28 (v3.8.5 release)
```
If fast-forward is blocked by the `deploy/latest` symlink + untracked `deploy/<ver>` leftovers, use the
guarded `deploy/`-scoped clean from `iteration-hardening-prompt.md` Step 0 (never repo-wide).

---

## Kickoff message (paste into Claude Code)

> Execute `iteration-15-prompt.md` (campaign linearity, Phase 1 — Models A+B). Hardening is already
> merged, so branch from **up-to-date `origin/main` (v3.8.5)** — no worktree/rebase needed.
>
> Do **Stage A first**: add `countGeoRoutes` + `bandTargets` + the playthrough instrumentation and the
> difficulty proxy (effective move slack after the `GENERATOR_SLACK` floor, operators the winning
> solution actually uses, ×/÷ share, target magnitude, spatial reversals, value non-monotonicity).
> Read the current `solvePath`/`solveLevel` decoding first and mirror it verbatim. This stage is
> read-only — no generator behaviour change. Then run
> `npm run build && cd tests && node --test && node engine-playthrough.mjs` and **STOP at the A6
> checkpoint**: print the per-band linearity + difficulty distribution and show it to me before any
> Stage B work, so the banding thresholds are confirmed against measured data, not assumed.
>
> After I confirm, do **Stage B**: re-grep the engine anchors (Stage A shifted them), then add the
> accept-gate, Model B board-opening, and the difficulty levers — make `GENERATOR_SLACK` band-scaled
> so tight budgets can exist, keep the curve rising past the L66 plateau, gate hard bands on **required
> operator type/mix** (must use ÷ and/or ≥2 distinct op types — not a `+`-only walk) and on **route
> shape** (minimum spatial-reversal / value-non-monotonicity so the route isn't a straight march), and
> make Endless **Svær** outrank late campaign. Keep every level solvable and age-appropriate (the
> iter-14 worked-example + path-hint are the safety net). If Stage B gets too big for one Codex review,
> split the difficulty tuning into a follow-up PR after the linearity gate lands.
>
> Ship Stage A and Stage B as separate `/ship`s. **Codex policy:** send to Codex yourself and
> auto-iterate **up to 5 review+fix cycles** before pausing for me; tell Codex this is a deep engine
> change — be extra thorough on the solver-sibling's correctness, determinism (no `Date.now()` /
> `Math.random()`), perf vs. the iter-12.2 median guard, the `ROUTE_CAP`/`NODE_CAP` bounding, the
> generator-behaviour changes, and the banded invariants. Log rounds in
> `docs/reviews/feat-iter-15-linearity.md`. End with `/deploy patch` (3.8.5 → 3.8.6) and stop after the
> symlink check so I squash-merge.

---

## Housekeeping (separate from the PR — the other things you flagged)

### 1. Auto-allow normal `git push`
The interrupting prompt comes from `ask: "Bash(git push *)"` in the committed `.claude/settings.json`
(and `ask` beats `allow`). Fix by moving that one rule from `ask` → `allow`, keeping the force-push
`deny` rules:
- Run **`/permissions`** → find `Bash(git push *)` under **Ask** → convert to **Allow**, or
- Tell Claude Code: *"Move `Bash(git push *)` from `ask` to `allow` in `.claude/settings.json`; keep
  the force-push deny rules."*

Safe here because branch protection blocks force-push / direct-main pushes server-side.

### 2. Make the 5-cycle cap actually enforced
Hardening updated the cap to "up to 5 cycles" in `CLAUDE.md` + `AGENTS.md`, but the real enforcement is
your **global `~/.claude/commands/ship.md`** (outside the repo). Edit its cycle cap from "ONE
fix-cycle" to "up to 5 cycles before blocking" so the policy is enforced, not just documented.
