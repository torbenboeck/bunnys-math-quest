# I-A-Number — Plan

Et roligt, gridbaseret puzzle-spil. Spilleren *er* et heltal og transformeres af
operator-celler på vej mod målet. Tre sprog (da-DK default, en-US, de-DE).

## Fil-struktur (leverancer)

| Fil | Rolle |
|-----|-------|
| `i-a-number.html` | Hele spillet — inline CSS, JS, embedded dicts. Dobbeltklik-åbner. |
| `dict-da-dk.md` | Source of truth: dansk ordbog (UI + tal 0–100). |
| `dict-en-us.md` | Source of truth: amerikansk-engelsk ordbog. |
| `dict-de-de.md` | Source of truth: tysk ordbog. |
| `plan.md` | Dette dokument. |
| `tasks.md` | Ralph-loop checkliste. |
| `verification.md` | 12 acceptance criteria + playthrough per bane. |
| `loop.sh` | Ralph-loop driver. |

Synk-pligt: indholdet af de tre `.md` filer er indholds-identisk med
`INLINE_DICTS`-objektet i `i-a-number.html`. Begge genereres fra samme kilde,
og spillet kører en runtime sanity-check (`assertDictSync`) der sammenligner
`INLINE_DICTS[locale].numbers[n]` med `numberToWord(n, locale)` for n = 0..100.

## HTML-skelet

```
<!doctype html>
<html lang="da">
<head>
  <meta charset="utf-8">
  <meta name="viewport" ...>
  <title>I-A-Number</title>
  <style> /* dark theme, board grid, hud, modal, animationer */ </style>
</head>
<body>
  <div id="topbar">  <button #chooseLevelBtn>  <div #langToggle: DA · EN · DE>  </div>
  <div id="hud">     4 linjer (level/pack, goal-ord, jeg-er-tal, moves)        </div>
  <div id="board">   CSS-grid af celler; figur som absolut-positioneret cirkel </div>
  <div id="controls"><button #retryBtn>  <button #nextBtn>                     </div>
  <div id="overlay"> win / loss besked                                          </div>
  <div id="levelModal"> bane-vælger kort                                        </div>
  <script> ... </script>
</body>
</html>
```

## CSS-strategi

- `body { background:#0f0f1a }`, lys tekst, font `'Segoe UI', Tahoma, sans-serif`.
- Board: `display:grid` med `grid-template-columns: repeat(N, var(--cell))`.
- HUD/controls/topbar: flexbox.
- Figur: absolut-positioneret cirkel oven på board, `transform: translate(...)`
  med `transition: transform 200ms ease-out`.
- Animationer via CSS-klasser der tilføjes/fjernes: `.pulse` (tal), `.flash-red`
  (blokeret division), `.win-pulse` (goal + figur), overlay `.show`.
- Pastelfarver, ingen primærfarver. Cellefarver per spec.

## JS-arkitektur

```
INLINE_DICTS         // { "da-DK":{locale,nativeName,ui{},numbers{}}, en-US, de-DE }
LEVEL_PACKS          // [{ id:"beginning", levels:[ {gridSize, layout, startValue, target, maxMoves}, x8 ] }]

numberToWord_da(n)   // 0..100, vigesimal "enhed+og+tier", "en" i sammensætning
numberToWord_en(n)   // 0..100, "tens-units" med bindestreg
numberToWord_de(n)   // 0..100, vigesimal "Einheit+und+Zehner", "ein" i sammensætning
numberToWord(n,loc)  // dispatcher
t(key)               // slår UI-string op i aktiv locale
setLanguage(locale)  // skifter sprog, opdaterer DOM, gemmer i localStorage, BEVARER level-state

gameState = {
  packIndex, levelIndex, level,          // aktuel bane
  px, py, value, moves,                  // figurens position, tal, træktæller
  spent,                                 // Set("x,y") af brugte operator-celler
  status: "playing" | "won" | "lost",
  locale
}

loadLevel(packIndex, levelIndex)  // parser layout -> grid, sætter start, nulstiller spent/moves
render()                          // tegner board, figur, hud ud fra gameState
handleInput(dx,dy)                // bevægelse: wall/divisions-blok, op-trigger, win/lose check
tryMove(dx,dy)                    // ren regel-logik (testbar)
checkWin()                        // position == goal AND value === target
checkLose()                       // moves >= maxMoves uden win
saveProgress() / loadProgress()   // localStorage "i-a-number-progress"
openLevelModal() / renderLevelModal()
```

Celletyper i layout-tokens: `S`=start, `G`=goal, `#`=wall, `.`=floor,
`+N`/`-N`/`*N`/`/N`=operator (vises som `+`,`−`,`×`,`÷`). Operator-celler er
one-shot; koordinatet lægges i `spent` ved trigger. `÷N`-trin blokeres (intet
move forbruges, rødt blink) hvis `value % N !== 0`.

## 8 baner (ASCII — `.`floor `#`wall `S`start `G`goal, ops literal)

### Bane 1 — 4×4, start 2, mål 6, max 6 (Intro +/−)  →  2 +3 +1 = 6
```
S  +3 #  .
.  .  +1 .
#  -2 .  G
.  .  .  .
```

### Bane 2 — 4×4, start 3, mål 12, max 7 (Intro ×)  →  3 ×2 ×2 = 12
```
S  ×2 .  .
.  .  .  ×3
.  .  ×2 .
.  .  .  G
```

### Bane 3 — 5×5, start 1, mål 10, max 8 (Mix +/×)  →  1 +4 ×2 = 10
```
S  .  +4 .  .
.  #  .  #  .
.  .  .  .  ×2
#  +3 #  .  G
.  .  .  .  .
```

### Bane 4 — 5×5, start 4, mål 18, max 9 (Gangetabel 3)  →  (4 +2) ×3 = 18
```
S  .  .  .  .
.  #  #  #  .
+2 .  .  .  .
.  #  #  #  ×3
.  .  .  .  G
```

### Bane 5 — 5×5, start 8, mål 2, max 9 (Intro ÷)  →  8 ÷2 ÷2 = 2
```
S  .  ÷3 .  .
.  #  #  #  .
÷2 .  .  .  .
.  #  #  #  ÷2
.  .  .  .  G
```
`÷3` er en blokerende fælde (8 og 4 er ikke delelige med 3).

### Bane 6 — 5×5, start 2, mål 20, max 10 (Mix × og +)  →  (2 +3) ×4 = 20
```
S  .  .  .  .
+3 #  #  #  .
.  .  .  .  .
.  #  #  #  ×4
.  .  .  .  G
```

### Bane 7 — 6×6, start 5, mål 15, max 11 (Sti-planlægning)  →  5 ×2 +5 = 15
```
S  .  .  #  .  .
#  #  ×2 .  .  .
.  .  #  #  .  #
.  -3 .  #  +5 .
.  #  .  #  #  .
.  .  .  .  .  G
```

### Bane 8 — 6×6, start 3, mål 30, max 12 (Mester)  →  ((3 ×2) +4) ×3 = 30
```
S  ×2 .  .  #  .
#  #  #  .  .  .
.  .  .  +4 .  #
.  ÷2 #  #  .  .
.  .  .  #  ×3 .
#  .  .  .  .  G
```
`÷2` er en fælde-celle off-path.

Hver bane er designet så operator-sættet tvinger én værdi-progression
(ingen alternativ kombination af ops rammer målet), og den korteste sti der
rammer alle nødvendige ops ligger inden for `maxMoves`.

## Test-strategi

1. **Build-time solver** (`_build.js`, midlertidig): BFS over tilstand
   `(x, y, value, spent)` op til `maxMoves`. For hver bane rapporteres:
   løsbar? korteste trækfølge, værdi-progression, og mængden af distinkte
   triggerede operator-sæt blandt ALLE vindende stier (≤ maxMoves). Hvis kun
   ét operator-sæt vinder → løsningen er entydig.
2. **Sync-check**: build-scriptet genererer både `.md` filerne og
   `INLINE_DICTS` literalen fra samme data; runtime `assertDictSync` bekræfter.
3. **numberToWord sanity**: build-scriptet udskriver ordene for testtallene
   (0,1,6,10,12,15,18,20,30,57,89,100) per sprog; gengivet i verification.md #6.
4. **Manuelt browser-tjek** dokumenteret i verification.md: DA→`SEKS`,
   EN→`SIX`, DE→`SECHS` på bane 1.

---

# v2 — Kampagne + Uendelig (revideret efter brugerfeedback)

Brugerfeedback: banerne var for nemme og flade, nogle operatorer kunne ikke nås
(strandede bag målet), og spillet bør stige langsomt i sværhed og kunne fortsætte
"næsten i det uendelige" med voksende grid (op til 12×12) — og fungere på mobil.

## Beslutninger (godkendt)
- **Hybrid struktur:** 12 håndlavede/kuraterede kampagnebaner + **uendelig mode**
  der genererer nye, verificerede baner fra bane 13 og frem.
- **Råderum:** grid, måltal og maxMoves justeres frit.
- **Løsninger:** bane 1-6 har én tvunget løsning (lærer mekanik); 7-12 er mere
  åbne med vindende, ikke-oplagte stier. (Verificeret: 1-7 + 12 = 1 løsning, 8-11 = 3-8.)
- **Måltal cappet 0-100:** sværhed kommer fra gridstørrelse, antal/rækkefølge af
  operationer, ÷-gates, sti-længde og stramme træk-budgetter — IKKE store tal.
  Dermed forbliver `numberToWord`/ordbøgerne 0-100 og målet er altid et ord barnet kan læse.
- **Mobil:** responsivt bræt (celler skaleres til viewport), swipe på brættet +
  on-screen pile-pad, tastatur virker stadig på desktop.

## Delt motor (ren, DOM-fri, injiceret via `_build.js` → `toString`)
- `solveLevel(level, {stopFirst})` — BFS over `(x, y, value, spent)`. Returnerer
  `{solvable, minMoves, solutionCount}`. Samme regler som spillets `move()`.
- `generateCore(params, seed)` — *konstruér-og-verificér*: selvundgående sti
  start→mål, operatorer lægges langs stien så værdien vandrer til målet (÷ kun når
  deleligt), derefter vægge + fristende lokkedue-operatorer, `reachableCleanup`
  fjerner enhver strandet operator, og `solveLevel` bekræfter løsbarhed + at der
  ikke findes en billig genvej. Deterministisk pr. `seed`.
- `endlessParams(e)` → `generateEndless(e)` = `generateCore(endlessParams(e), seed(e))`.
  Skala: grid `7→12` (+1 pr. ~4), ops `4→7`, lokkeduer `2→5`, slack `+3→+1`.

## Data
- **Kampagne 1-6:** håndlavede literaler (forced lessons), maxMoves = minMoves+2.
- **Kampagne 7-12:** genereret offline i `_build.js` via deterministisk seed-søgning
  i target/move-bånd, frosset som literal `CAMPAIGN`-data i HTML'en.
- **Uendelig 13+:** genereres i browseren ved load (cachet pr. index).

## Persistens (revideret)
`i-a-number-progress` = `{ campaignCompleted:[...], endlessReached:int, current:{mode,index} }`.
Bane-vælger: 12 kampagne-kort (✓/🔒/aktuel) + en `∞ UENDELIG`-knap der hopper til
spillerens uendelige front.

## v2 test-strategi
1. `_build.js`: verificér alle 12 kampagnebaner (solvable, minMoves, solutionCount)
   og stress-test generatoren e=0..80 (alle solvable, gridfordeling).
2. `_verify.js` (kørt, derefter slettet): udtræk motor+data fra **den leverede HTML**,
   tjek (a) `.md` ↔ `INLINE_DICTS` ↔ `numberToWord` sync, (b) hver kampagne + udvalgte
   uendelige baner løses af den leverede motor OG vindes via en tro kopi af `move()`,
   (c) ingen strandede operatorer (flood-fill), (d) target≤100, grid≤12, determinisme.
   Resultat: **0 problemer**.
3. `_build.js` beholdes som vedligeholdbar kilde for motor + data + ordbøger.

---

# v3 — Tre modes, fuldt procedural (revideret efter brugerfeedback)

Brugerønske: drop de kuraterede baner; campaign skal være uendelig med løbende
oplåsning og hukommelse; tilføj en preset-mode (vælg specifik sværhed) og en
random-mode (tilfældig sværhed, valgbart minimum).

## Beslutninger (godkendt)
- **100% procedural — ingen håndlavede/kuraterede baner.** Ét sværhedstal `d` styrer alt.
- `difficultyParams(d)`: blød start (d=1: 4×4, én `+`, 0 lokkeduer) → palette
  `+` → `+×` → `+−×` → `+−×÷`, grid 4×4→12×12 (cap), ops 1→7, lokkeduer 0→5, slack +3→+1.
- **Tre modes** (mode-hub bag MENU):
  - **Campaign** — `d = 1..∞`, klar `d` → lås `d+1` op, husker hvor du er. Deterministisk pr. `d`.
  - **Preset** — gitter 1..36, fri adgang til en specifik sværhedsgrad (samme deterministiske bane).
  - **Random** — frisk bane på tilfældig `d ≥ minimum` (minimum sættes i hub'en).
- Måltal forbliver 0-100; sværhed via grid/ops/rækkefølge/sti/budget.

## Motor (uændret princip, udvidet)
`solveLevel` + `generateCore(params, seed)` (nu palette-bevidst, `reachableCleanup`
fjerner strandede ops). `detSeed(d)` → `genFromDSeed(d, seed)` → `genLevel(d)`
(deterministisk). Random i HTML: `makeRandomRef()` bruger `Math.random`-seed.
Motoren injiceres i HTML via `_build.js` → `toString` (ingen `CAMPAIGN`-literal mere).

## Persistens (v3)
`i-a-number-progress` = `{ mode, campaignReached, campaignCurrent, presetCurrent, randomMin, randomRef:{d,seed} }`.

## Test (v3, harness mod leveret HTML — derefter slettet)
- Campaign/preset `d=1..50` + 300 random baner: alle solvable, alle vundet via tro
  `move()`-replay, 0 strandede operatorer, targets ∈ [2,100], grid ∈ [4,12].
- `.md` ↔ `INLINE_DICTS` ↔ `numberToWord` sync (nye mode-keys) = 0 mismatches.
- Determinisme + blød d=1. Script parser rent. **Resultat: 0 problemer.**
