# Iteration 3 — Context

- **Start date:** 2026-05-29
- **Base git SHA:** 88dd49b (Cipher Quest iteration 2: build pipeline, start menu, locked campaign, pixel-art bunny)
- **Summary:** Rebrand Cipher Quest → **Bunny's Math Quest**; mobile-first UI (tap-to-move,
  corner icons, no d-pad); 10-frame sprite-strip bunny with score overlay (SVG fallback);
  first-play tutorial; clickable win overlay as next-level CTA; engine goal-lock rule; more
  operator variety from level 3 + multi-path defaults; semantic versioning (`window.BMQ_VERSION`)
  with per-step deploys to `deploy/<version>/`; two-hop localStorage migration
  (`i-a-number-*` → `cipher-quest-*` → `bunnys-math-quest-*`).

See `iteration-3-prompt.md` for the full spec and `verification.md` rows 20–31 for acceptance.
