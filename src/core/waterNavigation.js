// Surface-water checks use advanceWalker itself, including speed, body, banks
// and the outer boundary. The ordinary route graph never calls this graph.
import { createSpatialWorld, getBounds, footprintContains } from './spatialGeometry.js';
import { advanceWalker, waterMotion, waterSurface, SWIMMING } from './walkingPhysics.js';

export function walkWaterLeg(world, from, to) {
  let s={x:from[0],y:from[1],z:from[2],vy:0};
  const dt=1/30, limit=Math.ceil((Math.hypot(to[0]-s.x,to[2]-s.z)/1.8+0.6)/dt);
  for(let i=0;i<limit;i++) {
    const dx=to[0]-s.x,dz=to[2]-s.z,d=Math.hypot(dx,dz);
    if(d<1e-7 && Math.abs(s.y-to[1])<0.2) return {ok:true,state:s};
    const speed=waterMotion(world,s)?.speed ?? 1;
    const m=d ? Math.min(5*dt,d/speed)/d : 0;
    s=advanceWalker(world,s,dx*m,dz*m,dt);
    if(world.dangerous(s.x,s.z,s.y) || s.y<from[1]-4) return {ok:false,state:s};
  }
  return {ok:Math.hypot(to[0]-s.x,to[2]-s.z)<1e-6 && Math.abs(s.y-to[1])<0.25,state:s};
}

export function inspectWater(objects, { spacing=1 } = {}) {
  const world=createSpatialWorld(objects,{swimming:true});
  const nodes=[], columns=new Map(), wetByVolume=new Map();
  const key=(x,z)=>`${x},${z}`;
  const seen=new Set();
  world.waters.forEach(w=>wetByVolume.set(w.id,[]));
  for(const water of world.waters) {
    const b=getBounds(water), surface=waterSurface(water);
    for(let iz=Math.ceil((b.minZ-1)/spacing);iz<=Math.floor((b.maxZ+1)/spacing);iz++) for(let ix=Math.ceil((b.minX-1)/spacing);ix<=Math.floor((b.maxX+1)/spacing);ix++) {
      const x=ix*spacing,z=iz*spacing, k=key(ix,iz);
      // Keep BOTH the water below a bridge and its deck. Sampling only the
      // highest floor would silently omit the very underpasses being checked.
      for(const level of [surface,surface+2.5]) {
      let floor=world.floor(x,z,level,0);
      if(floor===-Infinity) floor=world.ledge(x,z,level);
      let y=Math.max(floor,surface-SWIMMING.waist);
      if(world.blocked(x,z,y)) continue;
      // A body on a bank's rim may actually stand on the higher ledge. Use
      // the stationary game step instead of inventing a lower standing pose.
      y=advanceWalker(world,{x,y,z,vy:0},0,0,0.1).y;
      const spot=`${k},${Math.round(y*1000)}`;
      if(seen.has(spot)) continue;
      const wet=world.waterAt(x,z,y);
      if(!wet && (!Number.isFinite(floor) || floor>surface+2.5)) continue;
      if(!wet && floor<surface-SWIMMING.waist) continue;
      if(world.blocked(x,z,y) || world.dangerous(x,z,y)) continue;
      const n={p:[x,y,z],ix,iz,wet:!!wet,bank:!wet && !world.waters.some(w=>footprintContains(w,x,z)),swim:!!wet&&floor<waterSurface(wet)-SWIMMING.waist,volume:wet?.id};
      seen.add(spot);
      if(!columns.has(k)) columns.set(k,[]);
      columns.get(k).push(nodes.length);nodes.push(n);
      }
    }
  }
  const into=nodes.map(()=>[]), exits=[];
  let edges=0;
  for(let i=0;i<nodes.length;i++) {
    const n=nodes[i];
    if(n.wet) wetByVolume.get(n.volume)?.push(i);
    else if(n.bank) exits.push(i);
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]) {
      for(const j of columns.get(key(n.ix+dx,n.iz+dz)) || []) {
      const m=nodes[j];
      if(Math.abs(n.p[1]-m.p[1])>1.6) continue;
      if(walkWaterLeg(world,n.p,m.p).ok) {into[j].push(i);edges++;}
      }
    }
  }
  const reached=new Map(exits.map(i=>[i,0])), next=new Map(), queue=[...exits];
  for(let i=0;i<queue.length;i++) for(const from of into[queue[i]]) if(!reached.has(from)) {
    const a=nodes[from].p,b=nodes[queue[i]].p;
    reached.set(from,reached.get(queue[i])+Math.hypot(a[0]-b[0],a[2]-b[2]));next.set(from,queue[i]);queue.push(from);
  }
  const out=nodes.map(()=>[]);
  into.forEach((list,j)=>list.forEach(i=>out[i].push(j)));
  const entered=new Set(exits), previous=new Map(), enterQueue=[...exits];
  for(let q=0;q<enterQueue.length;q++) for(const j of out[enterQueue[q]]) if(!entered.has(j)) {
    entered.add(j);previous.set(j,enterQueue[q]);enterQueue.push(j);
  }
  const trapped=nodes.flatMap((n,i)=>n.wet && !reached.has(i) ? [n.p] : []);
  const volumes=[...wetByVolume].map(([id,list])=>({id,samples:list.length,trapped:list.filter(i=>!reached.has(i)).length}));
  const routes=[];
  // One real enter -> swim -> exit route per connected sampled swimming area.
  const covered=new Set();
  for(let i=0;i<nodes.length;i++) {
    if(!nodes[i].swim || !next.has(i) || !entered.has(i) || covered.has(i)) continue;
    const group=[i];covered.add(i);
    for(let q=0;q<group.length;q++) for(const j of into[group[q]]) if(nodes[j].wet && !covered.has(j)) {covered.add(j);group.push(j);}
    let current=i, path=[nodes[i].p];
    while(next.has(current) && path.length<nodes.length) {current=next.get(current);path.push(nodes[current].p);}
    const back=[nodes[i].p];current=i;
    while(previous.has(current) && back.length<nodes.length) {current=previous.get(current);back.push(nodes[current].p);}
    back.reverse();
    const run=way=>{let s=way[0];for(const p of way.slice(1)){const r=walkWaterLeg(world,s,p);if(!r.ok)return {ok:false,from:s,to:p,end:r.state};s=[r.state.x,r.state.y,r.state.z];}return {ok:true};};
    const enter=run(back),leave=run(path);
    routes.push({from:nodes[i].p,exit:path.at(-1),metres:path.length-1,ok:enter.ok&&leave.ok,...(!enter.ok?{enterFailure:enter}:{}),...(!leave.ok?{exitFailure:leave}:{})});
  }
  const result={ok:!trapped.length && routes.every(r=>r.ok),spacing,waters:world.waters.length,samples:nodes.filter(n=>n.wet).length,swimSamples:nodes.filter(n=>n.swim).length,edges,exits:exits.length,maxExitMetres:Math.max(0,...[...reached].filter(([i])=>nodes[i].wet).map(([,d])=>d)),volumes,trapped:trapped.slice(0,30),routes};
  // Rocks beside a retained parapet can leave a body-wide route between the
  // metre samples. Recheck the whole water at half a metre, including every
  // original sample; do not discard the points that failed or change physics.
  if(!result.ok && spacing>0.5) return {...inspectWater(objects,{spacing:0.5}),refinedFromSpacing:spacing,coarseTrapped:trapped.length};
  return result;
}
