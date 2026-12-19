// Run with OUT=<new jsonl>. No model calls, coordinates or alternate physics.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { generateDiorama } from '../src/diorama/generate.js';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { waterNamedCourse } from '../src/diorama/courseWaterIntent.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { createPlayProgress } from '../src/core/playProgress.js';
import { resolvePlayStart } from '../src/core/playStart.js';
import { createFallSequence, fallNotice, liquidType } from '../src/core/water.js';
import { dioramaHazards } from '../src/diorama/collision.js';
import { walkWaterCourse89 } from './water89_routes.mjs';
import { inspectDiveVolumes } from '../src/core/diveNavigation.js';
import { WATER89_TEXTS } from './water89_cases.mjs';

export function checkCourseFalls(r) {
  // Enable the very same optional diving as the athletic game. Fall water
  // must stay dangerous even when the level also contains a dive section.
  const w=createSpatialWorld(r.objects,{swimming:'dive'});
  const hs=dioramaHazards(r.objects).filter(h=>h.waterKind==='fall'&&liquidType(h)==='water');
  const positions=[];
  const lines=r.plan.sectionLines||[];
  for(const l of lines) for(const t of [.25,.5,.75]) {
    const x=l.p0[0]+(l.p1[0]-l.p0[0])*t,z=l.p0[1]+(l.p1[1]-l.p0[1])*t;
    for(const off of [0,-1.7,1.7]) positions.push([x+off,z,Math.max(l.h0,l.h1)+1]);
  }
  // Also test the water away from the route and near the map's perimeter.
  for(const h of hs) for(const [u,v] of [[0,0],[-.35,0],[.35,0],[0,-.35],[0,.35]]) {
    const a=h.rot?.[1]||0,x=u*h.size[0],z=v*h.size[2];
    positions.push([h.pos[0]+x*Math.cos(a)+z*Math.sin(a),h.pos[2]-x*Math.sin(a)+z*Math.cos(a),h.surfaceY+1]);
  }
  const hits=[];
  for(const [x,z,y] of positions) {
    let s={x,y,z,vy:0};
    for(let f=0;f<180;f++) {
      s=advanceWalker(w,s,0,0,1/60);
      if(w.dangerous(s.x,s.z,s.y)) {
        const h=w.hazardAt(s.x,s.z,s.y);
        if(liquidType(h)==='water'&&h.waterKind==='fall') hits.push({feet:[s.x,s.y,s.z],frames:f+1,notice:fallNotice(liquidType(h))});
        break;
      }
    }
    if(hits.length>=12)break;
  }
  const start=resolvePlayStart(r.objects,w,r.report.playStart);
  const progress=createPlayProgress(r.objects,w,start);
  const checkpoints=r.objects.filter(o=>o.role==='checkpoint').map(o=>[o.pos[0],w.floor(o.pos[0],o.pos[2],o.pos[1]-o.size[1]/2),o.pos[2]]).filter(p=>p.every(Number.isFinite));
  let recoveries=0;const failed=[];
  for(const target of [start,...checkpoints]) {
    progress.arrive(target);
    for(const hit of hits) {
      const seq=createFallSequence();let calls=0,feet;
      seq.start('water',hit.feet);
      const recover=()=>{calls++;feet=progress.recover().feet;};
      seq.tick(.44,recover);
      const early=calls;
      seq.tick(.02,recover);seq.tick(1,recover);
      if(early||calls!==1||feet.some((v,i)=>Math.abs(v-target[i])>.001)) failed.push({target,feet,early,calls});
      recoveries++;
    }
  }
  return {ok:!!hs.length&&!!hits.length&&!failed.length,volumes:hs.length,drops:hits.length,recoveries,checkpoints:checkpoints.length,failed,hits};
}

if(process.argv[1]?.replace(/\\/g,'/').endsWith('/water89_eval.mjs')) {
  const named=process.env.NAMED==='1';
  const cases=named?Object.entries(LAYOUTS.athletic).filter(([,d])=>waterNamedCourse(d)).map(([layout,d])=>({text:d.name,layout})):WATER89_TEXTS.map(text=>({text}));
  const offset=Number(process.env.OFFSET||0),limit=Number(process.env.LIMIT||cases.length);
  const out=process.env.OUT;
  if(!out)throw Error('OUT must name a new log');
  fs.writeFileSync(out,'',{flag:'wx'});
  const summary={cases:0,passed:0,sections:0,places:0,walks:0,drops:0,recoveries:0,diveSamples:0,failed:[]};
  for(const req of cases.slice(offset,offset+limit))for(let seed=1;seed<=10;seed++) {
    const r=generateDiorama({...req,mode:'athletic',seed});
    const {sections,connections}=walkWaterCourse89(r),falls=checkCourseFalls(r);
    const dive=r.objects.some(o=>o.diorama?.hazards?.some(h=>h.waterKind==='dive'))?inspectDiveVolumes(r.objects):null;
    const shape=crypto.createHash('sha256').update(JSON.stringify(r.objects)).digest('hex');
    const row={...req,seed,shape,layout:r.report.layout,theme:r.report.themeId,checks:r.report.checks.filter(c=>!c.ok),sections:sections.length,missed:sections.filter(s=>!s.ok),connections,falls,dive,
      fidelity:r.report.fidelity.items.find(q=>q.value==='course_water')};
    row.ok=!row.checks.length&&!row.missed.length&&connections.ok&&falls.ok&&(!dive||dive.ok)&&row.fidelity?.status==='met';
    fs.appendFileSync(out,JSON.stringify(row)+'\n');
    summary.cases++;summary.passed+=+row.ok;summary.sections+=sections.length;summary.places+=connections.reached;summary.walks+=connections.walks;summary.drops+=falls.drops;summary.recoveries+=falls.recoveries;summary.diveSamples+=dive?.samples||0;
    if(!row.ok)summary.failed.push({text:req.text,seed});
    console.log(summary.cases,req.text,seed,row.ok,'drops',falls.drops,'sections',sections.length,'connections',connections.ok);
  }
  fs.writeFileSync(out+'.summary.json',JSON.stringify(summary,null,2),{flag:'wx'});
  if(summary.failed.length)process.exitCode=1;
}
