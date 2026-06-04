import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extractEngine, bfsPath, replay, strandedOps } from './helpers.mjs';

const E = extractEngine();
const {
  INLINE_DICTS, solveLevel, genLevel, genFromDSeed, difficultyParams,
  CAMPAIGN_LEN, genCampaignLevel, campaignParams, genEndlessLevel, endlessParams,
  genDailyLevel, isLevelUnlocked, scoreLevel, genQuizQuestion, quizAnswer,
  quizCategory, quizDifficulty
} = E;
const ADD = [{op:'+'}];   // common category shorthands for tests
const SUBADD = [{op:'+'},{op:'-'}];

/* ---------------- points score (A1) ---------------- */
test('scoreLevel — deterministic base + efficiency + streak', () => {
  // base 100 + 40*(maxMoves-moves) + 50*(streak-1)
  assert.deepEqual(scoreLevel({ maxMoves: 6, moves: 6, streak: 1 }).total, 100);          // no efficiency, no streak
  assert.equal(scoreLevel({ maxMoves: 6, moves: 4, streak: 1 }).efficiency, 80);           // 2 moves under * 40
  assert.equal(scoreLevel({ maxMoves: 6, moves: 6, streak: 3 }).streak, 100);              // 50*(3-1)
  assert.equal(scoreLevel({ maxMoves: 6, moves: 4, streak: 3 }).total, 100 + 80 + 100);    // all three
  // pure: same inputs → same output
  assert.deepEqual(scoreLevel({ maxMoves: 5, moves: 3, streak: 2 }), scoreLevel({ maxMoves: 5, moves: 3, streak: 2 }));
});
test('scoreLevel — gentler star thresholds apply ONLY to early campaign levels', () => {
  // 3 of 4 moves used = ratio 0.75. Early (campaign 1-3): 0.75 <= 0.75 → 3 stars.
  // Main (level 4+, endless, daily): 0.75 > 0.60 but <= 0.85 → 2 stars.
  assert.equal(scoreLevel({ maxMoves: 4, moves: 3, streak: 1, early: true }).stars, 3, 'early: 3/4 moves = 3★');
  assert.equal(scoreLevel({ maxMoves: 4, moves: 3, streak: 1, early: false }).stars, 2, 'main: 3/4 moves = 2★');
  // a tight solve is 3★ in both; a loose solve is never 3★ on a main level
  assert.equal(scoreLevel({ maxMoves: 10, moves: 5, streak: 1, early: false }).stars, 3, 'main: half the budget = 3★');
  assert.equal(scoreLevel({ maxMoves: 4, moves: 4, streak: 1, early: true }).stars, 1, 'early: full budget = 1★');
});

/* ---------------- goal/special quiz (iter 12) ---------------- */
test('genQuizQuestion — deterministic, well-formed, answer pinned to target', () => {
  const T = 7;
  const q = genQuizQuestion('2,3', 0, 9, SUBADD, T, 12345);
  assert.deepEqual(genQuizQuestion('2,3', 0, 9, SUBADD, T, 12345), q, 'same inputs → same question');
  assert.ok(q.options.length >= 3 && q.options.length <= 4, '3–4 options');
  assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length, 'correctIndex in range');
  assert.equal(new Set(q.options).size, q.options.length, 'options are distinct');
  assert.ok(q.options.every(o => Number.isInteger(o) && o >= 0), 'options are non-negative integers');
  assert.equal(q.options[q.correctIndex], T, 'the correct option EQUALS the target');
  const [a, sym, b] = q.text.split(' ');
  const op = sym === '×' ? '*' : sym === '÷' ? '/' : sym;
  assert.equal(quizAnswer(+a, +b, op), T, 'the displayed expression evaluates to the target');
});
test('genQuizQuestion — answer === target across many categories/effLevels/targets', () => {
  const cats = [ADD, SUBADD, [{op:'*',n:3}], [{op:'*',n:2},{op:'+'}], [{op:'/',n:2},{op:'-'}]];
  for(const cat of cats){
    for(const L of [7, 25, 70]){
      for(let T = 2; T <= 100; T++){
        const q = genQuizQuestion('1,1', 0, L, cat, T, T * 31 + L);
        assert.equal(q.options[q.correctIndex], T, `cat ${JSON.stringify(cat)} L${L} T${T}: correct option = target`);
        const [a, sym, b] = q.text.split(' ');
        const op = sym === '×' ? '*' : sym === '÷' ? '/' : sym;
        assert.equal(quizAnswer(+a, +b, op), T, `cat ${JSON.stringify(cat)} L${L} T${T}: expression = target`);
      }
    }
  }
});
test('genQuizQuestion — retries regenerate a fresh question (still answering target)', () => {
  const T = 12;
  const attempts = [0, 1, 2, 3].map(att => genQuizQuestion('1,1', att, 30, SUBADD, T, 999));
  assert.ok(new Set(attempts.map(q => q.text)).size >= 2, 'not all attempts produce the identical question');
  for(const q of attempts) assert.equal(q.options[q.correctIndex], T, 'every retry still answers the target');
});
test('quizCategory — derived from the level operator cells (+/- collapse; ×/÷ keep the operand)', () => {
  const L = { layout:[['S','+3','-2','G'],['*3','.','/2','.'],['*3','.','.','.'],['.','.','.','.']] };
  const cat = quizCategory(L);
  const keys = cat.map(c => (c.op==='*'||c.op==='/') ? c.op+c.n : c.op).sort();
  assert.deepEqual(keys, ['*3','+','-','/2'], 'one entry per +/-, and per distinct ×n/÷n');
});
test('genQuizQuestion — uses the level category: a ×3 level yields ×3 questions when expressible', () => {
  const cat = [{op:'*',n:3}];
  const q = genQuizQuestion('0,0', 0, 20, cat, 12, 7);   // 12 = 4 × 3
  assert.equal(q.text.split(' ')[1], '×', 'uses multiplication');
  assert.equal(q.text.split(' ')[2], '3', 'multiplier is the level operand (3)');
  assert.equal(q.options[q.correctIndex], 12, 'answers the target');
  assert.equal(q.fallback, false, 'in-band → not a fallback');
});
test('genQuizQuestion — addition fallback when the category cannot express the target', () => {
  // a ×3-only level with a prime/indivisible target → must fall back to addition, still answering it.
  const q = genQuizQuestion('0,0', 0, 20, [{op:'*',n:3}], 7, 7);
  assert.equal(q.fallback, true, 'fallback flag set when the category cannot express the target');
  assert.equal(q.text.split(' ')[1], '+', 'fallback uses addition');
  assert.equal(q.options[q.correctIndex], 7, 'fallback still answers the target exactly');
});
test('quizDifficulty — per-mode mapping (spec table)', () => {
  assert.equal(quizDifficulty({mode:'campaign', n:37}), 37, 'campaign → level number');
  assert.equal(quizDifficulty({mode:'endless', diff:'easy'}), 7, 'endless Let → ~L7');
  assert.equal(quizDifficulty({mode:'endless', diff:'medium'}), 25, 'endless Mellem → ~L25');
  assert.equal(quizDifficulty({mode:'endless', diff:'hard'}), 70, 'endless Svær → ~L70');
  assert.equal(quizDifficulty({mode:'daily'}), 25, 'daily → ~L25');
});
test('solveLevel — mystery specials are ignored (no effect on solvability/minMoves)', () => {
  const base = { gridSize:4, startValue:3, target:5, maxMoves:10, layout:[
    ['S','+2','G','.'],
    ['.','.','.','.'],
    ['.','.','.','.'],
    ['.','.','.','.']], specials:[] };
  const r0 = solveLevel(base, {});
  assert.ok(r0.solvable && r0.minMoves === 2, 'base S→+2→G = 2 moves');
  const withMystery = { ...base, specials:[{type:'bonus', x:3, y:3, offPath:true},{type:'flavor', x:0, y:3, offPath:true, variant:'forest'}] };
  const r1 = solveLevel(withMystery, {});
  assert.equal(r1.minMoves, r0.minMoves, 'mystery (off-path) specials do not change minMoves');
});
test('solveLevel — teleport is modeled (relocates to its pair on entry)', () => {
  // the goal is sealed except via the teleport pair (1,0)<->(1,2)
  const tlvl = { gridSize:3, startValue:5, target:5, maxMoves:8, layout:[
    ['S','.','#'],
    ['#','#','#'],
    ['#','.','G']],
    specials:[{type:'teleport', x:1, y:0, x2:1, y2:2}] };
  assert.equal(solveLevel({...tlvl, specials:[]}, {}).solvable, false, 'without teleport the goal is sealed off');
  const r = solveLevel(tlvl, {});
  assert.ok(r.solvable, 'teleport opens the route to the sealed goal');
  assert.equal(r.minMoves, 2, 'S→(1,0)[jump→(1,2)]→G = 2 moves');
});
test('generator — specials: none on campaign 1–9, eligible types accumulate by band, campaign-only', () => {
  const salt = 12345;
  const types = (L) => (L.specials || []).map(s => s.type);
  for(let n = 1; n <= 9; n++) assert.equal((genCampaignLevel(n, salt).specials || []).length, 0, `level ${n}: no specials`);
  // flavor introduced 10–15; only flavor eligible there
  for(let n = 10; n <= 15; n++) for(const t of types(genCampaignLevel(n, salt))) assert.equal(t, 'flavor', `level ${n}: only flavor eligible`);
  // by level 16+ bonus/teleport become eligible; collect across a band to prove accumulation
  let sawBonusOrTele = false, sawHint = false;
  for(let n = 16; n <= 40; n++){ const ts = types(genCampaignLevel(n, salt)); if(ts.some(t => t==='bonus'||t==='teleport')) sawBonusOrTele = true; if(ts.includes('hint')) sawHint = true; }
  assert.ok(sawBonusOrTele, 'point-bonus/teleport appear from level 16');
  for(let n = 16; n <= 25; n++) assert.ok(!types(genCampaignLevel(n, salt)).includes('hint'), `level ${n}: hint not yet eligible (<26)`);
  for(let n = 26; n <= 50; n++) if(types(genCampaignLevel(n, salt)).includes('hint')) sawHint = true;
  assert.ok(sawHint, 'hint appears from level 26');
  // count cap 1–2; endless/daily get no specials
  for(let n = 10; n <= CAMPAIGN_LEN; n++) assert.ok((genCampaignLevel(n, salt).specials || []).length <= 2, `level ${n}: ≤2 specials`);
  for(const diff of ['easy','medium','hard']) assert.equal((genEndlessLevel(diff, 999).specials || []).length, 0, `endless ${diff}: no specials`);
  assert.equal((genDailyLevel('2026-06-01').specials || []).length, 0, 'daily: no specials');
});
test('generator — special levels stay solvable AND the goal quiz answers to level.target', () => {
  const salt = 777;
  for(let n = 4; n <= 80; n++){
    const L = genCampaignLevel(n, salt);
    assert.ok(solveLevel(L, { stopFirst:true }).solvable, `level ${n} solvable with specials present`);
    // mystery specials sit off the path on reachable floor; teleport endpoints are operator-free floor
    for(const s of (L.specials || [])){
      assert.equal(L.layout[s.y][s.x], '.', `level ${n} special @${s.x},${s.y} sits on plain floor`);
      if(s.type === 'teleport') assert.equal(L.layout[s.y2][s.x2], '.', `level ${n} teleport pair on floor`);
    }
    // the goal quiz (category from the level's operators) answers to level.target
    const q = genQuizQuestion('goal', 0, quizDifficulty({mode:'campaign', n}), quizCategory(L), L.target, L.quizSeed);
    assert.equal(q.options[q.correctIndex], L.target, `level ${n}: goal quiz correct option = target (${L.target})`);
  }
});
test('generator — detour budget: base maxMoves covers the solve; off-path specials are never required (§H)', () => {
  const salt = 4242;
  for(let n = 4; n <= 80; n++){
    const L = genCampaignLevel(n, salt);
    const r = solveLevel(L, { stopFirst:true });
    assert.ok(r.solvable && r.minMoves <= L.maxMoves, `level ${n}: maxMoves ${L.maxMoves} covers the optimal solve (${r.minMoves})`);
    // removing the off-path (mystery) specials must NOT change the solve — they are bonus, not required
    const teleOnly = { ...L, specials: (L.specials || []).filter(s => s.type === 'teleport') };
    assert.equal(solveLevel(teleOnly, { stopFirst:true }).minMoves, r.minMoves, `level ${n}: off-path specials do not affect the solve (winnable while ignoring them)`);
  }
});
test('generator — BONUS specials never required; ROUTE (teleport) may be (Path A / review F2)', () => {
  // Replacing every BONUS special (mystery: bonus/hint/flavor) with floor — while keeping ROUTE
  // specials (teleport) in place — must leave the level solvable within maxMoves. Teleport (ROUTE)
  // is allowed to be required by design, so we deliberately do NOT assert teleport-free solving.
  let checkedBonus = 0;
  for(const salt of [1, 12345, 4242]){
    for(let n = 4; n <= CAMPAIGN_LEN; n++){
      const L = genCampaignLevel(n, salt);
      if(!(L.specials || []).some(s => s.type !== 'teleport')) continue;   // only levels carrying BONUS cells
      checkedBonus++;
      // F4: prove a BONUS-AVOIDING route exists — turn every BONUS coordinate into a wall (so the
      // solver cannot route through it) and keep ROUTE specials (teleport). Merely deleting the
      // metadata would leave the cell as floor and pass even if the only route crossed it (where the
      // runtime would force the bonus quiz). Walling it proves the win never requires a BONUS cell.
      const lay = L.layout.map(r => r.slice());
      for(const s of (L.specials || [])) if(s.type !== 'teleport' && lay[s.y][s.x] === '.') lay[s.y][s.x] = '#';
      const bonusFree = { ...L, layout: lay, specials: (L.specials || []).filter(s => s.type === 'teleport') };
      const r = solveLevel(bonusFree, { stopFirst:true });
      assert.ok(r.solvable && r.minMoves <= L.maxMoves,
        `campaign ${n} (salt ${salt}): a BONUS-avoiding route solves within maxMoves ${L.maxMoves} (solvable=${r.solvable}, minMoves=${r.minMoves})`);
    }
  }
  assert.ok(checkedBonus > 0, 'the sweep actually exercised levels that carry BONUS specials');
});
test('generator test harness — the BONUS-as-walls invariant has teeth (review F4 negative case)', () => {
  // A 1-cell corridor whose ONLY route from S to G passes through a BONUS cell at (1,0). At runtime
  // that would force the bonus quiz to win — exactly the case the strengthened invariant must reject.
  const L = { gridSize:3, startValue:5, target:5, maxMoves:6, quizSeed:1,
    specials:[{ id:0, type:'bonus', x:1, y:0, offPath:false, pts:0 }],
    layout:[['S','.','G'],['#','#','#'],['#','#','#']] };
  assert.ok(solveLevel({ ...L, specials:[] }, { stopFirst:true }).solvable, 'baseline: the corridor solves when the bonus cell is plain floor (value-neutral)');
  const lay = L.layout.map(r => r.slice()); lay[0][1] = '#';   // wall off the only BONUS coordinate
  assert.equal(solveLevel({ ...L, layout:lay, specials:[] }, { stopFirst:true }).solvable, false,
    'BONUS-as-walls severs the only route → a BONUS-required level is correctly flagged unsolvable');
});
test('generator — every campaign level requires >=1 operator activation (12.1 #2)', () => {
  // No operator-avoiding winning route may exist: model operator cells as walls and assert the goal is
  // NOT reachable with value===target (which would mean a zero-operator win, i.e. start===target plus a
  // route around all operators). ROUTE specials (teleport) kept.
  const opRe = /^[+\-*/]\d+$/;
  function opFreeWinnable(L){
    const N = L.gridSize, lay = L.layout.map(r => r.slice());
    for(let y=0;y<N;y++)for(let x=0;x<N;x++) if(opRe.test(lay[y][x])) lay[y][x] = '#';
    return solveLevel({ ...L, layout:lay, specials:(L.specials||[]).filter(s => s.type==='teleport') }, { stopFirst:true }).solvable;
  }
  for(const salt of [1, 2, 3, 12345]) for(let n=1;n<=CAMPAIGN_LEN;n++){
    const L = genCampaignLevel(n, salt);
    assert.ok(!opFreeWinnable(L), `campaign ${n} (salt ${salt}) winnable without an operator (start=${L.startValue} target=${L.target})`);
  }
});
test('generator test harness — the operator-required check has teeth (12.1 #2 negative)', () => {
  // start===target with an operator placed OFF the only route: a player can reach the goal without ever
  // activating an operator, so the value never changes and the win is "free". The guard must catch this.
  const opRe = /^[+\-*/]\d+$/;
  const bad = { gridSize:3, startValue:5, target:5, maxMoves:6, quizSeed:1, specials:[],
    layout:[['S','.','G'],['+2','.','.'],['#','#','#']] };
  assert.ok(solveLevel(bad, { stopFirst:true }).solvable, 'baseline: the level solves');
  const lay = bad.layout.map(r => r.slice());
  for(let y=0;y<3;y++)for(let x=0;x<3;x++) if(opRe.test(lay[y][x])) lay[y][x] = '#';
  assert.ok(solveLevel({ ...bad, layout:lay }, { stopFirst:true }).solvable,
    'an operator-avoiding win exists (start===target) → the operator-required guard rejects this level');
});
test('quiz — re-seed per attempt varies the equation, answer still pinned to target (12.1 #5)', () => {
  const L = genCampaignLevel(20, 1);
  const texts = new Set();
  for(let a=0;a<5;a++){
    const q = genQuizQuestion('goal:1,1', a, quizDifficulty({ mode:'campaign', n:20 }), quizCategory(L), L.target, L.quizSeed);
    texts.add(q.text);
    assert.equal(q.options[q.correctIndex], L.target, `attempt ${a}: correct option equals the target`);
  }
  assert.ok(texts.size > 1, `expected >=2 distinct equations across 5 attempts, got ${texts.size}`);
});

/* ---------------- dictionaries ---------------- */
test('dictionaries — no Numbers section / numbers key remains', () => {
  for (const loc of Object.keys(INLINE_DICTS))
    assert.equal(INLINE_DICTS[loc].numbers, undefined, `${loc} should have no numbers key`);
  for (const f of ['dict-da-dk.md','dict-en-us.md','dict-de-de.md'])
    assert.ok(!/##\s*Numbers/.test(fs.readFileSync('../'+f,'utf8')), `${f} should have no Numbers section`);
});

test('dictionary sync — .md files match INLINE_DICTS (meta + ui)', () => {
  const files={'da-DK':'dict-da-dk.md','en-US':'dict-en-us.md','de-DE':'dict-de-de.md'};
  const parse=txt=>{const ui={};let meta={},sec='';for(const line of txt.split(/\r?\n/)){if(line.startsWith('## ')){sec=line.slice(3).trim();continue;}const m=line.match(/^\|\s*(.+?)\s*\|\s*(.*?)\s*\|$/);if(!m)continue;   /* value may be empty (e.g. ui.descEndless) */const k=m[1].trim(),v=m[2].trim();if(k==='key'||k.startsWith('---'))continue;if(sec==='Meta')meta[k]=v;else if(sec==='UI Strings')ui[k]=v;}return{meta,ui};};
  for (const loc of Object.keys(files)){
    const md=parse(fs.readFileSync('../'+files[loc],'utf8')), d=INLINE_DICTS[loc];
    assert.equal(md.meta.nativeName, d.nativeName, loc+' nativeName');
    for (const k of Object.keys(d.ui)) assert.equal(md.ui[k], d.ui[k], `${loc} ui ${k}`);
  }
});

test('UI key parity across locales', () => {
  const keys = JSON.stringify(Object.keys(INLINE_DICTS['da-DK'].ui).sort());
  for (const loc of ['en-US','de-DE'])
    assert.equal(JSON.stringify(Object.keys(INLINE_DICTS[loc].ui).sort()), keys, loc);
});

test('UI keys — required new keys present in all locales', () => {
  const need=['ui.modeCampaign','ui.modeEndless','ui.modeDaily','ui.modeContinue','ui.namePrompt','ui.changeName','ui.easy','ui.medium','ui.hard','ui.streak','ui.wellDone','ui.menu'];
  for (const loc of Object.keys(INLINE_DICTS))
    for (const k of need) assert.ok(INLINE_DICTS[loc].ui[k], `${loc} missing ${k}`);
});

/* ---------------- solver ---------------- */
test('solveLevel — simple solvable level', () => {
  const L={gridSize:3,startValue:2,target:5,maxMoves:5,layout:[['S','+3','G'],['.','.','.'],['.','.','.']]};
  const r=solveLevel(L,{stopFirst:true});
  assert.ok(r.solvable); assert.equal(r.minMoves,2);
});
test('solveLevel — unsolvable target', () => {
  const L={gridSize:3,startValue:2,target:99,maxMoves:6,layout:[['S','+3','G'],['.','.','.'],['.','.','.']]};
  assert.equal(solveLevel(L,{stopFirst:true}).solvable, false);
});
test('solveLevel — division blocks non-divisible (÷3 on 8 is impassable)', () => {
  const ok={gridSize:3,startValue:8,target:4,maxMoves:4,layout:[['S','/2','G'],['#','#','#'],['#','#','#']]};
  assert.ok(solveLevel(ok,{stopFirst:true}).solvable, '8/2=4 should pass');
  const bad={gridSize:3,startValue:8,target:4,maxMoves:4,layout:[['S','/3','G'],['#','#','#'],['#','#','#']]};
  assert.equal(solveLevel(bad,{stopFirst:true}).solvable, false);
});
test('solveLevel — operator is one-shot', () => {
  const L={gridSize:3,startValue:1,target:11,maxMoves:8,layout:[['S','+5','G'],['#','#','#'],['#','#','#']]};
  assert.equal(solveLevel(L,{stopFirst:true}).solvable, false);
  const L2={gridSize:3,startValue:1,target:6,maxMoves:8,layout:[['S','+5','G'],['#','#','#'],['#','#','#']]};
  assert.ok(solveLevel(L2,{stopFirst:true}).solvable);
});
test('solveLevel — counts multiple distinct solution paths', () => {
  // 2 -> 6 either via *3 (down route) or +4 (right route): two distinct winning operator-sets
  const L={gridSize:3,startValue:2,target:6,maxMoves:6,layout:[
    ['S','+4','.'],
    ['*3','.','.'],
    ['.','.','G']]};
  const r=solveLevel(L,{});
  assert.ok(r.solvable);
  assert.ok(r.solutionCount>=2, `expected >=2 distinct solutions, got ${r.solutionCount}`);
  const r1=solveLevel(L,{stopFirst:true});
  assert.equal(r1.solutionCount,1, 'stopFirst returns after first');
  const re=solveLevel(L,{enough:1});
  assert.equal(re.solutionCount,1, 'enough:1 stops at one');
});

/* ---------------- campaign generator ---------------- */
test('campaign — 100 levels solvable, winnable, no stranded ops, valid ranges', () => {
  assert.equal(CAMPAIGN_LEN, 100);
  for (let n=1; n<=CAMPAIGN_LEN; n++){
    const L=genCampaignLevel(n, 12345);
    assert.ok(L.gridSize>=4 && L.gridSize<=12, `n${n} grid ${L.gridSize}`);
    assert.ok(L.target>=2 && L.target<=100, `n${n} target ${L.target}`);
    assert.ok(solveLevel(L,{stopFirst:true}).solvable, `n${n} solvable`);
    assert.equal(strandedOps(L), 0, `n${n} stranded`);
    const path=bfsPath(L); assert.ok(path, `n${n} path`);
    assert.equal(replay(L,path).status, 'won', `n${n} replay won`);
  }
});
test('campaign — deterministic per (n, salt); re-rolls with new salt', () => {
  assert.equal(JSON.stringify(genCampaignLevel(7,99)), JSON.stringify(genCampaignLevel(7,99)));
  assert.notEqual(JSON.stringify(genCampaignLevel(7,99)), JSON.stringify(genCampaignLevel(7,1000)));
});
test('campaign — multi-path bands have >=2 solutions (gentle start single-path)', () => {
  let fails=0, checked=0;
  for (let n=1; n<=CAMPAIGN_LEN; n++){
    if((campaignParams(n).minSolutionPaths||1) < 2) continue;
    checked++;
    const r=solveLevel(genCampaignLevel(n, 12345), {});
    if(r.solutionCount<2) fails++;
  }
  assert.ok(checked>=8, `expected several multi-path campaign levels, got ${checked}`);
  assert.equal(fails, 0, `${fails} multi-path campaign levels had <2 solutions`);
});

/* ---------------- endless generator ---------------- */
test('endless — easy/medium/hard solvable, no stranded, grid sizes', () => {
  const grids={easy:4,medium:5,hard:6};
  for (const diff of ['easy','medium','hard']){
    for (let i=0;i<20;i++){
      const L=genEndlessLevel(diff,(Math.random()*4294967296)>>>0);
      assert.equal(L.gridSize, grids[diff], `${diff} grid`);
      assert.ok(solveLevel(L,{stopFirst:true}).solvable, `${diff} solvable`);
      assert.equal(strandedOps(L),0,`${diff} stranded`);
      assert.equal(replay(L,bfsPath(L)).status,'won',`${diff} won`);
    }
  }
});
test('endless hard — 50 levels each have >=3 solution paths', () => {
  for (let i=0;i<50;i++){
    const L=genEndlessLevel('hard',(Math.random()*4294967296)>>>0);
    assert.ok(solveLevel(L,{}).solutionCount>=3, `hard #${i} solutions`);
  }
});
test('endless medium — 30 levels each have >=2 solution paths', () => {
  for (let i=0;i<30;i++){
    const L=genEndlessLevel('medium',(Math.random()*4294967296)>>>0);
    assert.ok(solveLevel(L,{}).solutionCount>=2, `medium #${i} solutions`);
  }
});

/* ---------------- daily ---------------- */
test('daily — deterministic per date, solvable, winnable', () => {
  const L1=genDailyLevel('2026-05-28'), L2=genDailyLevel('2026-05-28');
  assert.equal(JSON.stringify(L1), JSON.stringify(L2));
  assert.notEqual(JSON.stringify(L1), JSON.stringify(genDailyLevel('2026-05-29')));
  assert.ok(solveLevel(L1,{stopFirst:true}).solvable);
  assert.equal(replay(L1,bfsPath(L1)).status,'won');
});

/* ---------------- locked progression ---------------- */
test('isLevelUnlocked — combinations', () => {
  assert.equal(isLevelUnlocked(1, {completedLevels:[]}), true);
  assert.equal(isLevelUnlocked(1, {}), true);
  assert.equal(isLevelUnlocked(2, {completedLevels:[]}), false);
  assert.equal(isLevelUnlocked(2, {completedLevels:[1]}), true);
  assert.equal(isLevelUnlocked(3, {completedLevels:[1]}), false);
  assert.equal(isLevelUnlocked(3, {completedLevels:[1,2]}), true);
  assert.equal(isLevelUnlocked(5, {completedLevels:[1,2,3,4]}), true);
  assert.equal(isLevelUnlocked(5, {completedLevels:[1,2,3]}), false);
});

/* ---------------- goal-lock rule (iteration 3) ---------------- */
test('engine — goal-lock: goal impassable unless value matches target', () => {
  // wins when the bunny reaches the goal with the matching value
  const okL={gridSize:3,startValue:2,target:5,maxMoves:6,layout:[['S','+3','G'],['.','.','.'],['.','.','.']]};
  assert.ok(solveLevel(okL,{stopFirst:true}).solvable, 'reaches goal with matching value');
  // cannot pass THROUGH the goal at a wrong value to reach an operator beyond it
  const blocked={gridSize:3,startValue:2,target:9,maxMoves:8,layout:[['S','G','+7'],['#','#','#'],['#','#','#']]};
  assert.equal(solveLevel(blocked,{stopFirst:true}).solvable, false, 'goal blocks pass-through at wrong value');
});

/* ---------------- intro levels + operator variety (iteration 3) ---------------- */
test('campaign — level 1 gentle single-path (<=3 moves), level 2 multi-path', () => {
  const l1=genCampaignLevel(1, 12345);
  assert.equal(l1.gridSize, 4, 'level 1 is 4x4');
  assert.equal(solveLevel(l1,{}).solutionCount, 1, 'level 1 single path');
  assert.ok(solveLevel(l1,{stopFirst:true}).minMoves<=3, 'level 1 solvable in <=3 moves');
  const l2=genCampaignLevel(2, 12345);
  assert.ok(solveLevel(l2,{}).solutionCount>=2, 'level 2 has >=2 solution paths');
});
test('campaign — operator variety from level 3; division from level 5+', () => {
  for(const n of [3,4]) assert.deepEqual(campaignParams(n).palette, ['+','-','*'], `n${n} palette is + - *`);
  for(const n of [5,8,15]) assert.ok(campaignParams(n).palette.includes('/'), `n${n} palette includes division`);
  for(const n of [3,4,5]) assert.ok(campaignParams(n).nOps>=3, `n${n} has >=3 operators`);
  assert.ok(!campaignParams(4).palette.includes('/'), 'no division before level 5');
});

/* ---------------- difficulty curve + determinism + perf ---------------- */
test('difficultyParams — gentle start & widening palette', () => {
  const p1=difficultyParams(1);
  assert.equal(p1.grid,4); assert.equal(p1.nOps,1); assert.deepEqual(p1.palette,['+']); assert.equal(p1.nDecoys,0);
  assert.deepEqual(difficultyParams(3).palette,['+','*']);
  assert.deepEqual(difficultyParams(6).palette,['+','-','*']);
  assert.deepEqual(difficultyParams(10).palette,['+','-','*','/']);
  assert.equal(difficultyParams(36).grid,12);
});
test('generator — deterministic per difficulty (genLevel)', () => {
  for (const d of [1,7,20,36,55])
    assert.equal(JSON.stringify(genLevel(d)), JSON.stringify(genLevel(d)), `d${d}`);
});
test('generation time bounded', () => {
  let worst=0;
  for (let n=1; n<=CAMPAIGN_LEN; n++){ const t=Date.now(); genCampaignLevel(n, 7); worst=Math.max(worst,Date.now()-t); }
  for (let i=0;i<30;i++){ const t=Date.now(); genEndlessLevel('hard',(Math.random()*4294967296)>>>0); worst=Math.max(worst,Date.now()-t); }
  assert.ok(worst<900, `worst gen ${worst}ms`);
});
