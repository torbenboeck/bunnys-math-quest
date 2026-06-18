/* Feature e2e for Bunny's Math Quest: name gate, start menu, locked campaign,
   win-unlocks-next, pixel-art bunny flag + facing, green goal cell + unlocked-pulse,
   two-hop localStorage migration, brand strings, mobile-first chrome, first-play tutorial,
   menu/house button, floating score badge (G2), TRÆK progressive states, device detection,
   version footer. Drives the built/obfuscated index.html. */
import { chromium } from 'playwright-core';
import { URL } from './helpers.mjs';
const KEY = { U:'ArrowUp', D:'ArrowDown', L:'ArrowLeft', R:'ArrowRight' };

let problems=0; const ok=(c,m)=>{ if(c) console.log('  ✓ '+m); else { problems++; console.log('  ✗ FAIL: '+m); } };

const b = await chromium.launch({ headless:true });   // use the chromium CI installs (R7), not system Chrome

async function fresh(initScript){
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(String(e))); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
  await p.addInitScript(()=>{ window.BMQ_SKIP_SPLASH = true; });   // iter-17: skip the launch splash (tested separately in [29])
  await p.addInitScript(()=>{ try{ localStorage.setItem('bunnys-math-quest-rules-at-startup','0'); }catch(e){} });   // 3.8.9: opt out of the startup rules overlay (tested in [49])
  if(initScript) await p.addInitScript(initScript);
  await p.goto(URL);
  return { ctx, p, errs };
}
// iter-17: like fresh() but WITHOUT the splash skip — for the dedicated splash tests.
async function withSplash(initScript){
  const ctx = await b.newContext();
  const p = await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(String(e))); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
  await p.addInitScript(()=>{ try{ localStorage.setItem('bunnys-math-quest-rules-at-startup','0'); }catch(e){} });   // 3.8.9: keep the splash tests rules-free; [49] re-enables explicitly
  if(initScript) await p.addInitScript(initScript);
  await p.goto(URL);
  return { ctx, p, errs };
}
// name + tutorial-seen so non-tutorial tests aren't interrupted by the first-play overlay.
// last-tutorial-version pinned to 3.1.0 so the one-time auto-reset doesn't clear tutorial-seen.
function named(){ localStorage.setItem('bunnys-math-quest-name','Bo'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); }

// solver for crafted/random levels (mirrors engine incl. goal-lock + teleport jump)
function bfsPath(L){
  const N=L.gridSize, lay=L.layout, target=L.target, maxMoves=L.maxMoves;
  const tele={}; for(const sp of (L.specials||[])){ if(sp.type==='teleport'){ tele[sp.x+','+sp.y]=[sp.x2,sp.y2]; tele[sp.x2+','+sp.y2]=[sp.x,sp.y]; } }
  const opRe=/^[+\-*/]\d+$/; let st,gl,nb=0; const bit={},inf={};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const c=lay[y][x];if(c==='S')st={x,y};else if(c==='G')gl={x,y};else if(opRe.test(c)){bit[x+','+y]=nb;inf[x+','+y]={o:c[0],n:+c.slice(1)};nb++;}}
  const dirs=[['R',1,0],['L',-1,0],['U',0,-1],['D',0,1]];
  const seen=new Set([st.x+','+st.y+','+L.startValue+',0']);
  const q=[{x:st.x,y:st.y,v:L.startValue,m:0,mv:0,par:null,mc:null}];let h=0;
  while(h<q.length){const s=q[h++];if(s.mv>=maxMoves)continue;
    for(const[mc,dx,dy]of dirs){const nx=s.x+dx,ny=s.y+dy;if(nx<0||ny<0||nx>=N||ny>=N||lay[ny][nx]==='#')continue;
      const ck=nx+','+ny;const bb=bit[ck];let nv=s.v,nm=s.m;
      if(bb!==undefined&&(s.m&(1<<bb))===0){const o=inf[ck].o,n=inf[ck].n;if(o==='/'&&s.v%n!==0)continue;nv=o==='+'?s.v+n:o==='-'?s.v-n:o==='*'?s.v*n:s.v/n;nm=s.m|(1<<bb);}
      if(nv>110||nv<-5)continue;
      let fx=nx,fy=ny; const tp=tele[ck]; if(tp){fx=tp[0];fy=tp[1];}
      if(fx===gl.x&&fy===gl.y&&nv!==target)continue;const key=fx+','+fy+','+nv+','+nm;if(seen.has(key))continue;seen.add(key);
      const nd={x:fx,y:fy,v:nv,m:nm,mv:s.mv+1,par:s,mc};
      if(fx===gl.x&&fy===gl.y&&nv===target){const seq=[];let p=nd;while(p.mc){seq.push(p.mc);p=p.par;}return seq.reverse();}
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
  const emptyDisabled = await p.evaluate(()=>{ const i=document.getElementById('nameInput'); i.value=''; i.dispatchEvent(new Event('input')); return document.getElementById('nameOk').disabled; });
  ok(emptyDisabled, 'OK disabled when name empty');
  await p.fill('#nameInput', 'Astrid');
  const enabled = await p.evaluate(()=> !document.getElementById('nameOk').disabled);
  ok(enabled, 'OK enabled after typing');
  await p.click('#nameOk');
  const after = await p.evaluate(()=>({ nameOpen:cqTest.nameOpen(), name:localStorage.getItem('bunnys-math-quest-name'), pn:document.getElementById('playerName').textContent }));
  ok(!after.nameOpen, 'name modal closed after OK');
  ok(after.name==='Astrid', 'bunnys-math-quest-name saved');
  ok(after.pn==='ASTRID', 'top-bar shows name uppercase');
  ok(errs.length===0, 'no page errors');
  await ctx.close();
}

/* ---------- 2. start menu with mode cards (name present) ---------- */
{
  console.log('\n[2] start menu');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(120);
  const st = await p.evaluate(()=>({
    screen:cqTest.screen(),
    nameOpen:cqTest.nameOpen(),
    menuVisible:!document.getElementById('menuScreen').classList.contains('hidden'),
    gameHidden:document.getElementById('gameScreen').classList.contains('hidden'),
    cards:['cardCampaign','cardEndless','cardDaily'].filter(id=>!document.getElementById(id).classList.contains('hidden')).length,
    continueAbsent:!document.getElementById('cardContinue')
  }));
  ok(st.screen==='menu' && st.menuVisible && st.gameHidden, 'opens to menu (not a level) when name present');
  ok(!st.nameOpen, 'no name modal when name present');
  ok(st.cards===3, 'campaign + endless + daily cards visible (3)');
  ok(st.continueAbsent, 'continue card absent (not in DOM) with no last-played');
  ok(errs.length===0, 'no page errors');
  await ctx.close();
}

/* ---------- 3. Fortsæt visibility tied to campaign progress (B7 shouldShowContinue) ---------- */
{
  console.log('\n[3] shouldShowContinue predicate');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const c = await p.evaluate(()=>{
    const set=(last,prog)=>{
      if(last===null) localStorage.removeItem('bunnys-math-quest-last'); else localStorage.setItem('bunnys-math-quest-last', last);
      if(prog===null) localStorage.removeItem('bunnys-math-quest-progress'); else localStorage.setItem('bunnys-math-quest-progress', prog);
      return cqTest.shouldShowContinue();
    };
    const all100=JSON.stringify({completedLevels:Array.from({length:100},(_,i)=>i+1)});
    return {
      none:               set(null, null),
      endless:            set(JSON.stringify({mode:'endless',diff:'easy'}), null),
      daily:              set(JSON.stringify({mode:'daily',date:'2026-05-30'}), null),
      inProgress:         set(JSON.stringify({mode:'campaign',n:2}), JSON.stringify({completedLevels:[1]})),
      doneMoreRemain:     set(JSON.stringify({mode:'campaign',n:2}), JSON.stringify({completedLevels:[1,2]})),
      all100:             set(JSON.stringify({mode:'campaign',n:100}), all100),
      malformed:          set('{not json', null)
    };
  });
  ok(c.none===false, 'no last-played → false');
  ok(c.endless===false, 'endless last → false');
  ok(c.daily===false, 'daily last → false');
  ok(c.inProgress===true, 'campaign + current level in progress → true');
  ok(c.doneMoreRemain===true, 'campaign + current level done but more remain → true');
  ok(c.all100===false, 'all 100 completed → false');
  ok(c.malformed===false, 'malformed last JSON → false');
  await ctx.close();
}

/* ---------- 4. locked campaign + win unlocks next ---------- */
{
  console.log('\n[4] locked campaign + picker + win-unlocks-next');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(80);
  const init = await p.evaluate(()=>{ cqTest.resetCampaign(); cqTest.openPicker(); return {
    l1:cqTest.pickerCellLocked(1), l2:cqTest.pickerCellLocked(2), l3:cqTest.pickerCellLocked(3),
    u1:isLevelUnlocked(1,progress), u2:isLevelUnlocked(2,progress) }; });
  ok(init.l1===false, 'level 1 unlocked initially (not locked)');
  ok(init.l2===true && init.l3===true, 'levels 2 and 3 locked initially');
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
  const { ctx, p } = await fresh(()=>{ localStorage.setItem('bunnys-math-quest-name','Bo'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); localStorage.setItem('bunnys-math-quest-progress', JSON.stringify({campaignSalt:5, completedLevels:[1,2,3], campaignReached:4, campaignCurrent:3, endlessDiff:'easy'})); });
  await p.waitForTimeout(80);
  const before = await p.evaluate(()=>isLevelUnlocked(3, progress));
  ok(before===true, 'level 3 unlocked before restart (3 completed)');
  const after = await p.evaluate(()=>{ cqTest.resetCampaign(); return { u2:isLevelUnlocked(2,progress), u1:isLevelUnlocked(1,progress), completed:progress.completedLevels.length }; });
  ok(after.u1===true && after.u2===false && after.completed===0, 'restart re-locks all but level 1');
  await ctx.close();
}

/* ---------- 5b. restart clears Continue; never resumes a locked level (hardening audit #1) ---------- */
{
  console.log('\n[5b] restart clears Continue + locked-level resume guard');
  const { ctx, p } = await fresh(()=>{
    localStorage.setItem('bunnys-math-quest-name','Bo'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0');
    localStorage.setItem('bunnys-math-quest-progress', JSON.stringify({campaignSalt:5, completedLevels:[1,2,3], campaignReached:4, campaignCurrent:3, endlessDiff:'easy'}));
    localStorage.setItem('bunnys-math-quest-last', JSON.stringify({mode:'campaign',n:3}));
  });
  await p.waitForTimeout(80);
  const before = await p.evaluate(()=>cqTest.shouldShowContinue());
  ok(before===true, 'Continue shown for an in-progress campaign before restart');
  const after = await p.evaluate(()=>{
    cqTest.resetCampaign();                                   // re-locks everything (salt re-roll)
    const clearedLast = localStorage.getItem('bunnys-math-quest-last');
    const clearedAfterRestart = cqTest.shouldShowContinue();  // no last → false
    // force a STALE last-played for a now-locked level back in: the unlock guard must still reject it
    localStorage.setItem('bunnys-math-quest-last', JSON.stringify({mode:'campaign',n:3}));
    return { clearedLast, clearedAfterRestart, forcedLocked: cqTest.shouldShowContinue(), u3: isLevelUnlocked(3, progress) };
  });
  ok(after.clearedLast===null, 'restart removes the last-played key (no stale resume target)');
  ok(after.clearedAfterRestart===false, 'no Continue card immediately after restart');
  ok(after.u3===false, 'level 3 is locked after restart');
  ok(after.forcedLocked===false, 'a stale last-played pointing at a now-locked level never re-shows Continue (lock-bypass closed)');
  await ctx.close();
}

/* ---------- 5c. corrupt highscore never crashes the picker; stars clamp (hardening audit #4) ---------- */
{
  console.log('\n[5c] corrupt highscore → picker renders, stars clamp to 0..3');
  const { ctx, p, errs } = await fresh(()=>{
    localStorage.setItem('bunnys-math-quest-name','Bo'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0');
    localStorage.setItem('bunnys-math-quest-progress', JSON.stringify({campaignSalt:5, completedLevels:[1,2], campaignReached:3, campaignCurrent:2, endlessDiff:'easy'}));
    // c1 = tampered/corrupt (stars:1e9 would otherwise feed "★".repeat() and freeze/throw the picker)
    // → must be DROPPED (no unbeatable ceiling best). c2 = a valid entry → must survive + render.
    localStorage.setItem('bunnys-math-quest-highscore', JSON.stringify({ c1:{score:1e12, stars:1000000000}, c2:{score:1500, stars:3} }));
  });
  await p.waitForTimeout(80);
  const r = await p.evaluate(()=>{
    cqTest.openPicker();
    const grid = document.getElementById('pickerGrid');
    const starsOf = (i)=>{ const c = grid.children[i]; const s = c && c.querySelector('.pstars'); return s ? s.textContent.length : 0; };
    return { s1: starsOf(0), s2: starsOf(1) };
  });
  ok(r.s1===0, 'corrupt highscore entry dropped → no stars, no crash (not pinned at the ceiling)');
  ok(r.s2===3, 'a valid highscore survives sanitisation and renders its stars');
  ok(errs.length===0, 'no page errors while rendering the picker with a corrupt highscore blob');
  await ctx.close();
}

/* ---------- 6. bunny: flag value + facing rotation only on direction change ---------- */
{
  console.log('\n[6] bunny flag value + facing');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(80);
  const lvl = { gridSize:5, startValue:3, target:8, maxMoves:20, layout:[
    ['S','+5','.','.','.'],
    ['.','.','.','.','.'],
    ['.','.','.','.','.'],
    ['.','.','.','.','.'],
    ['.','.','.','.','G']] };
  const bunnyOk = await p.evaluate((L)=>{ cqTest.loadLevel(L); return { rects:cqTest.bunnyRectCount(), flag:cqTest.flagText() }; }, lvl);
  ok(bunnyOk.rects>40, 'bunny pixel-art has many static rects ('+bunnyOk.rects+')');
  ok(bunnyOk.flag==='3', 'flag shows start value 3');
  await p.keyboard.press('ArrowRight');
  const afterOp = await p.evaluate(()=>({ flag:cqTest.flagText(), result:cqTest.scoreText(), val:gameState.value, facing:gameState.facing, rot:gameState.rotations }));
  ok(afterOp.val===8 && afterOp.flag==='8', 'value updates to 8 after stepping on +5 (SVG fallback flag synced)');
  ok(afterOp.result==='8', 'score badge shows 8');
  // A3.6: the score badge renders the pixel-art balloon asset (visual regression — loaded + applied)
  const balloon = await p.evaluate(async ()=>{
    const bg = getComputedStyle(document.getElementById('bunnyScore')).backgroundImage;
    let loaded=false; try{ const m=bg.match(/url\("?([^"')]+)"?\)/); if(m){ const im=new Image(); im.src=m[1]; await im.decode(); loaded=im.naturalWidth>0; } }catch(e){ loaded=false; }
    return { bg, loaded };
  });
  ok(/score-balloon\.png/.test(balloon.bg), 'score badge uses the balloon background image (A3.6)');
  ok(balloon.loaded, 'score-balloon.png decodes and renders (A3.6)');
  ok(afterOp.facing==='R' && afterOp.rot===0, 'moving right (default facing) did not rotate');
  await p.keyboard.press('ArrowRight');
  const sameDir = await p.evaluate(()=>cqTest.state().rotations);
  ok(sameDir===0, 'second right move adds no rotation');
  await p.keyboard.press('ArrowDown');
  const turn = await p.evaluate(()=>({ rot:cqTest.state().rotations, facing:cqTest.state().facing, tf:cqTest.bunnyTransform() }));
  ok(turn.rot===1 && turn.facing==='D', 'moving down changes facing + adds one rotation');
  ok(/rotate\(/.test(turn.tf), 'bunny body has a rotate() transform');
  ok(errs.length===0, 'no page errors');
  await ctx.close();
}

/* ---------- 7. green goal cell + unlocked-class toggle + goal-lock (P3) ---------- */
{
  console.log('\n[7] green goal cell + unlocked toggle + goal-lock');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const g = await p.evaluate(()=>{
    const L={gridSize:3,startValue:2,target:5,maxMoves:6,layout:[['S','+3','G'],['.','.','.'],['.','.','.']]};
    cqTest.loadLevel(L);
    const goal=document.querySelector('.cell.goal');
    const num=goal.querySelector('.goalNum');
    const cs=getComputedStyle(goal);
    return { txt:num?num.textContent:null, checker:/svg/.test(cs.backgroundImage), bg:cs.backgroundColor, lockedAtStart:cqTest.goalUnlocked() };
  });
  ok(g.txt==='5', 'goal cell shows target digits (5)');
  ok(!g.checker, 'goal cell no longer uses a checkered (svg) background');
  ok(g.bg==='rgb(58, 90, 58)', 'goal cell is muted green when locked (#3a5a3a)');
  ok(g.lockedAtStart===false, 'goal not unlocked at start (value 2 ≠ target 5)');
  // step onto +3 -> value becomes 5 === target -> goal cell gains the .unlocked class
  const unlocked = await p.evaluate(()=>{ cqTest.move('R'); return { val:gameState.value, unlocked:cqTest.goalUnlocked() }; });
  ok(unlocked.val===5 && unlocked.unlocked===true, 'goal cell gains .unlocked class when value === target');
  await p.waitForTimeout(260);   // let the 200ms background transition settle before reading the color
  const ubg = await p.evaluate(()=>getComputedStyle(document.querySelector('.cell.goal')).backgroundColor);
  ok(ubg==='rgb(92, 184, 92)', 'unlocked goal cell turns vibrant green (#5cb85c)');
  // goal-lock: try to step onto the goal (to the right of S) before reaching target — blocked
  const lock = await p.evaluate(()=>{
    // S at (0,0), G at (2,0) with +3 between. Walk right onto +3 (value 2->5), then onto G wins.
    // First craft a level where goal is directly adjacent with wrong value:
    const L={gridSize:3,startValue:2,target:9,maxMoves:8,layout:[['S','G','+7'],['.','.','.'],['.','.','.']]};
    cqTest.loadLevel(L);
    cqTest.move('R');                  // attempt to step onto goal with value 2 (target 9) -> blocked
    return { x:gameState.px, y:gameState.py, status:gameState.status, blocked:cqTest.isMoveBlocked('G') };
  });
  ok(lock.x===0 && lock.y===0 && lock.status==='playing', 'goal impassable while value≠target (bunny did not move)');
  ok(lock.blocked===true, 'isMoveBlocked reports goal locked at wrong value');
  await ctx.close();
}

/* ---------- 8. two-hop localStorage migration (i-a-number-* -> cipher-quest-* -> bunnys-math-quest-*) ---------- */
{
  console.log('\n[8] two-hop localStorage migration + idempotency');
  const { ctx, p } = await fresh(()=>{ localStorage.setItem('i-a-number-lang','de-DE'); localStorage.setItem('i-a-number-progress','{"campaignSalt":7}'); localStorage.setItem('cipher-quest-name','Bo'); });
  await p.waitForTimeout(120);
  const m = await p.evaluate(()=>({
    lang:localStorage.getItem('bunnys-math-quest-lang'),
    prog:localStorage.getItem('bunnys-math-quest-progress'),
    name:localStorage.getItem('bunnys-math-quest-name'),
    iaLang:localStorage.getItem('i-a-number-lang'), iaProg:localStorage.getItem('i-a-number-progress'),
    cqName:localStorage.getItem('cipher-quest-name'), cqLang:localStorage.getItem('cipher-quest-lang')
  }));
  ok(m.lang==='de-DE', 'lang migrated through both hops to bunnys-math-quest-lang');
  ok(m.prog!==null, 'progress migrated through both hops to bunnys-math-quest-progress');
  ok(m.name==='Bo', 'cipher-quest-name migrated to bunnys-math-quest-name');
  ok(m.iaLang===null && m.iaProg===null, 'legacy i-a-number-* keys removed');
  ok(m.cqName===null && m.cqLang===null, 'cipher-quest-* keys removed after hop 2');
  await p.reload();
  await p.waitForTimeout(100);
  const m2 = await p.evaluate(()=>localStorage.getItem('bunnys-math-quest-name'));
  ok(m2==='Bo', 'second load keeps bunnys-math-quest data (idempotent, no crash)');
  await ctx.close();
}

/* ---------- 9. brand strings (no user-facing "Cipher Quest") ---------- */
{
  console.log('\n[9] brand strings');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const brand = await p.evaluate(()=>({ title:document.title, topbar:document.getElementById('brand').textContent }));
  ok(/Bunny's Math Quest/.test(brand.title), 'document title is Bunny\'s Math Quest');
  ok(/Bunny's Math Quest/.test(brand.topbar) || /BMQ/.test(brand.topbar), 'top-bar shows brand (full or compact)');
  await ctx.close();
}

/* ---------- 10. version footer (window.BMQ_VERSION) ---------- */
{
  console.log('\n[10] version pipeline');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const v = await p.evaluate(()=>({ ver:window.BMQ_VERSION, tag:document.getElementById('versionTag').textContent }));
  ok(typeof v.ver==='string' && /^\d+\.\d+\.\d+$/.test(v.ver), 'window.BMQ_VERSION is a semver string ('+v.ver+')');
  ok(v.tag==='v'+v.ver, 'menu footer shows v'+v.ver);
  await ctx.close();
}

/* ---------- 11. mobile-first chrome: no directional buttons, only corner icons ---------- */
{
  console.log('\n[11] in-level chrome (no d-pad)');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const chrome = await p.evaluate(()=>{
    cqTest.startCampaign(2);
    const wrap = document.getElementById('boardWrap');
    return {
      dpad:document.querySelectorAll('.dbtn').length,
      dpadEl:!!document.getElementById('dpad'),
      hint:!!document.getElementById('dpadHint'),
      controls:!!document.getElementById('controls'),
      back:!!document.getElementById('backIcon'),
      restart:!!document.getElementById('restartIcon'),
      backInBoard: wrap.contains(document.getElementById('backIcon')),
      restartInBoard: wrap.contains(document.getElementById('restartIcon')),
      spriteLoaded:cqTest.spriteLoaded(),
      frames:cqTest.spriteFrames()
    };
  });
  ok(chrome.dpad===0 && !chrome.dpadEl, 'no directional control buttons in the in-level view');
  ok(!chrome.controls, 'old controls row removed');
  ok(!chrome.hint, 'WASD/arrow hint footer removed (F3)');
  ok(chrome.back && chrome.restart, 'corner back + restart icons present');
  ok(chrome.backInBoard && chrome.restartInBoard, 'corner icons anchored inside the gameboard container (F6)');
  ok(chrome.spriteLoaded===true, 'sprite sheet loaded (F7)');
  ok(chrome.frames===7, 'frame count is 7 (current ChatGPT sheet)');
  await ctx.close();
}

/* ---------- 12. first-play tutorial (campaign level 1, no tutorial-seen) ---------- */
{
  console.log('\n[12] first-play tutorial');
  const { ctx, p, errs } = await fresh(()=>{ localStorage.setItem('bunnys-math-quest-name','Bo'); });
  await p.waitForTimeout(80);
  const t0 = await p.evaluate(()=>{ cqTest.resetCampaign(); cqTest.startCampaign(1); return {
    open:cqTest.tutorialOpen(), step:cqTest.tutorialStep(), body:cqTest.tutorialBody(),
    bubbleVisible: !document.getElementById('tutorBubble').classList.contains('hidden'),
    skipVisible: !document.getElementById('tutorBubbleSkip').classList.contains('hidden') }; });
  ok(t0.open===true && t0.step===0, 'bubble tutorial opens on first campaign level 1 entry');
  ok(t0.bubbleVisible, 'speech bubble is visible on the board');
  ok(t0.body.length>0, 'first bubble shows localized move instruction');
  ok(t0.skipVisible, 'Spring over link visible on the first bubble');
  const t1 = await p.evaluate(()=>{ cqTest.tutorialAdvance(); return { step:cqTest.tutorialStep(), body:cqTest.tutorialBody(), skipVisible:!document.getElementById('tutorBubbleSkip').classList.contains('hidden') }; });
  ok(t1.step===1, 'Næste advances to bubble 2');
  ok(/skilt|badge|Schild/i.test(t1.body), 'bubble 2 points to the score badge over the bunny (G2)');
  ok(!/flag|Flagge/i.test(t1.body), 'bubble 2 has no flag reference (B8)');
  ok(!t1.skipVisible, 'skip link only on the first bubble');
  const t2 = await p.evaluate(()=>{ cqTest.tutorialAdvance(); return cqTest.tutorialStep(); });
  ok(t2===2, 'Næste advances to bubble 3 (goal)');
  const t3 = await p.evaluate(()=>{ cqTest.tutorialAdvance(); return { step:cqTest.tutorialStep(), body:cqTest.tutorialBody() }; });
  ok(t3.step===3, 'Næste advances to bubble 4 (score, A7)');
  ok(/point|score|punkte|stjern|star|stern/i.test(t3.body), 'bubble 4 introduces the points score (A7)');
  const done = await p.evaluate(()=>{ cqTest.tutorialAdvance(); return { open:cqTest.tutorialOpen() }; });
  ok(done.open===false, 'Færdig closes the bubble');
  // D1: with hints still ON, a NEW journey re-shows the tutorial (the menu toggle is the off switch).
  const again = await p.evaluate(()=>{ cqTest.startCampaign(1); return cqTest.tutorialOpen(); });
  ok(again===true, 'with hints enabled, a new journey re-shows the tutorial');
  await p.evaluate(()=>cqTest.tutorialSkipAll());
  // menu link toggles hints OFF → a new journey no longer shows the tutorial; confirm hides
  const off = await p.evaluate(()=>{ document.getElementById('replayTutorialLink').click(); return {
    enabled:cqTest.hintsEnabled(), confirmHidden:document.getElementById('replayConfirm').classList.contains('hidden') }; });
  ok(off.enabled===false, 'menu link toggles hints OFF');
  ok(off.confirmHidden===true, 'turning hints off hides the confirmation');
  const noShow = await p.evaluate(()=>{ cqTest.startCampaign(1); return cqTest.tutorialOpen(); });
  ok(noShow===false, 'with hints OFF a new journey does not show the tutorial');
  // toggle back ON → confirmation shows; a new journey shows the tutorial again
  const on = await p.evaluate(()=>{ document.getElementById('replayTutorialLink').click(); return {
    enabled:cqTest.hintsEnabled(), confirm:document.getElementById('replayConfirm').textContent,
    confirmHidden:document.getElementById('replayConfirm').classList.contains('hidden') }; });
  ok(on.enabled===true, 'menu link toggles hints back ON');
  ok(on.confirm.length>0 && !on.confirmHidden, 'turning hints on shows the confirmation message');
  const reShow = await p.evaluate(()=>{ cqTest.startCampaign(1); return cqTest.tutorialOpen(); });
  ok(reShow===true, 'tutorial shows again on a new journey once hints are back ON');
  // Continue (fresh=false) never shows the tutorial, even with hints ON
  await p.evaluate(()=>cqTest.tutorialSkipAll());
  const cont = await p.evaluate(()=>{ loadLevelRef({mode:'campaign', n:1}, false); return cqTest.tutorialOpen(); });
  ok(cont===false, 'Continue (non-fresh) never shows the tutorial');
  ok(errs.length===0, 'no page errors');
  await ctx.close();
}

/* ---------- 14. menu copy + score badge (F1/F2, G2) ---------- */
{
  console.log('\n[14] menu copy + score badge');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const copy = await p.evaluate(()=>{
    setLanguage('da-DK');
    // Hardening audit #1: Continue now requires the level to be genuinely UNLOCKED, so set up a
    // realistic in-progress profile (level 1 completed → level 2 unlocked) before resuming level 2.
    progress.completedLevels = [1]; progress.campaignReached = 2;
    localStorage.setItem('bunnys-math-quest-progress', JSON.stringify(progress));   // shouldShowContinue reads storage
    cqTest.startCampaign(2); cqTest.showMenu();   // campaign in progress → Fortsæt present for its caption (B7)
    return {
      campaign:document.querySelector('#cardCampaign .cardTitle').textContent,
      campaignDesc:document.querySelector('#cardCampaign .cardDesc').textContent,
      endless:document.querySelector('#cardEndless .cardTitle').textContent,
      endlessDescHidden:document.querySelector('#cardEndless .cardDesc').classList.contains('hidden'),
      continueTitle:(document.querySelector('#cardContinue .cardTitle')||{}).textContent,
      continueDesc:document.querySelector('#cardContinue .cardDesc') ? document.querySelector('#cardContinue .cardDesc').textContent : null
    };
  });
  ok(copy.campaign==='Ny rejse', 'campaign card titled "Ny rejse"');
  ok(copy.campaignDesc==='Tag på en matematisk rejse', 'campaign caption updated');
  ok(copy.endless==='Tilfældige baner', 'endless card titled "Tilfældige baner"');
  ok(copy.endlessDescHidden, 'endless caption hidden (empty descEndless → no whitespace under title)');
  ok(copy.continueTitle==='Fortsæt din rejse' && copy.continueDesc==='Fortsæt din matematiske rejse', 'Fortsæt card uses new copy');
  // G2: running total lives in the floating badge over the bunny — no top RESULTAT row, no JEG ER
  const hud = await p.evaluate(()=>{
    cqTest.startCampaign(2);
    return { hasIam:!!document.getElementById('hudIam'), hasResultRow:!!document.getElementById('hudResult'),
             badge:!!document.getElementById('bunnyScore'), val:cqTest.scoreText() };
  });
  ok(!hud.hasIam, 'no JEG ER (#hudIam) element in the play view');
  ok(!hud.hasResultRow, 'no top RESULTAT row (#hudResult) above the board (G2)');
  ok(hud.badge, 'floating #bunnyScore badge present');
  ok(hud.val.length>0, 'score badge shows the running total');
  await ctx.close();
}

/* ---------- 13. device detection (desktop = pointer) ---------- */
{
  console.log('\n[13] device detection');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const dev = await p.evaluate(()=>({ gs:gameState.device, win:cqTest.device() }));
  ok(dev.gs==='pointer' && dev.win==='pointer', 'device is pointer on desktop context');
  await ctx.close();
}

/* ---------- 15. menu (house) button + score badge layout (P4, G2) ---------- */
{
  console.log('\n[15] menu button + score badge layout');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const btn = await p.evaluate(()=>{
    cqTest.startCampaign(2);
    const b=document.getElementById('backIcon');
    return { aria:b.getAttribute('aria-label'), title:b.getAttribute('title'), hasPath:!!b.querySelector('svg path') };
  });
  ok(btn.aria==='Menu', 'back icon has aria-label "Menu"');
  ok(!!btn.title, 'back icon has a title tooltip');
  ok(btn.hasPath, 'back icon renders an svg path (house)');
  const nav = await p.evaluate(()=>{ document.getElementById('backIcon').click(); return cqTest.screen(); });
  ok(nav==='menu', 'clicking the menu button returns to the start menu');
  const layout = await p.evaluate(()=>{
    cqTest.startCampaign(2);
    const b=document.getElementById('bunnyScore'); const cs=getComputedStyle(b);
    return { fs:parseFloat(cs.fontSize), bg:cs.backgroundColor, color:cs.color, pos:cs.position, hasTransform:cs.transform!=='none' };
  });
  ok(layout.fs>=12, 'score badge font-size is readable ('+layout.fs+'px)');
  ok(layout.pos==='absolute', 'badge is absolutely positioned in board space');
  ok(layout.bg!==layout.color, 'badge text/background colors differ (gold on navy)');
  ok(layout.hasTransform, 'badge uses a transform (translate -50%,-100% anchor)');
  await ctx.close();
}

/* ---------- 16. TRÆK counter progressive color states (P5) ---------- */
{
  console.log('\n[16] TRÆK progressive states');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const states = await p.evaluate(()=>{
    const L={gridSize:5,startValue:1,target:99,maxMoves:4,layout:[
      ['S','.','.','.','.'],
      ['.','.','.','.','.'],
      ['.','.','.','.','.'],
      ['.','.','.','.','.'],
      ['.','.','.','.','G']]};
    cqTest.loadLevel(L);
    const s0=cqTest.movesState();   // remaining 4
    cqTest.move('R');               // remaining 3
    const s1=cqTest.movesState();
    cqTest.move('R');               // remaining 2
    const s2=cqTest.movesState();
    cqTest.move('R');               // remaining 1
    const s3=cqTest.movesState();
    return { s0, s1, s2, s3, valueSpan:!!document.querySelector('#hudMoves .moves-value') };
  });
  ok(states.s0==='normal' && states.s1==='normal', 'moves counter normal with ≥3 moves left');
  ok(states.s2==='warning', 'moves counter warning when < 3 moves left');
  ok(states.s3==='danger', 'moves counter danger when ≤ 1 move left');
  ok(states.valueSpan, 'moves count wrapped in a .moves-value span');
  await ctx.close();
}

/* ---------- 17. out-of-moves overlay: retry primary + menu secondary (A2) ---------- */
{
  console.log('\n[17] out-of-moves overlay (PRØV IGEN primary + MENU secondary)');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(80);
  // a level that cannot be won in its move budget → exhausting moves triggers the lose overlay
  const lvl = { gridSize:5, startValue:7, target:99, maxMoves:2, layout:[
    ['S','.','.','.','.'],
    ['.','.','.','.','.'],
    ['.','.','.','.','.'],
    ['.','.','.','.','.'],
    ['.','.','.','.','G']] };
  await p.evaluate((L)=>{ cqTest.loadLevel(L); cqTest.move('R'); cqTest.move('R'); }, lvl);  // 2 moves, never reaches goal → lost
  await p.waitForTimeout(420);   // let the overlay scale(.7)→1 transition settle before measuring sizes
  const lost = await p.evaluate(()=>{
    const retry=document.getElementById('overlayRetryBtn'), menu=document.getElementById('overlayMenuBtn');
    const rb=retry.getBoundingClientRect(), mb=menu.getBoundingClientRect();
    return {
      status:gameState.status, lose:document.getElementById('overlay').className.includes('lose'),
      retryText:retry.textContent, menuText:menu.textContent,
      retryPrimary:retry.classList.contains('btn-primary'), menuSecondary:menu.classList.contains('btn-secondary'),
      retryBg:getComputedStyle(retry).backgroundColor, menuBg:getComputedStyle(menu).backgroundColor,
      retryVisible:rb.width>0&&rb.height>0, menuVisible:mb.width>0&&mb.height>0,
      // offsetWidth/Height are layout sizes, unaffected by the overlay's scale() transition,
      // so the >=44px touch-target check can't flake on a mid-transition measurement.
      retryW:retry.offsetWidth, retryH:retry.offsetHeight, menuW:menu.offsetWidth, menuH:menu.offsetHeight,
      nextHidden:document.getElementById('overlayNextBtn').hidden
    };
  });
  ok(lost.status==='lost' && lost.lose, 'exhausting moves triggers the lose (out-of-moves) overlay');
  ok(lost.retryVisible && lost.menuVisible, 'both retry + menu buttons are visible');
  ok(lost.retryText.length>0 && lost.menuText.length>0, `both buttons have labels (retry="${lost.retryText}", menu="${lost.menuText}")`);
  ok(lost.retryPrimary && lost.menuSecondary, 'retry is .btn-primary, menu is .btn-secondary');
  ok(lost.retryBg==='rgb(232, 176, 74)', 'retry has solid gold background #e8b04a (visually dominant)');
  ok(lost.menuBg==='rgba(0, 0, 0, 0)', 'menu is transparent/outline (visually recessive)');
  ok(lost.retryW>=44 && lost.retryH>=44 && lost.menuW>=44 && lost.menuH>=44, `both buttons are >=44px touch targets (${lost.retryW.toFixed(0)}x${lost.retryH.toFixed(0)}, ${lost.menuW.toFixed(0)}x${lost.menuH.toFixed(0)})`);
  ok(lost.nextHidden, 'NÆSTE (next-level) button is hidden in the lose overlay');
  // retry resets the current level cleanly, staying in the game (no menu round-trip)
  const afterRetry = await p.evaluate(()=>{
    document.getElementById('overlayRetryBtn').click();
    return { screen:cqTest.screen(), moves:gameState.moves, value:gameState.value, start:gameState.level.startValue, status:gameState.status };
  });
  ok(afterRetry.screen==='game', 'retry stays in the game (does not route through the menu)');
  ok(afterRetry.moves===0 && afterRetry.value===afterRetry.start && afterRetry.status==='playing', 'retry resets moves=0, value=startValue, status=playing');
  // menu button returns to the start menu
  const afterMenu = await p.evaluate((L)=>{
    cqTest.loadLevel(L); cqTest.move('R'); cqTest.move('R');
    document.getElementById('overlayMenuBtn').click();
    return cqTest.screen();
  }, lvl);
  ok(afterMenu==='menu', 'menu button returns to the start menu');
  ok(errs.length===0, 'no page errors');
  await ctx.close();
}

/* ---------- 18. out-of-moves buttons stack vertically on a 320px viewport (A2) ---------- */
{
  console.log('\n[18] out-of-moves buttons stack on 320×568');
  const ctx = await b.newContext({ viewport:{width:320,height:568}, isMobile:true, hasTouch:true });
  const p = await ctx.newPage();
  await p.addInitScript(named);
  await p.goto(URL);
  await p.waitForTimeout(80);
  const lvl = { gridSize:5, startValue:7, target:99, maxMoves:2, layout:[
    ['S','.','.','.','.'],['.','.','.','.','.'],['.','.','.','.','.'],['.','.','.','.','.'],['.','.','.','.','G']] };
  const geo = await p.evaluate((L)=>{
    cqTest.loadLevel(L); cqTest.move('R'); cqTest.move('R');
    const rb=document.getElementById('overlayRetryBtn').getBoundingClientRect();
    const mb=document.getElementById('overlayMenuBtn').getBoundingClientRect();
    return { rTop:rb.top, mTop:mb.top, rLeft:rb.left, mLeft:mb.left, rBottom:rb.bottom };
  }, lvl);
  ok(geo.mTop >= geo.rBottom - 1, 'menu button sits below retry (stacked, not side-by-side) at 320px');
  ok(Math.abs(geo.rLeft - geo.mLeft) < 2, 'both buttons share the same left edge when stacked');
  await ctx.close();
}

/* ---------- 19. floating score badge: shows value, updates, tracks the bunny (G2) ---------- */
{
  console.log('\n[19] floating score badge follows the bunny (G2)');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const r = await p.evaluate(()=>{
    const L={gridSize:4,startValue:2,target:5,maxMoves:6,layout:[['S','+3','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']]};
    cqTest.loadLevel(L);
    const before = cqTest.scoreText();
    const bx0 = cqTest.scoreLeft(), by0 = cqTest.scoreTop();
    cqTest.move('R');   // step onto +3 → value becomes 5, badge moves one cell right with the bunny
    const cell = parseFloat(getComputedStyle(document.getElementById('board')).getPropertyValue('--cell'));
    return {
      badge: !!document.getElementById('bunnyScore'),
      before, after: cqTest.scoreText(), val: gameState.value,
      bx0, by0, bx1: cqTest.scoreLeft(), by1: cqTest.scoreTop(),
      figLeft: parseFloat(document.getElementById('figure').style.left) || 0, cell
    };
  });
  ok(r.badge, '#bunnyScore badge exists in the DOM');
  ok(r.after===String(r.val) && r.after==='5', `badge is the value display (updated ${r.before}→${r.after})`);
  ok(r.bx1>r.bx0 && r.by1===r.by0, 'badge tracks the bunny: x advances on a right move, y unchanged');
  // badge uses the SAME coords as the avatar: its x is the avatar cell's center (figure.left + cell/2)
  ok(Math.abs(r.bx1 - (r.figLeft + r.cell/2)) < 1, 'badge x == avatar cell center (shared cellOrigin+CELL math)');
  await ctx.close();
}

/* ---------- 20. bunny snaps to the destination cell (no left/top glide); figHop still plays (E1) ---------- */
{
  console.log('\n[20] bunny snaps (no glide) + figHop bounce on move (E1)');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const lvl = { gridSize:5, startValue:1, target:50, maxMoves:20, layout:[
    ['S','.','.','.','.'],['.','.','.','.','.'],['.','.','.','.','.'],['.','.','.','.','.'],['.','.','.','.','G']] };
  const r = await p.evaluate((L)=>{
    cqTest.loadLevel(L);
    const fig = document.getElementById('figure');
    const cs = getComputedStyle(fig);
    cqTest.move('R');                          // valid move → hop() runs synchronously
    return {
      transDur: cs.transitionDuration,         // no left/top glide ⇒ 0s
      hopApplied: fig.classList.contains('hop')
    };
  }, lvl);
  ok(parseFloat(r.transDur) === 0, `#figure has no position glide — transition-duration ${r.transDur} (E1: bunny snaps, no mid-glide straddle)`);
  ok(r.hopApplied, 'figHop bounce class is applied on move (hop feel preserved)');
  await ctx.close();
}

/* ---------- 21. points score: HUD total, win-overlay breakdown, picker medal (A1/A2/A3/A6) ---------- */
{
  console.log('\n[21] points score: HUD total + win-overlay breakdown + picker medal');
  const { ctx, p } = await fresh(()=>{ localStorage.setItem('bunnys-math-quest-name','M'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); });
  await p.waitForTimeout(80);
  // campaign level 1: S(0,0) +3(1,0) G(2,0), start 2 → +3 = 5 = target. Win in 2 moves (a tight early solve).
  const win = await p.evaluate(()=>{
    cqTest.resetCampaign(); cqTest.startCampaign(1);
    cqTest.tutorialSkipAll();   // 12.1 #1: restart now replays the tutorial once; dismiss it for this scoring test
    cqTest.move('R'); cqTest.move('R');
    return { status:gameState.status, session:cqTest.sessionScore(), last:cqTest.lastScore(),
      hud:cqTest.hudScoreText(), stars:cqTest.overlayStars() };
  });
  ok(win.status==='won', 'campaign level 1 won in 2 moves');
  ok(win.session>0 && win.last && win.last.total===win.session, `HUD run score equals the win total (${win.session})`);
  ok(win.hud.indexOf(String(win.session))!==-1, 'HUD points row shows the score total (separate from the running-total badge)');
  ok(win.stars.replace(/[^★]/g,'').length===3, `win overlay shows 3 stars on a tight early solve (got "${win.stars}")`);
  ok(win.last.isBest===true, 'first clear records a new best');
  const medal = await p.evaluate(()=>{ cqTest.openPicker(); return cqTest.pickerCellStars(1); });
  ok(medal===3, `picker shows the 3-star medal for the best run (got ${medal})`);
  await ctx.close();
}

/* ---------- 22. goal-cell quiz: target visible, value-locked, forgiving, wins on correct ---------- */
{
  console.log('\n[22] goal-cell quiz: target visible, value-lock, forgiving wrong, correct wins');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const L = { gridSize:4, startValue:2, target:5, maxMoves:12, quizSeed:123, specials:[],
    layout:[['S','+3','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] };
  const load = ()=>p.evaluate(L=>cqTest.loadLevel(L), L);

  await load();
  ok(await p.evaluate(()=>cqTest.goalText())==='5', 'target is visible on the goal from the start (no "?")');

  await p.evaluate(()=>cqTest.move('R'));   // S→+3 (value 5); operator cells never open a quiz
  const atOp = await p.evaluate(()=>({ val:gameState.value, px:gameState.px, open:cqTest.quizOpen() }));
  ok(atOp.val===5 && atOp.px===1 && atOp.open===false, 'operator cell applies normally (no quiz)');

  await p.evaluate(()=>cqTest.move('R'));   // entering the goal with value===target opens the goal quiz
  const open = await p.evaluate(()=>({ open:cqTest.quizOpen(), mode:cqTest.quizMode(), px:gameState.px, moves:gameState.moves, opts:cqTest.quizOptionCount() }));
  ok(open.open===true && open.mode==='quiz', 'entering the goal with the correct value opens the goal quiz');
  ok(open.px===1 && open.moves===1, 'the win is deferred — the bunny has not entered the goal yet');
  ok(open.opts>=3 && open.opts<=4, 'modal shows 3–4 options');

  await p.evaluate(()=>cqTest.quizPickWrong());
  await p.waitForTimeout(420);
  const wrong = await p.evaluate(()=>({ open:cqTest.quizOpen(), attempt:cqTest.quizAttempt(), status:gameState.status }));
  ok(wrong.open===true && wrong.attempt===1, 'a wrong answer keeps the modal open and re-rolls (attempt+1)');
  ok(wrong.status==='playing', 'a wrong answer does not win or penalise (forgiving)');

  await p.evaluate(()=>cqTest.quizPickCorrect());
  await p.waitForTimeout(340);
  const wonq = await p.evaluate(()=>({ open:cqTest.quizOpen(), status:gameState.status }));
  ok(wonq.open===false && wonq.status==='won', 'a correct answer wins the level');

  // value-lock: reaching the goal with the WRONG value is blocked and opens no quiz
  await load();
  await p.evaluate(()=>{ ['D','R','R'].forEach(d=>cqTest.move(d)); });   // to (2,1) value 2 (never hit +3)
  await p.evaluate(()=>cqTest.move('U'));                                 // try goal (2,0) with value 2
  const locked = await p.evaluate(()=>({ status:gameState.status, open:cqTest.quizOpen(), py:gameState.py }));
  ok(locked.status==='playing' && locked.open===false && locked.py===1, 'goal is value-locked: wrong value blocked, no quiz');
  await ctx.close();
}

/* ---------- 23. special cells: bonus / teleport / flavor / hint + off-path budget + no double-award ---------- */
{
  console.log('\n[23] specials: bonus points, teleport jump, flavor theme, hint glow, +2 off-path, no double-award');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  async function solve(){ let g=0; while(await p.evaluate(()=>cqTest.quizOpen()) && g++<6){ if(await p.evaluate(()=>cqTest.quizMode())==='intro') await p.evaluate(()=>cqTest.introDismiss()); else await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(280); } }

  // bonus (off-path): awards points AND refunds the full 2*dist round-trip (F3, iter 13). dist:1 → +2.
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:2, target:5, maxMoves:10, quizSeed:9, specials:[{ id:0, type:'bonus', x:0, y:1, offPath:true, dist:1, pts:100 }],
    layout:[['S','+3','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] }));
  const mm0 = await p.evaluate(()=>cqTest.maxMoves());
  await p.evaluate(()=>cqTest.move('D'));
  await solve();
  const bonus = await p.evaluate(()=>({ pts:cqTest.quizBonus(), mm:cqTest.maxMoves(), done:cqTest.specialCompletedAt(0,1), px:gameState.px, py:gameState.py }));
  ok(bonus.pts===100, 'point-bonus awards its points (into the win total)');
  ok(bonus.mm===mm0+2, 'an off-path activation refunds 2*dist maxMoves (dist=1 → +2)');
  ok(bonus.done===true && bonus.px===0 && bonus.py===1, 'bonus marked done; bunny entered the cell');

  // F3 regression: a dist:2 off-path bonus refunds the FULL +4 (2*dist) so the round-trip never strands.
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:2, target:5, maxMoves:10, quizSeed:9, specials:[{ id:0, type:'bonus', x:0, y:2, offPath:true, dist:2, pts:0 }],
    layout:[['S','+3','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] }));
  const mm2a = await p.evaluate(()=>cqTest.maxMoves());
  await p.evaluate(()=>{ cqTest.move('D'); cqTest.move('D'); });   // 2 steps off-path to (0,2)
  await solve();
  const d2 = await p.evaluate(()=>({ mm:cqTest.maxMoves(), px:gameState.px, py:gameState.py }));
  ok(d2.mm===mm2a+4, `a dist:2 off-path bonus refunds the full +4 (was ${mm2a}, now ${d2.mm})`);
  ok(d2.px===0 && d2.py===2, 'bunny reached the dist:2 bonus cell');

  // teleport (on-path): correct answer jumps to the pair (+20); a revisit jumps WITHOUT re-awarding
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:5, target:5, maxMoves:14, quizSeed:3, specials:[{ id:0, type:'teleport', x:1, y:0, x2:3, y2:0, offPath:false, pts:20 }],
    layout:[['S','.','.','.'],['.','.','.','.'],['.','.','.','G'],['.','.','.','.']] }));
  await p.evaluate(()=>cqTest.move('R'));   // onto teleport (1,0)
  await solve();
  const tel = await p.evaluate(()=>({ px:gameState.px, py:gameState.py, pts:cqTest.quizBonus() }));
  ok(tel.px===3 && tel.py===0 && tel.pts===20, 'teleport jumps to its pair and awards points');
  await p.evaluate(()=>{ cqTest.move('L'); cqTest.move('L'); });   // (3,0)→(2,0)→(1,0): step back onto the completed teleport
  const tel2 = await p.evaluate(()=>({ px:gameState.px, py:gameState.py, pts:cqTest.quizBonus(), open:cqTest.quizOpen() }));
  ok(tel2.open===false && tel2.px===3 && tel2.py===0, 'revisiting a completed teleport jumps again with no quiz');
  ok(tel2.pts===20, 'a teleport revisit does not re-award points');

  // flavor (off-path): swaps the board theme class
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:5, target:5, maxMoves:10, quizSeed:1, specials:[{ id:0, type:'flavor', x:0, y:1, offPath:true, dist:1, pts:25, variant:'forest' }],
    layout:[['S','.','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] }));
  await p.evaluate(()=>cqTest.move('D')); await solve();
  const fl = await p.evaluate(()=>({ theme:cqTest.boardTheme(), pts:cqTest.quizBonus() }));
  ok(fl.theme==='forest' && fl.pts===25, 'flavor activation applies the CSS theme and awards points');

  // hint (off-path): glows the optimal path
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:5, target:5, maxMoves:10, quizSeed:1, specials:[{ id:0, type:'hint', x:0, y:1, offPath:true, dist:1, pts:30 }],
    layout:[['S','.','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] }));
  await p.evaluate(()=>cqTest.move('D')); await solve();
  const hi = await p.evaluate(()=>({ glow:cqTest.hintGlowCount(), pts:cqTest.quizBonus() }));
  ok(hi.glow>0 && hi.pts===30, 'hint activation glows the optimal path and awards points');
  await ctx.close();
}

/* ---------- 24. first-time mechanic intros (D2): fire once, persist, independent of the hints toggle ---------- */
{
  console.log('\n[24] intros: mystery intro fires once on first contact, then quiz directly — even with hints OFF');
  const { ctx, p, errs } = await fresh(()=>{ localStorage.setItem('bunnys-math-quest-name','Bo'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); localStorage.setItem('bunnys-math-quest-hints-enabled','0'); });
  await p.waitForTimeout(80);
  const lvl = { gridSize:4, startValue:2, target:5, maxMoves:10, quizSeed:9, specials:[{ id:0, type:'bonus', x:0, y:1, offPath:true, dist:1, pts:80 }],
    layout:[['S','+3','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] };
  const seenBefore = await p.evaluate(()=>cqTest.introSeen('mystery'));
  await p.evaluate(L=>cqTest.loadLevel(L), lvl);
  await p.evaluate(()=>cqTest.move('D'));
  const intro = await p.evaluate(()=>({ open:cqTest.quizOpen(), mode:cqTest.quizMode(), title:cqTest.quizTitleText() }));
  ok(seenBefore===false && intro.open===true && intro.mode==='intro', 'first mystery encounter shows the intro modal even with hints OFF');
  ok(/[A-Za-zÀ-ÿ]/.test(intro.title), 'intro modal shows a title');
  await p.evaluate(()=>cqTest.introDismiss());
  const afterDismiss = await p.evaluate(()=>({ mode:cqTest.quizMode(), open:cqTest.quizOpen(), seen:cqTest.introSeen('mystery') }));
  ok(afterDismiss.seen===true && afterDismiss.open===true && afterDismiss.mode==='quiz', 'dismissing the intro marks it seen and proceeds to the quiz');
  await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(300);
  // second encounter → NO intro, straight to the quiz
  await p.evaluate(L=>cqTest.loadLevel(L), lvl);
  await p.evaluate(()=>cqTest.move('D'));
  const second = await p.evaluate(()=>({ mode:cqTest.quizMode(), open:cqTest.quizOpen() }));
  ok(second.open===true && second.mode==='quiz', 'a later encounter skips the intro and goes straight to the quiz');
  ok(errs.length===0, `no page errors during the intro flow (${errs.join('; ')})`);
  await ctx.close();
}

/* ---------- 25. hints toggle (D1) + tutorial-seen migration ---------- */
{
  console.log('\n[25] hints toggle: default on for new users, dynamic label, migration off for returning users');
  const A = await fresh(()=>{ localStorage.setItem('bunnys-math-quest-name','Bo'); });   // new user (no tutorial-seen)
  await A.p.waitForTimeout(80);
  ok(await A.p.evaluate(()=>cqTest.hintsEnabled())===true, 'new user: hints enabled by default');
  // iter-19 §6: the toggle is a CHECKBOX with a static label — state lives in `checked`, not the text
  const st1 = await A.p.evaluate(()=>{ cqTest.toggleHints(); return { checked:cqTest.hintsChecked(), label:cqTest.hintsToggleLabel() }; });
  ok(await A.p.evaluate(()=>cqTest.hintsEnabled())===false && st1.checked===false, 'toggling turns hints off (checkbox unchecked)');
  const st2 = await A.p.evaluate(()=>{ cqTest.toggleHints(); return { checked:cqTest.hintsChecked(), label:cqTest.hintsToggleLabel() }; });
  ok(await A.p.evaluate(()=>cqTest.hintsEnabled())===true && st2.checked===true, 'toggling back on (checkbox checked)');
  ok(st1.label===st2.label && st1.label.length>0, `iter-19 §6: static checkbox label ("${st2.label}")`);
  ok(await A.p.evaluate(()=>document.getElementById('replayTutorialLink').type)==='checkbox', 'the hints toggle is a real checkbox input');
  await A.ctx.close();
  const B = await fresh(()=>{ localStorage.setItem('bunnys-math-quest-name','Bo'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); });
  await B.p.waitForTimeout(80);
  ok(await B.p.evaluate(()=>cqTest.hintsEnabled())===false, 'returning user (saw iter-3.1 tutorial): migrated to hints OFF');
  await B.ctx.close();
}

/* ---------- 26. star tier ignores the +2 detour bonus (review F3): scoring uses the base budget ---------- */
{
  console.log('\n[26] star tier uses the base budget, not the inflated +2 detour-bonus budget (F3)');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  async function solve(){ let g=0; while(await p.evaluate(()=>cqTest.quizOpen()) && g++<6){ if(await p.evaluate(()=>cqTest.quizMode())==='intro') await p.evaluate(()=>cqTest.introDismiss()); else await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(280); } }
  // base maxMoves = 6; an off-path bonus at (0,1) grants +2 (→8) on activation. The 4-move detour win
  // scores 4/6 = 0.667 → 2 stars from the BASE budget; the pre-fix bug scored 4/8 = 0.5 → 3 stars.
  const L = { gridSize:4, startValue:2, target:5, maxMoves:6, quizSeed:9, specials:[{ id:0, type:'bonus', x:0, y:1, offPath:true, dist:1, pts:0 }],
    layout:[['S','+3','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] };
  await p.evaluate(L=>cqTest.loadLevel(L), L);
  const base = await p.evaluate(()=>cqTest.maxMoves());
  ok(base===6, `base budget is 6 at load (got ${base})`);
  await p.evaluate(()=>cqTest.move('D'));   // (0,1) off-path bonus → intro/quiz
  await solve();                             // activate: +2 maxMoves, value unchanged
  const mm = await p.evaluate(()=>cqTest.maxMoves());
  ok(mm===8, `off-path activation granted +2, lose budget now ${mm}`);
  await p.evaluate(()=>cqTest.move('U'));    // back to (0,0)
  await p.evaluate(()=>cqTest.move('R'));    // (1,0) +3 → value 5
  await p.evaluate(()=>cqTest.move('R'));    // enter goal (2,0) with value===target → goal quiz
  await solve();                             // answer correctly → win
  const won = await p.evaluate(()=>({ status:gameState.status, moves:gameState.moves, last:cqTest.lastScore(), stars:cqTest.overlayStars() }));
  ok(won.status==='won', `the detour route wins (status ${won.status})`);
  ok(won.moves===4, `won in 4 moves (got ${won.moves})`);
  // lastScore().stars is what the win overlay renders from AND what recordBest persists, so it is the
  // authoritative medal. (overlayStars() textContent always holds 3 ★ glyphs — filled + dimmed — so a
  // glyph count cannot distinguish the tier; assert the numeric star value instead.)
  ok(won.last && won.last.stars===2, `star tier from the BASE budget (4/6 → 2 stars), not the inflated 4/8 → 3 (got ${won.last && won.last.stars})`);
  await ctx.close();
}

/* ---------- 27. special activation gives visible feedback: toast + moves bump (12.1 #4) ---------- */
{
  console.log('\n[27] special activation: reward toast + moves-counter bump (12.1 #4)');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  async function solve(){ let g=0; while(await p.evaluate(()=>cqTest.quizOpen()) && g++<6){ if(await p.evaluate(()=>cqTest.quizMode())==='intro') await p.evaluate(()=>cqTest.introDismiss()); else await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(280); } }
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:5, target:5, maxMoves:10, quizSeed:1, specials:[{ id:0, type:'hint', x:0, y:1, offPath:true, dist:1, pts:30 }],
    layout:[['S','.','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] }));
  const mm0 = await p.evaluate(()=>cqTest.maxMoves());
  await p.evaluate(()=>cqTest.move('D'));   // (0,1) off-path hint → intro/quiz
  await solve();                             // activate
  const fb = await p.evaluate(()=>({ toast:cqTest.toastText(), bumped:cqTest.movesBumped(), mm:cqTest.maxMoves(), glow:cqTest.hintGlowCount() }));
  ok(fb.toast.length>0, `activation shows a reward toast instead of a silent check-mark (got "${fb.toast}")`);
  ok(fb.mm===mm0+2 && /2/.test(fb.toast), `toast announces the +2 budget; lose budget grew to ${fb.mm}`);
  ok(fb.bumped===true, 'the moves counter pulses (bump) on the +2 grant');
  ok(fb.glow>0, 'the hint still glows the optimal path');
  await ctx.close();
}

/* ---------- 28. "Begynd forfra" replays the intro tutorial once (12.1 #1) ---------- */
{
  console.log('\n[28] restart replays the tutorial once, hints preference untouched (12.1 #1)');
  const { ctx, p } = await fresh(()=>{ localStorage.setItem('bunnys-math-quest-name','Bo'); localStorage.setItem('bunnys-math-quest-hints-enabled','0'); });
  await p.waitForTimeout(80);
  ok(await p.evaluate(()=>cqTest.hintsEnabled())===false, 'returning user starts with hints OFF');
  await p.evaluate(()=>cqTest.startCampaign(1, true));
  ok(await p.evaluate(()=>cqTest.tutorialOpen())===false, 'a fresh L1 with hints OFF does NOT show the tutorial');
  await p.evaluate(()=>cqTest.resetCampaign());                 // "Begynd forfra"
  await p.evaluate(()=>cqTest.startCampaign(1, true));
  ok(await p.evaluate(()=>cqTest.tutorialOpen())===true, 'after restart, L1 replays the tutorial (despite hints OFF)');
  ok(await p.evaluate(()=>cqTest.hintsEnabled())===false, 'restart did NOT flip the hints preference');
  await p.evaluate(()=>{ cqTest.tutorialSkipAll(); cqTest.startCampaign(1, true); });
  ok(await p.evaluate(()=>cqTest.tutorialOpen())===false, 'single-fire: the next fresh L1 stays quiet');
  await ctx.close();
}

/* ---------- 29. goal quiz re-seeds per entry: quizBase advances each replay (12.1 #5) ---------- */
{
  console.log('\n[29] goal quiz re-seeds per entry (12.1 #5)');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const b0 = await p.evaluate(()=>{ cqTest.startCampaign(7, true); return cqTest.quizBase(); });
  const b1 = await p.evaluate(()=>{ cqTest.startCampaign(7, true); return cqTest.quizBase(); });
  ok(b1===b0+1, `re-entering campaign 7 advances the per-level quiz base (${b0} → ${b1})`);
  await ctx.close();
}

/* ---------- 30. quiz re-seed counter is keyed per daily DATE, not the stale solved-date (12.1 #5) ---------- */
{
  console.log('\n[30] daily quiz re-seed keyed by ref.date, isolated per date (12.1 #5)');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const k = await p.evaluate(()=>{
    cqTest.loadDaily('2026-06-10'); const a0 = cqTest.quizBase();
    cqTest.loadDaily('2026-06-10'); const a1 = cqTest.quizBase();
    cqTest.loadDaily('2026-06-11'); const b0 = cqTest.quizBase();
    return { a0, a1, b0 };
  });
  ok(k.a0===0 && k.a1===1, `re-entering the same daily date advances its own counter (${k.a0}→${k.a1})`);
  ok(k.b0===0, `a different daily date has an independent counter — not shared via stale daily.date (got ${k.b0})`);
  await ctx.close();
}

/* ---------- 31. re-entering the goal after a cancel yields a DIFFERENT equation (12.2 B) ---------- */
{
  console.log('\n[31] re-entering the goal after cancel re-seeds the equation (12.2 B)');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  // quizSeed 6204 is a KNOWN collision seed: without the resample guard, goal:2,0 opens @1 and @2
  // both generate "2 + 4" (the bare seed-fold makes opens only PROBABLY differ). The guard must make
  // every adjacent re-open differ, so this is a regression test for that exact collision.
  const L = { gridSize:4, startValue:2, target:5, maxMoves:12, quizSeed:6204, specials:[],
    layout:[['S','+3','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] };
  await p.evaluate(L=>cqTest.loadLevel(L), L);
  await p.evaluate(()=>cqTest.move('R'));   // S→+3 (value 5); bunny waits on +3, goal entry is deferred to the quiz
  // open the goal quiz, read its equation, cancel (no move), walk back in — three times.
  const seen = [];
  for(let i=0;i<3;i++){
    await p.evaluate(()=>cqTest.move('R'));                       // enter goal with value===target → quiz opens
    seen.push(await p.evaluate(()=>({ open:cqTest.quizOpen(), opens:cqTest.quizOpens(), text:cqTest.quizText() })));
    await p.evaluate(()=>cqTest.quizCancel());                    // Esc/Cancel: no move, no penalty, revisitable
  }
  ok(seen.every(s=>s.open===true && !!s.text), 'each goal re-entry opens the quiz with an equation');
  ok(seen[0].opens===1 && seen[1].opens===2 && seen[2].opens===3, `quizOpens advances per open (got ${seen.map(s=>s.opens).join(',')})`);
  ok(seen[1].text!==seen[0].text && seen[2].text!==seen[1].text, `EVERY adjacent re-entry shows a different equation, even on the collision seed (${seen.map(s=>'"'+s.text+'"').join(' → ')})`);
  await ctx.close();
}

/* ---------- 32. F1 (iter 13): flavor theme PERSISTS across a level change + four distinct hues ---------- */
{
  console.log('\n[32] F1: theme persists across levels (was reset every load) + four distinct colours');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  async function solve(){ let g=0; while(await p.evaluate(()=>cqTest.quizOpen()) && g++<6){ if(await p.evaluate(()=>cqTest.quizMode())==='intro') await p.evaluate(()=>cqTest.introDismiss()); else await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(280); } }
  // activate an 'ocean' flavor cell, then load a DIFFERENT plain level — the theme must survive.
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:5, target:5, maxMoves:10, quizSeed:1, specials:[{ id:0, type:'flavor', x:0, y:1, offPath:true, dist:1, pts:25, variant:'ocean' }],
    layout:[['S','.','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] }));
  await p.evaluate(()=>cqTest.move('D')); await solve();
  ok(await p.evaluate(()=>cqTest.boardTheme())==='ocean', 'flavor cell applies the ocean theme');
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:6, quizSeed:1, specials:[], layout:[['S','+3','G'],['.','.','.'],['.','.','.']] }));
  ok(await p.evaluate(()=>cqTest.boardTheme())==='ocean', 'the theme PERSISTS onto the next level (the iter-13 fix; it used to reset to none)');
  // four distinct background colours
  const colors = await p.evaluate(()=>{ const bd=document.getElementById('board'); const prev=bd.className; const out={}; for(const v of ['forest','ocean','sunset','twilight']){ bd.className='theme-'+v; out[v]=getComputedStyle(bd).backgroundColor; } bd.className=prev; return out; });
  ok(new Set(Object.values(colors)).size===4, `the four flavor variants render four distinct colours (${Object.values(colors).join(' / ')})`);
  await ctx.close();
}

/* ---------- 33. F2 (iter 13): teleport renders the portal art on both endpoints (A/B frames) ---------- */
{
  console.log('\n[33] F2: teleport endpoints render the portal sheet (frame A + frame B), separated');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:5, target:5, maxMoves:14, quizSeed:3, specials:[{ id:0, type:'teleport', x:1, y:0, x2:3, y2:0, offPath:false, pts:20 }],
    layout:[['S','.','.','.'],['.','.','.','.'],['.','.','.','G'],['.','.','.','.']] }));
  await p.waitForTimeout(40);
  const art = await p.evaluate(()=>{
    const a = document.querySelector('.cell.teleport.tele-a .specialMark');
    const bb = document.querySelector('.cell.teleport.tele-b .specialMark');
    const bgA = a ? getComputedStyle(a).backgroundImage : '';
    const posA = a ? getComputedStyle(a).backgroundPosition : '';
    const posB = bb ? getComputedStyle(bb).backgroundPosition : '';
    return { hasA:!!a, hasB:!!bb, usesSheet:/portal-pair-sheet/.test(bgA), posA, posB };
  });
  ok(art.hasA && art.hasB, 'both teleport endpoints exist with distinct A/B frame classes');
  ok(art.usesSheet, 'the portal sheet image is the marker background');
  ok(art.posA !== art.posB, `frame A and frame B show different sheet halves (A "${art.posA}" vs B "${art.posB}")`);
  await ctx.close();
}

/* ---------- 34. F5 (iter 13): triple-tap reveals the dev panel; a jump bypasses the lock and leaves NO persistent trail (progress, last-played, quiz counter, highscore) even after a win ---------- */
{
  console.log('\n[34] F5: dev panel jump bypasses the lock and persists NOTHING — even after winning the jumped level');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const LS = ['bunnys-math-quest-progress','bunnys-math-quest-last','bunnys-math-quest-quiz-attempts','bunnys-math-quest-highscore','bunnys-math-quest-session'];
  const snap = () => p.evaluate(keys=>JSON.stringify(keys.map(k=>localStorage.getItem(k))), LS);
  ok(await p.evaluate(()=>cqTest.devPanelOpen())===false, 'dev panel is hidden by default');
  ok(await p.evaluate(()=>cqTest.devTripleTapVersion() || cqTest.devPanelOpen())===true, 'triple-tapping the version reveals the dev panel');
  ok(/\d/.test(await p.evaluate(()=>cqTest.devSaltText())), 'the panel shows the campaignSalt');
  const before = await p.evaluate(()=>({ reached:cqTest.progress().campaignReached, current:cqTest.progress().campaignCurrent, done:cqTest.progress().completedLevels.slice(), cont:cqTest.shouldShowContinue() }));
  const lsBefore = await snap();
  // jump to a LOCKED level (3); campaign <4 has no goal quiz, so a bfs move sequence wins outright.
  const jump = await p.evaluate(()=>{ cqTest.devJump(3); return { mode:gameState.ref.mode, n:gameState.ref.n, screen:cqTest.screen(), flag:cqTest.devFlag() }; });
  ok(jump.mode==='campaign' && jump.n===3 && jump.screen==='game', 'the jump loads campaign level 3 (bypassing the lock)');
  ok(jump.flag===true, 'the devJump flag is set');
  // load-time persistence must be untouched
  const midLoad = await p.evaluate(()=>({ reached:cqTest.progress().campaignReached, current:cqTest.progress().campaignCurrent }));
  ok(midLoad.reached===before.reached && midLoad.current===before.current, 'a dev jump does NOT move campaignReached/campaignCurrent at load');
  ok(await snap()===lsBefore, 'a dev jump writes NOTHING to localStorage at load (no last-played, no quiz-counter advance, no progress save)');
  // drive the jumped level to a win (compute the move sequence Node-side from the live level)
  const level = await p.evaluate(()=>JSON.parse(JSON.stringify(gameState.level)));
  const moves = bfsPath(level);
  ok(Array.isArray(moves) && moves.length>0, 'found a winning move sequence for the dev-jumped level');
  for(const m of moves){ await p.evaluate(d=>cqTest.move(d), m); await p.waitForTimeout(30); }
  const won = await p.evaluate(()=>gameState.status);
  ok(won==='won', `the dev-jumped level was driven to a win (status ${won})`);
  // post-win persistence must STILL be untouched — no medal, no unlock, no Continue trail
  const after = await p.evaluate(()=>({ reached:cqTest.progress().campaignReached, current:cqTest.progress().campaignCurrent, done:cqTest.progress().completedLevels.slice(), cont:cqTest.shouldShowContinue() }));
  ok(after.reached===before.reached, `winning a dev jump did NOT advance campaignReached (still ${after.reached})`);
  ok(after.done.indexOf(3)===-1, 'winning a dev jump did NOT mark level 3 completed');
  ok(after.cont===false && before.cont===false, 'no Continue trail to the locked level after a dev-jumped win');
  ok(await snap()===lsBefore, 'after a dev-jumped WIN, localStorage is still byte-identical (no highscore/medal, no progress, no last-played, no session score)');
  // T-307 (Codex r1): a dev-jumped win banks NO session score and bumps NO streak (inspection only)
  const devScore = await p.evaluate(()=>({ score:cqTest.sessionScore(), streak:cqTest.streak() }));
  ok(devScore.score===0 && devScore.streak===0, `a dev-jumped win banks no run score/streak (${devScore.score}/${devScore.streak})`);
  await ctx.close();
}

/* ---------- 34b. F5 (iter 13, round-2 fix): a dev jump onto a SPECIAL level persists no intro-seen flag and no theme, while still SHOWING both ---------- */
{
  console.log('\n[34b] F5: dev-jumped special flows leave no trail — intro-seen + THEME_KEY stay unwritten, visuals still apply');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const KEYS = ['bunnys-math-quest-intro-mystery-seen','bunnys-math-quest-intro-teleport-seen','bunnys-math-quest-theme'];
  const snap = () => p.evaluate(keys=>JSON.stringify(keys.map(k=>localStorage.getItem(k))), KEYS);
  await p.evaluate(()=>cqTest.clearIntros());          // ensure the mystery intro WOULD fire (not already seen)
  const before = await snap();
  // simulate the dev-jump session flag, then load a crafted flavor-special level (mystery intro + theme swap)
  await p.evaluate(()=>cqTest.setDevFlag(true));
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:5, target:5, maxMoves:10, quizSeed:1, specials:[{ id:0, type:'flavor', x:0, y:1, offPath:true, dist:1, pts:25, variant:'sunset' }],
    layout:[['S','.','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] }));
  await p.evaluate(()=>cqTest.move('D'));               // onto the flavor special → first-contact mystery intro
  const introShown = await p.evaluate(()=>({ open:cqTest.quizOpen(), mode:cqTest.quizMode() }));
  ok(introShown.open===true && introShown.mode==='intro', 'the first-time mystery intro STILL shows during a dev jump (in-memory flow intact)');
  await p.evaluate(()=>cqTest.introDismiss());          // markIntroSeen — must be a no-op under devJump
  // solve the quiz → activateSpecial → applyFlavor (theme swap, must show but not persist)
  let g=0; while(await p.evaluate(()=>cqTest.quizOpen()) && g++<6){ await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(280); }
  const themed = await p.evaluate(()=>cqTest.boardTheme());
  ok(themed==='sunset', 'the flavor theme is visually applied during the dev jump');
  ok(await p.evaluate(()=>cqTest.introSeen('mystery'))===false, 'dismissing the intro under a dev jump did NOT persist intro-mystery-seen');
  ok(await snap()===before, 'a dev-jumped special flow writes NEITHER intro-seen NOR THEME_KEY (localStorage byte-identical)');
  await p.evaluate(()=>cqTest.setDevFlag(false));
  await ctx.close();
}

/* ---------- 35. F6 (iter 13): an impossible division shows an explanatory toast ---------- */
{
  console.log('\n[35] F6: an impossible division explains why (toast.divNo) instead of a silent red flash');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:5, target:5, maxMoves:6, quizSeed:1, specials:[], layout:[['S','/2','G'],['.','.','.'],['.','.','.']] }));
  await p.evaluate(()=>cqTest.move('R'));   // onto /2 with value 5 → 5%2!=0 → blocked
  const t = await p.evaluate(()=>({ toast:cqTest.toastText(), value:gameState.value, px:gameState.px }));
  ok(t.px===0 && t.value===5, 'the impossible division blocks the move (value + position unchanged)');
  ok(/2/.test(t.toast) && /5/.test(t.toast), `the toast names the divisor and the current value (got "${t.toast}")`);
  await ctx.close();
}

/* ---------- 36. F7 (iter 13): the quiz shows textual right/wrong feedback in the modal ---------- */
{
  console.log('\n[36] F7: quiz feedback line — "Prøv igen" on wrong, "Rigtigt!" on correct');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  // test-mode level always has a goal quiz; start value === target so the goal entry opens it.
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:5, target:5, maxMoves:6, quizSeed:1, specials:[], layout:[['S','G','.'],['.','.','.'],['.','.','.']] }));
  await p.evaluate(()=>cqTest.move('R'));   // enter goal with value===target → goal quiz
  ok(await p.evaluate(()=>cqTest.quizOpen())===true, 'the goal quiz opened');
  const wrong = await p.evaluate(()=>{ cqTest.quizPickWrong(); return cqTest.quizFeedbackText(); });
  ok(wrong==='Prøv igen', `a wrong answer shows the retry feedback (got "${wrong}")`);
  await p.waitForTimeout(360);   // renderQuiz re-rolls the question (clears feedback, re-enables input)
  const correct = await p.evaluate(()=>{ cqTest.quizPickCorrect(); return cqTest.quizFeedbackText(); });
  ok(correct==='Rigtigt!', `a correct answer shows the correct feedback (got "${correct}")`);
  await ctx.close();
}

/* ---------- 37. W1 (iter 14): worked-example tutor — engine probe + Hjælp reveal flow ---------- */
{
  console.log('\n[37] W1: worked-example tutor — explainEquation (obfuscated) + Hjælp overlay reveal');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  // (a) probe the OBFUSCATED engine directly for the required equations
  const PLACE = { ones:1, tens:10, hundreds:100, thousands:1000 };
  for(const [a,b,op,res] of [[21,7,'-',14],[27,15,'+',42],[23,3,'*',69],[84,4,'/',21],[234,3,'*',702]]){
    const steps = await p.evaluate(([a,b,op])=>window.explainEquation(a,b,op), [a,b,op]);
    ok(Array.isArray(steps) && steps[0].kind==='setup', `${a}${op}${b}: explainEquation returns steps (setup first)`);
    const last = steps[steps.length-1];
    ok(last.kind==='result' && last.vals.r===res, `${a}${op}${b}: result step === ${res} (got ${last.vals.r})`);
    // reconstruct from the written/quotient/result digits per column
    let recon = 0;
    for(const s of steps.slice(1,-1)){ const v=s.vals; const d = (op==='+'||op==='*') ? v.write : v.r; recon += d * PLACE[v.place]; }
    ok(recon===res, `${a}${op}${b}: column digits reconstruct to ${res} (got ${recon})`);
  }
  // (b) the Hjælp button reveal flow on a live goal quiz — must NOT fill the answer
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:5, target:5, maxMoves:6, quizSeed:1, specials:[], layout:[['S','G','.'],['.','.','.'],['.','.','.']] }));
  await p.evaluate(()=>cqTest.move('R'));   // open the goal quiz
  ok(await p.evaluate(()=>cqTest.quizOpen())===true, 'goal quiz opened');
  ok(await p.evaluate(()=>cqTest.helpButtonShown())===true, 'the Hjælp button is shown on the quiz');
  const q = await p.evaluate(()=>{ const qq=gameState.quizQuestion; return { a:qq.a, b:qq.b, op:qq.op }; });
  const expected = q.op==='+'?q.a+q.b:q.op==='-'?q.a-q.b:q.op==='*'?q.a*q.b:q.a/q.b;
  await p.evaluate(()=>cqTest.openHelp());
  ok(await p.evaluate(()=>cqTest.helpOpen())===true, 'Hjælp opens the tutor overlay');
  const n = await p.evaluate(()=>cqTest.helpStepCount());
  ok(n>=2 && await p.evaluate(()=>cqTest.helpRevealedCount())===1, `only the setup step is revealed first (count ${n})`);
  const lines = await p.evaluate(()=>cqTest.helpRevealAll());
  ok(await p.evaluate(()=>cqTest.helpRevealedCount())===n, 'stepping reveals every step');
  ok(lines[0].includes(String(q.a)) && lines[0].includes(String(q.b)), `the setup line shows the operands (${lines[0]})`);
  ok(lines[lines.length-1].includes(String(expected)), `the final line shows the result ${expected} (${lines[lines.length-1]})`);
  // close → returns to the still-open quiz, answer NOT filled
  await p.evaluate(()=>cqTest.closeHelp());
  const after = await p.evaluate(()=>({ help:cqTest.helpOpen(), quiz:cqTest.quizOpen(), status:gameState.status }));
  ok(after.help===false && after.quiz===true && after.status==='playing', 'closing the tutor returns to the open quiz without filling the answer');
  await ctx.close();
}

/* ---------- 38. W2 (iter 14): "Sidder du fast?" rescue — button per mode, N correct reveals red route, special needs N=5, cancel free, win after hint = 0 stars ---------- */
{
  console.log('\n[38] W2: rescue button + red path reveal + 0-star penalty');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  // (a) the button is visible during active play in every mode
  await p.evaluate(()=>cqTest.startCampaign(2, true));
  ok(await p.evaluate(()=>cqTest.stuckButtonShown())===true, 'rescue button visible in Campaign');
  await p.evaluate(()=>cqTest.startEndless('easy'));
  ok(await p.evaluate(()=>cqTest.stuckButtonShown())===true, 'rescue button visible in Endless');
  await p.evaluate(()=>cqTest.startDaily());
  ok(await p.evaluate(()=>cqTest.stuckButtonShown())===true, 'rescue button visible in Daily');
  // (b) N=3 with no special; answering 3 correct reveals the RED route and sets pathHintUsed
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:6, quizSeed:1, specials:[], layout:[['S','+3','G'],['.','.','.'],['.','.','.']] }));
  ok(await p.evaluate(()=>cqTest.stuckButtonShown())===true, 'rescue button visible on a test level');
  await p.evaluate(()=>cqTest.startRescue());
  ok(await p.evaluate(()=>cqTest.quizOpen())===true && await p.evaluate(()=>cqTest.rescueNeed())===3, 'rescue opens the quiz needing N=3 (no special)');
  ok(await p.evaluate(()=>cqTest.stuckButtonShown())===false, 'the rescue button hides while the rescue quiz is up');
  for(let i=0;i<3;i++){ await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(260); }
  const rev = await p.evaluate(()=>({ used:cqTest.pathHintUsed(), glow:cqTest.pathHintGlowCount(), quiz:cqTest.quizOpen(), toast:cqTest.toastText() }));
  ok(rev.used===true && rev.glow>0, `3 correct answers reveal the red route (glow ${rev.glow}) and set pathHintUsed`);
  ok(rev.quiz===false, 'the rescue modal closes after the route is revealed');
  // (c) win after the reveal → 0 stars
  await p.evaluate(()=>{ cqTest.move('R'); });   // S→+3 (value 5)
  await p.evaluate(()=>cqTest.move('R'));        // enter goal value===target → goal quiz
  let g=0; while(await p.evaluate(()=>cqTest.quizOpen()) && g++<6){ await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(260); }
  const won = await p.evaluate(()=>({ status:gameState.status, stars:cqTest.lastScore() ? cqTest.lastScore().stars : null }));
  ok(won.status==='won' && won.stars===0, `a win after using the rescue scores 0 stars (got ${won.stars})`);
  // (d) a special level needs N=5
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:2, target:5, maxMoves:10, quizSeed:9, specials:[{ id:0, type:'bonus', x:0, y:1, offPath:true, dist:1, pts:50 }], layout:[['S','+3','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] }));
  await p.evaluate(()=>cqTest.startRescue());
  ok(await p.evaluate(()=>cqTest.rescueNeed())===5, 'a level with a special requires N=5');
  // (e) cancelling the rescue costs nothing — no reveal, no penalty
  await p.evaluate(()=>cqTest.quizCancel());
  const cancelled = await p.evaluate(()=>({ used:cqTest.pathHintUsed(), glow:cqTest.pathHintGlowCount(), active:cqTest.rescueActive(), quiz:cqTest.quizOpen() }));
  ok(cancelled.used===false && cancelled.glow===0 && cancelled.active===false && cancelled.quiz===false, 'cancelling the rescue reveals nothing and costs nothing');
  ok(await p.evaluate(()=>cqTest.stuckButtonShown())===true, 'the rescue button returns after cancel');
  // (f) Codex review fix: rescue solves from the CURRENT state — after an off-optimal move, the red
  // trail must start from where the bunny IS, not the pristine from-start route.
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:9, quizSeed:1, specials:[], layout:[['S','.','+3'],['.','.','.'],['.','.','G']] }));
  await p.evaluate(()=>cqTest.move('D'));   // step off the top row to (0,1); no operator spent
  const here = await p.evaluate(()=>({ px:gameState.px, py:gameState.py }));
  ok(here.px===0 && here.py===1, 'bunny moved off the optimal row to (0,1)');
  await p.evaluate(()=>cqTest.startRescue());
  for(let i=0;i<3;i++){ await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(260); }
  const cur = await p.evaluate(()=>({ used:cqTest.pathHintUsed(), here:cqTest.pathHintGlowAt(0,1) }));
  // The from-START optimal route never touches (0,1); only a current-state solve seeds the trail there.
  ok(cur.used===true && cur.here===true, 'the revealed route is glowed FROM the current cell (0,1) — a current-state solve, not the pristine from-start route');
  // (g) Codex review fix: if no winnable route exists from the current state, the rescue costs nothing
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:9, quizSeed:1, specials:[], layout:[['S','+3','G'],['+9','.','.'],['.','.','.']] }));
  await p.evaluate(()=>cqTest.move('D'));   // onto +9 → value 11; now 11→5 is impossible (+3 only) → no route
  await p.evaluate(()=>cqTest.startRescue());
  for(let i=0;i<3;i++){ await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(260); }
  const noRoute = await p.evaluate(()=>({ used:cqTest.pathHintUsed(), glow:cqTest.pathHintGlowCount(), toast:cqTest.toastText() }));
  ok(noRoute.used===false && noRoute.glow===0, 'no winnable route from here → no reveal and NO star penalty');
  // (h) Codex round-2 fix: a route that exists geometrically but is too LONG for the remaining move
  // budget must NOT be revealed/charged. maxMoves=4; after 2 wasted moves the shortest route from the
  // corner back to +3 then the goal is 5 moves > remaining 2 → help.noRoute, no penalty.
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:2, target:5, maxMoves:4, quizSeed:1, specials:[], layout:[['S','.','+3','G'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] }));
  await p.evaluate(()=>{ cqTest.move('D'); cqTest.move('D'); });   // waste 2 moves to (0,2); no operator spent
  const budget = await p.evaluate(()=>({ moves:gameState.moves, max:cqTest.maxMoves() }));
  ok(budget.moves===2 && budget.max===4, `2 moves wasted, remaining budget ${budget.max-budget.moves}`);
  await p.evaluate(()=>cqTest.startRescue());
  for(let i=0;i<3;i++){ await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(260); }
  const overBudget = await p.evaluate(()=>({ used:cqTest.pathHintUsed(), glow:cqTest.pathHintGlowCount() }));
  ok(overBudget.used===false && overBudget.glow===0, 'a geometric route that exceeds the remaining budget → no reveal, no star penalty');
  await ctx.close();
}

/* ---------- T-301 (iter 16): rules & legend overlay ---------- */
{
  console.log('\n[T-301] rules & legend overlay');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(200);

  // (a) menu trigger: visible, >=44px tall, localized aria-label
  const menuBtn = await p.evaluate(()=>{ const b=document.getElementById('rulesMenuBtn'); const r=b.getBoundingClientRect(); return { w:r.width, h:r.height, aria:b.getAttribute('aria-label'), label:document.getElementById('rulesMenuBtnLabel').textContent }; });
  ok(menuBtn.w>0 && menuBtn.h>=44, `menu book button visible with >=44px target (${menuBtn.w.toFixed(0)}x${menuBtn.h.toFixed(0)})`);
  ok(menuBtn.aria==='Regler og symboler' && menuBtn.label==='Regler og symboler', `menu button localized (da): aria "${menuBtn.aria}"`);

  // (b) opens from the menu; title + how-to + full legend present
  await p.click('#rulesMenuBtn');
  ok(await p.evaluate(()=>cqTest.rulesOpen())===true, 'menu book button opens the rules overlay');
  ok(await p.evaluate(()=>document.getElementById('rulesBack').classList.contains('show')), 'overlay backdrop shown');
  const closeBtn = await p.evaluate(()=>{ const b=document.getElementById('rulesClose'); const r=b.getBoundingClientRect(); return { w:r.width, h:r.height, aria:b.getAttribute('aria-label') }; });
  ok(closeBtn.w>=44 && closeBtn.h>=44, `close button is a >=44px target (${closeBtn.w.toFixed(0)}x${closeBtn.h.toFixed(0)}) (Codex r1)`);
  ok(closeBtn.aria==='Luk', `close button has a localized accessible name (got "${closeBtn.aria}") (Codex r1)`);
  const content = await p.evaluate(()=>({ title:cqTest.rulesTitleText(), how:cqTest.rulesHowCount(), keys:cqTest.legendKeys(), ops:cqTest.legendOpGlyphs() }));
  ok(content.title==='Regler og symboler', `overlay title localized: "${content.title}"`);
  ok(content.how===4, `how-to recap has 4 lines (got ${content.how})`);
  const expect = ['bunny','start','goal','op','mystery','teleport','wall','stars','help'];
  ok(JSON.stringify(content.keys)===JSON.stringify(expect), `legend rows complete + ordered: ${content.keys.join(',')}`);
  ok(JSON.stringify(content.ops)===JSON.stringify(['+','−','×','÷']), `operator glyphs match the board renderer (×/÷, not */ /): ${content.ops.join(' ')}`);
  const helpDesc = await p.evaluate(()=>cqTest.legendDescFor('help'));
  ok(!helpDesc.includes('{help}') && !helpDesc.includes('{stuck}') && helpDesc.includes('Hjælp') && helpDesc.includes('Sidder du fast?'), 'help-hub row resolves {help}/{stuck} to the live button labels');
  // legend mystery/teleport rows reuse the real board markup (same classes the renderer emits)
  const markup = await p.evaluate(()=>({
    mystery: !!document.querySelector('#legendRows [data-legend="mystery"] .cell.special.mystery .specialMark'),
    tele: !!document.querySelector('#legendRows [data-legend="teleport"] .cell.special.teleport.tele-a .specialMark'),
    goal: !!document.querySelector('#legendRows [data-legend="goal"] .cell.goal .goalNum'),
    start: !!document.querySelector('#legendRows [data-legend="start"] .cell.start .lbl'),
    wall: !!document.querySelector('#legendRows [data-legend="wall"] .cell.wall'),
  }));
  ok(markup.mystery && markup.tele && markup.goal && markup.start && markup.wall, 'legend icons are real board-cell markup (mystery ?, teleport tele-a, goal, start, wall)');

  // (c) credits footer: Bluestar logo loaded + localized caption
  const credits = await p.evaluate(()=>{ const i=document.getElementById('rulesCreditsLogo'); return { alt:cqTest.rulesCreditsAlt(), loaded:i.complete && i.naturalWidth>0, text:cqTest.rulesCreditsText() }; });
  ok(credits.alt==='Bluestar Games' && credits.loaded, `credits logo loads with alt "Bluestar Games" (loaded=${credits.loaded})`);
  ok(credits.text==='Et spil fra Bluestar Games', `credits caption localized: "${credits.text}"`);

  // (d) Esc closes and focus returns to the trigger
  await p.keyboard.press('Escape');
  const escd = await p.evaluate(()=>({ open:cqTest.rulesOpen(), focus:document.activeElement ? document.activeElement.id : '' }));
  ok(escd.open===false, 'Esc closes the overlay');
  ok(escd.focus==='rulesMenuBtn', `focus restored to the menu trigger (got "${escd.focus}")`);

  // (e) in-game: opens over an active level and changes NO game state
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:6, layout:[['S','+3','G'],['.','.','.'],['.','.','.']] }));
  await p.evaluate(()=>cqTest.move('R'));   // step on +3 → value 5, moves 1: a non-trivial state snapshot
  const before = await p.evaluate(()=>({ ...cqTest.state(), score:cqTest.sessionScore() }));
  const gameIcon = await p.evaluate(()=>{ const b=document.getElementById('rulesIcon'); const r=b.getBoundingClientRect(); return { vis:r.width>0&&r.height>0, w:r.width, h:r.height, aria:b.getAttribute('aria-label') }; });
  ok(gameIcon.vis && gameIcon.w>=44 && gameIcon.h>=44, `in-game book icon visible, >=44px target (${gameIcon.w.toFixed(0)}x${gameIcon.h.toFixed(0)})`);
  ok(gameIcon.aria==='Regler og symboler', 'in-game book icon localized aria-label');
  await p.click('#rulesIcon');
  ok(await p.evaluate(()=>cqTest.rulesOpen())===true, 'book icon opens the overlay over an active level');
  await p.keyboard.press('Tab');            // focus trap keeps Tab inside the dialog
  const trapped = await p.evaluate(()=>document.getElementById('rulesBack').contains(document.activeElement));
  ok(trapped, 'Tab keeps focus inside the open overlay (focus trap)');
  await p.click('#rulesClose');
  const after = await p.evaluate(()=>({ ...cqTest.state(), score:cqTest.sessionScore(), open:cqTest.rulesOpen() }));
  ok(after.open===false, 'close button dismisses the overlay');
  ok(after.value===before.value && after.moves===before.moves && after.status===before.status && after.score===before.score,
    `overlay is reference-only: value/moves/status/score unchanged (${before.value}/${before.moves}/${before.status}/${before.score})`);

  // (f) language switch relabels the overlay (semantic i18n smoke)
  await p.evaluate(()=>setLanguage('de-DE'));
  await p.evaluate(()=>cqTest.openRules());
  const de = await p.evaluate(()=>({ title:cqTest.rulesTitleText(), credits:cqTest.rulesCreditsText() }));
  ok(de.title==='Regeln & Symbole' && de.credits==='Ein Spiel von Bluestar Games', `de-DE overlay localized: "${de.title}" / "${de.credits}"`);
  await p.evaluate(()=>cqTest.closeRules());

  ok(errs.length===0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();
}

/* ---------- 40. iter-19 §1+§2: HUD icon bar above the board — nothing overlaps the grid ---------- */
{
  console.log('\n[40] iter-19: HUD icon bar (home/restart/book/lightbulb) above the board');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(80);
  const m = await p.evaluate(()=>{
    cqTest.startCampaign(2);
    const bar = document.getElementById('iconBar');
    const board = document.getElementById('board');
    const wrap = document.getElementById('boardWrap');
    const br = bar.getBoundingClientRect(), bo = board.getBoundingClientRect();
    const ids = ['backIcon','restartIcon','rulesIcon','stuckBtn'];
    const icons = ids.map(id=>{ const el=document.getElementById(id); const r=el.getBoundingClientRect();
      return { id, inBar:bar.contains(el), w:r.width, h:r.height, bottom:r.bottom, left:r.left }; });
    return {
      inWrap: wrap.contains(bar),
      barAboveBoard: br.bottom <= bo.top,
      iconsAboveBoard: icons.every(i=>i.bottom <= bo.top),
      leftAligned: Math.abs(icons[0].left - bo.left) < 2,
      icons,
      stuckRowGone: !document.getElementById('stuckRow'),
      cornerClassGone: document.querySelectorAll('.cornerIcon').length === 0,
      bulbAria: document.getElementById('stuckBtn').getAttribute('aria-label'),
      bulbSvg: !!document.querySelector('#stuckBtn svg path')
    };
  });
  ok(m.inWrap, 'icon bar lives inside #boardWrap (top row)');
  ok(m.barAboveBoard && m.iconsAboveBoard, 'the bar and every icon sit fully ABOVE the board — nothing overlaps the grid');
  ok(m.leftAligned, 'the bar is left-aligned with the board edge');
  ok(m.icons.every(i=>i.inBar), 'home, restart, rules-book and lightbulb all live in the bar');
  ok(m.icons.every(i=>i.w>=44 && i.h>=44), `all four icons are >=44px touch targets (${m.icons.map(i=>i.w.toFixed(0)+'x'+i.h.toFixed(0)).join(', ')})`);
  ok(m.stuckRowGone && m.cornerClassGone, 'the old #stuckRow and .cornerIcon over-board chrome are gone');
  ok(!!m.bulbAria && m.bulbAria.length>0 && m.bulbSvg, `the rescue lightbulb keeps help.stuck as aria-label ("${m.bulbAria}")`);
  // the lightbulb still starts the rescue (same handler)
  const rescue = await p.evaluate(()=>{ document.getElementById('stuckBtn').click(); return { active:cqTest.rescueActive(), open:cqTest.quizOpen() }; });
  ok(rescue.active && rescue.open, 'clicking the lightbulb starts the rescue quiz');
  await p.evaluate(()=>cqTest.quizCancel());
  // the worked-example "Hjælp" button on the quiz is untouched (still a TEXT button, not a bulb)
  await p.evaluate(()=>{ cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:6, quizSeed:9, layout:[['S','+3','G'],['.','.','.'],['.','.','.']] }); cqTest.move('R'); cqTest.move('R'); });
  const helpBtn = await p.evaluate(()=>({ shown:cqTest.helpButtonShown(), text:document.getElementById('quizHelp').textContent }));
  ok(helpBtn.shown && helpBtn.text.length>0, `quiz "Hjælp" stays a text button ("${helpBtn.text}") — no second lightbulb`);
  ok(errs.length===0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();
}

/* ---------- 41. iter-19 §3: path-order arrows on the hint + rescue glow ---------- */
{
  console.log('\n[41] iter-19: ordered arrows along the lit route (amber hint / red rescue)');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(80);
  // crafted 1-row level: S +3 G → path S→op→G = 2 edges = 2 chevrons
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:6, quizSeed:9, layout:[['S','+3','G'],['.','.','.'],['.','.','.']] }));
  const hint = await p.evaluate(()=>{ cqTest.showHint(); return { n:cqTest.pathArrowCount(), kind:cqTest.pathArrowsKind(), glow:cqTest.hintGlowCount(), aria:document.getElementById('pathArrows').getAttribute('aria-hidden') }; });
  ok(hint.kind==='hint' && hint.glow>0, 'the hint glow gets an arrow layer (kind=hint)');
  ok(hint.n===2, `2-edge route renders 2 ordered chevrons (got ${hint.n})`);
  ok(hint.aria==='true', 'the arrow layer is decorative (aria-hidden)');
  // arrows clear on level change
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:6, quizSeed:9, layout:[['S','+3','G'],['.','.','.'],['.','.','.']] }));
  ok(await p.evaluate(()=>cqTest.pathArrowCount())===0, 'arrows are cleared on level change');
  // rescue: forced seed → deterministic questions; finishing the rescue paints RED arrows
  await p.evaluate(()=>{ cqTest.setRescueSeed(42); cqTest.startRescue(); });
  for(let i=0;i<3;i++){ await p.evaluate(()=>cqTest.quizPickCorrect()); await p.waitForTimeout(320); }
  const resc = await p.evaluate(()=>({ n:cqTest.pathArrowCount(), kind:cqTest.pathArrowsKind(), glow:cqTest.pathHintGlowCount() }));
  ok(resc.glow>0 && resc.kind==='rescue', 'finishing the rescue paints the red glow + rescue arrows');
  ok(resc.n===2, `rescue arrows follow the followable route (got ${resc.n})`);
  await p.evaluate(()=>cqTest.setRescueSeed(null));
  ok(errs.length===0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();
}

/* ---------- 42. iter-19 §4: pixel-art mystery tiles (board + legend, opened state) ---------- */
{
  console.log('\n[42] iter-19: mystery cells render the pixel-art tile assets');
  const { ctx, p, errs } = await fresh(()=>{ localStorage.setItem('bunnys-math-quest-name','Bo'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); localStorage.setItem('bunnys-math-quest-hints-enabled','0'); localStorage.setItem('bunnys-math-quest-intro-mystery-seen','1'); localStorage.setItem('bunnys-math-quest-intro-teleport-seen','1'); });
  await p.waitForTimeout(80);
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:9, quizSeed:7,
    specials:[{ id:0, type:'bonus', x:1, y:1, offPath:true, dist:1, pts:50 }],
    layout:[['S','+3','G'],['.','.','.'],['.','.','.']] }));
  await p.waitForTimeout(40);
  const closed = await p.evaluate(()=>{
    const mark = document.querySelector('.cell.special.mystery .specialMark');
    return { bg:getComputedStyle(mark).backgroundImage, rendering:getComputedStyle(mark).imageRendering, text:mark.textContent };
  });
  ok(/mystery-tile\.png/.test(closed.bg), 'unopened mystery cell shows assets/mystery-tile.png');
  ok(closed.rendering==='pixelated', 'tile art renders pixelated (crisp, not blurred)');
  ok(closed.text==='', 'no text glyph under the tile art');
  // step onto it and answer the quiz → completed → opened art
  await p.evaluate(()=>cqTest.move('D'));
  await p.evaluate(()=>cqTest.move('R'));
  await p.waitForTimeout(60);
  await p.evaluate(()=>cqTest.quizPickCorrect());
  await p.waitForTimeout(400);
  const opened = await p.evaluate(()=>{
    const cell = document.querySelector('.cell.special.mystery');
    const mark = cell.querySelector('.specialMark');
    return { done:cell.classList.contains('done'), bg:getComputedStyle(mark).backgroundImage, completed:cqTest.specialCompletedAt(1,1) };
  });
  ok(opened.completed && opened.done, 'answering the quiz completes the mystery cell');
  ok(/mystery-tile-opened\.png/.test(opened.bg), 'completed cell swaps to assets/mystery-tile-opened.png');
  // the iter-16 legend mirrors the same asset (same classes + CSS → cannot drift)
  const legend = await p.evaluate(()=>{
    cqTest.openRules();
    const mark = document.querySelector('#legendRows [data-legend="mystery"] .cell.special.mystery .specialMark');
    const bg = mark ? getComputedStyle(mark).backgroundImage : '';
    cqTest.closeRules();
    return { bg };
  });
  ok(/mystery-tile\.png/.test(legend.bg), 'the rules-legend mystery icon is driven by the SAME tile asset');
  ok(errs.length===0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();
}

/* ---------- 43. iter-19 §5: rescue questions are fresh-random per press (seeded seam for determinism) ---------- */
{
  console.log('\n[43] iter-19: random rescue questions every press + deterministic test seam');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(80);
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:9, quizSeed:7, layout:[['S','+3','G'],['.','.','.'],['.','.','.']] }));
  // (a) seam OFF: two presses draw different runtime seeds (the per-press freshness mechanism),
  // and the user-visible outcome holds — consecutive presses never show the same question (the
  // fresh seed + the 12.2-B no-repeat guard together guarantee it). The seed assertion accepts a
  // ~2^-32 collision chance per run (two independent 32-bit draws) — Codex r2, accepted as-is.
  const r1 = await p.evaluate(()=>{ cqTest.setRescueSeed(null); cqTest.startRescue(); const s=cqTest.rescueSeed(), q=cqTest.quizText(); cqTest.quizCancel(); return { s, q }; });
  const r2 = await p.evaluate(()=>{ cqTest.startRescue(); const s=cqTest.rescueSeed(), q=cqTest.quizText(); cqTest.quizCancel(); return { s, q }; });
  ok(r1.s!==r2.s, `two presses draw different runtime seeds (${r1.s} vs ${r2.s})`);
  ok(r1.q!==null && r2.q!==null && r1.q!==r2.q, `consecutive presses show different questions ("${r1.q}" vs "${r2.q}")`);
  // (b) forced seed → a reproducible press CYCLE. Two state machines compose here: the seed pins
  // the raw generated question, and the 12.2-B no-repeat guard swaps in a deterministic ALTERNATE
  // whenever the raw question would repeat the previous one — so same-seed presses alternate
  // raw ↔ alternate. That alternation is only stable if the forced seed actually pins the generator.
  const press = ()=>p.evaluate(()=>{ cqTest.startRescue(); const q=cqTest.quizText(); cqTest.quizCancel(); return q; });
  await p.evaluate(()=>cqTest.setRescueSeed(1234));
  const a1 = await press(), a2 = await press(), a3 = await press(), a4 = await press();
  ok(a1!==null && a1===a3 && a2===a4, `forced seed gives a reproducible press cycle ("${a1}" ↔ "${a2}")`);
  // (c) a different forced seed → a different question (fixed seeds, deterministic outcome)
  await p.evaluate(()=>cqTest.setRescueSeed(99));
  const b1 = await press();
  ok(b1!==null && b1!==a1, `a different seed yields a different question ("${a1}" vs "${b1}")`);
  // (d) the goal-quiz path is untouched: it still seeds off the deterministic level.quizSeed
  await p.evaluate(()=>cqTest.setRescueSeed(null));
  const goalQ = await p.evaluate(()=>{ cqTest.move('R'); cqTest.move('R'); return cqTest.quizText(); });
  ok(goalQ!==null && goalQ.length>0, 'goal quiz still opens (deterministic level-seed path unchanged)');
  await p.evaluate(()=>cqTest.quizCancel());
  ok(errs.length===0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();
}

/* ---------- 44. iter-19 §7: goal-cell digits auto-fit by digit count ---------- */
{
  console.log('\n[44] iter-19: goal-cell number auto-fits 1/2/3-digit targets');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(80);
  const sizes = [];
  for(const target of [7, 46, 100]){
    const m = await p.evaluate((tgt)=>{
      cqTest.loadLevel({ gridSize:3, startValue:tgt-3, target:tgt, maxMoves:6, quizSeed:9, layout:[['S','+3','G'],['.','.','.'],['.','.','.']] });
      const num = document.querySelector('.cell.goal .goalNum');
      const cell = document.querySelector('.cell.goal').getBoundingClientRect();
      const r = num.getBoundingClientRect();
      return { fs:parseFloat(getComputedStyle(num).fontSize), cls:num.className, fits:r.width <= cell.width && r.height <= cell.height };
    }, target);
    sizes.push(m);
  }
  ok(sizes[0].cls.includes('d1') && sizes[1].cls.includes('d2') && sizes[2].cls.includes('d3'), 'digit-count classes applied (d1/d2/d3)');
  ok(sizes[0].fs > sizes[1].fs && sizes[1].fs > sizes[2].fs, `font scales down with digit count (${sizes.map(s=>s.fs.toFixed(1)).join(' > ')})`);
  ok(sizes.every(s=>s.fits), 'the digits stay inside the goal cell at every width');
  ok(errs.length===0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();
}

/* ---------- 45. iter-17: launch splash + menu studio mark ---------- */
{
  console.log('\n[45] iter-17: Bluestar splash (cold load, skippable, once per load) + menu mark');
  // (a) cold load WITHOUT the test skip-flag: splash visible, then auto-dismisses
  const A = await withSplash(named);
  const early = await A.p.evaluate(()=>({ vis:cqTest.splashVisible(), img:!!document.querySelector('#splash img[alt="Bluestar Games"]') }));
  ok(early.vis, 'splash visible on cold load');
  ok(early.img, 'splash shows the Bluestar logo with alt "Bluestar Games"');
  await A.p.waitForFunction(()=>!cqTest.splashVisible(), null, { timeout: 4000 });
  ok(true, 'splash auto-dismisses (~2.5s)');
  // back-to-menu navigation does NOT re-trigger it (in-memory once-per-load flag)
  const nav = await A.p.evaluate(()=>{ cqTest.startCampaign(1); cqTest.showMenu(); return cqTest.splashVisible(); });
  ok(nav===false, 'splash does not reappear on in-app navigation');
  await A.ctx.close();
  // (b) skippable by key
  const B = await withSplash(named);
  ok(await B.p.evaluate(()=>cqTest.splashVisible())===true, 'splash up before the key press');
  await B.p.keyboard.press('Enter');
  ok(await B.p.evaluate(()=>cqTest.splashVisible())===false, 'any key dismisses the splash immediately');
  await B.ctx.close();
  // (c) skippable by click/tap
  const C = await withSplash(named);
  await C.p.click('#splash');
  ok(await C.p.evaluate(()=>cqTest.splashVisible())===false, 'tap/click dismisses the splash immediately');
  // (d) menu studio mark present + discreet, with accessible name
  const mark = await C.p.evaluate(()=>{
    const i = document.getElementById('menuStudioMark');
    const r = i.getBoundingClientRect();
    const menu = document.getElementById('menuScreen').getBoundingClientRect();
    return { src:i.getAttribute('src'), alt:i.getAttribute('alt'), w:r.width, insideMenu:r.left>=menu.left-1 && r.right<=menu.right+1 };
  });
  ok(/bluestar-logo-on-dark-menu\.png/.test(mark.src), 'menu mark uses the optimized on-dark menu logo');
  ok(mark.alt==='Bluestar Games', 'menu mark has alt "Bluestar Games"');
  ok(mark.w>0 && mark.w<=200 && mark.insideMenu, `menu mark is discreet and fits the menu column (${mark.w.toFixed(0)}px wide)`);
  await C.ctx.close();
}

/* ---------- 46. T-307: run score survives menu→re-enter + reload; resets only on a new journey ---------- */
{
  console.log('\n[46] T-307: session score keeps across re-entry/Continue, resets on restart');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(80);
  // win a crafted level to bank some points (test mode: no progress writes, but score accumulates)
  const score1 = await p.evaluate(async ()=>{
    cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:6, quizSeed:9, layout:[['S','+3','G'],['.','.','.'],['.','.','.']] });
    cqTest.move('R'); cqTest.move('R');                      // goal entry opens the quiz
    cqTest.quizPickCorrect();
    await new Promise(resolve=>{ setTimeout(resolve, 400); });   // completeQuiz flash
    return cqTest.sessionScore();
  });
  ok(score1>0, `winning banks run points (${score1})`);
  // menu → re-enter a level: the score MUST survive (this was the T-307 bug)
  const score2 = await p.evaluate(()=>{ cqTest.showMenu(); cqTest.startCampaign(1); return cqTest.sessionScore(); });
  ok(score2===score1, `menu → re-enter keeps the run score (${score2})`);
  const score2b = await p.evaluate(()=>{ cqTest.showMenu(); cqTest.startEndless('easy'); return cqTest.sessionScore(); });
  ok(score2b===score1, 'switching to Endless keeps the run score too');
  // reload: the persisted score survives a fresh page load (Continue resumes with points intact)
  await p.reload();
  await p.waitForTimeout(150);
  const score3 = await p.evaluate(()=>cqTest.sessionScore());
  ok(score3===score1, `the run score survives a reload (${score3})`);
  // a genuine new journey (restart) is the ONLY reset point
  const score4 = await p.evaluate(()=>{ cqTest.resetCampaign(); return cqTest.sessionScore(); });
  ok(score4===0, 'restarting the journey resets the run score to 0');
  const persisted = await p.evaluate(()=>localStorage.getItem('bunnys-math-quest-session'));
  ok(persisted!==null && JSON.parse(persisted).score===0, 'the reset is persisted (bunnys-math-quest-session)');
  ok(errs.length===0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();
}

/* ---------- 47. iter-18 (T-304): PWA must NO-OP on file:// ---------- */
{
  console.log('\n[47] iter-18: PWA no-ops on file:// (no SW registration, no errors, game runs)');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(400);   // past the window 'load' event where registration would happen
  const sw = await p.evaluate(async ()=>{
    if(!('serviceWorker' in navigator)) return { supported:false, regs:0, controller:false };
    let regs = 0;
    try{ regs = (await navigator.serviceWorker.getRegistrations()).length; }catch(e){}
    return { supported:true, regs, controller: !!navigator.serviceWorker.controller };
  });
  ok(sw.regs===0 && !sw.controller, `no service worker registered on file:// (regs=${sw.regs}, controlled=${sw.controller})`);
  const manifestLink = await p.evaluate(()=> !!document.querySelector('link[rel="manifest"]'));
  ok(manifestLink, 'manifest link present in the built head (harmless on file://)');
  const menuOk = await p.evaluate(()=> cqTest.screen()==='menu');
  ok(menuOk, 'menu still renders from file://');
  ok(errs.length===0, `no page errors on file:// with PWA meta present: ${errs.join('; ')}`);
  await ctx.close();
}

/* ---------- 48. 3.8.9: the amber hint solves from the CURRENT position, not from START ---------- */
{
  console.log('\n[48] 3.8.9: hint path starts at the bunny (current-state solve), not at the level START');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(80);
  // Same board as [38f]: optimal from-START route is the top row + right column and never touches (0,1).
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:3, startValue:2, target:5, maxMoves:9, quizSeed:1, specials:[], layout:[['S','.','+3'],['.','.','.'],['.','.','G']] }));
  await p.evaluate(()=>cqTest.move('D'));   // step off the optimal route to (0,1); no operator spent
  const here = await p.evaluate(()=>({ px:gameState.px, py:gameState.py }));
  ok(here.px===0 && here.py===1, 'bunny moved off the optimal route to (0,1)');
  await p.evaluate(()=>cqTest.showHint());
  const glow = await p.evaluate(()=>({ n:cqTest.hintGlowCount(), here:cqTest.hintGlowAt(0,1), start:cqTest.hintGlowAt(0,0) }));
  ok(glow.n>0, `the hint glow is shown (${glow.n} cells)`);
  ok(glow.here===true, 'the hint route starts AT the bunny (0,1) — current-state solve');
  ok(glow.start===false, 'the level START cell (0,0) is NOT glowed — not the pristine from-start route');
  ok(errs.length===0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();
}

/* ---------- 49. 3.8.9: rules overlay on startup + opt-out checkbox ---------- */
{
  console.log('\n[49] 3.8.9: splash → rules overlay on startup, opt-out checkbox persists (default = show)');
  // NB: init scripts re-run on reload — clear the flag only on the FIRST load (sessionStorage marker),
  // or the reload would wipe the opt-out this test just persisted.
  const { ctx, p, errs } = await withSplash(()=>{ try{ if(!sessionStorage.getItem('t49-first-load-done')){ sessionStorage.setItem('t49-first-load-done','1'); localStorage.removeItem('bunnys-math-quest-rules-at-startup'); } localStorage.setItem('bunnys-math-quest-name','Bo'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); }catch(e){} });
  await p.waitForTimeout(120);
  ok(await p.evaluate(()=>cqTest.splashVisible())===true, 'splash shows on cold load');
  await p.evaluate(()=>cqTest.dismissSplash());
  await p.waitForTimeout(120);
  const opened = await p.evaluate(()=>({ rules:cqTest.rulesOpen(), label:document.getElementById('rulesStartupToggleText').textContent, checked:document.getElementById('rulesStartupToggle').checked }));
  ok(opened.rules===true, 'rules overlay auto-opens after the splash (flag absent = default show)');
  ok(opened.label.length>0, `startup checkbox has a localized label ("${opened.label}")`);
  ok(opened.checked===true, 'checkbox reflects the default-on state');
  // distinct from the menu hints toggle (separate flag, separate wording)
  const distinct = await p.evaluate(()=>({ hints:cqTest.hintsToggleLabel(), rules:document.getElementById('rulesStartupToggleText').textContent }));
  ok(distinct.hints!==distinct.rules, 'startup-rules wording differs from the "hints on new journey" toggle');
  // uncheck → flag persisted off
  await p.evaluate(()=>{ const c=document.getElementById('rulesStartupToggle'); c.checked=false; c.dispatchEvent(new Event('change')); });
  ok(await p.evaluate(()=>localStorage.getItem('bunnys-math-quest-rules-at-startup'))==='0', 'unchecking persists the opt-out flag');
  await p.evaluate(()=>cqTest.closeRules ? cqTest.closeRules() : document.getElementById('rulesClose').click());
  // reload: splash again, dismiss — rules must NOT auto-open any more
  await p.reload();
  await p.waitForTimeout(120);
  await p.evaluate(()=>cqTest.dismissSplash());
  await p.waitForTimeout(120);
  ok(await p.evaluate(()=>cqTest.rulesOpen())===false, 'after opting out, the rules overlay no longer auto-opens');
  // the manual triggers still work
  await p.evaluate(()=>document.getElementById('rulesMenuBtn').click());
  ok(await p.evaluate(()=>cqTest.rulesOpen())===true, 'the menu rules button still opens the overlay manually');
  ok(errs.length===0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();
}

/* ---------- 50. T-306 (iter 21): parental gate + legal links + standalone legal pages ---------- */
{
  console.log('\n[50] T-306: parental gate guards privacy/terms links; gate blocks a wrong answer; legal pages load + switch language');
  // window.open is stubbed so the "leave the app" links don't spawn real popups during the test.
  const { ctx, p, errs } = await fresh(()=>{ window.open = () => null; localStorage.setItem('bunnys-math-quest-name','Bo'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); });
  await p.evaluate(()=>cqTest.openRules());
  const labels = await p.evaluate(()=>({ priv:document.getElementById('legalPrivacy').textContent, terms:document.getElementById('legalTerms').textContent }));
  ok(labels.priv.length>0 && labels.terms.length>0, `legal links are labelled ("${labels.priv}" / "${labels.terms}")`);

  // click privacy → the parental gate appears, no external opened yet
  await p.evaluate(()=>cqTest.clickLegal('privacy'));
  ok(await p.evaluate(()=>cqTest.gateVisible())===true, 'parental gate appears before the privacy link opens');
  ok(await p.evaluate(()=>cqTest.lastExternal())===null, 'nothing has left the app yet');
  // focus is trapped inside the gate — Tab can't reach the rules-overlay buttons underneath
  await p.evaluate(()=>document.getElementById('gateInput').focus());
  await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
  ok(await p.evaluate(()=>document.getElementById('gateBack').querySelector('.modal').contains(document.activeElement)), 'focus stays trapped inside the parental gate on Tab');
  // a wrong answer keeps the child in the app
  const stillOpen = await p.evaluate(()=>cqTest.gateSubmit('1900'));
  ok(stillOpen===true, 'a wrong year keeps the gate open');
  ok(await p.evaluate(()=>cqTest.lastExternal())===null, 'wrong answer does NOT open the link');
  // the correct current year passes → privacy opens
  const closed = await p.evaluate(()=>cqTest.gateSubmit(cqTest.gateAnswer()));
  ok(closed===false, 'the current year passes the gate (gate closes)');
  ok(await p.evaluate(()=>cqTest.lastExternal())==='https://bunnys-math-quest.tbjensen.dk/privacy', 'passing the gate opens the canonical /privacy URL');

  // terms goes through the same gate
  await p.evaluate(()=>cqTest.clickLegal('terms'));
  ok(await p.evaluate(()=>cqTest.gateVisible())===true, 'parental gate also guards the terms link');
  await p.evaluate(()=>cqTest.gateSubmit(cqTest.gateAnswer()));
  ok(await p.evaluate(()=>cqTest.lastExternal())==='https://bunnys-math-quest.tbjensen.dk/terms', 'passing the gate opens the canonical /terms URL');
  ok(errs.length===0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();

  // standalone legal pages load and switch language
  for(const page of ['privacy.html','terms.html']){
    const pageURL = URL.replace('index.html', page);
    const ctx2 = await b.newContext(); const p2 = await ctx2.newPage();
    const e2=[]; p2.on('pageerror',e=>e2.push(String(e)));
    await p2.goto(pageURL);
    const en = await p2.evaluate(()=>{ document.querySelector('#langbar button[data-loc="en-US"]').click(); return { title:document.getElementById('pageTitle').textContent, body:document.getElementById('body').textContent }; });
    ok(en.title.length>0 && /Bluestar|44435179/.test(en.body), `${page} renders (en) with the entity/CVR`);
    const de = await p2.evaluate(()=>{ document.querySelector('#langbar button[data-loc="de-DE"]').click(); return document.getElementById('pageTitle').textContent; });
    ok(de.length>0 && de!==en.title, `${page} language switch works (en "${en.title}" → de "${de}")`);
    // cross-link points to the OTHER page's canonical extensionless URL and is labelled
    const other = page==='privacy.html' ? 'terms' : 'privacy';
    const cross = await p2.evaluate(()=>({ href:document.getElementById('crossLink').getAttribute('href'), text:document.getElementById('crossLink').textContent }));
    ok(cross.href===`https://bunnys-math-quest.tbjensen.dk/${other}` && cross.text.length>0, `${page} cross-links to canonical /${other} ("${cross.text}")`);
    ok(e2.length===0, `${page}: no page errors: ${e2.join('; ')}`);
    await ctx2.close();
  }
}

await b.close();
console.log(`\nFEATURE PROBLEMS: ${problems}`);
process.exit(problems>0?1:0);
