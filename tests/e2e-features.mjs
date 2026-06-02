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
  if(initScript) await p.addInitScript(initScript);
  await p.goto(URL);
  return { ctx, p, errs };
}
// name + tutorial-seen so non-tutorial tests aren't interrupted by the first-play overlay.
// last-tutorial-version pinned to 3.1.0 so the one-time auto-reset doesn't clear tutorial-seen.
function named(){ localStorage.setItem('bunnys-math-quest-name','Bo'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); }

// solver for crafted/random levels (mirrors engine incl. goal-lock)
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
      if(nv>110||nv<-5)continue;if(nx===gl.x&&ny===gl.y&&nv!==target)continue;const key=nx+','+ny+','+nv+','+nm;if(seen.has(key))continue;seen.add(key);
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
  const done = await p.evaluate(()=>{ cqTest.tutorialAdvance(); return { open:cqTest.tutorialOpen(), seen:localStorage.getItem('bunnys-math-quest-tutorial-seen') }; });
  ok(done.open===false && done.seen==='1', 'Færdig sets tutorial-seen and closes the bubble');
  // does not re-open on a second level-1 entry
  const again = await p.evaluate(()=>{ cqTest.startCampaign(1); return cqTest.tutorialOpen(); });
  ok(again===false, 'tutorial does not re-open once seen (idempotent)');
  // F5: replay link clears the key + shows confirmation, does NOT immediately reopen
  const replay = await p.evaluate(()=>{ document.getElementById('replayTutorialLink').click(); return {
    open:cqTest.tutorialOpen(), seen:localStorage.getItem('bunnys-math-quest-tutorial-seen'),
    confirm:document.getElementById('replayConfirm').textContent,
    confirmHidden:document.getElementById('replayConfirm').classList.contains('hidden') }; });
  ok(replay.seen===null, 'replay link clears tutorial-seen (removeItem)');
  ok(replay.confirm.length>0 && !replay.confirmHidden, 'replay shows a confirmation message');
  ok(replay.open===false, 'replay does not reopen immediately (shows next Kampagne start)');
  const reShow = await p.evaluate(()=>{ cqTest.startCampaign(1); return cqTest.tutorialOpen(); });
  ok(reShow===true, 'tutorial shows again on next Kampagne level 1 after replay');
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

/* ---------- 22. quiz cells: hidden-target reveal, forgiving, generative ---------- */
{
  console.log('\n[22] quiz cells: goal "?" until reveal, open/defer, forgiving-wrong, correct-reveals, optional, cancel');
  const { ctx, p } = await fresh(named);
  await p.waitForTimeout(80);
  const L = { gridSize:4, startValue:2, target:5, maxMoves:12, quizSeed:123,
    layout:[['S','Q','+3','G'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']],
    quizzes:{ '1,0':{ required:true } } };
  const load = ()=>p.evaluate(L=>cqTest.loadLevel(L), L);

  await load();
  const initGoal = await p.evaluate(()=>({ goal:cqTest.goalText(), revealed:cqTest.targetRevealed() }));
  ok(initGoal.goal==='?' && initGoal.revealed===false, 'goal shows "?" and the target is hidden on load');

  await p.evaluate(()=>cqTest.move('R'));   // step toward the quiz cell
  const open = await p.evaluate(()=>({ open:cqTest.quizOpen(), px:gameState.px, moves:gameState.moves, opts:cqTest.quizOptionCount(), prompt:cqTest.quizPromptText() }));
  ok(open.open===true, 'stepping toward a quiz opens the modal');
  ok(open.px===0 && open.moves===0, 'bunny does not move and no move is consumed while the quiz is open');
  ok(open.opts>=3 && open.opts<=4 && /\d/.test(open.prompt), 'modal shows the question with 3–4 options');

  await p.evaluate(()=>cqTest.quizPickWrong());
  await p.waitForTimeout(420);
  const wrong = await p.evaluate(()=>({ open:cqTest.quizOpen(), attempt:cqTest.quizAttempt(), px:gameState.px, moves:gameState.moves, revealed:cqTest.targetRevealed(), goal:cqTest.goalText() }));
  ok(wrong.open===true && wrong.attempt===1, 'a wrong answer keeps the modal open and regenerates (attempt+1)');
  ok(wrong.px===0 && wrong.moves===0, 'a wrong answer costs no move and no streak (forgiving)');
  ok(wrong.revealed===false && wrong.goal==='?', 'a wrong answer does NOT reveal the target');

  await p.evaluate(()=>cqTest.quizPickCorrect());
  await p.waitForTimeout(340);
  const correct = await p.evaluate(()=>({ open:cqTest.quizOpen(), px:gameState.px, revealed:cqTest.targetRevealed(), goal:cqTest.goalText(), bonus:cqTest.quizBonus(), moves:gameState.moves }));
  ok(correct.open===false && correct.px===1, 'a correct answer dismisses the modal and the bunny enters the cell');
  ok(correct.revealed===true && correct.goal==='5', 'a correct answer reveals the target on the goal cell ("?" → 5)');
  ok(correct.bonus>0 && correct.moves===1, 'solving awards a reveal bonus; entering the cell counts as one move');

  await p.evaluate(()=>{ cqTest.move('R'); cqTest.move('R'); });   // +3 → value 5, then G
  const won = await p.evaluate(()=>({ status:gameState.status, quiz:cqTest.lastScore() && cqTest.lastScore().quiz }));
  ok(won.status==='won' && won.quiz>0, 'level won after revealing; reveal bonus folds into the win total');

  // hidden-target is a HINT, not a hard gate: reaching the goal with the right value WITHOUT solving still wins
  await load();
  await p.evaluate(()=>{ ['D','R','R','U','R'].forEach(d=>cqTest.move(d)); });   // detour around the quiz to +3, then G
  const optional = await p.evaluate(()=>({ status:gameState.status, revealed:cqTest.targetRevealed() }));
  ok(optional.status==='won' && optional.revealed===false, 'reaching the goal with value===target wins even without solving the quiz (no hard gate)');

  // cancel: open the quiz then dismiss → bunny stays, target still hidden, no penalty
  await load();
  await p.evaluate(()=>cqTest.move('R'));
  await p.evaluate(()=>cqTest.quizCancel());
  const cancelled = await p.evaluate(()=>({ open:cqTest.quizOpen(), px:gameState.px, revealed:cqTest.targetRevealed(), goal:cqTest.goalText() }));
  ok(cancelled.open===false && cancelled.px===0 && cancelled.revealed===false && cancelled.goal==='?', 'cancel leaves the bunny put with the target still hidden');
  await ctx.close();
}

/* ---------- 23. quiz timing/race safety (/review fixes) ---------- */
{
  console.log('\n[23] quiz timing safety: no double-bonus, cancel + level-change during the answer flash');
  const { ctx, p, errs } = await fresh(named);
  await p.waitForTimeout(80);
  const L = { gridSize:4, startValue:2, target:5, maxMoves:12, quizSeed:7,
    layout:[['S','Q','+3','G'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']], quizzes:{ '1,0':{ required:true } } };
  const load = ()=>p.evaluate(L=>cqTest.loadLevel(L), L);

  // (a) spamming the correct option locks after the first → the bonus is counted exactly once
  await load();
  await p.evaluate(()=>cqTest.move('R'));
  await p.evaluate(()=>{ cqTest.quizPickCorrect(); cqTest.quizPickCorrect(); cqTest.quizPickCorrect(); });
  await p.waitForTimeout(340);
  const dbl = await p.evaluate(()=>({ bonus:cqTest.quizBonus(), revealed:cqTest.targetRevealed() }));
  ok(dbl.bonus===60 && dbl.revealed===true, `reveal bonus counted exactly once despite a triple-tap (bonus=${dbl.bonus})`);

  // (b) cancel during the wrong-answer flash window → no stray re-render, target still hidden + closed
  await load();
  await p.evaluate(()=>cqTest.move('R'));
  await p.evaluate(()=>{ cqTest.quizPickWrong(); cqTest.quizCancel(); });
  await p.waitForTimeout(360);
  const canc = await p.evaluate(()=>({ open:cqTest.quizOpen(), revealed:cqTest.targetRevealed() }));
  ok(canc.open===false && canc.revealed===false, 'cancel during the wrong-answer flash leaves the target hidden + modal closed');

  // (c) a level change during the correct-answer flash clears the pending timer → no stray state/throw
  await load();
  await p.evaluate(()=>cqTest.move('R'));
  await p.evaluate(()=>{ cqTest.quizPickCorrect(); cqTest.loadLevel({ gridSize:4, startValue:1, target:1, maxMoves:6, layout:[['S','G','.','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']], quizzes:{} }); });
  await p.waitForTimeout(340);
  const lvlchg = await p.evaluate(()=>({ open:cqTest.quizOpen(), bonus:cqTest.quizBonus() }));
  ok(lvlchg.open===false && lvlchg.bonus===0, 'a level change during the answer flash clears quiz state (no stray bonus/modal)');
  ok(errs.length===0, `no page errors during the quiz timing races (${errs.join('; ')})`);
  await ctx.close();
}

await b.close();
console.log(`\nFEATURE PROBLEMS: ${problems}`);
process.exit(problems>0?1:0);
