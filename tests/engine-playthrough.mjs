/* Full engine playthrough coverage (iteration 7, D1).
 *
 * Runs purely against the engine extracted from src/index.src.html (no browser):
 *   - 100 campaign levels (deterministic baked salt) — solve + simulate + invariants
 *   - 100 endless levels per difficulty (let/mellem/svaer) — same routine (300 total)
 *   - per-level invariant audit: target ∈ [2,100], no stranded operators, winnable within
 *     maxMoves, and >= minSolutionPaths distinct solutions where the params require it
 *
 * Invocation:
 *   node engine-playthrough.mjs              # default sweep, prints the summary line, exit 0/1
 *   node --test engine-playthrough.mjs       # runs under the test runner (no test() blocks → exit follows the script)
 *   BMQ_EXHAUSTIVE=1 node engine-playthrough.mjs   # heavier sweep: 3 campaign salts + 300 endless seeds/diff
 *   node engine-playthrough.mjs --seed=87    # re-run a single index (campaign 87 + endless seed 87 ×3) verbosely
 *
 * Wired into `prebuild` via the root "test" script, so every `npm run build` runs it.
 */
import { extractEngine, bfsPath, replay, strandedOps } from './helpers.mjs';

const E = extractEngine();
const { solveLevel, CAMPAIGN_LEN, genCampaignLevel, campaignParams, genEndlessLevel, endlessParams, genQuizQuestion, quizCategory, quizDifficulty, quizAnswer } = E;

const EXHAUSTIVE = process.env.BMQ_EXHAUSTIVE === '1';
const seedArg = (process.argv.find(a => a.startsWith('--seed=')) || '').split('=')[1];
const ONLY = seedArg ? Number(seedArg) : null;

// The default playthrough already does the FULL 100 campaign + 100 endless/difficulty sweep
// (it runs comfortably under the CI budget). EXHAUSTIVE widens it: campaign across 3 salts and
// 300 endless seeds per difficulty, for nightly / manual deep validation.
const DEFAULT_SALT = 1;                              // baked campaign salt for a fresh install
const CAMPAIGN_SALTS = EXHAUSTIVE ? [1, 2, 3] : [DEFAULT_SALT];
const ENDLESS_SEEDS = EXHAUSTIVE ? 300 : 100;
const DIFFS = [ { key: 'let', diff: 'easy' }, { key: 'mellem', diff: 'medium' }, { key: 'svaer', diff: 'hard' } ];

function ascii(L){ return L.layout.map(row => row.map(c => String(c).padStart(3, ' ')).join('')).join('\n'); }

// Returns null on success, or a human-readable failure detail string.
function checkLevel(label, L, params){
  if(!(L.target >= 2 && L.target <= 100)) return `target ${L.target} outside [2,100]`;
  const stranded = strandedOps(L);
  if(stranded !== 0) return `${stranded} stranded operator(s) (unreachable from start within the board)`;
  // engine's own solver must report at least one solution path...
  if(!solveLevel(L, { stopFirst: true }).solvable) return `engine solveLevel() reports the level unsolvable (maxMoves=${L.maxMoves})`;
  // ...and an independent BFS + faithful move() replay must actually reach the goal and win
  const path = bfsPath(L);
  if(!path) return `solveLevel said solvable but the independent BFS found no winning path (maxMoves=${L.maxMoves})`;
  if(path.length > L.maxMoves) return `solution path uses ${path.length} moves > maxMoves ${L.maxMoves}`;
  const r = replay(L, path);
  if(r.status !== 'won') return `replaying the first solution path ended '${r.status}' (value ${r.v}, ${r.mv} moves) instead of 'won'`;
  if(r.v !== L.target) return `final value ${r.v} !== target ${L.target}`;
  if(r.mv > L.maxMoves) return `replay used ${r.mv} moves > maxMoves ${L.maxMoves}`;
  const need = (params && params.minSolutionPaths) || 1;
  if(need > 1){
    const sc = solveLevel(L, { enough: need }).solutionCount;
    if(sc < need) return `expected >= ${need} distinct solution paths, found ${sc}`;
  }
  // Path A / review F2 + F4: BONUS specials (mystery off-path — bonus/hint/flavor) must NEVER be
  // required. Prove a BONUS-AVOIDING route exists by turning every BONUS coordinate into a wall (so
  // the solver cannot pass through it) while keeping ROUTE specials (teleport). A route that merely
  // *crosses* a BONUS cell would force its quiz at runtime, so floor-removal is not enough — wall it.
  // ROUTE specials (teleport) MAY be required by design.
  const bonus = (L.specials || []).filter(s => s.type !== 'teleport');
  if(bonus.length){
    const lay = L.layout.map(r => r.slice());
    for(const s of bonus) if(lay[s.y][s.x] === '.') lay[s.y][s.x] = '#';
    const bonusFree = { ...L, layout: lay, specials: (L.specials || []).filter(s => s.type === 'teleport') };
    if(!solveLevel(bonusFree, { stopFirst: true }).solvable) return `unsolvable when BONUS cells are walled off (a BONUS-avoiding route must exist) — bonus must never be required`;
    const bp = bfsPath(bonusFree);
    if(!bp || bp.length > L.maxMoves) return `no BONUS-avoiding route within maxMoves ${L.maxMoves} — bonus must never be required`;
  }
  // 12.1 #2: every level must REQUIRE at least one operator — no operator-avoiding winning route may
  // exist within maxMoves. Stepping on an operator always activates it, so model operators as walls
  // and re-solve; a solve there means the goal is reachable with value===target without changing the
  // value (only possible when startValue===target) — a degenerate "win without math" level.
  {
    const opRe = /^[+\-*/]\d+$/;
    const lay = L.layout.map(r => r.slice());
    for(let y = 0; y < lay.length; y++) for(let x = 0; x < lay[y].length; x++) if(opRe.test(lay[y][x])) lay[y][x] = '#';
    const opFree = { ...L, layout: lay, specials: (L.specials || []).filter(s => s.type === 'teleport') };
    if(solveLevel(opFree, { stopFirst: true }).solvable) return `winnable without activating any operator (an operator-avoiding route reaches the goal within maxMoves) — start=${L.startValue} target=${L.target}`;
  }
  return null;
}

function report(label, L, detail){
  console.error(`\n✗ ${label}: ${detail}`);
  console.error(`  startValue=${L.startValue} target=${L.target} maxMoves=${L.maxMoves} grid=${L.gridSize}`);
  const path = bfsPath(L);
  console.error(`  first solution path: ${path ? path.join('') : '(none)'}`);
  console.error('  layout:\n' + ascii(L).split('\n').map(r => '    ' + r).join('\n'));
}

let total = 0, invariantsOk = 0;
const failures = [];

function run(label, L, params){
  total++;
  const detail = checkLevel(label, L, params);
  if(detail === null){ invariantsOk++; return true; }
  failures.push(label);
  report(label, L, detail);
  return false;
}

// ---- single-index debug mode ----
if(ONLY !== null){
  console.log(`[--seed=${ONLY}] campaign ${ONLY} (salt ${DEFAULT_SALT}) + endless seed ${ONLY} ×3`);
  if(ONLY >= 1 && ONLY <= CAMPAIGN_LEN) run(`Campaign ${ONLY}`, genCampaignLevel(ONLY, DEFAULT_SALT), campaignParams(ONLY));
  for(const { key, diff } of DIFFS) run(`Endless ${key} seed ${ONLY}`, genEndlessLevel(diff, ONLY), endlessParams(diff));
  console.log(failures.length ? `FAIL (${failures.length})` : 'OK');
  process.exit(failures.length ? 1 : 0);
}

// ---- campaign ----
let campaignOk = 0, campaignTotal = 0;
for(const salt of CAMPAIGN_SALTS){
  for(let n = 1; n <= CAMPAIGN_LEN; n++){
    campaignTotal++;
    if(run(`Campaign ${n}` + (CAMPAIGN_SALTS.length > 1 ? ` (salt ${salt})` : ''), genCampaignLevel(n, salt), campaignParams(n))) campaignOk++;
  }
}

// ---- endless, per difficulty ----
const endlessOk = {}, endlessTotal = {};
for(const { key, diff } of DIFFS){
  endlessOk[key] = 0; endlessTotal[key] = 0;
  for(let seed = 1; seed <= ENDLESS_SEEDS; seed++){
    endlessTotal[key]++;
    if(run(`Endless ${key} seed ${seed}`, genEndlessLevel(diff, seed), endlessParams(diff))) endlessOk[key]++;
  }
}

// ---- quiz well-formedness coverage (instrumentation A, iter 12; reworked 12.2 A) ----
// 12.2 A: the goal quiz derives its CATEGORY from the level's own operators but FORWARD-generates the
// answer (ans = a∘b), INDEPENDENT of level.target — no more target-pinning and no addition fallback.
// This sweep is now a real gate: it verifies every campaign goal quiz (levels 4+) is well-formed
// (correct option = a∘b; distinct non-negative-integer options; valid correctIndex; − keeps a≥b; ÷
// keeps b≥2 with exact division) and reports the operator-category mix actually used (a curriculum
// data point, not a gate). A malformed quiz pushes a failure → non-zero exit.
function quizAudit(salt){
  let quizLevels = 0, wellFormed = 0; const byOp = { '+': 0, '-': 0, '*': 0, '/': 0 };
  for(let n = 4; n <= CAMPAIGN_LEN; n++){
    const L = genCampaignLevel(n, salt);
    quizLevels++;
    const q = genQuizQuestion('goal', 0, quizDifficulty({ mode: 'campaign', n }), quizCategory(L), L.quizSeed);
    const parts = q.text.split(' '), a = +parts[0], b = +parts[2];
    const op = parts[1] === '×' ? '*' : parts[1] === '÷' ? '/' : parts[1];
    const ok = new Set(q.options).size === q.options.length
      && q.options.every(o => Number.isInteger(o) && o >= 0)
      && q.correctIndex >= 0 && q.correctIndex < q.options.length
      && q.options[q.correctIndex] === quizAnswer(a, b, op)
      && (op !== '-' || a >= b)
      && (op !== '/' || (b >= 2 && a % b === 0));
    if(ok){ wellFormed++; byOp[op] = (byOp[op] | 0) + 1; }
    else failures.push(`Campaign ${n} goal quiz malformed: "${q.text}" opts=${JSON.stringify(q.options)} correctIndex=${q.correctIndex}`);
  }
  return { quizLevels, wellFormed, byOp };
}
{
  const cov = quizAudit(DEFAULT_SALT);
  if(cov.quizLevels > 0){
    const mix = Object.entries(cov.byOp).filter(([, c]) => c).map(([op, c]) => `${op}:${c}`).join(' ');
    console.log(`quiz well-formedness: ${cov.wellFormed}/${cov.quizLevels} campaign goal quizzes well-formed (levels 4–${CAMPAIGN_LEN})  [op mix ${mix}]`);
  } else {
    console.log('quiz well-formedness: no goal-quiz levels found in the campaign sweep');
  }
  // quiz-trigger rate + specials presence (iter-12 instrumentation)
  let withSpecials = 0, totalSpecials = 0;
  for(let n = 1; n <= CAMPAIGN_LEN; n++){ const L = genCampaignLevel(n, DEFAULT_SALT); const sc = (L.specials || []).length; if(sc){ withSpecials++; totalSpecials += sc; } }
  console.log(`specials: ${withSpecials}/${CAMPAIGN_LEN} campaign levels carry specials (${totalSpecials} total); goal-quiz active on ${cov.quizLevels}/${CAMPAIGN_LEN} levels (4+)`);
}

const mark = (ok, t) => (ok === t ? '✅' : `❌ (${t - ok} failed)`);
const summary = `playthrough: campaign ${campaignOk}/${campaignTotal} ${mark(campaignOk, campaignTotal)}`
  + DIFFS.map(({ key }) => ` | endless ${key} ${endlessOk[key]}/${endlessTotal[key]} ${mark(endlessOk[key], endlessTotal[key])}`).join('')
  + ` | invariants ${invariantsOk}/${total} ${mark(invariantsOk, total)}`;

if(failures.length){
  console.error(`\n${summary}`);
  console.error(`\n${failures.length} level(s) failed — see detail above. Re-run a single one with: node engine-playthrough.mjs --seed=<n>`);
  process.exit(1);
}
console.log(summary + (EXHAUSTIVE ? '  [exhaustive]' : ''));
