import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { extractEngine, bfsPath, replay, strandedOps } from './helpers.mjs';

const E = extractEngine();
const {
  INLINE_DICTS, solveLevel, solvePath, countGeoRoutes, bandTargets, routeProfile, bandMisses, fallbackLevel, genLevel, genFromDSeed, difficultyParams,
  CAMPAIGN_LEN, campaignD, genCampaignLevel, campaignParams, genEndlessLevel, endlessParams,
  genDailyLevel, isLevelUnlocked, scoreLevel, genQuizQuestion, genQuizQuestionAvoiding, quizAnswer,
  quizCategory, quizDifficulty, explainEquation, nextDaily, prevUtcDay, isValidDay, sanitizeDaily,
  sanitizeHighscores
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

/* ---------------- goal/special quiz (iter 12; reworked 12.2 A: forward-generated, target-independent) -------- */
const qOp = (text) => { const sym = text.split(' ')[1]; return sym === '×' ? '*' : sym === '÷' ? '/' : sym; };
test('genQuizQuestion — deterministic, well-formed; correct option = a∘b; no target/fallback in contract', () => {
  const q = genQuizQuestion('2,3', 0, 9, SUBADD, 12345);
  assert.deepEqual(genQuizQuestion('2,3', 0, 9, SUBADD, 12345), q, 'same inputs → same question');
  assert.ok(q.options.length >= 3 && q.options.length <= 4, '3–4 options');
  assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length, 'correctIndex in range');
  assert.equal(new Set(q.options).size, q.options.length, 'options are distinct');
  assert.ok(q.options.every(o => Number.isInteger(o) && o >= 0), 'options are non-negative integers');
  assert.equal(q.fallback, undefined, 'the .fallback field is gone (12.2 A)');
  const [a, , b] = q.text.split(' ');
  assert.equal(q.options[q.correctIndex], quizAnswer(+a, +b, qOp(q.text)), 'the correct option equals a ∘ b');
});
test('genQuizQuestion — well-formed across categories/effLevels/seeds (forward constraints hold)', () => {
  const cats = [ADD, SUBADD, [{op:'*',n:3}], [{op:'*',n:2},{op:'+'}], [{op:'/',n:2},{op:'-'}]];
  for(const cat of cats){
    for(const L of [7, 25, 70]){
      for(let seed = 1; seed <= 60; seed++){
        const q = genQuizQuestion('1,1', 0, L, cat, seed * 31 + L);
        const [a, , b] = q.text.split(' '), op = qOp(q.text), ans = quizAnswer(+a, +b, op);
        const where = `cat ${JSON.stringify(cat)} L${L} seed${seed} "${q.text}"`;
        assert.ok(Number.isInteger(ans) && ans >= 0, `${where}: ans ${ans} is a non-negative integer`);
        if(op === '-') assert.ok(+a >= +b, `${where}: minuend ≥ subtrahend`);
        if(op === '/'){ assert.ok(+b >= 2, `${where}: divisor ≥ 2`); assert.equal((+a) % (+b), 0, `${where}: exact division`); }
        assert.equal(q.options[q.correctIndex], ans, `${where}: correct option = a∘b`);
        assert.equal(new Set(q.options).size, q.options.length, `${where}: distinct options`);
        assert.ok(q.options.every(o => Number.isInteger(o) && o >= 0), `${where}: options are non-negative ints`);
      }
    }
  }
});
test('genQuizQuestion — answer is INDEPENDENT of the target: varied seeds → varied answers', () => {
  // There is no target parameter anymore (12.2 A). Across many seeds at a fixed category/effLevel the
  // correct answers must VARY — proving the answer is not pinned to a single value such as level.target.
  const answers = new Set();
  for(let seed = 1; seed <= 40; seed++){ const q = genQuizQuestion('goal:0,0', 0, 25, SUBADD, seed); answers.add(q.options[q.correctIndex]); }
  assert.ok(answers.size >= 5, `expected varied answers across seeds, got ${answers.size} distinct`);
});
test('genQuizQuestion — retries regenerate a fresh, internally-consistent question', () => {
  const attempts = [0, 1, 2, 3].map(att => genQuizQuestion('1,1', att, 30, SUBADD, 999));
  assert.ok(new Set(attempts.map(q => q.text)).size >= 2, 'not all attempts produce the identical question');
  for(const q of attempts){ const [a, , b] = q.text.split(' '); assert.equal(q.options[q.correctIndex], quizAnswer(+a, +b, qOp(q.text)), 'each retry is internally consistent (correct option = a∘b)'); }
});
test('quizCategory — derived from the level operator cells (+/- collapse; ×/÷ keep the operand)', () => {
  const L = { layout:[['S','+3','-2','G'],['*3','.','/2','.'],['*3','.','.','.'],['.','.','.','.']] };
  const cat = quizCategory(L);
  const keys = cat.map(c => (c.op==='*'||c.op==='/') ? c.op+c.n : c.op).sort();
  assert.deepEqual(keys, ['*3','+','-','/2'], 'one entry per +/-, and per distinct ×n/÷n');
});
test('genQuizQuestion — uses the level category: a ×3 level yields ×3 questions answering a×3', () => {
  const cat = [{op:'*',n:3}];
  const q = genQuizQuestion('0,0', 0, 20, cat, 7);
  assert.equal(q.text.split(' ')[1], '×', 'uses multiplication');
  assert.equal(q.text.split(' ')[2], '3', 'multiplier is the level operand (3)');
  const a = +q.text.split(' ')[0];
  assert.equal(q.options[q.correctIndex], a * 3, 'the correct option = a × 3');
});
test('genQuizQuestionAvoiding — deterministic non-repeat for a small (÷5) category space (12.2 B / review r2)', () => {
  // ÷5 at effLevel 5 admits only "5 ÷ 5" and "10 ÷ 5" (quotient 1..floor(14/5)=2). The bare seed-fold
  // collides (e.g. seed 194 → opens @1 and @2 both "5 ÷ 5"), so the avoiding variant must
  // DETERMINISTICALLY return the OTHER in-category equation rather than repeat.
  const cat = [{ op:'/', n:5 }];
  const space = new Set(); for(let seed=1; seed<=200; seed++) space.add(genQuizQuestion('c@'+(seed%4), 0, 5, cat, seed).text);
  assert.equal(space.size, 2, `precondition: ÷5 effLevel5 space is exactly 2 (got ${[...space].join(', ')})`);
  const a1 = genQuizQuestion('goal:2,0@1', 0, 5, cat, 194).text;
  assert.equal(genQuizQuestion('goal:2,0@2', 0, 5, cat, 194).text, a1, 'precondition: the bare seed-fold collides on seed 194');
  const alt = genQuizQuestionAvoiding('goal:2,0@2', 0, 5, cat, 194, a1);
  assert.notEqual(alt.text, a1, 'the avoiding variant returns a DIFFERENT equation');
  assert.ok([...space].includes(alt.text), 'the alternate is still a valid ÷5 equation (stays in category)');
  const [x, , y] = alt.text.split(' ');
  assert.equal(alt.options[alt.correctIndex], quizAnswer(+x, +y, qOp(alt.text)), 'the alternate is well-formed (correct option = a÷b)');
  assert.equal(genQuizQuestionAvoiding('goal:2,0@2', 0, 5, cat, 194, a1).text, alt.text, 'the alternate is deterministic (same inputs → same alternate)');
});
test('genQuizQuestionAvoiding — a true single-equation category (×99) correctly repeats', () => {
  const cat = [{ op:'*', n:99 }];   // floor(mag/99)=1 at any effLevel → only "1 × 99"
  const only = genQuizQuestion('c@1', 0, 25, cat, 7).text;
  assert.equal(only, '1 × 99', 'precondition: ×99 admits exactly one equation');
  assert.equal(genQuizQuestionAvoiding('c@2', 0, 25, cat, 7, only).text, only, 'no alternative exists → repeating the single equation is correct');
});
test('genQuizQuestionAvoiding — never returns avoidText whenever the category admits ≥2 equations (sweep)', () => {
  const cats = [ [{op:'+'}], SUBADD, [{op:'*',n:3}], [{op:'/',n:2}], [{op:'/',n:9}], [{op:'*',n:9}] ];
  for(const cat of cats){
    for(const L of [1, 5, 7, 25, 70]){
      const space = new Set(); for(let s=1; s<=150; s++) space.add(genQuizQuestion('x@'+(s%5), 0, L, cat, s).text);
      if(space.size < 2) continue;   // a single-equation space is allowed to repeat
      for(let seed=1; seed<=80; seed++){
        const base = genQuizQuestion('g@1', 0, L, cat, seed).text;
        const alt = genQuizQuestionAvoiding('g@1', 0, L, cat, seed, base);
        assert.notEqual(alt.text, base, `cat ${JSON.stringify(cat)} L${L} seed${seed}: avoiding must differ (space=${space.size})`);
      }
    }
  }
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
test('generator — special levels stay solvable AND the goal quiz is well-formed (12.2 A)', () => {
  const salt = 777;
  for(let n = 4; n <= 80; n++){
    const L = genCampaignLevel(n, salt);
    assert.ok(solveLevel(L, { stopFirst:true }).solvable, `level ${n} solvable with specials present`);
    // mystery specials sit off the path on reachable floor; teleport endpoints are operator-free floor
    for(const s of (L.specials || [])){
      assert.equal(L.layout[s.y][s.x], '.', `level ${n} special @${s.x},${s.y} sits on plain floor`);
      if(s.type === 'teleport') assert.equal(L.layout[s.y2][s.x2], '.', `level ${n} teleport pair on floor`);
    }
    // the goal quiz (category from the level's operators) is forward-generated and internally consistent
    const q = genQuizQuestion('goal', 0, quizDifficulty({mode:'campaign', n}), quizCategory(L), L.quizSeed);
    const [a, , b] = q.text.split(' ');
    assert.equal(q.options[q.correctIndex], quizAnswer(+a, +b, qOp(q.text)), `level ${n}: goal quiz correct option = a∘b`);
    assert.ok(q.options.every(o => Number.isInteger(o) && o >= 0), `level ${n}: options are non-negative ints`);
  }
});
test('generator — teleport endpoints respect a minimum path-index gap (F2, iter 13)', () => {
  // F2: placeSpecials now requires |index gap| >= max(3, round(path.length*0.33)) between the two
  // teleport path cells (or skips the teleport). The stored sp.gap must therefore always be >= 3,
  // never an adjacent jump. Sweep several salts across the special-bearing band.
  let sawTele = 0;
  for(const salt of [1, 2, 3, 7, 12345]) for(let n = 16; n <= CAMPAIGN_LEN; n++){
    for(const s of (genCampaignLevel(n, salt).specials || [])){
      if(s.type !== 'teleport') continue;
      sawTele++;
      assert.ok((s.gap | 0) >= 3, `salt ${salt} level ${n}: teleport gap ${s.gap} must be >= 3 (not adjacent)`);
      assert.ok(!(s.x === s.x2 && s.y === s.y2), `salt ${salt} level ${n}: teleport endpoints must differ`);
    }
  }
  assert.ok(sawTele > 0, 'the sweep actually exercised levels that carry a teleport');
});
test('generator — off-path specials carry their BFS path-distance (F3, iter 13)', () => {
  // F3: each off-path special stores sp.dist = D (steps off the path) so the runtime can refund the
  // full 2*dist round-trip. Every off-path special must carry an integer dist >= 1.
  let sawOff = 0;
  for(const salt of [1, 2, 3, 7, 12345]) for(let n = 10; n <= CAMPAIGN_LEN; n++){
    for(const s of (genCampaignLevel(n, salt).specials || [])){
      if(!s.offPath) continue;
      sawOff++;
      assert.ok(Number.isInteger(s.dist) && s.dist >= 1, `salt ${salt} level ${n}: off-path ${s.type} dist ${s.dist} must be an int >= 1`);
    }
  }
  assert.ok(sawOff > 0, 'the sweep actually exercised levels that carry off-path specials');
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
test('quiz — re-seed per attempt varies the equation; each stays internally consistent (12.1 #5 / 12.2 A)', () => {
  const L = genCampaignLevel(20, 1);
  const texts = new Set();
  for(let a=0;a<5;a++){
    const q = genQuizQuestion('goal:1,1', a, quizDifficulty({ mode:'campaign', n:20 }), quizCategory(L), L.quizSeed);
    texts.add(q.text);
    const [x, , y] = q.text.split(' ');
    assert.equal(q.options[q.correctIndex], quizAnswer(+x, +y, qOp(q.text)), `attempt ${a}: correct option = a∘b`);
  }
  assert.ok(texts.size > 1, `expected >=2 distinct equations across 5 attempts, got ${texts.size}`);
});

/* ---------------- W1 (iter 14): worked-example decomposition engine ---------------- */
const PLACE_VAL = { ones: 1, tens: 10, hundreds: 100, thousands: 1000 };
const SYM = { "+": "+", "-": "-", "*": "×", "/": "÷" };   // matches quizSym(): +,- stay ASCII; *,/ → ×,÷
// Validate explainEquation(a,b,op): structure (setup/result), every column's digit + carry/borrow, and
// that the WRITTEN digits reconstruct exactly to a∘b (the heart of the correctness surface).
function checkExplain(a, b, op){
  const where = `${a}${SYM[op]}${b}`;
  const steps = explainEquation(a, b, op);
  assert.ok(Array.isArray(steps) && steps.length >= 2, `${where}: returns a step list`);
  assert.equal(steps[0].kind, "setup", `${where}: first step is setup`);
  assert.deepEqual(steps[0].vals, { a, op: SYM[op], b }, `${where}: setup vals echo a,op,b`);
  const last = steps[steps.length - 1];
  assert.equal(last.kind, "result", `${where}: last step is result`);
  assert.equal(last.vals.r, quizAnswer(a, b, op), `${where}: result step === a∘b`);
  let recon = 0;
  for(const s of steps.slice(1, -1)){
    const v = s.vals;
    assert.ok(v.place in PLACE_VAL, `${where}: column step has a known place (${v.place})`);
    if(op === "+"){
      if(v.ad !== undefined){ const sum = v.ad + v.bd + v.carryIn; assert.equal(v.r, sum, `${where} ${v.place}: column sum`); assert.equal(v.write, sum % 10, `${where} ${v.place}: written digit`); assert.equal(v.carry, Math.floor(sum / 10), `${where} ${v.place}: carry`); }
      recon += v.write * PLACE_VAL[v.place];
    } else if(op === "*"){
      if(v.ad !== undefined){ const prod = v.ad * v.b + v.carryIn; assert.equal(v.r, prod, `${where} ${v.place}: column product`); assert.equal(v.write, prod % 10, `${where} ${v.place}: written digit`); assert.equal(v.carry, Math.floor(prod / 10), `${where} ${v.place}: carry`); }
      recon += v.write * PLACE_VAL[v.place];
    } else if(op === "-"){
      if(s.kind === "borrow"){ assert.equal(v.x, (v.ad - v.borrowIn) + 10, `${where} ${v.place}: borrow minuend`); assert.equal(v.r, v.x - v.y, `${where} ${v.place}: borrow result`); }
      else { assert.equal(v.r, (v.ad - v.borrowIn) - v.bd, `${where} ${v.place}: subtract result`); }
      recon += v.r * PLACE_VAL[v.place];
    } else { // "/"
      assert.equal(v.r, Math.floor(v.cur / v.b), `${where} ${v.place}: quotient digit`);
      recon += v.r * PLACE_VAL[v.place];
    }
  }
  assert.equal(recon, quizAnswer(a, b, op), `${where}: written digits reconstruct to a∘b`);
}
test('explainEquation — the four signature cases (21−7, 27+15, 23×3, 84÷4)', () => {
  checkExplain(21, 7, "-");
  checkExplain(27, 15, "+");
  checkExplain(23, 3, "*");
  checkExplain(84, 4, "/");
});
test('explainEquation — carry/borrow boundaries: chains, multi-borrow across zeros, place-label edges', () => {
  // addition carry chains (incl. thousands column + final carry-down)
  checkExplain(99, 1, "+"); checkExplain(5, 5, "+"); checkExplain(950, 950, "+"); checkExplain(999, 999, "+"); checkExplain(555, 555, "+");
  // subtraction: single + multi-borrow across one and several zero columns; a==b → 0
  checkExplain(100, 7, "-"); checkExplain(200, 199, "-"); checkExplain(500, 123, "-"); checkExplain(9, 9, "-"); checkExplain(300, 45, "-");
  // multiplication: product gains a digit; 3-digit operand; thousands carry
  checkExplain(27, 4, "*"); checkExplain(99, 9, "*"); checkExplain(234, 3, "*"); checkExplain(125, 8, "*");
  // division: leading-zero AND interior-zero quotient digits; 3-digit quotient
  checkExplain(12, 4, "/"); checkExplain(105, 5, "/"); checkExplain(816, 8, "/"); checkExplain(936, 4, "/"); checkExplain(504, 4, "/");
});
test('explainEquation — exhaustive sweep: every column reconstructs to a∘b across the full 1–3 digit range', () => {
  for(let a = 1; a <= 130; a++) for(let b = 1; b <= 130; b++) checkExplain(a, b, "+");   // sums reach the hundreds column
  for(let a = 1; a <= 130; a++) for(let b = 0; b <= a; b++) checkExplain(a, b, "-");      // a ≥ b ≥ 0; multi-borrow across columns
  for(let a = 1; a <= 130; a++) for(let m = 2; m <= 9; m++) checkExplain(a, m, "*");      // products reach the thousands column (130×9=1170)
  for(let b = 2; b <= 9; b++) for(let q = 1; q <= 120; q++) checkExplain(q * b, b, "/");  // clean 3-digit dividends, leading/interior zeros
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

test('UI keys — rules & legend overlay keys present in all locales (T-301)', () => {
  const need=['rules.button','rules.title','rules.howToTitle','rules.how.you','rules.how.move','rules.how.ops','rules.how.goal','rules.credits','legend.title'];
  for (const k of ['bunny','start','goal','op','mystery','teleport','wall','stars','help'])
    need.push(`legend.${k}.label`, `legend.${k}.desc`);
  for (const loc of Object.keys(INLINE_DICTS))
    for (const k of need) assert.ok(INLINE_DICTS[loc].ui[k], `${loc} missing ${k}`);
  // the help row's placeholders must survive in every locale (resolved to live labels at render)
  for (const loc of Object.keys(INLINE_DICTS)){
    assert.ok(INLINE_DICTS[loc].ui['legend.help.desc'].includes('{help}'), `${loc} legend.help.desc missing {help}`);
    assert.ok(INLINE_DICTS[loc].ui['legend.help.desc'].includes('{stuck}'), `${loc} legend.help.desc missing {stuck}`);
  }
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

/* ---------------- iter-15 (Stage A): geometric SHORTEST-route metric (fused into solveLevel BFS) ---------------- */
test('countGeoRoutes — a pure corridor has exactly one route and no junction', () => {
  // single forced path S→+3→G; the solution DAG is a chain → no branch
  const L = {gridSize:3, startValue:2, target:5, maxMoves:5, layout:[['S','+3','G'],['#','#','#'],['#','#','#']]};
  const g = countGeoRoutes(L);
  assert.equal(g.routes, 1, 'one geometric route');
  assert.equal(g.junctions, 0, 'a corridor has no junction (DAG never branches)');
  assert.equal(g.minMoves, 2);
});
test('countGeoRoutes — a fork-and-rejoin of equal length counts two routes and >=1 junction', () => {
  // a ring (centre walled) gives exactly two equal-length S→G paths (CW / CCW), both reaching 3. The
  // start cell branches into two on-solution successors → the solution DAG forks there → >=1 junction.
  const L = {gridSize:3, startValue:1, target:3, maxMoves:8, layout:[
    ['S','+1','.'],
    ['+1','#','+1'],
    ['.','+1','G']]};
  const g = countGeoRoutes(L);
  assert.equal(g.routes, 2, 'CW and CCW around the ring');
  assert.ok(g.junctions >= 1, `expected >=1 junction (the fork), got ${g.junctions}`);
  assert.equal(g.minMoves, 4);
});
test('countGeoRoutes — an open grid saturates ROUTE_CAP at 64 (no truncated field, returns promptly)', () => {
  // 5×5 wide-open, startValue===target so every shortest corner-to-corner staircase wins. C(8,4)=70
  // shortest paths exceed the cap → routes pegs at exactly 64; the fused BFS has no truncation flag.
  const layout = Array.from({length:5}, () => Array.from({length:5}, () => '.'));
  layout[0][0]='S'; layout[4][4]='G';
  const g = countGeoRoutes({gridSize:5, startValue:5, target:5, maxMoves:30, layout});
  assert.equal(g.routes, 64, 'saturates at ROUTE_CAP');
  assert.equal(g.truncated, undefined, 'no truncated field in the fused metric');
});
test('countGeoRoutes — counts a BACKTRACKING optimal (revisited cell) the old simple-path metric scored 0', () => {
  // the only shortest win must enter the dead-end operator and step back over (1,0): 2→2→+5→7→7→G.
  // The two visits to (1,0) are distinct (opMask/value) states, so the fused state-path count sees one route.
  const L = {gridSize:3, startValue:2, target:7, maxMoves:8, layout:[['S','.','G'],['#','+5','#'],['#','#','#']]};
  const g = countGeoRoutes(L);
  assert.equal(g.minMoves, 4, 'forced detour through the operator');
  assert.ok(g.routes >= 1, `backtracking optimal must count, got routes=${g.routes}`);
});
test('countGeoRoutes — shortest-only: a spare-move there-and-back wiggle adds no route', () => {
  // S→+3→G is the unique 2-move win; the open row below admits length-4 wiggles, but only depth===minMoves
  // routes count, so the wiggle is ignored despite the loose maxMoves.
  const L = {gridSize:3, startValue:2, target:5, maxMoves:10, layout:[['S','+3','G'],['.','.','.'],['#','#','#']]};
  const g = countGeoRoutes(L);
  assert.equal(g.routes, 1, 'shortest-only count excludes there-and-back detours');
  assert.equal(g.minMoves, 2);
});
test('countGeoRoutes — deterministic: two calls return identical results', () => {
  const L = genCampaignLevel(20, 1);
  assert.deepEqual(countGeoRoutes(L), countGeoRoutes(L));
  // the fused metric agrees with solveLevel(countRoutes) and reports the solver's minMoves
  const r = solveLevel(L, {countRoutes:true});
  assert.equal(countGeoRoutes(L).minMoves, r.minMoves);
  assert.equal(countGeoRoutes(L).routes, Math.min(r.routes, 64));
});
test('bandTargets — per-band route/junction targets (spec §5)', () => {
  for(const n of [1, 4]) assert.deepEqual(bandTargets(n), {routes:1, junctions:0}, `L${n} gate off`);
  for(const n of [5, 9]) assert.deepEqual(bandTargets(n), {routes:2, junctions:0}, `L${n}`);
  for(const n of [10, 40]) assert.deepEqual(bandTargets(n), {routes:2, junctions:1}, `L${n}`);
  for(const n of [41, 100]) assert.deepEqual(bandTargets(n), {routes:2, junctions:2}, `L${n}`);
});
test('routeProfile — op-types + route-shape of the OPTIMAL route', () => {
  // straight S→×2→G: one op type, no division, marches straight (no reversals / value-non-monotonicity)
  const L = {gridSize:3, startValue:3, target:6, maxMoves:6, layout:[['S','*2','G'],['#','#','#'],['#','#','#']]};
  const p = routeProfile(L);
  assert.equal(p.opTypes, 1); assert.equal(p.usesDiv, false);
  assert.equal(p.reversals, 0); assert.equal(p.valueNonMono, 0); assert.equal(p.minMoves, 2);
});

/* ---------------- iter-15 Stage B: gate threading + difficulty levers ---------------- */
test('campaignParams — geo gate threaded per band; L1-4 unset (Stage B B1)', () => {
  for(const n of [1, 2, 3, 4]){ const p = campaignParams(n); assert.equal(p.minGeoRoutes, undefined, `L${n} gate off`); assert.equal(p.minJunctions, undefined); }
  for(const n of [5, 9]){ const p = campaignParams(n); assert.equal(p.minGeoRoutes, 2); assert.equal(p.minJunctions, 0); }
  for(const n of [10, 40]){ const p = campaignParams(n); assert.equal(p.minGeoRoutes, 2); assert.equal(p.minJunctions, 1); }
  for(const n of [41, 100]){ const p = campaignParams(n); assert.equal(p.minGeoRoutes, 2); assert.equal(p.minJunctions, 2); }
});
test('campaignParams — Model B opens L5+ boards; difficulty levers on hard bands (Stage B B2 + levers)', () => {
  for(const n of [5, 20, 80]){ const p = campaignParams(n); assert.equal(p.wallP, 0.12, `L${n} wallP`); assert.ok(p.fill > difficultyParams(campaignD(n)).fill, `L${n} fill opened`); assert.ok(p.fill <= 0.40); }
  for(const n of [41, 70, 100]){ const p = campaignParams(n); assert.equal(p.minOpTypes, 2); assert.equal(p.minReversals, 2); assert.equal(p.slackFactor, 0.18); assert.equal(p.genSlack, 2); }
  for(const n of [10, 30]){ const p = campaignParams(n); assert.equal(p.minOpTypes, 2); assert.equal(p.slackFactor, undefined, `L${n} keeps the default budget (single-path safety)`); }
  assert.equal(campaignParams(4).wallP, undefined, 'L1-4 boards untouched');
});
test('generated campaign levels meet their geo band across salts (Stage B gate has effect)', () => {
  for(const salt of [1, 7]) for(const n of [6, 20, 60]){
    const L = genCampaignLevel(n, salt), g = countGeoRoutes(L), w = bandTargets(n);
    assert.ok(g.routes >= w.routes, `n${n} salt${salt}: routes ${g.routes} >= ${w.routes}`);
    assert.ok(g.junctions >= w.junctions, `n${n} salt${salt}: junctions ${g.junctions} >= ${w.junctions}`);
  }
});
test('endless Svær carries a geo gate + tighter budget so it outranks late campaign (Stage B)', () => {
  const h = endlessParams('hard');
  assert.equal(h.minGeoRoutes, 2); assert.ok(h.minJunctions >= 1);
  assert.ok(h.grid >= 7, 'bigger board than the old grid 6');
  assert.ok(h.genSlack <= 2 && h.slackFactor <= 0.2, 'campaign-floor budget');
  assert.equal(endlessParams('easy').minGeoRoutes, undefined, 'easy/med unchanged → gate skips');
});
test('countGeoRoutes — has teeth: a single-route level would fail the Stage-B gate', () => {
  const L = {gridSize:3, startValue:2, target:5, maxMoves:6, layout:[['S','+3','G'],['#','#','#'],['#','#','#']]};
  assert.equal(countGeoRoutes(L).routes, 1);
  assert.ok(countGeoRoutes(L).routes < bandTargets(10).routes, 'the L10-40 gate would reject it (routes 1 < 2)');
});

/* ---------------- iter-15 review fix: shared band gate (bandMisses) + bounded-fallback validity ----------------
   The accept loop, the fallback validation, and the B4 playthrough invariant all read bandMisses() — these
   tests pin the predicate AND prove the banded fallback always clears HARD (so a live player never gets an
   unsolvable / mathless level) and that endless-hard — the only genuinely runtime-reachable banded fallback —
   clears the FULL gate (incl. minSolutionPaths>=3). Campaign hard bands may SOFT-degrade (graceful) by design. */
test('bandMisses — agrees with the accept gate: a generated banded level has no misses (no drift)', () => {
  for(const salt of [1, 7, 4242]) for(const n of [6, 12, 30, 55, 90]){
    const L = genCampaignLevel(n, salt);
    assert.deepEqual(bandMisses(L, campaignParams(n), { all: true }), [], `campaign n${n} salt${salt} accepted ⇒ no band miss`);
  }
  for(const seed of [1, 17, 9999]){
    const L = genEndlessLevel('hard', seed);
    assert.deepEqual(bandMisses(L, endlessParams('hard'), { all: true }), [], `endless hard seed${seed} accepted ⇒ no band miss`);
  }
});
test('bandMisses — classifies a sub-gate level: tags the SOFT misses, never a HARD one when solvable+mathful', () => {
  // A single straight corridor: solvable, requires its operator, target in range (HARD ok) but only ONE
  // route / zero junctions — the L41-100 SOFT band must be flagged (routes/junctions/opTypes/reversals).
  const L = {gridSize:3, startValue:2, target:5, maxMoves:6, layout:[['S','+3','G'],['#','#','#'],['#','#','#']]};
  const miss = bandMisses(L, campaignParams(41), { all: true });
  assert.ok(miss.length > 0 && miss.every(m => m.startsWith('SOFT:')), `all SOFT, got ${JSON.stringify(miss)}`);
  assert.ok(miss.includes('SOFT:junctions') || miss.includes('SOFT:routes'), 'geometric SOFT miss flagged');
  assert.equal(bandMisses(L, {}, { all: true }).length, 0, 'no params ⇒ nothing required ⇒ no miss');
});
test('fallbackLevel — ALWAYS clears the HARD gate for every band (solvable / target / mathful)', () => {
  const cases = [...[5, 9, 10, 40, 41, 70, 100].map(n => ['campaign L' + n, campaignParams(n)]),
                 ...['hard'].map(d => ['endless ' + d, endlessParams(d)])];
  for(const [label, params] of cases){
    for(const seed of [1, 2, 123, 777, 0x9e3779b9 >>> 0]){
      const L = fallbackLevel(params, seed);
      const hard = bandMisses(L, params, { all: true }).filter(m => m.startsWith('HARD:'));
      assert.deepEqual(hard, [], `${label} seed${seed} fallback must clear HARD, got ${JSON.stringify(hard)}`);
      assert.equal(strandedOps(L), 0, `${label} seed${seed} fallback no stranded ops`);
    }
  }
});
test('fallbackLevel — endless-hard fallback clears the FULL gate incl. minSolutionPaths>=3 (runtime-reachable)', () => {
  // Endless re-rolls per session on runtime seeds, so its fallback is the one path a real player could hit.
  // The enriched 3-arc template must satisfy EVERY endless-hard invariant — no graceful degradation here.
  const params = endlessParams('hard');
  assert.equal(params.minSolutionPaths, 3);
  for(const seed of [1, 2, 42, 1000, 65535, 0x55555555 >>> 0]){
    const L = fallbackLevel(params, seed);
    assert.deepEqual(bandMisses(L, params, { all: true }), [], `endless-hard fallback seed${seed} must clear the full gate`);
    assert.ok(solveLevel(L, { enough: 3 }).solutionCount >= 3, `endless-hard fallback seed${seed} has >=3 distinct solutions`);
  }
});
test('fallbackLevel — banded fallback satisfies its routes+junctions floor for every band', () => {
  for(const n of [5, 10, 41, 100]){
    for(const seed of [3, 314, 271828]){
      const g = countGeoRoutes(fallbackLevel(campaignParams(n), seed));
      assert.ok(g.routes >= 2, `campaign L${n} seed${seed}: fallback routes ${g.routes} >= 2`);
      assert.ok(g.junctions >= bandTargets(n).junctions, `campaign L${n} seed${seed}: fallback junctions ${g.junctions} >= ${bandTargets(n).junctions}`);
    }
  }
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
  const grids={easy:4,medium:5,hard:7};   // iter-15 Stage B: Svær board raised 6→7 to outrank late campaign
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
/* daily streak math — hardening audit #2 (credits the SOLVED board's date, not wall-clock today) */
test('nextDaily — consecutive UTC days extend the streak', () => {
  // solving 06-05 the day after solving 06-04 → streak +1
  const r = nextDaily('2026-06-04', 3, '2026-06-05');
  assert.deepEqual(r, { date: '2026-06-05', streak: 4 });
});
test('nextDaily — a gap (missed day) resets the streak to 1', () => {
  const r = nextDaily('2026-06-03', 9, '2026-06-05');   // 06-04 missed
  assert.deepEqual(r, { date: '2026-06-05', streak: 1 });
});
test('nextDaily — first ever solve starts the streak at 1', () => {
  assert.deepEqual(nextDaily('', 0, '2026-06-05'), { date: '2026-06-05', streak: 1 });
});
test('nextDaily — re-recording the same date is idempotent (no double count)', () => {
  assert.deepEqual(nextDaily('2026-06-05', 4, '2026-06-05'), { date: '2026-06-05', streak: 4 });
});
test('nextDaily — solving an OLD board after UTC rolled over credits the board date, not today', () => {
  // The June-5 board opened pre-midnight and answered after UTC flips to June 6: it must record
  // 2026-06-05 (and extend from 2026-06-04), NOT consume 2026-06-06. (The bug recorded today.)
  const r = nextDaily('2026-06-04', 2, '2026-06-05');
  assert.equal(r.date, '2026-06-05', 'records the solved board date, not the wall-clock day');
  assert.equal(r.streak, 3);
});
test('nextDaily — MONOTONIC: an older board solved after a newer day never moves progress backwards (review r1)', () => {
  // The bug: nextDaily('2026-06-06', 5, '2026-06-05') used to return {date:'2026-06-05', streak:1},
  // un-consuming June 6 and destroying the streak. It must keep the newer record unchanged.
  assert.deepEqual(nextDaily('2026-06-06', 5, '2026-06-05'), { date: '2026-06-06', streak: 5 });
  assert.deepEqual(nextDaily('2026-06-06', 5, '2026-01-01'), { date: '2026-06-06', streak: 5 });   // months older
  assert.deepEqual(nextDaily('2026-06-06', 5, ''), { date: '2026-06-06', streak: 5 });             // no date → no-op
});
test('nextDaily — handles a month/year boundary correctly (Feb 28→29 leap, Dec 31→Jan 1)', () => {
  assert.deepEqual(nextDaily('2024-02-28', 1, '2024-02-29'), { date: '2024-02-29', streak: 2 });  // 2024 leap
  assert.deepEqual(nextDaily('2025-12-31', 5, '2026-01-01'), { date: '2026-01-01', streak: 6 });
});
test('isValidDay — accepts real UTC days, rejects garbage/impossible dates (review r2)', () => {
  for(const s of ['2026-06-07', '2024-02-29', '2025-12-31']) assert.equal(isValidDay(s), true, s);
  for(const s of ['', 'garbage', '2026-13-40', '2026-02-30', '9999-1-1', '20260607', null, 42, '2026-06-07T00:00:00Z'])
    assert.equal(isValidDay(s), false, String(s));
});
test('sanitizeDaily — drops corrupt/FUTURE persisted dates so today can recover (review r2)', () => {
  const today = '2026-06-07';
  assert.deepEqual(sanitizeDaily({ date: '2026-06-06', streak: 4 }, today), { date: '2026-06-06', streak: 4 }, 'valid past day kept');
  assert.deepEqual(sanitizeDaily({ date: today, streak: 2 }, today), { date: today, streak: 2 }, 'today kept');
  assert.deepEqual(sanitizeDaily({ date: '9999-01-01', streak: 5 }, today), { date: '', streak: 0 }, 'future date dropped (no permanent lock)');
  assert.deepEqual(sanitizeDaily({ date: 'garbage', streak: 5 }, today), { date: '', streak: 0 }, 'garbage dropped');
  assert.deepEqual(sanitizeDaily(null, today), { date: '', streak: 0 }, 'null dropped');
  assert.deepEqual(sanitizeDaily({ date: '2026-06-06', streak: -3 }, today), { date: '2026-06-06', streak: 0 }, 'negative streak clamped');
});
test('sanitizeDaily + nextDaily — a poisoned future date recovers on the next solve (review r2)', () => {
  // simulate the reported attack: localStorage holds {date:"9999-01-01"}; on load it is dropped, so
  // solving today credits normally instead of being permanently blocked by the monotonic guard.
  const cleaned = sanitizeDaily({ date: '9999-01-01', streak: 5 }, '2026-06-07');
  assert.deepEqual(nextDaily(cleaned.date, cleaned.streak, '2026-06-07'), { date: '2026-06-07', streak: 1 });
});
test('prevUtcDay — exact UTC predecessor across boundaries', () => {
  assert.equal(prevUtcDay('2026-06-05'), '2026-06-04');
  assert.equal(prevUtcDay('2026-01-01'), '2025-12-31');
  assert.equal(prevUtcDay('2024-03-01'), '2024-02-29');   // leap
  assert.equal(prevUtcDay('garbage'), '');                // unparseable → empty (streak resets, never throws)
});

/* highscore robustness — hardening audit #4 / review r3 */
test('sanitizeHighscores — keeps valid entries, drops corrupt/out-of-range ones', () => {
  const out = sanitizeHighscores({
    c1: { score: 1500, stars: 3 },        // valid
    c2: { score: 1e309, stars: 1e309 },   // Infinity → drop
    c3: { score: -5, stars: 2 },          // negative score → drop
    c4: { score: 200, stars: 7 },         // stars out of range → drop
    c5: { score: 2e9, stars: 2 },         // score beyond ceiling → drop
    c6: 'nope', c7: null,                 // non-objects → drop
    c8: { score: 800.9, stars: 2.9 }      // valid-ish → floored
  });
  assert.deepEqual(out.c1, { score: 1500, stars: 3 });
  assert.deepEqual(out.c8, { score: 800, stars: 2 });
  for(const k of ['c2','c3','c4','c5','c6','c7']) assert.equal(out[k], undefined, `${k} dropped`);
});
test('sanitizeHighscores — a corrupt best is DROPPED so a real win can replace it (not pinned at ceiling)', () => {
  const out = sanitizeHighscores({ c1: { score: 1e309, stars: 1e309 } });
  assert.equal(out.c1, undefined, 'corrupt entry removed (no unbeatable ceiling best)');
  // recordBest logic: isBest = !prev || total > prev.score || stars > prev.stars. With the entry gone,
  // prev is undefined → a normal modest win registers as a new best (replaceability restored).
  const prev = out.c1;
  const isBest = !prev || 1200 > prev.score || 3 > (prev.stars || 0);
  assert.equal(isBest, true, 'a normal win becomes the new best after the corrupt entry is dropped');
});
/* generator robustness — hardening audit #6: every generated level (the fallback escape hatch
   included) must satisfy its declared minSolutionPaths across the SHIPPED bands. A sweep over all
   100 campaign levels × several salts + endless/daily seeds — if generateCore ever drops to
   fallbackLevel() (a single corridor) for a multi-path band, this fails loudly instead of silently
   shipping a degenerate level. `enough` early-stops so no truncation/perf issue. */
test('generator — minSolutionPaths honoured across all campaign levels and several salts (no fallback escape)', () => {
  const salts = [1, 7, 12345, 0x9e3779b9 >>> 0, 4242, 99999];
  let checked = 0, multi = 0, fails = 0;
  for(const salt of salts){
    for(let n = 1; n <= CAMPAIGN_LEN; n++){
      const need = (campaignParams(n).minSolutionPaths || 1);
      const L = genCampaignLevel(n, salt);
      assert.ok(solveLevel(L, { stopFirst: true }).solvable, `campaign n${n} salt${salt} solvable`);
      assert.equal(strandedOps(L), 0, `campaign n${n} salt${salt} no stranded ops`);
      assert.ok(L.target >= 2 && L.target <= 100, `campaign n${n} salt${salt} target in [2,100]`);
      checked++;
      if(need >= 2){
        multi++;
        const r = solveLevel(L, { enough: need });
        if(!(r.solvable && r.solutionCount >= need)) fails++;
      }
    }
  }
  assert.ok(checked >= 600, `expected a full campaign×salts sweep, got ${checked}`);
  assert.ok(multi >= 100, `expected many multi-path levels in the sweep, got ${multi}`);
  assert.equal(fails, 0, `${fails} multi-path campaign levels fell below their minSolutionPaths (fallback escape?)`);
});
test('generator — endless/daily honour minSolutionPaths across a deterministic seed sweep', () => {
  const seeds = Array.from({ length: 40 }, (_, i) => (Math.imul(i + 1, 2654435761) + 1013904223) >>> 0);
  for(const seed of seeds){
    for(const diff of ['easy', 'medium', 'hard']){
      const need = endlessParams(diff).minSolutionPaths || 1;
      const L = genEndlessLevel(diff, seed);
      assert.ok(solveLevel(L, { stopFirst: true }).solvable, `endless ${diff} seed${seed} solvable`);
      if(need >= 2) assert.ok(solveLevel(L, { enough: need }).solutionCount >= need, `endless ${diff} seed${seed} >=${need} paths`);
    }
  }
  for(const date of ['2026-06-05', '2026-12-31', '2027-02-28', '2025-01-01']){
    const need = 2;   // dailyParams sets minSolutionPaths:2
    const L = genDailyLevel(date);
    assert.ok(solveLevel(L, { stopFirst: true }).solvable, `daily ${date} solvable`);
    assert.ok(solveLevel(L, { enough: need }).solutionCount >= need, `daily ${date} >=${need} paths`);
  }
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
  // 12.2 C — deterministic, timing-robust smoke guard (NOT a precise benchmark). The old test seeded
  // genEndlessLevel with Math.random() and asserted a single-sample worst < 900ms — non-deterministic
  // AND timing-sensitive, so it flaked at 959ms during the 3.8.1 release build. Now: a FIXED seed
  // sequence (reproducible workload), a WARMUP pass (JIT) that is not timed, then assert the MEDIAN
  // per-call cost is well under a generous cap. The median ignores GC/scheduler outliers, so a single
  // slow sample can't trip it — only a sustained per-call regression does. Modest sample count (the
  // engine-playthrough already generates 400 levels exhaustively; this is purely a perf smoke guard).
  const SEEDS = Array.from({ length: 15 }, (_, i) => (Math.imul(i + 1, 2654435761) + 1013904223) >>> 0);
  // warmup (JIT) — not timed
  for(let n = 1; n <= 20; n++) genCampaignLevel(n, 7);
  for(const s of SEEDS.slice(0, 5)) genEndlessLevel('hard', s);
  // timed per-call samples over a fixed deterministic workload
  const samples = [];
  for(let n = 1; n <= 30; n++){ const t = Date.now(); genCampaignLevel(n, 7); samples.push(Date.now() - t); }
  for(const s of SEEDS){ const t = Date.now(); genEndlessLevel('hard', s); samples.push(Date.now() - t); }
  samples.sort((x, y) => x - y);
  const median = samples[samples.length >> 1];
  // typical median ≈ tens of ms; 500ms is a wide margin (~8×) that still catches a real O(n²)-class blowup.
  assert.ok(median < 500, `median generation ${median}ms over ${samples.length} samples exceeded the 500ms smoke cap`);
});
