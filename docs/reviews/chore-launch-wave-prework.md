# Codex review log — chore/launch-wave-prework (PR #32)

Governance: up to 5 autonomous review+fix cycles; each round's findings + fixes logged here.

## Round 1

**Findings (2 × P2):**

1. **[P2] tasks.md references untracked iteration prompt files.** The active queue tells agents to
   start with T-301 and follow `iteration-16-rules-legend-prompt.md`, but that file and its siblings
   (iterations 17–21) were untracked. After merge the mandated top-down workflow would point at
   missing specs.
2. **[P2] assets/README.md documents shipped assets that are not in git.** The tracked README lists
   `mystery-tile.png`, `mystery-tile-opened.png` and the five `icons/*` files, but the binaries were
   untracked — deploys would not copy them. (Pre-existing on `main`, surfaced by this PR's tasks
   referencing them.)

**Fixes:**

1. Committed `iteration-16-rules-legend-prompt.md` … `iteration-21-legal-compliance-prompt.md`
   (the six specs referenced by T-301…T-306).
2. Committed `assets/mystery-tile.png`, `assets/mystery-tile-opened.png`, and `assets/icons/`
   (master 1024 + 192/512/maskable-512/apple-touch-180). Verified visually: pixel-art bunny with
   red bandana on an opaque background (iOS-safe), clean `?` tile; dimensions match the README table.

## Round 2

**Findings (2 × P2):**

1. **[P2] T-301/T-303 reference an untracked logo source dir.** `tasks.md` points agents at
   `suggested-assets/2026-06-10-bluestar-games-logo/web/`, which was not in git — the first visual
   tasks would start from missing source art after merge.
2. **[P2] iteration-18-pwa-prompt.md names `apple-touch-icon-180.png`** but the committed and
   README-documented file is `apple-touch-icon.png` — the iOS touch icon link would 404.

**Fixes:**

1. Committed `suggested-assets/2026-06-10-bluestar-games-logo/` (masters + README + `web/` set)
   and `suggested-assets/asset-image-gen-prompts.md` (referenced by the app-icon backlog item).
2. Changed the prompt's head-link filename to `assets/icons/apple-touch-icon.png`.
