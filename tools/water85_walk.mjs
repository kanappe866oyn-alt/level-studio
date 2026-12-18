import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { WATER85_CASES } from './water85_cases.mjs';
const source = process.argv[3] ? pathToFileURL(path.resolve(process.argv[3], 'src') + path.sep).href : new URL('../src/', import.meta.url).href;
const [ {generateDiorama}, {createSpatialWorld}, {advanceWalker}, {createPlayProgress}, {resolvePlayStart}, {dioramaHazards} ] = await Promise.all([
 'diorama/generate.js','core/spatialGeometry.js','core/walkingPhysics.js','core/playProgress.js','core/playStart.js','diorama/collision.js',
].map(p=>import(source+p)));
const side=process.argv[2]||'before', rows=[];
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
for(const [id,text,mode] of (process.env.WATER85_CASES ? JSON.parse(process.env.WATER85_CASES) : WATER85_CASES))for(let seed=1;seed<=10;seed++){
 const r=generateDiorama({text,mode,seed}),w=createSpatialWorld(r.objects);
 const start=resolvePlayStart(r.objects,w,r.report.playStart),p=createPlayProgress(r.objects,w,start),falls=[];
 const targets=[start,...r.objects.filter(o=>o.role==='checkpoint').map(o=>[o.pos[0],w.floor(o.pos[0],o.pos[2],o.pos[1]-o.size[1]/2),o.pos[2]])].filter(v=>v.every(Number.isFinite));
 const hazards=dioramaHazards(r.objects);
 // Fall at up to 12 spread-out volumes, then repeat after reaching each checkpoint.
 for(const target of targets){p.arrive(target);for(const h of hazards.filter((_,i)=>i%Math.max(1,Math.floor(hazards.length/12))===0).slice(0,12)){
  let s={x:h.pos[0],y:h.pos[1]+h.size[1]/2+1,z:h.pos[2],vy:0},n=0;
  for(;n<180;n++){s=advanceWalker(w,s,0,0,1/60);if(s.y < -30||w.dangerous(s.x,s.z,s.y))break;}
  if(n<180)falls.push({n,feet:p.recover().feet});
 }}
 let s={x:start[0],y:start[1],z:start[2],vy:0},recoveries=0;
 for(let n=0;n<360;n++){s=advanceWalker(w,s,0,-5/60,1/60);if(s.y < -30||w.dangerous(s.x,s.z,s.y)){const f=p.recover().feet;s={x:f[0],y:f[1],z:f[2],vy:0};recoveries++;}}
 const physical=r.objects.map(o=>({pos:o.pos,size:o.size,rot:o.rot,role:o.role,c:o.diorama?.colliders,h:o.diorama?.hazards?.map(h=>({p:h.p,s:h.s,ry:h.ry}))}));
 rows.push({id,seed,mode,checks:r.report.checks.map(c=>[c.id,c.ok]),shape:hash(physical),falls,recoveries,end:s});
 console.log(side,id,seed,falls.length,recoveries);
}
fs.writeFileSync(`output/water-1-look-2026-12-17/logs/${side}-walk.json`,JSON.stringify(rows,null,1),{flag:'wx'});
