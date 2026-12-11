// Compose actual obstacle crossings with actual walks between them. A successful
// isolated jump is not evidence that its entry can be reached from the start.
import {buildNavigation} from '../src/diorama/validate.js';
import {advanceWalker} from '../src/core/walkingPhysics.js';
import {WALKING,createSpatialWorld} from '../src/core/spatialGeometry.js';
import {resolvePlayStart} from '../src/core/playStart.js';
import {walkNavSection} from './athletic_walk73.mjs';

function walkPath(world,way,start,target){
 let s={x:start[0],y:start[1],z:start[2],vy:0},k=0,still=0,side=0,turns=0;
 for(let frame=0;frame<600+way.length*15&&k<way.length;frame++){
  const q=way[k],dx=q.x-s.x,dz=q.z-s.z,d=Math.hypot(dx,dz);
  if(d<.01&&Math.abs(q.h-s.y)<.5){k++;continue;}
  const step=Math.min(d,WALKING.speed/60);
  let mx=dx/Math.max(d,.001),mz=dz/Math.max(d,.001);
  if(side>0){const sign=turns%2?-1:1;[mx,mz]=[-mz*sign,mx*sign];side--;}
  const prev=s;
  s=advanceWalker(world,s,mx*step,mz*step,1/60);
  if(Math.hypot(s.x-prev.x,s.z-prev.z)<.002){if(++still>30&&!side){side=18;turns++;still=0;}}else still=0;
  if(s.y<q.h-1||world.dangerous(s.x,s.z,s.y)){if(process.env.CONN_TRACE)console.log('connector fall',start,target,s,q);return false;}
 }
 if(process.env.CONN_TRACE&&k<way.length)console.log('failed connector',start,target,s,way[k]);
 return k>=way.length&&Math.hypot(s.x-target[0],s.z-target[2])<1&&Math.abs(s.y-target[1])<.5;
}

export function walkConnections73(result,sections){
 const nav=buildNavigation(result.objects,{athletic:true}),world=createSpatialWorld(result.objects);
 const start=resolvePlayStart(result.objects,world,result.report.playStart);
 const entries=(result.plan.sectionLines||[]).map((l,i)=>{
  const L=Math.hypot(l.p1[0]-l.p0[0],l.p1[1]-l.p0[1]),ux=(l.p1[0]-l.p0[0])/L,uz=(l.p1[1]-l.p0[1])/L;
  const startOffset=l.connect ? 0 : l.native ? .75 : -2,endOffset=l.connect ? 0 : l.native ? -.4 : 2.4;
  return {id:`section${i}`,optional:l.id==='walkway',p:[l.p0[0]+ux*startOffset,l.h0,l.p0[1]+uz*startOffset],
   exit:[l.p1[0]+ux*endOffset,l.h1,l.p1[1]+uz*endOffset],ok:sections[i]?.ok};
 });
 const targets=[...entries,...(result.plan.districts||[]).map(d=>({...d,place:true}))];
 const at=p=>{const exact=nav.nodeAt(p[0],p[2],p[1],.6);return exact>=0?exact:nav.nearest(p[0],p[2],p[1]);};
 const queue=[start],reached=new Set(),failed=[];
 let walks=0,processed=0;
 const drain=()=>{for(;processed<queue.length;processed++){
  const i=processed;
  const origin=queue[i],from=at(origin);if(from<0)continue;
  const search=nav.search(from,{athletic:false});
  for(const t of targets){
   if(reached.has(t.id))continue;
   // Short fillers may be narrower than the half-metre navigation grid.
   // Try the actual walk over them before relying on its sampled nodes.
   const direct=Math.hypot(origin[0]-t.p[0],origin[2]-t.p[2])<8&&walkPath(world,[{x:t.p[0],h:t.p[1],z:t.p[2]}],origin,t.p);
   const to=at(t.p);if(!direct&&(to<0||!search.reached(to)))continue;
   const way=direct?null:nav.pathTo(search.prev,to);
   if(!direct&&!walkPath(world,way,origin,[way.at(-1).x,way.at(-1).h,way.at(-1).z])){failed.push({from:i,to:t.id});continue;}
   walks++;reached.add(t.id);if(t.exit&&t.ok)queue.push(t.exit);
  }
 }
 };
 drain();
 // A descending connector may contain a small gap after its drop. It too is
 // crossed with real jumps, rather than accepting an athletic graph edge.
 let jumped=0;
 for(let pass=0;pass<3;pass++){const before=reached.size;
 for(const t of targets.filter(t=>!t.optional&&!reached.has(t.id)))for(const origin of queue.slice(-2).reverse()){
  const line={id:'connector',connect:true,p0:[origin[0],origin[2]],p1:[t.p[0],t.p[2]],h0:origin[1],h1:t.p[1]};
  if(!walkNavSection(result.objects,line).ok)continue;
  reached.add(t.id);walks++;jumped++;if(t.exit&&t.ok)queue.push(t.exit);break;
 }
 drain();if(reached.size===before)break;
 }
 const missing=targets.filter(t=>!t.optional&&!reached.has(t.id));
 return {ok:missing.length===0,walks,places:targets.filter(t=>t.place).length,
  reached:targets.filter(t=>t.place&&reached.has(t.id)).length,entries:entries.filter(t=>!t.optional).length,connectors:entries.filter(t=>t.optional).length,
  missed:missing.map(t=>({id:t.id,name:t.name||t.id})),jumped,failedWalks:failed};
}
