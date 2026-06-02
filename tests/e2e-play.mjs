import { chromium } from 'playwright-core';
import { URL } from './helpers.mjs';
const KEY = { U:'ArrowUp', D:'ArrowDown', L:'ArrowLeft', R:'ArrowRight' };

// path-returning BFS mirroring the shipped move() rules (operator bitmask + value band + quiz bitmask)
function bfsPath(L){
  const N=L.gridSize, lay=L.layout, target=L.target, maxMoves=L.maxMoves;
  const quizzes=L.quizzes||{};
  const opRe=/^[+\-*/]\d+$/; let st,gl,nb=0,nq=0; const bit={},inf={},qbit={};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const c=lay[y][x];
    if(c==='S')st={x,y};else if(c==='G')gl={x,y};
    else if(opRe.test(c)){bit[x+','+y]=nb;inf[x+','+y]={o:c[0],n:+c.slice(1)};nb++;}
    else if(c==='Q'){const k=x+','+y;if(quizzes[k]&&quizzes[k].required)qbit[k]=nq++;}}
  const allQ=(1<<nq)-1;
  const dirs=[['R',1,0],['L',-1,0],['U',0,-1],['D',0,1]];
  const seen=new Set([st.x+','+st.y+','+L.startValue+',0,0']);
  const q=[{x:st.x,y:st.y,v:L.startValue,m:0,qm:0,mv:0,par:null,mc:null}];let h=0;
  while(h<q.length){const s=q[h++];if(s.mv>=maxMoves)continue;
    for(const[mc,dx,dy]of dirs){const nx=s.x+dx,ny=s.y+dy;if(nx<0||ny<0||nx>=N||ny>=N||lay[ny][nx]==='#')continue;
      const ck=nx+','+ny;const b=bit[ck];let nv=s.v,nm=s.m,nqm=s.qm;
      if(b!==undefined&&(s.m&(1<<b))===0){const o=inf[ck].o,n=inf[ck].n;if(o==='/'&&s.v%n!==0)continue;nv=o==='+'?s.v+n:o==='-'?s.v-n:o==='*'?s.v*n:s.v/n;nm=s.m|(1<<b);}
      const qb=qbit[ck];if(qb!==undefined)nqm=s.qm|(1<<qb);
      if(nv>110||nv<-5)continue;if(nx===gl.x&&ny===gl.y&&(nv!==target||nqm!==allQ))continue;const key=nx+','+ny+','+nv+','+nm+','+nqm;if(seen.has(key))continue;seen.add(key);
      const nd={x:nx,y:ny,v:nv,m:nm,qm:nqm,mv:s.mv+1,par:s,mc};
      if(nx===gl.x&&ny===gl.y&&nv===target&&nqm===allQ){const seq=[];let p=nd;while(p.mc){seq.push(p.mc);p=p.par;}return seq.reverse();}
      q.push(nd);}}
  return null;
}

const b = await chromium.launch({ headless:true });   // use the chromium CI installs (R7), not system Chrome
const p = await b.newPage();
const pageErrors=[];
p.on('pageerror', e=>pageErrors.push(String(e)));
p.on('console', m=>{ if(m.type()==='error') pageErrors.push('console.error: '+m.text()); });
await p.addInitScript(()=>{ try{ localStorage.setItem('bunnys-math-quest-name','Tester'); localStorage.setItem('bunnys-math-quest-lang','en-US'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); }catch(e){} });
await p.goto(URL);

async function play(ref){
  const init = await p.evaluate((r)=>{ const lv=getLevel(r); loadLevelRef(r);
    return { lv, overlay:document.getElementById('overlay').className, status:gameState.status }; }, ref);
  const L = init.lv;
  if(init.overlay.includes('win') || init.overlay.includes('lose') || init.status!=='playing')
    return { ok:false, why:'not-fresh-at-load', overlay:init.overlay, status:init.status };
  const path = bfsPath(L);
  if(!path) return { ok:false, why:'no-solution', L };
  for(const mc of path){
    await p.keyboard.press(KEY[mc]);
    // a step toward a required quiz opens the modal and defers the move — answer correctly so the
    // bunny enters and play continues (mirrors a real player solving the quiz).
    let guard=0;
    while(await p.evaluate(()=>cqTest.quizOpen()) && guard++<8){
      await p.evaluate(()=>cqTest.quizPickCorrect());
      await p.waitForTimeout(300);   // let the correct-answer flash + completeQuiz() run
    }
  }
  const r = await p.evaluate(()=>({ cls:document.getElementById('overlay').className,
    fig:+document.getElementById('figureNum').textContent, moves:gameState.moves, status:gameState.status }));
  const won = r.cls.includes('win') && r.status==='won' && r.fig===L.target;
  const withinBudget = r.moves <= L.maxMoves;
  return { ok: won && withinBudget, won, withinBudget, moves:r.moves, max:L.maxMoves, grid:L.gridSize, target:L.target, fig:r.fig };
}

let pass=0, fail=0; const fails=[];
// campaign levels 1..36 (loaded directly; lock is a UI-only gate)
for(let n=1; n<=36; n++){
  const r = await play({ mode:'campaign', n });
  if(r.ok) pass++; else { fail++; fails.push(`campaign n=${n}: ${JSON.stringify(r)}`); }
}
console.log(`campaign 1..36: ${pass} passed, ${fail} failed`);

// 50 endless levels across difficulties
let rpass=0, rfail=0; const diffs=['easy','medium','hard'];
for(let i=0;i<50;i++){
  const diff=diffs[i%3];
  const ref = await p.evaluate((d)=>({ mode:'endless', diff:d, seed:(Math.random()*4294967296)>>>0 }), diff);
  const r = await play(ref);
  if(r.ok) rpass++; else { rfail++; fails.push(`endless ${JSON.stringify(ref)}: ${JSON.stringify(r)}`); }
}
console.log(`endless 50: ${rpass} passed, ${rfail} failed`);
if(fails.length) console.log('FAILURES:\n'+fails.slice(0,10).join('\n'));

// win overlay CTA pattern (A2): NÆSTE primary + MENU secondary; NÆSTE advances, MENU goes to menu
{
  const r0 = await play({ mode:'campaign', n:3 });
  if(!r0.ok) { fail++; fails.push('win-overlay setup: level 3 did not win: '+JSON.stringify(r0)); }
  const before = await p.evaluate(()=>gameState.ref.n);
  const cta = await p.evaluate(()=>({
    nextHidden: document.getElementById('overlayNextBtn').hidden,
    nextPrimary: document.getElementById('overlayNextBtn').classList.contains('btn-primary'),
    menuHidden: document.getElementById('overlayMenuBtn').hidden,
    menuSecondary: document.getElementById('overlayMenuBtn').classList.contains('btn-secondary')
  }));
  if(!cta.nextHidden && cta.nextPrimary && !cta.menuHidden && cta.menuSecondary)
    console.log('win-overlay CTA: ✅ NÆSTE primary + MENU secondary');
  else { fail++; fails.push('win-overlay CTA pattern wrong: '+JSON.stringify(cta)); }
  await p.click('#overlayNextBtn');
  await p.waitForTimeout(60);
  const after = await p.evaluate(()=>({ n:gameState.ref.n, status:gameState.status }));
  if(after.n===before+1) console.log(`win-overlay NÆSTE advances: ✅ ${before}→${after.n}`);
  else { fail++; fails.push('win-overlay NÆSTE did not advance: '+JSON.stringify({before, after})); }
  // MENU must NOT advance (stopPropagation) — it goes to the menu
  const r1 = await play({ mode:'campaign', n:6 });
  if(r1.ok){
    await p.click('#overlayMenuBtn');
    await p.waitForTimeout(60);
    const sc = await p.evaluate(()=>cqTest.screen());
    if(sc==='menu') console.log('win-overlay MENU button → menu: ✅');
    else { fail++; fails.push('overlay MENU button did not open menu: '+sc); }
  } else { fail++; fails.push('win-overlay menu setup: level 6 did not win'); }
}

// device detection on a desktop (pointer) context
{
  const dev = await p.evaluate(()=>gameState.device);
  if(dev==='pointer') console.log('device detection (desktop): ✅ pointer');
  else { fail++; fails.push('expected device=pointer on desktop, got '+dev); }
}

// Language toggle: verify all three locales render without error
await p.evaluate(() => setLanguage('en-US'));
await p.evaluate(() => setLanguage('de-DE'));
await p.evaluate(() => setLanguage('da-DK'));
await p.waitForTimeout(150);
if (pageErrors.length) { console.error('PAGE ERRORS:', pageErrors.join('\n')); process.exit(1); }
console.log('language toggle: ✅');
console.log('page errors: none');
await b.close();
process.exit((fail+rfail)>0 ? 1 : 0);
