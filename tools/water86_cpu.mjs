// CPU-side controller movement only. This is NOT a rendered test-play frame.
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const root='output/water-2-free-2026-12-17/logs';
const rows=[];
for(const side of ['before','after']) {
 const src=side==='before' ? `${root}/baseline-source/src` : 'src';
 const load=rel=>import(pathToFileURL(path.resolve(src,rel)).href);
 const {generateDiorama}=await load('diorama/generate.js');
 const {createSpatialWorld}=await load('core/spatialGeometry.js');
 const {advanceWalker}=await load('core/walkingPhysics.js');
 for(const text of ['湖のほとりの小さな村','川と橋のある町','港と砂浜と灯台の岬と裏山がある小さな島をまるごと','運河と橋のある町']) {
  const r=generateDiorama({text,mode:'free',seed:7}),w=createSpatialWorld(r.objects,{swimming:true}),p=r.report.playStart;
  let s={x:p[0],y:p[1],z:p[2],vy:0};
  const a=[];
  for(let i=0;i<6600;i++) {
   const t=performance.now();s=advanceWalker(w,s,0,0,1/60);
   w.dangerous(s.x,s.z,s.y);
   const dt=performance.now()-t;if(i>=600)a.push(dt);
  }
  a.sort((a,b)=>a-b);
  rows.push({side,text,seed:7,frames:a.length,meanMs:a.reduce((s,v)=>s+v,0)/a.length,p50Ms:a[3000],p95Ms:a[5700]});
 }
}
fs.writeFileSync(process.env.WATER86_CPU_OUT || `${root}/cpu-movement-frames.json`,JSON.stringify({scope:'CPU movement only, not renderer / GPU or requestAnimationFrame',rows},null,2),{flag:'wx'});
console.log(JSON.stringify(rows,null,2));
