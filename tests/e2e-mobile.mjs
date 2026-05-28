import { chromium, devices } from 'playwright-core';
import { URL, bfsPath } from './helpers.mjs';

const b = await chromium.launch({ channel:'chrome', headless:true });
const phones = [
  { name:'iPhone 12 (390x844)', viewport:{width:390,height:844} },
  { name:'small Android (360x740)', viewport:{width:360,height:740} },
];
let problems=0; const note=(c,m)=>{ if(!c){problems++; console.log('  FAIL:',m);} };

for(const ph of phones){
  const ctx = await b.newContext({ viewport: ph.viewport, deviceScaleFactor:3, isMobile:true, hasTouch:true });
  const p = await ctx.newPage();
  const errs=[]; p.on('pageerror',e=>errs.push(String(e))); p.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
  await p.addInitScript(()=>{ try{ localStorage.setItem('cipher-quest-name','M'); }catch(e){} });
  await p.goto(URL);
  console.log(`\n=== ${ph.name} ===`);

  // 1) no horizontal overflow on the biggest board (campaign 100 = 12x12)
  await p.evaluate(()=>loadLevelRef({mode:'campaign', n:100}));
  const m = await p.evaluate(()=>({
    scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth,
    board: document.getElementById('board').getBoundingClientRect().width,
    cell: getComputedStyle(document.getElementById('board')).getPropertyValue('--cell').trim(),
    dpadBtn: document.querySelector('.dbtn').getBoundingClientRect()
  }));
  console.log(`  12x12: board=${m.board.toFixed(0)}px innerW=${m.innerW} scrollW=${m.scrollW} cell=${m.cell} dpadBtn=${m.dpadBtn.width.toFixed(0)}x${m.dpadBtn.height.toFixed(0)}`);
  note(m.board <= m.innerW, `board (${m.board.toFixed(0)}) wider than viewport (${m.innerW})`);
  note(m.scrollW <= m.innerW + 1, `horizontal overflow: scrollW ${m.scrollW} > innerW ${m.innerW}`);
  note(m.dpadBtn.width >= 40, `d-pad button too small for touch (${m.dpadBtn.width})`);

  // 2) play a level via D-PAD TAPS (touch)
  const L1 = await p.evaluate(()=>{ const r={mode:'campaign',n:8}; const lv=getLevel(r); loadLevelRef(r); return lv; });
  for(const mc of bfsPath(L1)){ await p.locator('.dbtn.'+{U:'up',D:'down',L:'left',R:'right'}[mc]).tap(); }
  const r1 = await p.evaluate(()=>({cls:document.getElementById('overlay').className, fig:+document.getElementById('figureNum').textContent}));
  note(r1.cls.includes('win') && r1.fig===L1.target, `d-pad tap playthrough failed (${JSON.stringify(r1)} target ${L1.target})`);
  console.log(`  d-pad taps -> ${r1.cls.includes('win')?'WON':'fail'} (fig ${r1.fig}/${L1.target})`);

  // 3) play a level via SWIPES (synthetic touch events on the board)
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
  }
  const r2 = await p.evaluate(()=>({cls:document.getElementById('overlay').className, fig:+document.getElementById('figureNum').textContent}));
  note(r2.cls.includes('win') && r2.fig===L2.target, `swipe playthrough failed (${JSON.stringify(r2)} target ${L2.target})`);
  console.log(`  swipes   -> ${r2.cls.includes('win')?'WON':'fail'} (fig ${r2.fig}/${L2.target})`);

  note(errs.length===0, `page errors: ${errs.join('; ')}`);
  await ctx.close();
}
await b.close();
console.log(`\nMOBILE PROBLEMS: ${problems}`);
process.exit(problems>0?1:0);
