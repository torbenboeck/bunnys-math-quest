/* Static-host smoke test: serve the repo root over http:// (like Netlify / GitHub Pages)
   and confirm the built index.html loads, makes NO external requests, and a level plays. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const KEY = { U:'ArrowUp', D:'ArrowDown', L:'ArrowLeft', R:'ArrowRight' };
const TYPES = { '.html':'text/html; charset=utf-8', '.png':'image/png', '.md':'text/markdown; charset=utf-8',
  '.webmanifest':'application/manifest+json', '.js':'text/javascript; charset=utf-8' };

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
      const ck=nx+','+ny;const b=bit[ck];let nv=s.v,nm=s.m;
      if(b!==undefined&&(s.m&(1<<b))===0){const o=inf[ck].o,n=inf[ck].n;if(o==='/'&&s.v%n!==0)continue;nv=o==='+'?s.v+n:o==='-'?s.v-n:o==='*'?s.v*n:s.v/n;nm=s.m|(1<<b);}
      if(nv>110||nv<-5)continue;
      let fx=nx,fy=ny; const tp=tele[ck]; if(tp){fx=tp[0];fy=tp[1];}
      if(fx===gl.x&&fy===gl.y&&nv!==target)continue;const key=fx+','+fy+','+nv+','+nm;if(seen.has(key))continue;seen.add(key);
      const nd={x:fx,y:fy,v:nv,m:nm,mv:s.mv+1,par:s,mc};
      if(fx===gl.x&&fy===gl.y&&nv===target){const seq=[];let p=nd;while(p.mc){seq.push(p.mc);p=p.par;}return seq.reverse();}
      q.push(nd);}}
  return null;
}

const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(req.url.split('?')[0]);
  if(rel === '/favicon.ico'){ res.writeHead(204); res.end(); return; }
  if(rel === '/' ) rel = '/index.html';
  const fp = path.join(ROOT, rel);
  if(!fp.startsWith(ROOT) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()){ res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(fp)] || 'application/octet-stream' });
  fs.createReadStream(fp).pipe(res);
});

await new Promise(resolve => { server.listen(0, '127.0.0.1', resolve); });
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

const b = await chromium.launch({ headless:true });   // use the chromium CI installs (R7), not system Chrome
const p = await b.newPage();
const errs=[]; const external=[];
p.on('pageerror', e=>errs.push(String(e)));
p.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
p.on('request', r=>{ if(!r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url()); });

await p.addInitScript(()=>{ window.BMQ_SKIP_SPLASH = true; try{ localStorage.setItem('bunnys-math-quest-name','Served'); localStorage.setItem('bunnys-math-quest-tutorial-seen','1'); localStorage.setItem('bunnys-math-quest-rules-at-startup','0'); localStorage.setItem('bunnys-math-quest-hints-enabled','0'); localStorage.setItem('bunnys-math-quest-intro-mystery-seen','1'); localStorage.setItem('bunnys-math-quest-intro-teleport-seen','1'); localStorage.setItem('bunnys-math-quest-last-tutorial-version','3.1.0'); }catch(e){} });
let problems=0; const ok=(c,m)=>{ if(c) console.log('  ✓ '+m); else { problems++; console.log('  ✗ FAIL: '+m); } };

await p.goto(base + '/index.html');
await p.waitForTimeout(150);

const title = await p.title();
ok(/Bunny's Math Quest/i.test(title), `served title is "${title}"`);
ok(external.length===0, 'no external network requests' + (external.length?': '+external.join(', '):''));

const menuOk = await p.evaluate(()=> typeof cqTest === 'object' && cqTest.screen()==='menu');
ok(menuOk, 'menu screen renders when served over http');

const L = await p.evaluate(()=>{ const r={mode:'campaign',n:5}; const lv=getLevel(r); loadLevelRef(r); return lv; });
for(const mc of bfsPath(L)){
  await p.keyboard.press(KEY[mc]);
  let g=0;   // iter 12: arriving at the goal (or a special) opens a modal — resolve it
  while(await p.evaluate(()=>cqTest.quizOpen()) && g++<10){
    if(await p.evaluate(()=>cqTest.quizMode()) === 'intro') await p.evaluate(()=>cqTest.introDismiss());
    else await p.evaluate(()=>cqTest.quizPickCorrect());
    await p.waitForTimeout(300);
  }
}
const won = await p.evaluate(()=>({ cls:document.getElementById('overlay').className, fig:+document.getElementById('figureNum').textContent }));
ok(won.cls.includes('win') && won.fig===L.target, 'a level plays to a win over http');

/* ---- iter-18 (T-304): installable PWA over http ---- */
const manifestHref = await p.evaluate(()=>{ const l=document.querySelector('link[rel="manifest"]'); return l ? l.getAttribute('href') : null; });
ok(manifestHref === 'manifest.webmanifest', `manifest link present (href=${manifestHref})`);

const man = await p.evaluate(async ()=>{ try{ const r=await fetch('manifest.webmanifest'); return r.ok ? await r.json() : null; }catch(e){ return null; } });
ok(!!man && man.name === "Bunny's Math Quest" && man.display === 'standalone' && man.start_url === './', 'manifest fetches and is valid');

const iconStatuses = await p.evaluate(async (icons)=>{ const out=[]; for(const i of icons){ try{ const r=await fetch(i.src); out.push(r.status); }catch(e){ out.push(0); } } return out; }, man ? man.icons : []);
ok(iconStatuses.length===3 && iconStatuses.every(s=>s===200), 'all manifest icons resolve ('+iconStatuses.join(',')+')');

const appleIcon = await p.evaluate(async ()=>{ const l=document.querySelector('link[rel="apple-touch-icon"]'); if(!l) return -1; try{ const r=await fetch(l.getAttribute('href')); return r.status; }catch(e){ return 0; } });
ok(appleIcon === 200, 'apple-touch-icon resolves');

const swCache = await p.evaluate(async ()=>{
  if(!('serviceWorker' in navigator)) return 'unsupported';
  await navigator.serviceWorker.ready;
  for(let i=0;i<100;i++){            // wait until install's precache holds the shell
    const keys = await caches.keys();
    const k = keys.find(k=>k.startsWith('bmq-'));
    if(k && await (await caches.open(k)).match('index.html')) return k;
    await new Promise(resolve=>{ setTimeout(resolve,100); });
  }
  return 'precache-never-filled';
});
ok(/^bmq-/.test(swCache), 'service worker active and shell precached ('+swCache+')');

await p.context().setOffline(true);
await p.reload({ waitUntil:'load' });
await p.waitForTimeout(300);
const offlineMenu = await p.evaluate(()=> typeof cqTest === 'object' && cqTest.screen()==='menu');
ok(offlineMenu, 'offline reload still renders the menu (cache-first shell)');
await p.context().setOffline(false);

ok(errs.length===0, 'no page errors' + (errs.length?': '+errs.join('; '):''));

await b.close();
server.close();
console.log(`\nSERVE PROBLEMS: ${problems}`);
process.exit(problems>0?1:0);
