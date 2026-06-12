# Review log — feat/iter18-pwa (PR #37, T-304)

Governance: up to 5 autonomous review+fix cycles; each round logged here.

> **Codex unavailability note.** Codex review could not run: the workspace is **out of credits**
> (`Codex error: Your workspace is out of credits`). As a stand-in, round 1 used the local
> multi-agent `/code-review high` harness (7 finder angles → verify → fix). Torben reviews this PR
> anyway (visual sign-off gate), and can re-run Codex after topping up credits if desired.

## Round 1 (local multi-agent review, recall-biased)

**Confirmed findings → fixed:**

1. **Release order bug (strongest finding).** `CLAUDE.md` documented `build → bump → deploy`,
   which stamps the OLD version into the artifacts that get copied into the NEW
   `deploy/<version>/` — pre-existing for `window.BMQ_VERSION`, and now it would also mismatch
   the SW cache name `bmq-<version>`. **Fix:** docs now mandate `bump → build → deploy`, and
   `scripts/deploy.mjs` gained `assertFreshBuild()` — it refuses (exit 1) to deploy when
   `index.html`'s `BMQ_VERSION` or `sw.js`'s `bmq-<version>` doesn't match `package.json`.
   Runtime-probed: corrupting the sw.js stamp aborts the deploy; a fresh build deploys cleanly.
2. **SW fetch chain had no `catch`.** A failed background `cache.put` (quota/eviction) raised an
   unhandled rejection, and an offline fetch of a non-cached URL rejected `respondWith` with no
   fallback. **Fix:** `cache.put` chain gets `.catch(() => {})`; the outer chain gets
   `.catch(() => navigate ? caches.match("./") : Response.error())` — offline navigations fall
   back to the cached shell, subresources fail with a clean network error.
3. **Manifest icons unvalidated at build time.** A deleted icon would ship in the manifest and
   only fail in e2e (or in store review). **Fix:** `buildManifest()` throws if any icon file is
   missing.
4. **Fragile `precacheCount` regex** re-parsed the generated `sw.js`. **Fix:** the list is
   computed once and passed into `buildServiceWorker(precache)`; the log uses `precache.length`.

**Refuted (logged so they don't resurface):**

- *"Non-GET early return causes NetworkError"* — returning without `respondWith` is the standard
  pass-through; the browser handles the request normally.
- *"Partial precache passes the e2e check"* — `cache.addAll` is atomic; if any entry fails, install
  fails, `serviceWorker.ready` never resolves and the serve-suite check fails. Checking one entry
  plus SW-active is sufficient.
- *"Unbounded runtime cache growth"* — the game makes no runtime network calls beyond the precached
  shell (the serve suite asserts zero external requests); runtime cache writes are ~nil in practice.
- *"sw.js staleness on GitHub Pages/Cloudflare (headers only set for Netlify)"* — browsers cap SW
  script staleness (update checks bypass HTTP cache by default since Chrome 68); the Netlify headers
  are an optimization, not the correctness mechanism.

**Noted, out of scope (pre-existing):** the e2e test files each carry their own static server /
TYPES map / bfsPath copy — consolidation into `tests/helpers.mjs` is a cleanup task, not part of
T-304.

**Verification after fixes:** unit 84/84 + playthrough 100/100×4 + invariants 400/400; all four e2e
suites green (serve incl. offline reload; features incl. [47] file:// no-SW). `deploy/3.8.7/` was
accidentally overwritten while probing the guard and was restored byte-identical from HEAD
(`git status -- deploy` clean).
