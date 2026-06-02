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
    '\nreturn {INLINE_DICTS,solveLevel,genLevel,genFromDSeed,difficultyParams,detSeed,generateCore,makeRng,CAMPAIGN_LEN,campaignD,campaignParams,campaignSeed,genCampaignLevel,endlessParams,genEndlessLevel,dailyParams,dateSeed,genDailyLevel,isLevelUnlocked,scoreLevel,genQuizQuestion,quizAnswer};')();
}
export const isOp = t => /^[+\-*/]\d+$/.test(t);

// path-returning BFS mirroring shipped move() rules (operator bitmask + value band + quiz bitmask)
export function bfsPath(L){
  const N=L.gridSize, lay=L.layout, target=L.target, maxMoves=L.maxMoves;
  const quizzes=L.quizzes||{};
  let st,gl,nb=0,nq=0; const bit={},inf={},qbit={};
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const c=lay[y][x];
    if(c==='S')st={x,y};else if(c==='G')gl={x,y};
    else if(isOp(c)){bit[x+','+y]=nb;inf[x+','+y]={o:c[0],n:+c.slice(1)};nb++;}
    else if(c==='Q'){const k=x+','+y;if(quizzes[k]&&quizzes[k].required)qbit[k]=nq++;}}
  const allQ=(1<<nq)-1;
  const dirs=[['R',1,0],['L',-1,0],['U',0,-1],['D',0,1]];
  const seen=new Set([st.x+','+st.y+','+L.startValue+',0,0']);
  const q=[{x:st.x,y:st.y,v:L.startValue,m:0,qm:0,mv:0,par:null,mc:null}];let h=0;
  while(h<q.length){const s=q[h++];if(s.mv>=maxMoves)continue;
    for(const[mc,dx,dy]of dirs){const nx=s.x+dx,ny=s.y+dy;if(nx<0||ny<0||nx>=N||ny>=N||lay[ny][nx]==='#')continue;
      const ck=nx+','+ny;const b=bit[ck];let nv=s.v,nm=s.m,nqm=s.qm;
      if(b!==undefined&&(s.m&(1<<b))===0){const o=inf[ck].o,n=inf[ck].n;if(o==='/'&&s.v%n!==0)continue;nv=o==='+'?s.v+n:o==='-'?s.v-n:o==='*'?s.v*n:s.v/n;nm=s.m|(1<<b);}
      const qb=qbit[ck];if(qb!==undefined)nqm=s.qm|(1<<qb);  // visiting a required quiz solves it (value unchanged)
      if(nv>110||nv<-5)continue;
      if(nx===gl.x&&ny===gl.y&&(nv!==target||nqm!==allQ))continue;  // goal-lock: value match AND all required quizzes solved
      const key=nx+','+ny+','+nv+','+nm+','+nqm;if(seen.has(key))continue;seen.add(key);
      const nd={x:nx,y:ny,v:nv,m:nm,qm:nqm,mv:s.mv+1,par:s,mc};
      if(nx===gl.x&&ny===gl.y&&nv===target&&nqm===allQ){const seq=[];let p=nd;while(p.mc){seq.push(p.mc);p=p.par;}return seq.reverse();}
      q.push(nd);}}
  return null;
}
// faithful move() replay (operators one-shot + value band + required-quiz gating)
export function replay(L,seq){
  const N=L.gridSize;let st,gl;for(let y=0;y<N;y++)for(let x=0;x<N;x++){if(L.layout[y][x]==='S')st={x,y};if(L.layout[y][x]==='G')gl={x,y};}
  const quizzes=L.quizzes||{};let reqN=0;for(const k in quizzes)if(quizzes[k].required)reqN++;
  const Dm={R:[1,0],L:[-1,0],U:[0,-1],D:[0,1]};let px=st.x,py=st.y,v=L.startValue,mv=0;const sp=new Set();const qs=new Set();let status='playing';
  for(const ch of seq){if(status!=='playing')break;const[dx,dy]=Dm[ch];const nx=px+dx,ny=py+dy;if(nx<0||ny<0||nx>=N||ny>=N)continue;const tok=L.layout[ny][nx];if(tok==='#')continue;
    if(tok==='G'&&(v!==L.target||qs.size<reqN))continue;   // goal-lock: value match AND all required quizzes solved
    const ck=nx+','+ny;const act=isOp(tok)&&!sp.has(ck);if(act){const o=tok[0],n=+tok.slice(1);if(o==='/'&&v%n!==0)continue;}
    px=nx;py=ny;mv++;if(act){const o=tok[0],n=+tok.slice(1);v=o==='+'?v+n:o==='-'?v-n:o==='*'?v*n:v/n;sp.add(ck);}
    if(tok==='Q'&&quizzes[ck]&&quizzes[ck].required)qs.add(ck);   // entering a required quiz solves it (assume correct answer)
    if(nx===gl.x&&ny===gl.y&&v===L.target&&qs.size>=reqN){status='won';break;}else if(mv>=L.maxMoves){status='lost';break;}}
  return {status,v,mv};
}
export function strandedOps(L){const N=L.gridSize;let st;for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(L.layout[y][x]==='S')st={x,y};
  const seen=new Set([st.x+','+st.y]);const q=[st];const dirs=[[1,0],[-1,0],[0,1],[0,-1]];
  while(q.length){const c=q.pop();for(const[dx,dy]of dirs){const nx=c.x+dx,ny=c.y+dy;if(nx<0||ny<0||nx>=N||ny>=N)continue;if(L.layout[ny][nx]==='#')continue;const k=nx+','+ny;if(seen.has(k))continue;seen.add(k);q.push({x:nx,y:ny});}}
  let bad=0;for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(isOp(L.layout[y][x])&&!seen.has(x+','+y))bad++;return bad;}
