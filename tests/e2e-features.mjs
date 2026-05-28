/* Feature e2e for Cipher Quest iteration 2: name gate, start menu, locked campaign,
   win-unlocks-next, pixel-art bunny flag + facing, checkered goal flag, localStorage migration. */
import { chromium } from 'playwright-core';
const URL = 'file:///~/source/repos/i-a-number/index.html';
const KEY = { U:'ArrowUp', D:'ArrowDown', L:'ArrowLeft', R:'ArrowRight' };

let problems=0; const ok=(c,m)=>{ if(c) console.log('  ✓ '+m); else { problems++; console.log('  ✗ FAIL: '+m); } };

const b = await chromium.launch({ channel:'chrome', headless:true });

async function fresh(initScript){
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(String(e))); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
  if(initScript) await p.addInitScript(initScript);
  await p.goto(URL);
  return { ctx, p, errs };
}

// solver for crafted/random levels
function bfsPath(L){
  const N=L.gridSize, lay=L.layout, target=L.target, maxMoves=L.maxMoves;
  const opRe=/^[+\-*/]\d+$/; let st,gl,nb=0; const bit={},inf={};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const c=lay[y][x];if(c==='S')st={x,y};else if(c==='G')gl={x,y};else if(opRe.test(c)){bit[x+','+y]=nb;inf[x+','+y]={o:c[0],n:+c.slice(1)};nb++;}}
  const dirs=[['R',1,0],['L',-1,0],['U',0,-1],['D',0,1]];
  const seen=new Set([st.x+','+st.y+','+L.startValue+',0']);
  const q=[{x:st.x,y:st.y,v:L.startValue,m:0,mv:0,par:null,mc:null}];let h=0;
  while(h<q.length){const s=q[h++];if(s.mv>=maxMoves)continue;
    for(const[mc,dx,dy]of dirs){const nx=s.x+dx,ny=s.y+dy;if(nx<0||ny<0||nx>=N||ny>=N||lay[ny][nx]==='#')continue;
      const ck=nx+','+ny;const bb=bit[ck];let nv=s.v,nm=s.m;
      if(bb!==undefined&&(s.m&(1<<bb))===0){const o=inf[ck].o,n=inf[ck].n;if(o==='/'&&s.v%n!==0)continue;nv=o==='+'?s.v+n:o==='-'?s.v-n:o==='*'?s.v*n:s.v/n;nm=s.m|(1<<bb);}
      if(nv>110||nv<-5)continue;const key=nx+','+ny+','+nv+','+nm;if(seen.has(key))continue;seen.add(key);
      const nd={x:nx,y:ny,v:nv,m:nm,mv:s.mv+1,par:s,mc};
      if(nx===gl.x&&ny===gl.y&&nv===target){const seq=[];let p=nd;while(p.mc){seq.push(p.mc);p=p.par;}return seq.reverse();}
      q.push(nd);}}
  return null;
}

/* ---------- 1. name gate on first load ---------- */
{
  console.log('\n[1] first-load name gate');
  const { ctx, p, errs } = await fresh();
  await p.waitForTimeout(150);
  const st = await p.evaluate(()=>({ nameOpen:cqTest.nameOpen(), nameVisible:document.getElementById('nameBack').classList.contains('show') }));
  ok(st.nameOpen && st.nameVisible, 'name modal shown when no name in storage');
  // OK disabled while empty, enabled after typing
  const emptyDisabled = await p.evaluate(()=>{ const i=document.getElementById('nameInput'); i.value=''; i.dispatchEvent(new Event('input')); return document.getElementById('nameOk').disabled; });
  ok(emptyDisabled, 'OK disabled when name empty');
  await p.fill('#nameInput', 'Astrid');
  const enabled = await p.evaluate(()=> !document.getElementById('nameOk').disabled);
  ok(enabled, 'OK enabled after typing');
  await p.click('#nameOk');
  const after = await p.evaluate(()=>({ nameOpen:cqTest.nameOpen(), name:localStorage.getItem('cipher-quest-name'), pn:document.getElementById('playerName').textContent }));
  ok(!after.nameOpen, 'name modal closed after OK');
  ok(after.name==='Astrid', 'cipher-quest-name saved');
  ok(after.pn==='ASTRID', 'top-bar shows name uppercase');
  ok(errs.length===0, 'no page errors');
  await ctx.close();
}

/* ---------- 2. start menu with mode cards (name present) ---------- */
{
  console.log('\n[2] start menu');
  const { ctx, p, errs } = await fresh(()=>{ localStorage.setItem('cipher-quest-name','Bo'); });
  await p.waitForTimeout(120);
  const st = await p.evaluate(()=>({
    screen:cqTest.screen(),
    nameOpen:cqTest.nameOpen(),
    menuVisible:!document.getElementById('menuScreen').classList.contains('hidden'),
    gameHidden:document.getElementById('gameScreen').classList.contains('hidden'),
    cards:['cardCampaign','cardEndless','cardDaily'].filter(id=>!document.getElementById(id).classList.contains('hidden')).length,
    continueHidden:document.getElementById('cardContinue').classList.contains('hidden')
  }));
  ok(st.screen==='menu' && st.menuVisible && st.gameHidden, 'opens to menu (not a level) when name present');
  ok(!st.nameOpen, 'no name modal when name present');
  ok(st.cards===3, 'campaign + endless + daily cards visible (3)');
  ok(st.continueHidden, 'continue card hidden with no last-played');
  ok(errs.length===0, 'no page errors');
  await ctx.close();
}

/* ---------- 3. continue card appears after playing ---------- */
{
  console.log('\n[3] continue card');
  const { ctx, p } = await fresh(()=>{ localStorage.setItem('cipher-quest-name','Bo'); });
  await p.waitForTimeout(80);
  await p.evaluate(()=>cqTest.startEndless('easy'));
  await p.evaluate(()=>cqTest.showMenu());
  const vis = await p.evaluate(()=> !document.getElementById('cardContinue').classList.contains('hidden'));
  ok(vis, 'continue card visible after a level was played');
  await ctx.close();
}

/* ---------- 4. locked campaign + win unlocks next ---------- */
{
  console.log('\n[4] locked campaign + picker + win-unlocks-next');
  const { ctx, p, errs } = await fresh(()=>{ localStorage.setItem('cipher-quest-name','Bo'); });
  await p.waitForTimeout(80);
  const init = await p.evaluate(()=>{ cqTest.resetCampaign(); cqTest.openPicker(); return {
    l1:cqTest.pickerCellLocked(1), l2:cqTest.pickerCellLocked(2), l3:cqTest.pickerCellLocked(3),
    u1:isLevelUnlocked(1,progress), u2:isLevelUnlocked(2,progress) }; });
  ok(init.l1===false, 'level 1 unlocked initially (not locked)');
  ok(init.l2===true && init.l3===true, 'levels 2 and 3 locked initially');
  // play & win level 1
  const L = await p.evaluate(()=>{ const lv=getLevel({mode:'campaign',n:1}); loadLevelRef({mode:'campaign',n:1}); return lv; });
  for(const mc of bfsPath(L)) await p.keyboard.press(KEY[mc]);
  const won = await p.evaluate(()=>gameState.status);
  ok(won==='won', 'level 1 completed');
  const after = await p.evaluate(()=>{ cqTest.openPicker(); return {
    l2:cqTest.pickerCellLocked(2), l3:cqTest.pickerCellLocked(3), done1:cqTest.pickerCellDone(1),
    u2:isLevelUnlocked(2,progress), u3:isLevelUnlocked(3,progress) }; });
  ok(after.l2===false && after.u2===true, 'level 2 clickable after winning level 1');
  ok(after.l3===true && after.u3===false, 'level 3 still locked');
  ok(after.done1===true, 'level 1 shows done state');
  ok(errs.length===0, 'no page errors');
  await ctx.close();
}

/* ---------- 5. restart re-locks ---------- */
{
  console.log('\n[5] restart campaign re-locks');
  const { ctx, p } = await fresh(()=>{ localStorage.setItem('cipher-quest-name','Bo'); localStorage.setItem('cipher-quest-progress', JSON.stringify({campaignSalt:5, completedLevels:[1,2,3], campaignReached:4, campaignCurrent:3, endlessDiff:'easy'})); });
  await p.waitForTimeout(80);
  const before = await p.evaluate(()=>isLevelUnlocked(3, progress));
  ok(before===true, 'level 3 unlocked before restart (3 completed)');
  const after = await p.evaluate(()=>{ cqTest.resetCampaign(); return { u2:isLevelUnlocked(2,progress), u1:isLevelUnlocked(1,progress), completed:progress.completedLevels.length }; });
  ok(after.u1===true && after.u2===false && after.completed===0, 'restart re-locks all but level 1');
  await ctx.close();
}

/* ---------- 6. bunny: flag value + facing rotation only on direction change ---------- */
{
  console.log('\n[6] bunny flag value + facing');
  const { ctx, p, errs } = await fresh(()=>{ localStorage.setItem('cipher-quest-name','Bo'); });
  await p.waitForTimeout(80);
  // open board with a crafted level: S at (0,0), +5 to the right, then path to G; lots of room to move
  const lvl = { gridSize:5, startValue:3, target:8, maxMoves:20, layout:[
    ['S','+5','.','.','.'],
    ['.','.','.','.','.'],
    ['.','.','.','.','.'],
    ['.','.','.','.','.'],
    ['.','.','.','.','G']] };
  const bunnyOk = await p.evaluate((L)=>{ cqTest.loadLevel(L); return { rects:cqTest.bunnyRectCount(), flag:cqTest.flagText() }; }, lvl);
  ok(bunnyOk.rects>40, 'bunny pixel-art has many static rects ('+bunnyOk.rects+')');
  ok(bunnyOk.flag==='3', 'flag shows start value 3');
  // move right onto +5 -> value 8, flag updates
  await p.keyboard.press('ArrowRight');
  const afterOp = await p.evaluate(()=>({ flag:cqTest.flagText(), val:gameState.value, facing:gameState.facing, rot:gameState.rotations }));
  ok(afterOp.val===8 && afterOp.flag==='8', 'flag updates to 8 after stepping on +5');
  ok(afterOp.facing==='R' && afterOp.rot===0, 'moving right (default facing) did not rotate');
  // move right again (same dir) -> no new rotation
  await p.keyboard.press('ArrowRight');
  const sameDir = await p.evaluate(()=>cqTest.state().rotations);
  ok(sameDir===0, 'second right move adds no rotation');
  // move down (new dir) -> rotation increments + transform set
  await p.keyboard.press('ArrowDown');
  const turn = await p.evaluate(()=>({ rot:cqTest.state().rotations, facing:cqTest.state().facing, tf:cqTest.bunnyTransform() }));
  ok(turn.rot===1 && turn.facing==='D', 'moving down changes facing + adds one rotation');
  ok(/rotate\(/.test(turn.tf), 'bunny body has a rotate() transform');
  ok(errs.length===0, 'no page errors');
  await ctx.close();
}

/* ---------- 7. goal cell renders digits on checkered flag ---------- */
{
  console.log('\n[7] checkered goal flag with digits');
  const { ctx, p } = await fresh(()=>{ localStorage.setItem('cipher-quest-name','Bo'); });
  await p.waitForTimeout(80);
  const g = await p.evaluate(()=>{
    const L={gridSize:3,startValue:2,target:5,maxMoves:6,layout:[['S','+3','G'],['.','.','.'],['.','.','.']]};
    cqTest.loadLevel(L);
    const goal=document.querySelector('.cell.goal');
    const num=goal.querySelector('.goalNum');
    const bg=getComputedStyle(goal).backgroundImage;
    return { txt:num?num.textContent:null, checker:/svg/.test(bg) };
  });
  ok(g.txt==='5', 'goal cell shows target digits (5)');
  ok(g.checker, 'goal cell has checkered-flag (svg) background');
  await ctx.close();
}

/* ---------- 8. localStorage migration i-a-number-* -> cipher-quest-* ---------- */
{
  console.log('\n[8] localStorage migration + idempotency');
  const { ctx, p } = await fresh(()=>{ localStorage.setItem('i-a-number-lang','de-DE'); localStorage.setItem('i-a-number-progress','{"mode":"campaign"}'); localStorage.setItem('cipher-quest-name','Bo'); });
  await p.waitForTimeout(120);
  const m = await p.evaluate(()=>({
    lang:localStorage.getItem('cipher-quest-lang'),
    prog:localStorage.getItem('cipher-quest-progress'),
    oldLang:localStorage.getItem('i-a-number-lang'),
    oldProg:localStorage.getItem('i-a-number-progress')
  }));
  ok(m.lang==='de-DE', 'lang migrated to cipher-quest-lang');
  ok(m.prog!==null, 'progress migrated to cipher-quest-progress');
  ok(m.oldLang===null && m.oldProg===null, 'old i-a-number-* keys removed (idempotent)');
  // reload: migration must not clobber existing cipher-quest data
  await p.reload();
  await p.waitForTimeout(100);
  const m2 = await p.evaluate(()=>localStorage.getItem('cipher-quest-name'));
  ok(m2==='Bo', 'second load keeps cipher-quest data (idempotent, no crash)');
  await ctx.close();
}

await b.close();
console.log(`\nFEATURE PROBLEMS: ${problems}`);
process.exit(problems>0?1:0);
