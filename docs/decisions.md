# Decision log — autonomous loop (Bunny's Math Quest)

One line per decision made by the worker/supervisor during unattended runs: date, task id,
the choice, the rationale, how to reverse. Tag provisional calls `[PROVISIONAL]`/`[REVISIT]`.
(Architecture decisions live in `docs/architecture/decision-log.md` — this file is for
loop-level judgment calls, per the low-interruption policy in scripts/run-supervised.sh.)

- 2026-11-18 · **assetlinks** · **#51 recorded the wrong fingerprint.** `.well-known/assetlinks.json`
  carried `2A:D4:…:CE:40`, but the Play App Signing certificate (Play Console → App integrity →
  `deployment_cert.der`, `keytool -printcert -file`, issued 2026-07-31) is
  `00:2F:53:…:A1:CE:DD`; `2A:D4` matches none of the upload certs either, so its origin is unknown.
  Replaced with the verified value, single entry. **Impact:** asset-link verification has never
  passed for a store install. The file shipped a `REPLACE_WITH_*` placeholder from #45
  (2026-06-18) and the wrong value from #51 (2026-08-07, live the same day via Cloudflare Pages),
  so every Play-installed copy since the first release on the 2026-07-31 signing cert has shown
  browser UI (Chrome Custom Tab bar) instead of running chrome-less, until this fix deploys. No
  wrapper rebuild needed: Android re-checks the statement on its own. Lesson: verify a fingerprint
  with `keytool` against the downloaded cert, never transcribe it from the Console page. Reverse:
  none (the old value was simply wrong).
- 2026-08-07 · **T-311** · `computeCell()` now fits the board to the SHORT axis too, which drives a
  12x12 grid down to ~25px cells in a 900x600 landscape window — below the 44px touch-target
  guideline. Chose whole-board-visible over big-cells-below-the-fold: the grid has to be readable
  as a whole to be solvable, and swipe + keyboard input are unaffected by cell size. The alternative
  (a higher cell floor) reintroduces exactly the Play Console finding this task fixes. Reverse by
  raising the `22` floor in `computeCell()`.
- 2026-08-07 · **T-311** · `env(safe-area-inset-*)` applied to `body`, `.modalBack` and `#splash`
  only — the three boxes pinned to the raw window. `#iconBar`, `#bunnyScore` and `#overlay` are in
  normal flow inside `body` and would double-count the inset if padded again. Reverse by moving the
  insets onto the individual elements.
- 2026-08-07 · **T-311** · `build.mjs`'s `minifyCss` no longer strips whitespace around `+`, because
  CSS `calc()` requires it. Selector combinators keep a single space (`.a + .b`), costing ~2 bytes
  each — cheaper than a class of silently-invalid declarations. Reverse by restoring `+` to the
  character class (and then avoiding `calc()` with `+`/`-` in the source).
- 2026-08-07 · **T-310** · `scripts/ralph.ps1` brought to governance parity (PR-aware default prompt,
  escalation halt, `- [~]` exit 5) instead of being deleted or left alone. T-310 says "keep scripts
  `.sh`, no PS1 ports" — read as "do not create NEW PowerShell twins", not "let the existing driver
  rot". As it stood, `ralph.ps1` still told Claude to commit and mark the task done in place, i.e. it
  contradicted the PR-on-`main` governance the rest of the harness enforces; anyone reaching for the
  PowerShell driver would have got the pre-PR behaviour. Reverse by deleting the file and pointing
  `docs/ralph-loop.md` at `ralph.sh` only.
- 2026-08-07 · **T-310** · `smoke-perms.sh` RUNS `npm run lint` rather than only checking the script
  exists. It costs a few seconds and the §7 lint gate is CI's first step, so a red gate means every
  PR the unattended run opens is red before it starts. Escape hatch: `SMOKE_SKIP_LINT=1`. Reverse by
  replacing the run with the package.json presence check alone.
- 2026-08-07 · **T-310** · `watch-progress.sh` gained a `--once` flag (not present in the word-quest
  original it was ported from). The dashboard is otherwise an infinite loop, so it could only be
  "verified" by eyeballing it; `--once` makes one frame assertable from a script or a review. Also
  added an `awaiting-merge` counter + banner — math-quest's `- [~]` PR-wait state was invisible on
  the word-quest dashboard, which knows nothing about PRs. Reverse by dropping the flag/branch.
- 2026-08-07 · **T-310** · Added `.gitattributes` (`*.sh text eol=lf`, `*.ps1 text eol=crlf`,
  `* text=auto`), ported verbatim from `bunnys-history-quest` (the series §7 reference impl).
  `core.autocrlf=true` plus no attributes file means a fresh Windows clone can check the Git
  Bash-only harness out with CRLF. Verified non-disruptive: 0 files in the index are CRLF, so
  `text=auto` renormalizes nothing. Reverse by deleting the file.
