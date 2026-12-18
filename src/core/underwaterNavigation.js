import { createSpatialWorld } from './spatialGeometry.js';
import { followDivePath } from './diveNavigation.js';

export function underwaterData(objects,plan={}) {
 return plan.underwater||objects.find(o=>o.diorama?.underwater)?.diorama.underwater;
}
// The same controller integration as section 87, including current, body,
// gravity, ceilings and shore support. Nothing is teleported across an edge.
export function inspectUnderwaterStage(objects,plan={}, {audit=true,spacing=3}={}) {
 const data=underwaterData(objects,plan);
 if(!data)return {ok:false,routes:[],exit:{ok:false},why:'no underwater stage'};
 const world=createSpatialWorld(objects,{swimming:'dive'});
 const routes=data.paths.map(path=>followDivePath(world,path.slice(1),path[0],{maxFrames:24000}));
 const exit=followDivePath(world,data.escape,data.route[0],{maxFrames:18000});
 const result={ok:routes.every(r=>r.ok&&r.submerged>0)&&exit.ok,routes,exit};
 if(!audit)return result;
 const ys=[.05,3,6,9,12,15,17.05],nodes=[],at=new Map(),key=(x,y,z)=>`${x},${y},${z}`;
 for(const b of data.boxes){
  for(let x=Math.ceil((b.p[0]-b.s[0]/2)/spacing);x<=Math.floor((b.p[0]+b.s[0]/2)/spacing);x++)
  for(let z=Math.ceil((b.p[2]-b.s[2]/2)/spacing);z<=Math.floor((b.p[2]+b.s[2]/2)/spacing);z++)
  for(let y=0;y<ys.length;y++){
   const p=[x*spacing,ys[y],z*spacing],k=key(x,y,z);
   if(at.has(k)||!world.waterAt(p[0],p[2],p[1])||world.blocked(p[0],p[2],p[1],false)||world.dangerous(p[0],p[2],p[1]))continue;
   at.set(k,nodes.length);nodes.push({p,x,y,z});
  }
 }
 const incoming=nodes.map(()=>[]),next=new Int32Array(nodes.length).fill(-2),tails=new Map(),queue=[];
 let edgeCount=0;
 for(let i=0;i<nodes.length;i++){
  const a=nodes[i];
  // Escape seeds are near the dock; verify the complete ascent and landing.
  if(a.y===ys.length-1&&Math.hypot(a.p[0]-data.route[0][0],a.p[2]-data.route[0][2])<spacing*1.5){
   const tail=data.escape;
   if(followDivePath(world,tail,a.p,{maxFrames:3000}).ok){queue.push(i);next[i]=-1;tails.set(i,tail);}
  }
  for(const [dx,dy,dz]of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
   const j=at.get(key(a.x+dx,a.y+dy,a.z+dz));
   if(j!==undefined&&followDivePath(world,[nodes[j].p],a.p,{maxFrames:500}).ok){incoming[j].push(i);edgeCount++;}
  }
 }
 for(let k=0;k<queue.length;k++)for(const i of incoming[queue[k]])if(next[i]===-2){next[i]=queue[k];queue.push(i);}
 const trapped=[],failed=[];let escaped=0;
 for(let i=0;i<nodes.length;i++){
  if(next[i]===-2){trapped.push(nodes[i].p);continue;}
  let j=i;const path=[];
  while(next[j]>=0){j=next[j];path.push(nodes[j].p);}path.push(...tails.get(j));
  const r=followDivePath(world,path,nodes[i].p,{maxFrames:24000});
  if(r.ok)escaped++;else failed.push({p:nodes[i].p,result:r});
 }
 return {...result,ok:result.ok&&nodes.length>0&&!trapped.length&&!failed.length,samples:nodes.length,edges:edgeCount,escaped,trapped,failed,spacing};
}

// Chapter 70's floor signature needs reachable space for swimming courses too.
// Read physical water volumes and body clearance; do not fingerprint names,
// seeds or a template id. The audited escape graph is checked by the walk tool.
export function underwaterFloor(objects,plan){
 const data=underwaterData(objects,plan),world=createSpatialWorld(objects,{swimming:'dive'}),cells=new Map(),fine=new Map();
 for(const b of data.boxes)for(let x=Math.ceil((b.p[0]-b.s[0]/2)/2);x<=Math.floor((b.p[0]+b.s[0]/2)/2);x++)
 for(let z=Math.ceil((b.p[2]-b.s[2]/2)/2);z<=Math.floor((b.p[2]+b.s[2]/2)/2);z++){
  const p=[x*2,0,z*2];
  if(!world.waterAt(p[0],p[2],0)||world.blocked(p[0],p[2],0,false))continue;
  cells.set(`${x},${z}`,0);
  // The existing signature's density denominator is a 0.5 m grid. Populate
  // that same physical resolution instead of undercounting a 2 m sample.
  for(let dx=-.75;dx<=.75;dx+=.5)for(let dz=-.75;dz<=.75;dz+=.5){
   const px=p[0]+dx,pz=p[2]+dz;
   if(world.waterAt(px,pz,0)&&!world.blocked(px,pz,0,false))fine.set(`${px},${pz}`,[0,0]);
  }
 }
 return {cells,fine,buildings:new Set(),bridges:new Set(),h0:plan.anchors.spawn[1],anchors:plan.anchors,districts:plan.districts};
}
