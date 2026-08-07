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
