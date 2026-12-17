// Actual timed walk through each flow door. Closed/open states come only
// from createFlowPlay, which the game uses; no manual opening of the leaf.
import fs from 'node:fs';
import {generateDiorama} from '../src/diorama/generate.js';
import {createSpatialWorld,WALKING} from '../src/core/spatialGeometry.js';
import {advanceWalker} from '../src/core/walkingPhysics.js';
import {createDioramaDynamics} from '../src/diorama/dynamics.js';
import {createFlowPlay,flowPieces} from '../src/diorama/flowPlay.js';
import {playClock,playFlow} from '../src/diorama/render/geometry.js';
import {flowStateObjects} from '../src/diorama/flow.js';
import {buildNavigation} from '../src/diorama/validate.js';
import {RECORD84} from './final_eval84.mjs';

export function controls84(result){
 const pieces=flowPieces(result.objects),world=createSpatialWorld(result.objects),dyn=createDioramaDynamics(result.objects),play=createFlowPlay(result.objects);
 if(!play||!dyn)return {ok:false,why:'no runtime flow'};
 const rows=[];
 for(const door of pieces.filter(p=>['sequence','timed','pressure'].includes(p.kind)&&p.role==='door')){
  const step=result.plan.flow.steps.find(s=>s.id===door.step),controls=pieces.filter(p=>p.opens===door.id&&p.role==='switch').sort((a,b)=>(a.order||0)-(b.order||0));
  const span=door.kind==='pressure'?door.holdSeconds+5:15;
  let wrongHeld=true,expiry=true,reset=true;
  for(const phase of [0,3.3,9.8]){
   dyn.restart(phase);play.reset();let t=phase;
   if(door.kind==='sequence'){
    play.update(controls[1].p,t);wrongHeld&&=!play.snapshot().opened.includes(door.id);play.update([1e5,0,1e5],t+=.1);
    for(const s of controls){play.update(s.p,t+=.2);play.update([1e5,0,1e5],t+=.1);}
   }else if(door.kind==='pressure')play.update(controls[0].p,t);
   const d=step.door,ux=d.d[0],uz=d.d[1];
   // Approach from whichever side contains the controller, without placing
   // the body inside the door. The straight crossing is on the authored floor.
   const side=(controls[0].p[0]-d.cx)*ux+(controls[0].p[2]-d.cz)*uz>=0?1:-1;
   const start=result.report.mode==='athletic'?[d.cx+ux*side*1.1,d.h,d.cz+uz*side*1.1]:controls.at(-1).p;
   const target=result.report.mode==='athletic'?[d.cx-ux*side*1.1,d.h,d.cz-uz*side*1.1]:step.target?.p||[d.cx-ux*side*2,d.h,d.cz-uz*side*2];
   const nav=buildNavigation(flowStateObjects(result.objects,{open:new Set([door.id])}));
   const from=nav.nearest(start[0],start[2],start[1]),to=nav.nearest(target[0],target[2],target[1]);
   const search=nav.search(from,{athletic:false}),way=to>=0&&search.reached(to)?nav.pathTo(search.prev,to):[];
   let s={x:start[0],y:start[1],z:start[2],vy:0},passed=false,blocked=false,k=0;
   for(let frame=0;way.length&&frame<60*(span+way.length*.2);frame++){
    t+=1/60;play.update([s.x,s.y,s.z],t);dyn.update(t);const w=dyn.wrap(world);
    const q=way[k],dx=q.x-s.x,dz=q.z-s.z,n=Math.hypot(dx,dz);
    if(n<.01){if(++k===way.length){passed=Math.abs(s.y-q.h)<.6;break;}continue;}
    const prev=s,v=Math.min(n,WALKING.speed/60);s=advanceWalker(w,s,dx/n*v,dz/n*v,1/60);
    if(Math.hypot(s.x-prev.x,s.z-prev.z)<.001)blocked=true;
    if(s.y<Math.min(start[1],q.h)-1.5)break;
   }
   if(door.kind==='pressure'){play.update([1e5,0,1e5],t+door.holdSeconds+1);expiry&&=!play.snapshot().opened.includes(door.id);play.update(controls[0].p,t+door.holdSeconds+2);reset&&=play.snapshot().opened.includes(door.id);}
   rows.push({kind:door.kind,phase,passed,blocked,wrongHeld,expiry,reset,...(!passed?{at:s,next:way[k],door:door.p,opened:play.snapshot().opened}: {})});
  }
 }
 dyn.stop();play.reset();playClock.start=null;playFlow.at.clear();
 return {ok:rows.length>0&&rows.every(r=>r.passed&&r.wrongHeld&&r.expiry&&r.reset),rows};
}
if(process.argv[1]?.endsWith('flow_controls84.mjs')){
 const [jobsFile,label]=process.argv.slice(2),jobs=JSON.parse(fs.readFileSync(jobsFile,'utf8')),fd=fs.openSync(`${RECORD84}/logs/${label}.jsonl`,'wx');let bad=0;
 for(const [i,req]of jobs.entries()){
  const r=generateDiorama(req),row={...req,checks:r.report.checks.filter(c=>!c.ok),...controls84(r)};fs.writeSync(fd,JSON.stringify(row)+'\n');if(!row.ok||row.checks.length){bad++;console.log(JSON.stringify(row));}else if((i+1)%10===0)console.log(`${label} ${i+1}/${jobs.length}, bad=${bad}`);
 }fs.closeSync(fd);console.log(label,jobs.length,bad);process.exitCode=bad?1:0;
}
