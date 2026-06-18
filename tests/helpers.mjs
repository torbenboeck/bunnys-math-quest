import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
// Paths are derived from this file's location so tests run from ANY checkout (R1) —
// no hardcoded Windows path, so GitHub Actions (Ubuntu) resolves index.html correctly.
export const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
// Unit tests read the readable source; e2e drives the built/obfuscated artifact.
export const SRC_PATH = path.join(REPO, 'src', 'index.src.html');
export const BUILT_PATH = path.join(REPO, 'index.html');
export const URL = pathToFileURL(BUILT_PATH).href;

// Extract the engine + dicts from the readable source (node-side, for unit tests).
export function extractEngine(){
  const html = fs.readFileSync(SRC_PATH, 'utf8');
  const s = html.indexOf('const INLINE_DICTS');
  const e = html.indexOf('// @@ENGINE_END@@');
  if(s < 0 || e < 0) throw new Error('extractEngine: markers not found in source');
  return new Function(html.slice(s,e) +
    '\nreturn {INLINE_DICTS,solveLevel,solvePath,countGeoRoutes,bandTargets,routeProfile,bandMisses,genLevel,genFromDSeed,difficultyParams,detSeed,generateCore,makeRng,CAMPAIGN_LEN,campaignD,campaignParams,campaignSeed,genCampaignLevel,endlessParams,genEndlessLevel,dailyParams,dateSeed,genDailyLevel,isLevelUnlocked,scoreLevel,genQuizQuestion,genQuizQuestionAvoiding,quizOperandSpace,buildQuizQuestion,quizAnswer,quizCategory,quizDifficulty,placeSpecials,explainEquation,nextDaily,prevUtcDay,isValidDay,sanitizeDaily,sanitizeHighscores,fallbackLevel};')();
}
// Raw engine-region source (between the @@ENGINE@@ anchors) — for the lint determinism check
// (scripts/lint.mjs extracts it to eslint-tmp/ where eslint.config.mjs bans wall-clock/PRNG there).
export function engineSource(){
  const html = fs.readFileSync(SRC_PATH, 'utf8');
  const s = html.indexOf('// @@ENGINE_START@@');
  const e = html.indexOf('// @@ENGINE_END@@');
  if(s < 0 || e < 0) throw new Error('engineSource: engine anchors not found in src/index.src.html');
  return html.slice(s, e);
}
export const isOp = t => /^[+\-*/]\d+$/.test(t);

// teleport relocation map from L.specials (both endpoints jump to the other), shared by bfs/replay.
function teleMap(L){ const t={}; for(const sp of (L.specials||[])){ if(sp.type==='teleport'){ t[sp.x+','+sp.y]=[sp.x2,sp.y2]; t[sp.x2+','+sp.y2]=[sp.x,sp.y]; } } return t; }
// path-returning BFS mirroring shipped move() rules (operator bitmask + value band + teleport jump).
// Iter-12 mystery specials are passable, value-neutral floor (ignored); teleport relocates to its
// pair on entry; goal-lock is value-only (the goal/special quiz is forgiving → never blocks).
export function bfsPath(L){
  const N=L.gridSize, lay=L.layout, target=L.target, maxMoves=L.maxMoves; const tele=teleMap(L);
  let st,gl,nb=0; const bit={},inf={};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const c=lay[y][x];
    if(c==='S')st={x,y};else if(c==='G')gl={x,y};
    else if(isOp(c)){bit[x+','+y]=nb;inf[x+','+y]={o:c[0],n:+c.slice(1)};nb++;}}
  const dirs=[['R',1,0],['L',-1,0],['U',0,-1],['D',0,1]];
  const seen=new Set([st.x+','+st.y+','+L.startValue+',0']);
  const q=[{x:st.x,y:st.y,v:L.startValue,m:0,mv:0,par:null,mc:null}];let h=0;
  while(h<q.length){const s=q[h++];if(s.mv>=maxMoves)continue;
    for(const[mc,dx,dy]of dirs){const nx=s.x+dx,ny=s.y+dy;if(nx<0||ny<0||nx>=N||ny>=N||lay[ny][nx]==='#')continue;
      const ck=nx+','+ny;const b=bit[ck];let nv=s.v,nm=s.m;
      if(b!==undefined&&(s.m&(1<<b))===0){const o=inf[ck].o,n=inf[ck].n;if(o==='/'&&s.v%n!==0)continue;nv=o==='+'?s.v+n:o==='-'?s.v-n:o==='*'?s.v*n:s.v/n;nm=s.m|(1<<b);}
      if(nv>110||nv<-5)continue;
      let fx=nx,fy=ny; const tp=tele[ck]; if(tp){fx=tp[0];fy=tp[1];}
      if(fx===gl.x&&fy===gl.y&&nv!==target)continue;  // goal-lock: value-only
      const key=fx+','+fy+','+nv+','+nm;if(seen.has(key))continue;seen.add(key);
      const nd={x:fx,y:fy,v:nv,m:nm,mv:s.mv+1,par:s,mc};
      if(fx===gl.x&&fy===gl.y&&nv===target){const seq=[];let p=nd;while(p.mc){seq.push(p.mc);p=p.par;}return seq.reverse();}
      q.push(nd);}}
  return null;
}
// faithful move() replay (operators one-shot + value band + teleport jump).
export function replay(L,seq){
  const N=L.gridSize;let st,gl;for(let y=0;y<N;y++)for(let x=0;x<N;x++){if(L.layout[y][x]==='S')st={x,y};if(L.layout[y][x]==='G')gl={x,y};}
  const tele=teleMap(L);
  const Dm={R:[1,0],L:[-1,0],U:[0,-1],D:[0,1]};let px=st.x,py=st.y,v=L.startValue,mv=0;const sp=new Set();let status='playing';
  for(const ch of seq){if(status!=='playing')break;const[dx,dy]=Dm[ch];const nx=px+dx,ny=py+dy;if(nx<0||ny<0||nx>=N||ny>=N)continue;const tok=L.layout[ny][nx];if(tok==='#')continue;
    const ck=nx+','+ny; let fx=nx,fy=ny; const tp=tele[ck]; if(tp){fx=tp[0];fy=tp[1];}
    if(fx===gl.x&&fy===gl.y&&v!==L.target)continue;   // goal-lock: value-only
    const act=isOp(tok)&&!sp.has(ck);if(act){const o=tok[0],n=+tok.slice(1);if(o==='/'&&v%n!==0)continue;}
    if(act){const o=tok[0],n=+tok.slice(1);v=o==='+'?v+n:o==='-'?v-n:o==='*'?v*n:v/n;sp.add(ck);}
    px=fx;py=fy;mv++;
    if(px===gl.x&&py===gl.y&&v===L.target){status='won';break;}else if(mv>=L.maxMoves){status='lost';break;}}
  return {status,v,mv};
}
export function strandedOps(L){const N=L.gridSize;let st;for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(L.layout[y][x]==='S')st={x,y};
  const seen=new Set([st.x+','+st.y]);const q=[st];const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
  while(q.length){const c=q.pop();for(const[dx,dy]of dirs){const nx=c.x+dx,ny=c.y+dy;if(nx<0||ny<0||nx>=N||ny>=N)continue;if(L.layout[ny][nx]==='#')continue;const k=nx+','+ny;if(seen.has(k))continue;seen.add(k);q.push({x:nx,y:ny});}}
  let bad=0;for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(isOp(L.layout[y][x])&&!seen.has(x+','+y))bad++;return bad;}
