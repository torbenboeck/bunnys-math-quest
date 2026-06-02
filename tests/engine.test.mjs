import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extractEngine, bfsPath, replay, strandedOps } from './helpers.mjs';

const E = extractEngine();
const {
  INLINE_DICTS, solveLevel, genLevel, genFromDSeed, difficultyParams,
  CAMPAIGN_LEN, genCampaignLevel, campaignParams, genEndlessLevel, endlessParams,
  genDailyLevel, isLevelUnlocked, scoreLevel, genQuizQuestion, quizAnswer
} = E;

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

/* ---------------- quiz cells (B1) ---------------- */
test('genQuizQuestion — deterministic and well-formed', () => {
  const q = genQuizQuestion('2,3', 0, 9, 12345);
  assert.deepEqual(genQuizQuestion('2,3', 0, 9, 12345), q, 'same inputs → same question');
  assert.ok(q.options.length >= 3 && q.options.length <= 4, '3–4 options');
  assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length, 'correctIndex in range');
  assert.equal(new Set(q.options).size, q.options.length, 'options are distinct');
  assert.ok(q.options.every(o => Number.isInteger(o) && o >= 0), 'options are non-negative integers');
  const [a, sym, b] = q.text.split(' ');
  const op = sym === '×' ? '*' : sym === '÷' ? '/' : sym;
  assert.equal(q.options[q.correctIndex], quizAnswer(+a, +b, op), 'correct option = computed answer');
});
test('genQuizQuestion — retries regenerate a fresh question', () => {
  const qs = [0, 1, 2, 3].map(att => genQuizQuestion('1,1', att, 30, 999).text);
  assert.ok(new Set(qs).size >= 2, 'not all attempts produce the identical question');
});
test('genQuizQuestion — curriculum category by level', () => {
  const symOf = (lvl) => genQuizQuestion('0,0', 0, lvl, 7).text.split(' ')[1];
  assert.equal(symOf(9), '+', 'levels 8–10: addition');
  assert.equal(symOf(13), '-', 'levels 11–15: subtraction');
  assert.equal(symOf(20), '×', 'levels 16–25: multiplication');
  assert.ok(['×', '÷', '+', '-'].includes(symOf(60)), 'levels 51–100: mixed ops');
});
test('solveLevel — required quiz gates the win (path-gate); optional does not', () => {
  const base = { gridSize:4, startValue:3, target:3, maxMoves:10, layout:[
    ['S','G','.','.'],
    ['.','.','.','.'],
    ['#','#','#','#'],
    ['Q','.','.','.']] };   // Q(0,3) is sealed off by the wall row → unreachable
  assert.equal(solveLevel({ ...base, quizzes:{ '0,3':{ required:true } } }).solvable, false,
    'a required but unreachable quiz makes the level unwinnable');
  assert.equal(solveLevel({ ...base, quizzes:{ '0,3':{ required:false } } }).solvable, true,
    'an optional quiz does not gate the win');
  assert.equal(solveLevel(base).solvable, true, 'no quizzes map → win unaffected');
});
test('solveLevel — required quiz forces a detour; skipping it is not a valid win', () => {
  const L = { gridSize:4, startValue:3, target:3, maxMoves:10, layout:[
    ['S','.','G','.'],
    ['Q','.','.','.'],
    ['.','.','.','.'],
    ['.','.','.','.']], quizzes:{ '0,1':{ required:true } } };
  const r = solveLevel(L, {});
  assert.equal(r.solvable, true, 'a reachable required quiz keeps the level winnable');
  // S(0,0)->(1,0)->(2,0)=G is a 2-move direct win but is BLOCKED until the quiz is solved; the win
  // must detour through Q(0,1) — minimal 4 moves. If the solver ignored the quiz, minMoves would be 2.
  assert.equal(r.minMoves, 4, 'win requires the quiz detour (the 2-move quiz-skipping route is rejected)');
});
test('generator — quiz cells: none on levels 1–7, present from level 8, campaign-only', () => {
  const salt = 12345;
  const qCount = (L) => Object.keys(L.quizzes || {}).length;
  const hasQ = (L) => L.layout.some(row => row.includes('Q'));
  for(let n = 1; n <= 7; n++){ const L = genCampaignLevel(n, salt); assert.equal(qCount(L), 0, `level ${n}: no quiz metadata`); assert.equal(hasQ(L), false, `level ${n}: no Q token`); }
  let any = false;
  for(let n = 8; n <= 20; n++){ const L = genCampaignLevel(n, salt); if(qCount(L) > 0){ any = true; assert.ok(hasQ(L), `level ${n}: Q token present`); assert.ok(L.quizzes[Object.keys(L.quizzes)[0]].required, `level ${n}: quiz is required`); } }
  assert.ok(any, 'at least one campaign level in 8..20 has a quiz');
  for(const diff of ['easy','medium','hard']) assert.equal(qCount(genEndlessLevel(diff, 999)), 0, `endless ${diff}: no quiz`);
  assert.equal(qCount(genDailyLevel('2026-06-01')), 0, 'daily: no quiz');
});
test('generator — quiz levels remain solvable with the required quiz on', () => {
  const salt = 777;
  for(let n = 8; n <= 40; n++){ const L = genCampaignLevel(n, salt); if(Object.keys(L.quizzes || {}).length) assert.ok(solveLevel(L, {stopFirst:true}).solvable, `quiz level ${n} is solvable`); }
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
