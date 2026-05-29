# Summary

<!-- One sentence: what does this PR do? -->

## Iteration / context

<!-- Which iteration prompt drove this work? e.g. iteration-3.2-prompt.md, F1-F5 -->

## Changes

<!-- Bullet list of what changed at the file level -->
- 

## Verification

- [ ] `npm run build` passes (includes unit tests via prebuild)
- [ ] `cd tests && node e2e-features.mjs && node e2e-play.mjs && node e2e-mobile.mjs && node e2e-serve.mjs` all 0 problems
- [ ] `verification.md` updated for any new acceptance criteria
- [ ] Dict `.md` files and `INLINE_DICTS` stay byte-equivalent (if dicts touched)
- [ ] Tested on iPhone SE 2020 viewport (320×568) if UI changed
- [ ] No user-facing strings in English / German lag behind Danish (3 locales in sync)

## Deploy

<!-- If this PR introduces runtime changes, what version does it ship as? -->
- Version bump: `package.json` → `X.Y.Z`
- `deploy/X.Y.Z/` produced and self-contained

## Screenshots

<!-- Required for UI changes — desktop + mobile -->

## Reviewer notes

<!-- Anything unusual, judgment calls, or open questions -->
