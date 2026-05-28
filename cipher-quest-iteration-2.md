# Cipher Quest — Iteration 2 (autonom eksekverings-prompt)

Du står i et eksisterende, fungerende projekt. Spillet kører mekanisk korrekt, men har syv konkrete mangler før det er klar til deploy. Denne iteration er en **delta-prompt**: bevarer det der virker, ændrer kun det der er specificeret.

Reference: original prompt-fil og `CLAUDE.md` i samme mappe. Følg engine-anchor-mønstret (`@@ENGINE_START@@` / `@@ENGINE_END@@`) og dict-sync-disciplinen. Bryd ikke eksisterende tests medmindre testen selv er forældet — opdatér så testen.

Projekt-mappe (uændret): `~\source\repos\i-a-number\`

---

## Harness — læs dette først

Repoet er nu udstyret med Ralph-harness-filer. **Inden du gør noget andet, læs:**

- `docs/ralph-loop.md` — mekanik, pitfalls, safety story
- `CLAUDE.md` — opdateret fil-tabel + harness-noter
- `.claude/commands/verify.md` — `/verify` schema og procedure
- `.claude/commands/status.md` — `/status` (read-only snapshot)

**Invariants du skal respektere:**

1. **State lever i filer**, ikke i context. Hver Ralph-iteration starter friskt.
2. **`tasks.md` idempotency rule** — hver T-ID må kun forekomme én gang på tværs af `## Tasks` + `## Done`. Tjek begge før du markerer done; dedupe hvis duplicate.
3. **`verification.md` skal følge table-schemaet** `| # | Criterion | Check | Status | Last output |`. Hvor det er muligt: gør `Check`-cellen til en eksekverbar kommando (`\`cd tests && node --test\``), ikke `manual`. `/verify` mekaniserer så pass'et.
4. **DONE-signalet er sidste ikke-tomme linje** — ren `DONE`, ingen tegnsætning. Stale DONE midt i filen ignoreres.
5. **Ralph kører med `--dangerously-skip-permissions`** — `.claude/settings.json` deny/ask-regler er dokumentation, ikke håndhævelse under loopet. Skriv ikke kode der prøver at "snyde" dem alligevel; rør ikke `.git`, `.claude`, `src/`, `dict-*.md` destruktivt.
6. **Engine-injektion er idempotent.** Kør altid replace-region mellem `@@ENGINE_START@@`/`@@ENGINE_END@@`-ankrene. Aldrig one-shot placeholders. Anker-kommentarerne flyttes til `src/index.src.html` når §6-strukturen er på plads.

**Når du markerer en bane færdig (har lavet meningsfulde ændringer):**
1. Kør test-suiten (unit + e2e).
2. Kør `/verify` for at opdatere `verification.md`-tabellen.
3. Marker task `[x]` og flyt til `## Done` (apply idempotency rule).
4. Hvis sidste ikke-tomme linje i `verification.md` er `DONE` og alle tasks er færdige: stop.

**Skift af verification.md-schema** (kritisk for denne iteration): Nuværende `verification.md` bruger `| # | Krav | Status | Reference |`. Skift kolonnerne til `| # | Criterion | Check | Status | Last output |`. Migrér eksisterende indhold til det nye schema som første task efter setup.

---

## 0. Nyt brand-navn: **Cipher Quest**

- Drop "I-A-Number" som public-facing navn. Behold mappe-navnet `i-a-number` for nu (vi flytter ikke repoet i denne iteration).
- Opdatér: `<title>`, top-bar-overskrift, win-screen, README hvis den findes, `CLAUDE.md`, `verification.md`, `loop.sh`, og e2e-test-filer.
- `localStorage`-keys migreres til nyt prefix:
  - `cipher-quest-progress`
  - `cipher-quest-lang`
  - `cipher-quest-name` (ny — se §3)
  - `cipher-quest-last` (ny — sidst spillede mode/level, til "Fortsæt")
- Skriv en lille `migrateLocalStorage()`-funktion der ved første load kopierer fra `i-a-number-*` til `cipher-quest-*` hvis nye keys ikke findes. Derefter sletter de gamle.

Pak-navnet "Begyndelsen" bevares — det er pakke-navn, ikke spil-navn.

---

## 1. Startmenu i stedet for direkte bane-load

Når spillet åbnes (og navn er sat — se §3), vis en menu, IKKE bane 1. Menuen erstatter den nuværende `loadLevel`-on-startup.

Menu-punkter (alle skal være med, lokaliseret i alle tre dicts):

| Canonical ID | Dansk | English | Deutsch | Beskrivelse |
|---|---|---|---|---|
| `mode.campaign` | Rejsen | The Journey | Die Reise | Curated kampagne (Begyndelsen-pakken, bane 1–8) |
| `mode.endless` | Tilfælde | Drift | Zufall | Procedurelt genererede baner. Sværhedsvælger: Let / Mellem / Svær |
| `mode.daily` | Dagens | Today's | Heutiges | Daglig udfordring, seedet på UTC-dato (`YYYY-MM-DD`). Én bane per dag. Vis "✓ Klaret" hvis dagens er løst. Vis streak-tæller. |
| `mode.continue` | Fortsæt | Continue | Fortsetzen | Kun synlig hvis `cipher-quest-last` er sat. Springer tilbage til seneste mode + bane. |

UX:
- Menuen er en fullscreen-modal med store, klikbare kort. Samme dark-theme.
- Top-bar (sprog-toggle, navn) er synlig på menuen.
- Bane-vælger-modalen (eksisterende) flyttes ind under "Rejsen" — den dukker først op når man har valgt kampagne-mode.
- Esc / "Tilbage til menu"-knap i HUD når man er i en bane.

---

## 2. Navne-indtastning

- Første gang spillet åbnes (ingen `cipher-quest-name` i localStorage): vis et modal-overlay over menuen med ét tekstfelt og en "OK"-knap.
- Validation: 1–16 tegn, trim whitespace. Tomt navn: knappen er disabled.
- Lokaliseret prompt-tekst: `ui.namePrompt` ("Hvad hedder du?" / "What's your name?" / "Wie heißt du?").
- Gem som `cipher-quest-name`.
- "Skift navn"-link i menu-footeren (`ui.changeName`).

Hvor navnet bruges (kun personalisering i UI — ikke leaderboard, ikke historik):
- Top-bar i menu: `ASTRID` (uppercase, lille).
- Win-screen: `{ui.wellDone}, {name}!` — `Flot klaret, Astrid!`
- HUD: navnet vises diskret over level-info.

---

## 3. Mål som tal på flag-celle (drop ord-repræsentationen)

Vigtig konceptuel ændring: vi viser ikke længere måltallet som ord nogen steder.

**Slet:**
- Funktionerne `numberToWord_da`, `numberToWord_en`, `numberToWord_de` og wrapperen `numberToWord`.
- "Numbers" sektionen i alle tre `.md` dict-filer.
- Numbers-tabellen i `INLINE_DICTS`.
- Tilhørende dict-sync-tests for Numbers-sektionen.
- HUD-linjen `{ui.goal}: ATTEN`.

**Tilføj:**
- Måltallet (digits) vises **inde i goal-cellen**, centreret, stort, bold, læseligt mod flag-baggrund.
- Goal-cellen får et checkered-flag-mønster som baggrund: 4×4 eller 5×5 sort/hvide kvadrater. Implementér enten med inline SVG eller CSS `linear-gradient`. Anbefaling: inline SVG som `background-image: url("data:image/svg+xml;utf8,...")` — skarp ved alle størrelser.
- Tallet på celle skal være tydeligt — fx hvid tekst med sort `text-stroke` / `text-shadow`, eller en halvgennemsigtig solid pille bag tallet.

HUD bliver så:
- Linje 1: `{name} — {ui.level} 3 {ui.of} 8 — {pack.beginning.name}`
- Linje 2: Stor — `{ui.iAm}: 12` (figurens tal)
- Linje 3: `{ui.moves}: 3 {ui.of} 9`

Goal-celle er nu den eneste kilde til måltal-info. Det er bevidst — det fokuserer barnets opmærksomhed på selve banen, ikke HUD.

---

## 4. Mindre lineære baner — flere løsninger

Dette er den vigtigste mekaniske ændring. Nuværende baner (både curated og random) har en tendens til præcis én sti. Det skal ændres.

### Curated levels (Begyndelsen-pakken)

Behold bane 1–3 som intro (én elegant sti er fint — pædagogik først). Bane 4–8 skal redesignes så de har **mindst 2 distinkte gyldige løsningsstier**, helst 3+.

Per bane i `verification.md`:
- ASCII-layout (uændret krav)
- **Alle** gyldige løsninger (ikke kun én)
- For hver: trækfølge + tal-progression
- Bekræft: alle slutter på `target` på goal-cellen inden for `maxMoves`

Justér `maxMoves` op hvor nødvendigt for at give plads til alternative ruter.

### Random generator (`genFromDSeed` / `genLevel`)

Redesign inde i `@@ENGINE_START@@` / `@@ENGINE_END@@`-regionen.

Konkrete ændringer:
- Reducér wall-density. Floors skal danne et mere åbent net.
- Generér en primær løsningssti som i dag, så **tilføj 1–2 sekundære stier** ved at:
  - Plante ekstra operator-celler langs alternative ruter
  - Sørge for at de sekundære stier også løser ligningen
- Ny generator-parameter `minSolutionPaths` (1 for Let, 2 for Mellem, 3 for Svær).
- Verificér ved at køre en solver (`solveLevel`) der enumererer **alle** gyldige stier — ikke kun finder én. Hvis genereret bane har færre stier end krævet: regenerér.
- Difficulty-mapping (eksponer i menuens "Tilfælde"-sværhedsvalg):
  - `easy`: 4×4, `minSolutionPaths=1`, max 6 ops
  - `medium`: 5×5, `minSolutionPaths=2`, max 8 ops
  - `hard`: 6×6, `minSolutionPaths=3`, max 10 ops

### Test

Tilføj ny unit-test i `tests/engine.test.mjs`:
- `solveLevel` skal kunne returnere **alle** løsninger (eller en tæller). Hvis det er performance-tungt: cap ved fx 10 og returnér tæller.
- Test: for hver curated level 4–8, asserter at antal løsninger ≥ 2.
- Test: 50 random `hard`-baner har alle ≥ 3 løsninger.

---

## 5. Deploy som statisk hjemmeside

- Entry-fil skal hedde `index.html` og ligge i repo-roden (efter build — se §6).
- Ingen absolutte stier, ingen `file://`-specifikke antagelser.
- Skal virke både ved dobbeltklik (lokal `file://`) OG når serveret fra en static host (Netlify, GitHub Pages, Cloudflare Pages).
- Ingen eksterne requests ved load. Alt inline. Dict `.md`-filer skal **ikke** kunne fetches af spillet — `INLINE_DICTS` er stadig eneste runtime-kilde.
- Tilføj `.nojekyll` i roden (i tilfælde af GitHub Pages).
- Tilføj simpel `netlify.toml` eller tilsvarende med correct Content-Type (kan undlades hvis blot index.html — Netlify klarer det selv).

---

## 6. Build-pipeline + obfuscation

Nu hvor `index.html` er deploy-target og kildekoden tidligere lå direkte i den, opdeler vi:

```
i-a-number/
├── src/
│   └── index.src.html      # readable source (det der før var i-a-number.html)
├── index.html              # BUILT artifact (committed, deploy-target)
├── build.mjs               # build script
├── package.json            # terser + javascript-obfuscator deps
├── dict-*.md               # uændret
├── tests/                  # uændret bortset fra path-opdateringer
├── CLAUDE.md
└── ...
```

### Build script (`build.mjs`)

- Læs `src/index.src.html`.
- Ekstrahér `<script>`-blokken.
- Kør gennem `terser` (mangle + compress, default settings).
- Kør derefter gennem `javascript-obfuscator` med **moderate** settings:
  - `stringArray: true`
  - `stringArrayEncoding: ['base64']`
  - `identifierNamesGenerator: 'hexadecimal'`
  - `controlFlowFlattening: false` (holder runtime acceptabel)
  - `deadCodeInjection: false`
  - `selfDefending: true`
  - `disableConsoleOutput: true`
- Minify `<style>`-blokken (cssnano eller simpel regex-stripper — let task).
- Indsæt resultatet i et HTML-template baseret på `src/index.src.html`, men med ny `<title>Cipher Quest</title>` og evt. `<meta>` til SEO.
- Output til repo-rod: `index.html`.

### `package.json` scripts

```json
{
  "scripts": {
    "build": "node build.mjs",
    "test": "cd tests && node --test",
    "test:e2e": "cd tests && node e2e-play.mjs && node e2e-mobile.mjs",
    "prebuild": "npm test"
  }
}
```

### Engine-anchors

`@@ENGINE_START@@` / `@@ENGINE_END@@` lever i `src/index.src.html`. Replace-region-mønstret arbejder altid mod source, ikke mod built artifact. Build køres til sidst.

### Tests

- Unit-tests kører mod `src/index.src.html` (læser ENGINE-regionen).
- E2E-tests kører mod `index.html` (den faktiske deploy-artifact). Sikrer at obfuscation ikke har knækket runtime. Eksponering af window-funktioner (`window.getLevel` etc.) skal overleve obfuscation — javascript-obfuscator's `reservedNames` config skal bruges, eller eksponer via en separat lille `<script>`-blok der ikke obfuskeres.

### Hvad obfuscation gør og ikke gør

Gør: stopper casual nysgerrige fra at læse banedata eller mekanik-logik direkte fra DevTools. Beskytter brand og banedesign mod copy-paste.

Gør ikke: stopper en dedikeret reverse-engineer. Det er accepteret trade-off. Hvis det viser sig utilstrækkeligt senere: opgradér til separat krypteret level-data eller flyt level-generation til en backend.

### Dokumenter i `CLAUDE.md`

Opdatér fil-tabellen og workflow-noterne:
- Redigér altid `src/index.src.html`, aldrig `index.html`.
- Kør `npm run build` før commit hvis runtime-ændringer.
- E2E-tests forventer en build kørt forinden.

---

## 7. Låste baner i kampagnen (Rejsen)

Indtil videre er alle 8 kampagne-baner umiddelbart spilbare. Det er forkert — progression giver kun mening hvis næste bane er en belønning.

- Initial state (intet i `cipher-quest-progress.completedLevels`): kun bane 1 er ulåst. Bane 2–8 er låst.
- Bane N er ulåst hvis: `N === 1` ELLER `level-${N-1}` er i `completedLevels`.
- Når en bane vindes: tilføj canonical ID til `completedLevels`, gem, og lås næste bane op med en lille visuel transition i bane-vælgeren.

### Bane-vælger UI (eksisterende modal, opdateret)

Bane-vælgeren skal nu altid kunne tilgås (fra "Rejsen"-mode) og viser alle 8 baner som kort:

| State | Visuel |
|---|---|
| Låst | Mørkere kort (`#1a1a24`), hængelås-ikon centreret, kort er ikke-klikbart (`cursor: not-allowed`), nummer + pak-navn nedtonet |
| Ulåst, ikke klaret | Normal kort-styling, klikbar, viser bane-nummer + lille preview af måltal (tal på lille flag-ikon) |
| Klaret | Grøn checkmark i hjørne, beholder klikbar (replay tilladt) |
| Aktuel (sidst åbnede) | Gul ramme oveni nuværende state |

Hængelås-ikonet implementeres som inline SVG (passer ind i pixel-art-stilen — se §9). Simpel padlock-glyph, samme æstetik som kaninen.

### Tests

- Unit-test: `isLevelUnlocked(levelId, progress)` returnerer korrekt for hver kombination.
- E2E-test: efter at vinde bane 1, er bane 2 klikbar; bane 3 er stadig låst.

---

## 8. Kanin-figur (erstatter cirkel-figuren)

Figuren er nu en pixel-art kanin med et lille flag der viser hendes nuværende tal. Erstatter den cremehvide cirkel-med-tal-indeni helt.

### Stil

- **Pixel-art SVG** — inline `<svg>` med `shape-rendering: crispEdges` og en pixel-grid bygget af `<rect>`-elementer (én rect per pixel-celle). Cirka 24×24 eller 32×32 pixel-grid.
- 16-bit-æstetik: begrænset palette (5–8 farver), tydelige sorte outline-pixels, simpel skygge.
- Crème/lys baggrundsfarve på selve kanin-kroppen (matcher den nuværende `#f0e8d8`-følelse), mørk outline.
- Kaninen fylder ~75% af cellestørrelsen, centreret.
- **Ingen eksterne assets** — alt skal være embedded SVG i `src/index.src.html`. Skal overleve obfuscation-pipelinen (renger pixel-rect-strukturen ikke vha. JS — det er statisk SVG i DOM).

### Flag med tal

- Lille flagstang stikker op fra kaninens pote eller ryg (designer-valg, vælg det der ser bedst ud i pixel-grid).
- Flag-fanen er solid farve (let kontrast til kroppen — fx blå eller rød), ikke checkered (checkered = goal-cellen, hold dem visuelt distinkte).
- Tallet på flaget rendres med pixel-style digit-glyphs. To muligheder, vælg den enkleste der ser ren ud:
  - **Mulighed A:** Render 0–9 som 10 små inline pixel-glyphs (4×6 eller 5×7 pixels hver), monteret som SVG-grupper. Skarpt og 100% on-stilen.
  - **Mulighed B:** SVG `<text>` med monospace-font + `text-rendering: optimizeLegibility` deaktiveret. Mindre arbejde, kompromisser pixel-stilen lidt.
- Tal opdateres når kaninen træder på operator-celle (eksisterende pulse-animation flyttes nu til flaget).

### Bevægelse: hop + retning

Kaninen har en `facing`-tilstand: `up | down | left | right`. Default: `right` ved spawn.

Logik per træk:
- **Samme retning som facing:** kun hop-animation. Squash-and-stretch + 10–20% løft. ~200ms total.
- **Anden retning end facing:** hop + rotation til ny facing. Rotation animeres samtidig med hoppet (CSS transform med rotate + translate). Hvis 180° vending: roter den korte vej (fx via mellem-90°-snap eller direkte med riktning-aware logik).
- Blokeret bevægelse (wall eller umulig division): lille rystende hop på stedet, ingen position- eller facing-ændring.

### Implementation hints

- Kaninen er én SVG-gruppe `<g id="bunny">` der positioneres via CSS `transform: translate(...) rotate(...)`.
- Position-transition: `transition: transform 200ms cubic-bezier(.5,1.8,.5,1)` (overshoot for hop-feel) + manuelt scale via keyframes for squash-stretch.
- Rotation-states som 4 diskrete værdier: 0°, 90°, 180°, 270°.
- Flaget kan være sit eget `<g id="bunny-flag">` der ikke roterer — så tallet altid kan læses (ellers står tallet på hovedet når kaninen vender ned). Alternativ: hele kaninen roterer, men flag-tekstens transform modregnes. Vælg det enkleste der virker.

### Acceptance

- Cirkel-figuren er helt fjernet fra koden (ingen `circle` med kreme-fill tilbage).
- Kaninen er pixel-art SVG, statisk i DOM.
- Flag viser current value, opdateres ved operator-trigger.
- Facing-state opdateres korrekt; rotation animerer kun ved retnings-skift.

---

## 9. Acceptance criteria

Opdatér `verification.md` med ny iteration-2 sektion. Hver criteria: ✅/❌ + fil-/linjereference.

1. `index.html` eksisterer i repo-rod, er den built/obfuskede version.
2. `src/index.src.html` eksisterer som readable source. Indeholder `@@ENGINE_START@@`/`@@ENGINE_END@@`.
3. `build.mjs` + `package.json` eksisterer. `npm run build` producerer `index.html` uden fejl.
4. Spillet åbner med en startmenu (ikke bane 1) når der findes et navn i localStorage. Menu indeholder 3–4 mode-kort (4 hvis "Fortsæt" har data).
5. Første-gangs-load uden navn viser navne-input-modal før menu.
6. `cipher-quest-name` gemmes og bruges i HUD + win-screen.
7. Måltallet vises som digits på goal-cellen med checkered-flag-baggrund. Ingen ord-repræsentation eksisterer i koden (`numberToWord_*` er væk).
8. Dict `.md`-filer har ingen "Numbers"-sektion. `INLINE_DICTS` har ingen `numbers`-key. Dict-sync-test opdateret og grøn.
9. Curated levels 4–8 har hver ≥ 2 dokumenterede gyldige løsninger i `verification.md`.
10. Random generator producerer baner med `minSolutionPaths`-garanti per difficulty. Unit-test bekræfter for 50 random `hard`-baner.
11. `localStorage`-migration fra `i-a-number-*` til `cipher-quest-*` er implementeret og idempotent.
12. Built `index.html`: åbner med dobbeltklik OG fungerer fra static host (test manuelt med `npx http-server .` eller tilsvarende — dokumentér output).
13. JS i built `index.html` er obfuskeret (`stringArray`, hex identifiers synlige i View Source).
14. Alle eksisterende unit-tests + e2e-tests grønne efter ændringer.
15. Bane-vælgeren viser låste baner med hængelås-ikon. Initial state: kun bane 1 er ulåst. Unit-test `isLevelUnlocked` dækker alle kombinationer.
16. E2E: efter at vinde bane 1, er bane 2 klikbar; bane 3 stadig låst.
17. Kanin-figuren (pixel-art SVG) er implementeret; cirkel-figuren er væk fra koden.
18. Kaninens flag viser current value og opdateres på operator-trigger.
19. Kaninen har facing-state; rotation animerer kun ved retnings-skift, ikke på hver bevægelse.

Når alle 19 er ✅: skriv `DONE` på sidste linje i `verification.md`.

---

## Eksekveringsrækkefølge

1. **Læs harness-dokumenterne først:** `docs/ralph-loop.md`, `CLAUDE.md`, `.claude/commands/verify.md`.
2. **Migrér `verification.md` til table-schemaet** `| # | Criterion | Check | Status | Last output |`. Behold eksisterende v3-resultater som kontekst-noter, men acceptance-tabellen skal følge det nye schema. Hver Check-celle skal være eksekverbar hvor muligt (fx `\`cd tests && node --test\``). Slet det stale `DONE` (vi har en ny iteration at gennemføre).
3. **Skriv ny `tasks.md`** med T-IDs T-100+ (start på et nyt nummer-bånd så v3-historikken ikke kolliderer). Følg idempotency-rule-formatet fra `docs/ralph-loop.md`.
4. **Setup struktur:** flyt `i-a-number.html` → `src/index.src.html`. Opret `build.mjs`, `package.json`, kør `npm install`.
4. **Lav build-pipelinen så den virker** med eksisterende kode (uændret indhold, bare flyttet). Sikr at `npm run build` producerer `index.html` der opfører sig identisk med originalen. E2E-test mod `index.html` skal være grøn før vi rører ved mekanik.
5. **Build-pipelinen virker på uændret indhold** (§6) — `npm run build` producerer `index.html` der opfører sig identisk med originalen. E2E mod `index.html` skal være grøn før vi rører ved mekanik. **Kør `/verify` her** — første pass mod nyt schema.
6. **Rens ord-repræsentationen ud** (§3) — funktioner, dict-entries, tests. Verificér intet er knækket.
7. **Goal-cellen** med flag + digits (§3 visuel).
8. **Navn-modal + storage** (§2).
9. **Startmenu** (§1) — implementér router/mode-switching.
10. **Lås kampagne-baner** (§7) — `isLevelUnlocked` + bane-vælger med hængelås-UI.
11. **Kanin-figur** (§8) — pixel-art SVG erstatter cirklen, flag + facing/hop-animation.
12. **Mindre lineære baner** (§4) — først curated redesign + verification, derefter generator-redesign + tests.
13. **Brand-rename til Cipher Quest** overalt (§0) + localStorage-migration.
14. **Deploy-finishing** (§5) — `.nojekyll`, manuel http-server-smoketest.
15. **Obfuscation tunes** (§6) — verificér e2e stadig grøn.
16. **Final `/verify`-pass** — alle 19 acceptkriterier grønne. Skriv `DONE` på sidste ikke-tomme linje i `verification.md`.

---

## Lockdown

- Ingen feature-creep ud over de specificerede punkter (§0–§8). Hvis noget er tvetydigt: vælg den enkleste tolkning der respekterer "rolig leg, aha-momenter, single-file deploy, stram mekanik".
- Bryd ikke dict-sync-disciplinen.
- Replace-region-mønstret skal stadig være idempotent.
- Følg `tasks.md` idempotency-rule. Anvend `/verify` for at opdatere `verification.md`-tabellen mekanisk.
- `verification.md`'s **sidste ikke-tomme linje** skal være ren `DONE` for at Ralph-loopet stopper. Skriv aldrig "DONE!" eller andre varianter.
- Ralph kører `--dangerously-skip-permissions` — `.claude/settings.json` rules er bypasset. Lad være med at gøre destruktive ting (`rm -rf src/`, force-push, slet `.git`) selvom rules ikke håndhæver det under loopet.

**START.**
