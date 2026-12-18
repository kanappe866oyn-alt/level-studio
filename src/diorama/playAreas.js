// Optional machinery beside the main routes in free/FPS play. The code finds
// an unobstructed outward stair from a reachable floor; the obstacle has its
// own landings and a permanent walking bypass. It cannot close a main route.
import {MODULES} from './plans/course.js';
import {createStage,stageToObjects} from './stage.js';
import {createRng} from './rng.js';
import {stairs} from './kit.js';
import {analyzeStage} from './validate.js';
import {advanceWalker} from '../core/walkingPhysics.js';
import {WALKING} from '../core/spatialGeometry.js';

function canWalkTo(nav,start,target){
 const from=nav.nearest(start[0],start[2],start[1]),to=nav.nearest(target[0],target[2],target[1]),search=nav.search(from,{athletic:false});
 if(to<0||!search.reached(to))return false;
 const way=nav.pathTo(search.prev,to),world=nav.world;
 let s={x:start[0],y:start[1],z:start[2],vy:0},k=0,still=0,side=0,turns=0;
 for(let frame=0;frame<360+way.length*15&&k<way.length;frame++){
  const q=way[k],dx=q.x-s.x,dz=q.z-s.z,n=Math.hypot(dx,dz);if(n<.15){k++;continue;}
  let mx=dx/n,mz=dz/n;if(side){const sign=turns%2?-1:1;mx=-dz/n*sign;mz=dx/n*sign;side--;}
  const prev=s;s=advanceWalker(world,s,mx*WALKING.speed/60,mz*WALKING.speed/60,1/60);
  if(s.y<q.h-1.5||world.dangerous(s.x,s.z,s.y))return false;
  if(Math.hypot(s.x-prev.x,s.z-prev.z)<.002){if(++still>20&&!side){side=18;still=0;turns++;}}else still=0;
 }
 const end=way.at(-1);return k===way.length&&Math.hypot(end.x-s.x,end.z-s.z)<1.2&&Math.abs(end.h-s.y)<.5;
}

export function addPlayAreas({objects,plan,analysis,ids,theme,seed,stageId}){
 const placed=[],missing=[];
 for(const id of [...new Set(ids)].filter(id=>MODULES[id]&&id!=='dive').slice(0,3)){
  const m=MODULES[id],nav=analysis.nav,from=nav.nearest(...[plan.anchors.spawn[0],plan.anchors.spawn[2],plan.anchors.spawn[1]]),reach=nav.search(from),world=nav.world;
  let kept=false;
  const directions=plan.mode==='fps'?[[0,1],[0,-1],[1,0],[-1,0]]:[[1,0],[0,1],[-1,0],[0,-1]];
  for(const [ux,uz]of directions){
   const nodes=nav.nodes.filter((n,i)=>reach.reached(i)&&n.ix%4===0&&n.iz%4===0).sort((a,b)=>plan.mode==='fps'&&Math.abs(a.x)!==Math.abs(b.x)?Math.abs(a.x)-Math.abs(b.x):(b.x*ux+b.z*uz)-(a.x*ux+a.z*uz));
   const source=nodes.find(n=>{
    if(nav.nodeAt(n.x-uz*.8,n.z+ux*.8,n.h,.1)<0||nav.nodeAt(n.x+uz*.8,n.z-ux*.8,n.h,.1)<0)return false;
    for(let d=0;d<=16;d+=.5)for(const side of [-1,0,1])if(world.blocked(n.x+ux*d-uz*side,n.z+uz*d+ux*side,n.h+6*d/16))return false;
    return true;
   });
   if(!source){if(globalThis.process?.env?.DIO_DEBUG)console.log('play area no clear stair',id,ux,uz);continue;}
   const ry=Math.atan2(ux,uz),stage=createStage(theme,createRng(seed),{seed}),H=source.h+6;
   const P=(x,z,h)=>[source.x+uz*x+ux*z,h,source.z-ux*x+uz*z];
   stage.piece(`${m.name}の遊び場`,'terrain',k=>k.at(source.x,source.h,source.z,ry,k=>{
    k.floor([0,-.2,0],[3,.4,3],theme.path);
    k.at(0,0,0,Math.PI,kk=>stairs(kk,{width:2.6,rise:6,run:16,color:theme.path}));
    k.at(0,6,16,-Math.PI/2,kk=>m.build(kk,{theme,rng:stage.rng,base:6,short:true}));
    k.floor([0,5.8,16],[4,.4,3],theme.plaza);
    k.floor([0,5.8+m.rise,16+m.len],[4,.4,3],theme.plaza);
    // A bypass belongs outside the module's widest 6 m footprint. It is a
    // walking stair when the module rises, so every mode can visit both ends.
    k.floor([3,5.8,16],[8,.4,3],theme.path);
    k.at(6,6,16,0,kk=>{if(m.rise)kk.at(0,0,0,Math.PI,k3=>stairs(k3,{width:2.6,rise:m.rise,run:m.len,color:theme.path}));else kk.floor([0,-.2,m.len/2],[2.6,.4,m.len],theme.path);});
    k.floor([3,5.8+m.rise,16+m.len],[8,.4,3],theme.path);
   }));
   const extra=stageToObjects(stage,{stageId:`${stageId}play${placed.length}`,title:''});
   // Extending the island must keep the old half-metre navigation lattice.
   // A fractional new minimum used to move every sample on old stair edges.
   const b=nav.bounds,lo=[b.minX,b.minZ],hi=[b.maxX,b.maxZ];
   for(const o of extra)for(const [a,axis]of [[0,0],[1,2]]){lo[a]=Math.min(lo[a],o.pos[axis]-o.size[axis]/2);hi[a]=Math.max(hi[a],o.pos[axis]+o.size[axis]/2);}
   for(let a=0;a<2;a++){const base=a?b.minZ:b.minX;lo[a]=base+Math.floor((lo[a]-base)*2)/2;hi[a]=base+Math.ceil((hi[a]-base)*2)/2;}
   // (2026-12-17, final check) the height is a thin 1 cm, never 0: autosave and project files refuse a size that is not
   // positive, and the bounds only use the width and depth
   extra.push({id:`${stageId}playbounds${placed.length}`,name:'遊び場の範囲',role:'diorama',type:'diorama',pos:[(lo[0]+hi[0])/2,0,(lo[1]+hi[1])/2],size:[hi[0]-lo[0],0.01,hi[1]-lo[1]],rot:[0,0,0],diorama:{kind:'terrain',parts:[],colliders:[],anims:[],hazards:[]}});
   const district={id:`play-${id}`,name:`${m.name}の出口`,p:P(0,16+m.len,H+m.rise)};
   const candidatePlan={...plan,districts:[...plan.districts,district]};
   const candidateObjects=[...objects,...extra],checked=analyzeStage(candidateObjects,candidatePlan);
   if(!checked.ok||!canWalkTo(checked.nav,plan.anchors.spawn,district.p)){if(globalThis.process?.env?.DIO_DEBUG)console.log('play area rejected',id,checked.checks.filter(c=>!c.ok));continue;}
   objects=candidateObjects;plan=candidatePlan;analysis=checked;placed.push(id);kept=true;break;
  }
  if(!kept)missing.push(id);
 }
 return {objects,plan,analysis,placed,missing};
}
