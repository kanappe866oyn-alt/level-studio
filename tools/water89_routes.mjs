import {walkSections73,walkNavSection} from './athletic_walk73.mjs';
import {walkConnections73} from './athletic_connections73.mjs';
import {createSpatialWorld,WALKING} from '../src/core/spatialGeometry.js';
import {advanceWalker} from '../src/core/walkingPhysics.js';
import {createDioramaDynamics} from '../src/diorama/dynamics.js';
import {dioramaCollisionParts} from '../src/diorama/collision.js';

function walkBlinkStones(objects,line) {
  const world=createSpatialWorld(objects);
  const dx=line.p1[0]-line.p0[0],dz=line.p1[1]-line.p0[1],length=Math.hypot(dx,dz),ux=dx/length,uz=dz/length;
  const along=p=>(p[0]-line.p0[0])*ux+(p[2]-line.p0[1])*uz;
  const safe=objects.filter(o=>o.name==='跳び石').flatMap(dioramaCollisionParts).filter(c=>{
    const a=along(c.pos),off=-(c.pos[0]-line.p0[0])*uz+(c.pos[2]-line.p0[1])*ux;
    return a>0&&a<length&&Math.abs(off)<1.5&&c.pos[1]+c.size[1]/2>=Math.min(line.h0,line.h1)-.1&&c.pos[1]+c.size[1]/2<=Math.max(line.h0,line.h1)+.1;
  }).map(c=>[c.pos[0],c.pos[1]+c.size[1]/2,c.pos[2]]).sort((a,b)=>along(a)-along(b));
  safe.push([line.p1[0]+ux*2.4,line.h1,line.p1[1]+uz*2.4]);
  let state={x:line.p0[0]-ux*2,y:line.h0,z:line.p0[1]-uz*2,vy:0},time=0,waited=0;
  // Plan the next short crossing while standing on a permanent stone.
  // Every candidate is simulated with the actual changing collision boxes.
  const cross=(start,target,t0)=>{
    const dyn=createDioramaDynamics(objects);dyn?.restart(0);let s={...start};
    for(let f=0;f<900;f++) {
      const t=t0+f/60;dyn?.update(t);const w=dyn?dyn.wrap(world):world;
      const x=target[0]-s.x,z=target[2]-s.z,d=Math.hypot(x,z);
      const floor=w.floor(s.x,s.z,s.y+.02,.05),ground=Number.isFinite(floor)&&Math.abs(floor-s.y)<.08&&s.vy<=.01;
      if(d<.04&&ground&&Math.abs(s.y-target[1])<.15)return {ok:true,state:s,time:t};
      const a=Math.min(d,.65),ahead=w.floor(s.x+x/Math.max(d,.001)*a,s.z+z/Math.max(d,.001)*a,s.y,1.25);
      if(ground&&(ahead<s.y-WALKING.stepHeight-.05||ahead>s.y+WALKING.stepHeight-.05))s.vy=9.2;
      const step=Math.min(d,WALKING.speed/60);
      s=advanceWalker(w,s,x/Math.max(d,.001)*step,z/Math.max(d,.001)*step,1/60);
      if(dyn){const m=dyn.act(s,1/60,t,w);if(!w.blocked(m.x,m.z,m.y))s={...s,x:m.x,z:m.z};s.vy=m.vy;}
      if(w.dangerous(s.x,s.z,s.y)||s.y<Math.min(line.h0,line.h1)-2)return {ok:false};
    }
    return {ok:false};
  };
  for(const target of safe) {
    let pass;
    for(let pause=0;pause<=6;pause+=.1) {
      const attempt=cross(state,target,time+pause);
      if(attempt.ok){pass={...attempt,pause};break;}
    }
    if(!pass)return {ok:false,why:'no safe blink crossing window',at:state,target};
    // Verify the chosen wait as well, without teleporting between stones.
    const dyn=createDioramaDynamics(objects);dyn?.restart(0);
    for(let f=0;f<Math.round(pass.pause*60);f++) {
      dyn?.update(time+f/60);const w=dyn?dyn.wrap(world):world;
      state=advanceWalker(w,state,0,0,1/60);
      if(dyn){const m=dyn.act(state,1/60,time+f/60,w);if(!w.blocked(m.x,m.z,m.y))state={...state,x:m.x,z:m.z};state.vy=m.vy;}
      if(w.dangerous(state.x,state.z,state.y))return {ok:false,why:'unsafe waiting stone'};
    }
    const actual=cross(state,target,time+pass.pause);
    if(!actual.ok)return actual;
    state=actual.state;time=actual.time;waited+=pass.pause;
  }
  return {ok:true,method:'actual timed jumps via permanent stones',seconds:time,waited,landings:safe.length};
}

// The older island outline predates sectionLines. Describe the actual
// successive island centres to the existing walker, without adding geometry.
// The fallback controller waits for landings before taking the next jump.
// Body size, speed, gravity, hazards and the physics function stay unchanged.
export function walkWaterCourse89(result) {
  const places=result.plan.districts||[];
  const lines=result.plan.sectionLines?.length?result.plan.sectionLines:places.slice(1).map((p,i)=>{
    const a=places[i].p,b=p.p;
    return {id:'island_link',connect:true,indoor:true,p0:[a[0],a[2]],p1:[b[0],b[2]],h0:a[1],h1:b[1]};
  });
  const routed={...result,plan:{...result.plan,sectionLines:lines}};
  const sections=walkSections73(routed).map((s,i)=>{
    if(s.ok)return s;
    if(lines[i].id==='blinkStones') {
      const retry=walkBlinkStones(result.objects,lines[i]);
      if(retry.ok)return {id:s.id,...retry,firstAttempt:s};
    }
    for(const side of [1,-1]) {
      const retry=walkNavSection(result.objects,{...lines[i],indoor:true},0,side);
      if(retry.ok)return {id:s.id,...retry,method:'actual jumps with landing waits',firstAttempt:s};
    }
    return s;
  });
  return {sections,connections:walkConnections73(routed,sections)};
}
