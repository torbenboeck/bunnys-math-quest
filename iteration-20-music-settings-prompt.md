# Iteration 20 — background music + mute + settings screen

Add gentle **looping background music** (default on, can be turned off) and a small **settings screen**
that gathers the existing menu options plus the new sound toggle. **UI + asset only — no engine
changes.** Branch from up-to-date `origin/main`. Three-locale rule applies.

## Source asset (human-supplied)
- A kid-friendly **looping background track** is dropped into `assets/` (e.g. `assets/music-bg.mp3`;
  add an `.ogg`/`.m4a` sibling if you want broader codec coverage). Reference it **by path**; list it in
  `assets/README.md` (deploy copies `assets/`). Keep it modest in size — see the SW-precache note below.

## 1. Background music
- Loop the track quietly in the background during play and menus. **Default ON**, but **respect browser
  autoplay policy:** audio cannot start before a user gesture, so **start playback on the first user
  interaction** (first tap/click/keypress/menu action), not on load — a bare `audio.play()` at load will
  be blocked. Handle the blocked-promise gracefully (no console errors).
- Single shared `HTMLAudioElement` (or a tiny audio module), `loop=true`, a low default volume suitable
  for background. Fade in/out on toggle is a nice touch, optional.
- **iOS/PWA note:** in a standalone PWA, web audio plays after a gesture; don't assume it starts pre-gesture.

## 2. Mute / sound toggle + persistence
- A **sound on/off toggle** (and optionally a volume slider) the player controls. Persist the choice in
  `localStorage` under a new key (e.g. `bunnys-math-quest-sound`, default = on). Apply it on load (start
  muted if the user previously turned it off; otherwise start on first gesture).
- Add the key to the `localStorage` list in `CLAUDE.md` and to `migrateLocalStorage` only if needed
  (a brand-new key needs no migration).

## 3. Settings screen
- Add a small **settings entry** (a gear icon in the menu / HUD) that opens a **settings panel**
  consolidating the existing options — **language**, **change name**, **replay intro** — plus the new
  **sound toggle**. Reuse the existing modal/overlay pattern, Esc-to-close, focus-trap, ≥44px targets,
  mobile-first. Keep the menu footer tidy (move the scattered links into the settings panel, or link to
  it). Don't remove existing functionality — just gather it.
- New strings (`settings.title`, `settings.sound`, `settings.soundOn/Off`, etc.) → all three
  `dict-*.md` + `INLINE_DICTS`, real da/en/de, dict-sync green.

## Coordination with the PWA (iter-18)
- The iter-18 service worker precaches `assets/`. A large music file would bloat the offline precache —
  **either keep the track small, or have iter-18 cache the music on-demand (runtime cache) rather than
  precache it.** Note this so the two PRs don't fight; if iter-18 already landed, adjust its SW to not
  precache the music file.

## Tests + verification
- **e2e** (`e2e-features.mjs` + a mobile check): the settings panel opens from the menu and HUD, contains
  language / change-name / replay-intro / sound toggle; toggling sound persists across reload; **no audio
  autoplay error** before a gesture (assert the play attempt is gesture-gated). Don't depend on actual
  audio output in CI — assert state/DOM, not sound. Drive the built `index.html`.
- dict-sync green with the new `settings.*` keys in all three locales.
- **Human sign-off (visual + audio):** confirm the music feels right and the toggle works on desktop +
  phone; pause for Torben's approval before merge (audio is a judgment call).

## Ship → deploy
- `/ship` (Codex, 5-cycle) — hold merge for sign-off. `/deploy patch`.

## Out of scope
- Sound effects (hop/win/correct) — not in v1 (Torben chose background music only). No engine changes.
