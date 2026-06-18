/* Mobile e2e for Bunny's Math Quest: mobile-first chrome (no d-pad), tap-to-move on
   adjacent cells, non-adjacent taps ignored, board fits iPhone 14 (390x844) AND the
   iPhone SE safe-area minimum (320x568), touch device detection, and the G1 split-bug
   regression gate (bunny must never render as two fragments in one cell). */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { URL, bfsPath, REPO } from './helpers.mjs';

const b = await chromium.launch({ headless:true });   // use the chromium CI installs (R7), not system Chrome
const phones = [
  { name:'iPhone 14 (390x844)', viewport:{width:390,height:844} },
  { name:'iPhone SE safe-area (320x568)', viewport:{width:320,height:568} },
];
let problems=0; const note=(c,m)=>{ if(c){ console.log('  ✓ '+m); } else { problems++; console.log('  ✗ FAIL: '+m); } };

// tap the adjacent cell in direction `mc` (authentic touch tap on the computed cell)
async function tapDir(p, mc){
  const idx = await p.evaluate((dir)=>{
    const d={U:[0,-1],D:[0,1],L:[-1,0],R:[1,0]}[dir];
    const n=gameState.level.gridSize;
    return (gameState.py+d[1])*n + (gameState.px+d[0]);
  }, mc);
  await p.locator('#board > .cell').nth(idx).tap();
}

for(const ph of phones){
  const ctx = await b.newContext({ viewport: ph.viewport, deviceScaleFactor:3, isMobile:true, hasTouch:true });
  const p = await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(String(e))); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
  await p.addInitScript(()=>{ window.BMQ_SKIP_SPLASH = true; try{ localStorage.setItem('bunnys-math-quest-name','M'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-rules-at-startup','0'); localStorage.setItem('bunnys-math-quest-hints-enabled','0'); localStorage.setItem('bunnys-math-quest-intro-mystery-seen','1'); localStorage.setItem('bunnys-math-quest-intro-teleport-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); }catch(e){} });
  await p.goto(URL);
  console.log(`\n=== ${ph.name} ===`);

  // 0) device detection on a touch viewport
  const dev = await p.evaluate(()=>gameState.device);
  note(dev==='touch', `device detected as touch (got ${dev})`);

  // 1) no directional control buttons; corner icons present
  const chrome = await p.evaluate(()=>({ dpad:document.querySelectorAll('.dbtn').length, back:!!document.getElementById('backIcon'), restart:!!document.getElementById('restartIcon') }));
  note(chrome.dpad===0, `no d-pad buttons (got ${chrome.dpad})`);
  note(chrome.back && chrome.restart, 'corner back + restart icons present');

  // 2) biggest board (campaign 100 = 12x12) fits without horizontal overflow; corner icon is a real touch target
  await p.evaluate(()=>loadLevelRef({mode:'campaign', n:100}));
  const m = await p.evaluate(()=>({
    scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
    board: document.getElementById('board').getBoundingClientRect().width,
    cell: getComputedStyle(document.getElementById('board')).getPropertyValue('--cell').trim(),
    icon: document.getElementById('restartIcon').getBoundingClientRect()
  }));
  console.log(`  12x12: board=${m.board.toFixed(0)}px innerW=${m.innerW} scrollW=${m.scrollW} cell=${m.cell} icon=${m.icon.width.toFixed(0)}x${m.icon.height.toFixed(0)}`);
  note(m.board <= m.innerW, `board (${m.board.toFixed(0)}) fits viewport (${m.innerW})`);
  note(m.scrollW <= m.innerW + 1, `no horizontal overflow: scrollW ${m.scrollW} vs innerW ${m.innerW}`);
  note(m.icon.width >= 44 && m.icon.height >= 44, `corner icon is a >=44px touch target (${m.icon.width.toFixed(0)}x${m.icon.height.toFixed(0)})`);

  // iter-19 §1: the HUD icon bar sits fully ABOVE the board on a phone too (nothing overlaps the grid)
  const bar = await p.evaluate(()=>{ const b=document.getElementById('iconBar').getBoundingClientRect(); const bo=document.getElementById('board').getBoundingClientRect(); return { above:b.bottom<=bo.top, left:Math.abs(b.left-bo.left)<2, fits:b.right<=window.innerWidth }; });
  note(bar.above, 'icon bar sits fully above the board (no overlap)');
  note(bar.left && bar.fits, 'icon bar left-aligned with the board and on-screen');

  // 2b) T-301: book icon is a reachable >=44px touch target; tapping it opens the rules overlay,
  //     which scrolls within the phone viewport; the close button dismisses it.
  const bookIcon = await p.evaluate(()=>{ const b=document.getElementById('rulesIcon'); const r=b.getBoundingClientRect(); return { w:r.width, h:r.height, onscreen:r.left>=0 && r.right<=window.innerWidth }; });
  note(bookIcon.w >= 44 && bookIcon.h >= 44, `book icon is a >=44px touch target (${bookIcon.w.toFixed(0)}x${bookIcon.h.toFixed(0)})`);
  note(bookIcon.onscreen, 'book icon fully on-screen');
  await p.locator('#rulesIcon').tap();
  note(await p.evaluate(()=>cqTest.rulesOpen())===true, 'tap on the book icon opens the rules overlay');
  const ovl = await p.evaluate(()=>{ const mEl=document.querySelector('#rulesBack .modal'); const r=mEl.getBoundingClientRect(); const before=mEl.scrollTop; mEl.scrollTop=99999; const scrolled=mEl.scrollTop>before; mEl.scrollTop=0; return { fits:r.width<=window.innerWidth, scrollable:mEl.scrollHeight>mEl.clientHeight, scrolled }; });
  note(ovl.fits, 'overlay fits the viewport width');
  note(!ovl.scrollable || ovl.scrolled, `overlay content scrolls when taller than the viewport (scrollable=${ovl.scrollable})`);
  await p.locator('#rulesClose').tap();
  note(await p.evaluate(()=>cqTest.rulesOpen())===false, 'tap on the close button dismisses the overlay');

  // 3) play campaign level 8 via TAP-TO-MOVE on adjacent cells (touch-movement coverage). Arriving at
  //     the goal with value===target opens the goal quiz — solve it by tapping the correct option.
  const L1 = await p.evaluate(()=>{ const r={mode:'campaign',n:8}; const lv=getLevel(r); loadLevelRef(r); return lv; });
  for(const mc of bfsPath(L1)){
    await tapDir(p, mc);
    let guard=0;
    while(await p.evaluate(()=>window.cqTest.quizOpen()) && guard++<10){
      if(await p.evaluate(()=>window.cqTest.quizMode()) === 'intro'){ await p.evaluate(()=>window.cqTest.introDismiss()); }
      else { const ci = await p.evaluate(()=>window.cqTest.quizCorrectIndex()); await p.locator('#quizOptions .quizOpt').nth(ci).tap(); }
      await p.waitForTimeout(300);
    }
  }
  const r1 = await p.evaluate(()=>({cls:document.getElementById('overlay').className, fig:+document.getElementById('figureNum').textContent}));
  note(r1.cls.includes('win') && r1.fig===L1.target, `tap-to-move playthrough won (fig ${r1.fig}/${L1.target})`);

  // 3b) touch goal-quiz coverage (deterministic): a synthetic level where stepping onto the goal with
  //     the right value opens the quiz; tapping the correct option wins.
  await p.evaluate(()=>cqTest.loadLevel({ gridSize:4, startValue:2, target:5, maxMoves:12, quizSeed:123, specials:[],
    layout:[['S','+3','G','.'],['.','.','.','.'],['.','.','.','.'],['.','.','.','.']] }));
  await tapDir(p, 'R');                       // S→+3 (value 5)
  await tapDir(p, 'R');                       // step toward goal → goal quiz opens (deferred win)
  const gq = await p.evaluate(()=>({ open:window.cqTest.quizOpen(), mode:window.cqTest.quizMode() }));
  let qguard=0;
  while(await p.evaluate(()=>window.cqTest.quizOpen()) && qguard++<8){
    const ci = await p.evaluate(()=>window.cqTest.quizCorrectIndex());
    await p.locator('#quizOptions .quizOpt').nth(ci).tap();
    await p.waitForTimeout(300);
  }
  const afterQuiz = await p.evaluate(()=>({ cls:document.getElementById('overlay').className }));
  note(gq.open===true && gq.mode==='quiz' && afterQuiz.cls.includes('win'),
    'goal quiz opened on touch entry and a correct tapped answer won the level');

  // 4) non-adjacent tap is ignored (no path-finding)
  const ignored = await p.evaluate(()=>{
    const r={mode:'campaign',n:9}; loadLevelRef(r);
    const before={x:gameState.px,y:gameState.py};
    const n=gameState.level.gridSize;
    // pick a cell at Manhattan distance >= 2 from the bunny (guaranteed non-adjacent)
    let tx=before.x, ty=before.y;
    if(before.x+2<n) tx=before.x+2; else if(before.x-2>=0) tx=before.x-2;
    else if(before.y+2<n) ty=before.y+2; else ty=before.y-2;
    const idx=ty*n+tx; const board=document.getElementById('board');
    board.children[idx] && board.children[idx].click();
    return { moved: gameState.px!==before.x || gameState.py!==before.y };
  });
  note(!ignored.moved, 'non-adjacent tap is ignored (bunny stays put)');

  // 5) swipes still work (synthetic touch events on the board)
  const L2 = await p.evaluate(()=>{ const r={mode:'campaign',n:14}; const lv=getLevel(r); loadLevelRef(r); return lv; });
  for(const mc of bfsPath(L2)){
    await p.evaluate((dir)=>{
      const board=document.getElementById('board'); const rc=board.getBoundingClientRect();
      const cx=rc.left+rc.width/2, cy=rc.top+rc.height/2; const d={R:[70,0],L:[-70,0],U:[0,-70],D:[0,70]}[dir];
      const t=(x,y)=>new Touch({identifier:1,target:board,clientX:x,clientY:y});
      const ev=(type,touches,changed)=>new TouchEvent(type,{cancelable:true,bubbles:true,touches,changedTouches:changed});
      const a=t(cx,cy), bb=t(cx+d[0],cy+d[1]);
      board.dispatchEvent(ev('touchstart',[a],[a]));
      board.dispatchEvent(ev('touchmove',[bb],[bb]));
      board.dispatchEvent(ev('touchend',[],[bb]));
    }, mc);
    let guard=0;   // handle the goal quiz (and any on-path special) that a swipe entry may open
    while(await p.evaluate(()=>window.cqTest.quizOpen()) && guard++<10){
      if(await p.evaluate(()=>window.cqTest.quizMode()) === 'intro'){ await p.evaluate(()=>window.cqTest.introDismiss()); }
      else await p.evaluate(()=>window.cqTest.quizPickCorrect());
      await p.waitForTimeout(300);
    }
  }
  const r2 = await p.evaluate(()=>({cls:document.getElementById('overlay').className, fig:+document.getElementById('figureNum').textContent}));
  note(r2.cls.includes('win') && r2.fig===L2.target, `swipe playthrough won (fig ${r2.fig}/${L2.target})`);

  // 6) A1: bunny is bottom-anchored, fills >=60% of cell height, and is NOT clipped.
  //    Contain-fit guarantees the full crop fits, so the ears are never cut off; the tall
  //    crop in a square cell makes height the limiting axis (ratio ~1.0). Geometry is the
  //    same across frames, but we sample a few facing states to mirror the acceptance check.
  await p.evaluate(()=>loadLevelRef({mode:'campaign', n:1}));
  await p.waitForFunction(()=>window.cqTest && cqTest.spriteLoaded()===true, { timeout:3000 }).catch(()=>{});
  const h = await p.evaluate(()=>{
    const ratios=[];
    for(const f of ['R','L','D']){ gameState.facing=f; ratios.push(cqTest.bunnyHeightRatio()); }
    return { loaded:cqTest.spriteLoaded(), ratios };
  });
  note(h.loaded, 'sprite sheet loaded for the height-ratio check (A1)');
  note(h.ratios.every(r=>r>=0.6), `bunny fills >=60% of cell height across frames — no head clip (A1) [${h.ratios.map(r=>r.toFixed(2)).join(', ')}]`);

  // 7) B2: hop-clip regression. The hop apex must stay shallow (|translateY| <= 8%) and nothing
  //    between the sprite wrap and the board may crop it (overflow:visible), so her ears stay
  //    visible mid-hop. Parsing the figHop keyframe is deterministic — no flaky pixel sampling.
  const hop = await p.evaluate(()=>{
    let res = { found:false, maxTy:null, maxSx:null };
    for(const ss of document.styleSheets){
      let rules; try{ rules = ss.cssRules; }catch(e){ continue; }
      for(const r of rules){
        if(r.type===CSSRule.KEYFRAMES_RULE && r.name==='figHop'){
          const tys=[], sxs=[];
          for(const kf of r.cssRules){
            const tf=kf.style.transform||'';
            const ty=tf.match(/translateY\(([-\d.]+)%\)/); if(ty) tys.push(Math.abs(parseFloat(ty[1])));
            const sx=tf.match(/scale\(([-\d.]+)\s*,\s*([-\d.]+)\)/); if(sx) sxs.push(parseFloat(sx[1]));
          }
          res = { found:true, maxTy: tys.length ? Math.max(...tys) : null, maxSx: sxs.length ? Math.max(...sxs) : null };
        }
      }
    }
    // confirm no overflow:hidden/clip ancestor crops the bunny between the wrap and the board
    const wrap=document.getElementById('bunnySpriteWrap');
    const wrapOverflow=getComputedStyle(wrap).overflowY;   // longhand: always a single value
    let el=wrap.parentElement, clipper=null;
    while(el && el.id!=='boardWrap'){ const o=getComputedStyle(el).overflowY; if(o==='hidden'||o==='clip'){ clipper=el.id||el.className||el.tagName; break; } el=el.parentElement; }
    return { ...res, wrapOverflow, clipper };
  });
  note(hop.found && hop.maxTy<=8, `figHop max |translateY| <= 8% (B2) — got ${hop.maxTy}%`);
  note(hop.maxSx!==null && hop.maxSx<=1.06, `figHop max scaleX <= 1.06 (B9: no horizontal bleed into adjacent cell) — got ${hop.maxSx}`);
  note(hop.wrapOverflow==='visible', `.bunny-cell overflow is visible (B2) — got ${hop.wrapOverflow}`);
  note(hop.clipper===null, `no overflow-clipping ancestor between sprite wrap and board (B2) — clipper: ${hop.clipper}`);

  // 8) A3.5: the score balloon is ALWAYS above the bunny — every row, including row 0 (no flip-below).
  await p.evaluate(()=>{
    const layout=[]; for(let y=0;y<5;y++){ const r=[]; for(let x=0;x<5;x++) r.push('.'); layout.push(r); }
    layout[0][2]='S'; layout[4][4]='G';   // middle column all floor → walk the bunny straight down
    window.cqTest.loadLevel({ gridSize:5, startValue:42, target:99, maxMoves:20, layout });
  });
  let aboveAll=true; const rowReport=[];
  for(let row=0; row<5; row++){
    const probe = await p.evaluate(()=>{
      const badge=document.getElementById('bunnyScore').getBoundingClientRect();
      const fig=document.getElementById('figure').getBoundingClientRect();
      return { py:gameState.py, badgeCenter:(badge.top+badge.bottom)/2, badgeBottom:badge.bottom, figCenter:(fig.top+fig.bottom)/2 };
    });
    const above = probe.badgeCenter < probe.figCenter && probe.badgeBottom <= probe.figCenter;
    if(!above) aboveAll=false;
    rowReport.push(`r${probe.py}:${above?'↑':'✗'}`);
    if(row<4) await p.evaluate(()=>window.cqTest.move('D'));
  }
  note(aboveAll, `score balloon stays ABOVE the bunny on every row incl. row 0 (A3.5) [${rowReport.join(' ')}]`);

  note(errs.length===0, `page errors: ${errs.join('; ')}`);
  await ctx.close();
}

/* ---------- G1 split-bug regression gate ----------------------------------------------------
   Reproduces the EXACT Bunny-2.png failure: TWO non-contiguous opaque regions inside the single
   bunny canvas, separated by a gap of transparent/dark background. We read the canvas pixels and
   count column-clusters (a "filled" column has any opaque pixel); >1 cluster == split == FAIL.
   The mid-hop frame (4) was the worst offender — its crop straddled the gap between two sheet
   bunnies. Served over http:// because file:// taints the canvas and forbids getImageData. Run at
   the 320x568 iPhone SE minimum. This is the gate for any future sprite-rendering change. */
{
  const TYPES = { '.html':'text/html;charset=utf-8', '.png':'image/png', '.md':'text/markdown',
    '.webmanifest':'application/manifest+json', '.js':'text/javascript; charset=utf-8' };   // iter-18: sw.js + manifest need real MIME types
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(req.url.split('?')[0]); if(rel === '/') rel = '/index.html';
    if(rel === '/favicon.ico'){ res.writeHead(204); res.end(); return; }   // no 404 console noise
    const fp = path.join(REPO, rel);
    if(!fp.startsWith(REPO) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()){ res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(resolve => { server.listen(0, '127.0.0.1', resolve); });
  const httpURL = `http://127.0.0.1:${server.address().port}/index.html`;
  const ctx = await b.newContext({ viewport:{ width:320, height:568 }, deviceScaleFactor:2 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if(m.type()==='error') errs.push(m.text()); });
  await p.addInitScript(()=>{ window.BMQ_SKIP_SPLASH = true; try{ localStorage.setItem('bunnys-math-quest-name','M'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-rules-at-startup','0'); localStorage.setItem('bunnys-math-quest-hints-enabled','0'); localStorage.setItem('bunnys-math-quest-intro-mystery-seen','1'); localStorage.setItem('bunnys-math-quest-intro-teleport-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); }catch(e){} });
  await p.goto(httpURL);
  console.log('\n=== G1 split-bug regression (320x568, http) ===');
  await p.waitForFunction(()=> window.cqTest && cqTest.spriteLoaded && cqTest.spriteLoaded(), { timeout:5000 }).catch(()=>{});
  note(await p.evaluate(()=>cqTest.spriteLoaded()), 'sprite sheet loaded over http (needed for pixel read)');
  // count non-contiguous opaque column-regions in the bunny canvas (>1 == the split bug)
  await p.evaluate(()=>{ window.CLUSTERS = function(){
    const cv = document.getElementById('bunnySprite'), c = cv.getContext('2d');
    const W = cv.width, H = cv.height, d = c.getImageData(0,0,W,H).data;
    const fil = new Array(W).fill(false);
    for(let x=0;x<W;x++) for(let y=0;y<H;y++){ if(d[(y*W+x)*4+3] > 16){ fil[x]=true; break; } }
    const cl=[]; let s=-1;
    for(let x=0;x<=W;x++){ if(x<W && fil[x]){ if(s<0)s=x; } else { if(s>=0){ cl.push([s,x-1]); s=-1; } } }
    const m=[]; for(const k of cl){ if(m.length && k[0]-m[m.length-1][1] <= 1) m[m.length-1][1]=k[1]; else m.push([...k]); }
    return { n:m.length, gap: m.length>1 ? (m[1][0]-m[0][1]-1) : 0, frame: cqTest.spriteFrame() };
  }; });
  // open 5x5 so we can hop several directions without hitting goal-lock
  const open = { gridSize:5, startValue:1, target:50, maxMoves:30, layout:[
    ['S','.','.','.','.'],['.','.','.','.','.'],['.','.','.','.','.'],['.','.','.','.','.'],['.','.','.','.','G']] };
  await p.evaluate(L => cqTest.loadLevel(L), open);
  await p.waitForTimeout(60);
  // 5 mid-move samples (different directions); each lands on floor and shows the mid-hop frame 4
  let sawFrame4 = 0;
  for(const mc of ['R','R','D','D','L']){
    const r = await p.evaluate(dir => { cqTest.move(dir); return CLUSTERS(); }, mc);
    if(r.frame === 4) sawFrame4++;
    note(r.n === 1, `mid-move ${mc}: single bunny region (frame ${r.frame})` + (r.n>1 ? ` — SPLIT into ${r.n} regions, ${r.gap}px gap` : ''));
  }
  note(sawFrame4 >= 1, `mid-hop frame 4 exercised (${sawFrame4}/5 samples)`);
  await p.waitForTimeout(260);   // let the mid-hop window (220ms) elapse so idle frames render
  // every static frame (idle/win) must also render as exactly one region
  for(const [lbl, setup] of [['front idle (f2/3)', "gameState.status='playing';gameState.facing='D';"],
                             ['side idle (f0/1)',  "gameState.status='playing';gameState.facing='L';"],
                             ['side mirror (R)',   "gameState.status='playing';gameState.facing='R';"],
                             ['win (f5/6)',        "gameState.status='won';"]]){
    const r = await p.evaluate(s => { (0, eval)(s); cqTest.bunnyHeightRatio(); return CLUSTERS(); }, setup);
    note(r.n === 1, `${lbl} frame ${r.frame}: single region` + (r.n>1 ? ` — SPLIT (${r.gap}px gap)` : ''));
  }
  note(errs.length === 0, `no page errors: ${errs.join('; ')}`);
  await ctx.close();
  server.close();
}

await b.close();
console.log(`\nMOBILE PROBLEMS: ${problems}`);
process.exit(problems>0?1:0);
