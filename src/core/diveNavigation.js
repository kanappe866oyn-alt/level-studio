// Validation uses exactly the test-play walker, body and water forces. No
// teleport edges, changed gravity or smaller checking-only body.
import { createSpatialWorld, WALKING } from './spatialGeometry.js';
import { advanceWalker, waterMotion } from './walkingPhysics.js';
import { dioramaSwimActors } from '../diorama/collision.js';
import { createDioramaDynamics } from '../diorama/dynamics.js';
import { underwaterData, inspectUnderwaterStage } from './underwaterNavigation.js';

export function diveFrames(objects) {
  const actors = dioramaSwimActors(objects);
  return objects.filter(o => o.diorama?.hazards?.some(h => h.waterKind === 'dive')).flatMap(o => {
    const rings = actors.filter(a => a.swimRing && a.id.startsWith(`${o.id}_swim`));
    if (rings.length !== 3) return [];
    const a = rings[0].pos, b = rings[2].pos, d = Math.hypot(b[0]-a[0], b[2]-a[2]);
    const ux = (b[0]-a[0])/d, uz = (b[2]-a[2])/d;
    const p = (x, y, z = 0) => [a[0]+ux*(x-6.2)-uz*z, a[1]+y-.4, a[2]+uz*(x-6.2)+ux*z];
    return [{ id:o.id, p, rings }];
  });
}

export function diveRoute(frame) {
  return [[-1.75,0],[3.8,3.2],[4.35,3.2],[5.6,2.15],[6.2,.35],[10,.35],[13.7,.35],[14.35,2.15],[15.7,3.2],[17,3.2],[22.1,0]].map(q=>frame.p(...q));
}

export function followDivePath(world, way, start, { dynamics = null, flow = null, t0 = 0, maxFrames = 5400 } = {}) {
  let s = { x:start[0], y:start[1], z:start[2], vy:0 }, k = 0, submerged = 0;
  for (let f = 0; f < maxFrames && k < way.length; f++) {
    const t = t0 + f/60;
    dynamics?.update(t);
    const w = dynamics ? dynamics.wrap(world) : world;
    const q = way[k], dx = q[0]-s.x, dz = q[2]-s.z, dy = q[1]-s.y, d = Math.hypot(dx,dz);
    if (d < .18 && Math.abs(dy) < .19) { k++; continue; }
    const wet = waterMotion(w, s);
    if (wet?.diving && s.y + WALKING.height < wet.surface) submerged++;
    // Camera pitch supplies vertical steering; held Space/C is the same
    // alternative used for a near-vertical ascent at the exit.
    const len = wet?.diving ? Math.hypot(dx,dy,dz) : d;
    const step = Math.min(1, WALKING.speed/60/Math.max(len,.001));
    s = advanceWalker(w,s,dx*step,dz*step,1/60,{dy:wet?.diving ? dy*step : 0});
    if (w.dangerous(s.x,s.z,s.y) || s.y < start[1]-8) return {ok:false,why:'hazard or fall',at:s,next:q,k};
    if (w.blocked(s.x,s.z,s.y,false) && wet?.diving) return {ok:false,why:'body entered solid',at:s,next:q,k};
    flow?.update([s.x,s.y,s.z],t);
    if (k===way.length-1 && d<.18 && Math.abs(dy)<.19) k++;
  }
  return {ok:k===way.length,why:k===way.length?'swam and exited':'timeout',at:s,next:way[k],submerged};
}

export function checkDiveRoutes(objects) {
  if(underwaterData(objects))return inspectUnderwaterStage(objects,{}, {audit:false}).routes;
  const world = createSpatialWorld(objects,{swimming:'dive'}), dynamics = createDioramaDynamics(objects);
  const rows = diveFrames(objects).map(frame => {
    dynamics?.restart(0);
    const way = diveRoute(frame), result = followDivePath(world,way.slice(1),way[0],{dynamics});
    return {id:frame.id,...result};
  });
  dynamics?.stop();
  return rows;
}

// Audit the entire enterable tank, including side pockets and both ends of
// the ceiling. The reverse graph proposes escapes; each complete escape is
// then swum continuously from the sampled position to dry land.
export function inspectDiveVolumes(objects) {
  if(underwaterData(objects))return inspectUnderwaterStage(objects);
  const world = createSpatialWorld(objects,{swimming:'dive'}), dynamics = createDioramaDynamics(objects);
  dynamics?.update(0);
  const w = dynamics ? dynamics.wrap(world) : world, rows = [];
  for (const frame of diveFrames(objects)) {
    const xs=[5.2,6.2,7.2,8.2,9.2,10.2,11.2,12.2,13.2,14.2,14.8],zs=[-2,-1,0,1,2],ys=[.1,.35,.6,1.1,1.6,2.15];
    const nodes=[],at=new Map(),key=(x,y,z)=>`${x},${y},${z}`;
    for(let ix=0;ix<xs.length;ix++)for(let iz=0;iz<zs.length;iz++)for(let iy=0;iy<ys.length;iy++) {
      const p=frame.p(xs[ix],ys[iy],zs[iz]);
      if(!w.waterAt(...[p[0],p[2],p[1]])||w.blocked(p[0],p[2],p[1],false)||w.dangerous(p[0],p[2],p[1]))continue;
      at.set(key(ix,iy,iz),nodes.length);nodes.push({p,ix,iy,iz});
    }
    const incoming=nodes.map(()=>[]),next=new Int32Array(nodes.length).fill(-2),tails=new Map(),queue=[];
    for(let i=0;i<nodes.length;i++) {
      const a=nodes[i];
      if(a.iy===ys.length-1&&(a.ix===0||a.ix===xs.length-1)) {
        const tail=(a.ix===0?[[5.2,2.15],[4.1,3.2],[-1.75,0]]:[[14.8,2.15],[15.8,3.2],[22.1,0]]).map(q=>frame.p(...q));
        if(followDivePath(w,tail,a.p,{maxFrames:1200}).ok){next[i]=-1;queue.push(i);tails.set(i,tail);}
      }
      for(const [dx,dy,dz] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]) {
        const j=at.get(key(a.ix+dx,a.iy+dy,a.iz+dz));
        if(j!==undefined&&followDivePath(w,[nodes[j].p],a.p,{maxFrames:220}).ok)incoming[j].push(i);
      }
    }
    for(let k=0;k<queue.length;k++)for(const i of incoming[queue[k]])if(next[i]===-2){next[i]=queue[k];queue.push(i);}
    const trapped=[],failed=[];let escaped=0;
    for(let i=0;i<nodes.length;i++) {
      if(next[i]===-2){trapped.push(nodes[i].p);continue;}
      const path=[];let j=i;while(next[j]>=0){j=next[j];path.push(nodes[j].p);}path.push(...tails.get(j));
      const result=followDivePath(w,path,nodes[i].p,{maxFrames:2400});
      if(result.ok)escaped++;else failed.push({p:nodes[i].p,result});
    }
    rows.push({id:frame.id,samples:nodes.length,escaped,trapped,failed,ok:nodes.length>0&&!trapped.length&&!failed.length});
  }
  dynamics?.stop();
  return {ok:rows.length>0&&rows.every(r=>r.ok),tanks:rows.length,samples:rows.reduce((s,r)=>s+r.samples,0),rows};
}
