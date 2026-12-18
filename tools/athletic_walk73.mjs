// Same game walker and section bot as chapter 45; no file reads or writes on import.
import {createSpatialWorld,WALKING} from '../src/core/spatialGeometry.js';
import {advanceWalker} from '../src/core/walkingPhysics.js';
import {createDioramaDynamics} from '../src/diorama/dynamics.js';
import {buildNavigation} from '../src/diorama/validate.js';
import {FINAL_MODULES} from '../src/diorama/plans/courseFinal.js';
import {surfacePath} from './surface_walk84.mjs';
import {checkDiveRoutes} from '../src/core/diveNavigation.js';
import {inspectUnderwaterStage} from '../src/core/underwaterNavigation.js';
const JUMP=9.2,DT=1/60;
function poweredPath(nav,from,to){
 const dist=new Float64Array(nav.nodes.length).fill(Infinity),prev=new Int32Array(nav.nodes.length).fill(-2),heap=[];
 const push=(i,d)=>{let k=heap.length;heap.push([i,d]);while(k){const p=(k-1)>>1;if(heap[p][1]<=d)break;heap[k]=heap[p];k=p;}heap[k]=[i,d];};
 const pop=()=>{const first=heap[0],last=heap.pop();if(heap.length){let k=0;while(k*2+1<heap.length){let j=k*2+1;if(j+1<heap.length&&heap[j+1][1]<heap[j][1])j++;if(heap[j][1]>=last[1])break;heap[k]=heap[j];k=j;}heap[k]=last;}return first;};
 if(from<0)return {prev,reached:()=>false};dist[from]=0;prev[from]=-1;push(from,0);
 while(heap.length){const [i,cost]=pop();if(cost!==dist[i])continue;if(i===to)break;const a=nav.nodes[i];for(const j of nav.neighbours(i)){const b=nav.nodes[j],flat=Math.hypot(a.x-b.x,a.z-b.z),step=Math.abs(a.h-b.h),next=cost+flat+step+(flat>.8||step>.61?12:0);if(next<dist[j]){dist[j]=next;prev[j]=i;push(j,next);}}}
 return {prev,reached:i=>i>=0&&prev[i]!==-2};
}
export function walkOnce(world0, dyn, line, t0) {
  const [x0, z0] = line.p0, [x1, z1] = line.p1;
  const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L;
  const startOffset=line.connect ? 0 : line.native ? .75 : -2;
  const start = [x0 + ux * startOffset, z0 + uz * startOffset];
  let s = { x: start[0], y: line.h0, z: start[1], vy: 0 };
  let lastFloor = line.h0, waited = 0, aside = 0, asideUntil = -1;
  const low = Math.min(line.h0, line.h1) - 2.5;
  for (let f = 0; f < 60 * 40; f++) {
    const t = t0 + f * DT;
    dyn?.update(t);
    const w = dyn ? dyn.wrap(world0) : world0;
    const centreGround = w.floor(s.x, s.z, s.y + 0.02, 0.05);
    const ground=Number.isFinite(centreGround)?centreGround:Math.max(w.ledge?.(s.x,s.z,s.y)??-Infinity,w.support?.(s.x,s.z,s.y)??-Infinity);
    const grounded = Number.isFinite(ground) && s.y - ground < 0.08 && s.vy <= 0.01;
    // along the line: progress and a pull back onto it
    const along = (s.x - start[0]) * ux + (s.z - start[1]) * uz, off = -(s.x - start[0]) * uz + (s.z - start[1]) * ux;
    if (along >= (line.connect?L-.1:line.native?L-1.15:L+4.3) && Math.abs(s.y - line.h1) < 0.6 && (!(line.native||line.connect)||grounded)) return { ok: true, t: +(f * DT).toFixed(1) };
    let move = 1;
    if (grounded) {
      const rising = Number.isFinite(ground) && ground > lastFloor + 0.004;
      lastFloor = ground;
      const ahead = d => w.floor(s.x + ux * d, s.z + uz * d, s.y, 1.25); // the highest floor a jump reaches
      const a1 = ahead(0.7);
      const step = Number.isFinite(a1) ? a1 - s.y : -Infinity;
      // a hazard just ahead (a rolling barrel, a sweeping bar): jump it, as a player does
      // (the test play judges a hit at the feet: only what reaches the feet is jumped)
      const danger = [0.5, 0.9, 1.3].some(d => w.dangerous(s.x + ux * d, s.z + uz * d, s.y)) ||
        [...Array(8).keys()].some(q => [0.8, 1.3].some(r => w.dangerous(s.x + Math.cos(q * Math.PI / 4) * r, s.z + Math.sin(q * Math.PI / 4) * r, s.y)));
      // the floor under the feet is about to vanish (a blinking step): leave it now
      let vanishing = false;
      if (dyn) vanishing = !Number.isFinite(dyn.sample(t + 0.3, world0).floor(s.x, s.z, s.y + 0.02, 0.05));
      const rider = dyn?.current().find(c => c.active && c.walk && c.anim.type === 'slide' && Math.abs(c.pos[1]+c.size[1]/2-s.y)<.08 && Math.hypot(c.pos[0]-s.x,c.pos[2]-s.z)<1.5);
      if (rider && !(world0.floor(s.x+ux*2.8,s.z+uz*2.8,s.y,1.25)>=s.y-.25)) move=0;
      else if (rising) move = 0; // ride the lift up
      else if (danger) s.vy = JUMP;
      else if (vanishing && !rider) s.vy = JUMP;
      // A narrow gap can lie before the next higher stone. Looking only
      // 0.7 m ahead sees its top and mistakes the gap for a walkable step.
      else if (ahead(.4) < s.y - WALKING.stepHeight && Number.isFinite(a1) && step > -1.5 && step <= 1.25) s.vy = JUMP;
      else if (step > WALKING.stepHeight - 0.05 && step <= 1.25) s.vy = JUMP; // a step up to jump
      else if (w.blocked(s.x + ux * 0.6, s.z + uz * 0.6, s.y) && !world0.blocked(s.x + ux * 0.6, s.z + uz * 0.6, s.y)) s.vy = JUMP; // something moving in the way (a box on a belt)
      else if (step < -1.5 && !(ahead(0.4) > s.y - 1.5)) {
        // a gap (at its edge): jump when there is floor within reach beyond it, else wait for one to come
        // (a floor that will still be there when the jump lands and a moment after: looked at 0.4-1.1 s on, then back to now)
        const reach = ww => [1.4, 1.8, 2.2, 2.6].map(d => ww.floor(s.x + ux * d, s.z + uz * d, s.y, 1.25)).find(v => Number.isFinite(v) && v - s.y <= 1.15 && v - s.y > -3);
        let far = reach(w);
        if (far !== undefined && dyn) { for (const ahead2 of [0.4, 0.8, 1.1]) { if (reach(dyn.sample(t + ahead2, world0)) === undefined) far = undefined; } }
        if (far !== undefined) s.vy = JUMP; else { move = 0; waited += DT; if (waited > 8) return { ok: false, why: 'stuck at a gap' }; }
      }
    }
    // in the air, coming down over a floor whose end is just ahead: let go of forward (as a player does)
    if (!grounded && s.vy < 0) {
      const below = w.floor(s.x, s.z, s.y, 0), on = w.floor(s.x + ux * 0.6, s.z + uz * 0.6, s.y, 0);
      if (Number.isFinite(below) && s.y - below < 1.6 && !(on >= below - 0.3)) move = 0;
    }
    // something standing still in the way with no floor on it (a post, not a ledge): go round it, 1.4 m to the side
    if (grounded && world0.blocked(s.x + ux * 1.0, s.z + uz * 1.0, s.y + 0.65) && !(world0.floor(s.x + ux * 1.2, s.z + uz * 1.2, s.y, 1.25) > s.y + 0.3)) { aside = 1.4; asideUntil = along + 3.0; }
    if (along > asideUntil) aside = 0;
    const pull = (aside - off) * 0.6;
    const sp = WALKING.speed * DT * move;
    const dx = (ux - uz * pull) * sp, dz = (uz + ux * pull) * sp;
    s = advanceWalker(w, s, dx, dz, DT);
    if (dyn) { const m = dyn.act(s, DT, t, w); if (!w.blocked(m.x, m.z, m.y)) s = { ...s, x: m.x, z: m.z }; s.vy = m.vy; }
    if (process.env.TRACE && f % 6 === 0) console.log('  t', f, 'along', along.toFixed(2), 'off', off.toFixed(2), 'y', s.y.toFixed(2), 'vy', s.vy.toFixed(1), grounded ? 'G' : '');
    if (s.y < low) return { ok: false, why: 'fell', at: +(along).toFixed(1), y:s.y,t:f*DT };
    if (w.dangerous(s.x, s.z, s.y)) return { ok: false, why: 'hazard', at: +(along).toFixed(1), y:s.y,t:f*DT };
  }
  return { ok: false, why: 'time' };
}

// A section can itself turn or offer two beams. Follow its real navigation
// path inside the section's bounds, using actual jumps and moving collisions.
export function walkNavSection(objects,line,t0=0,side=1) {
 const world=createSpatialWorld(objects),dyn=createDioramaDynamics(objects);
 dyn?.restart(t0);
 const [x,z]=line.p0,[ex,ez]=line.p1,L=Math.hypot(ex-x,ez-z),ux=(ex-x)/L,uz=(ez-z)/L;
 const startOffset=line.connect ? 0 : line.native ? .75 : -2;
 const endOffset=line.connect ? 0 : line.native ? -.4 : 2.4;
 const start=[x+ux*startOffset,line.h0,z+uz*startOffset],end=[ex+ux*endOffset,line.h1,ez+uz*endOffset];
 const continuous=!!FINAL_MODULES[line.id]?.continuous;
 let way=continuous?surfacePath(world,line,start,end):null;
 if(!way){
  const nav=buildNavigation(objects,{athletic:true}),from=nav.nearest(start[0],start[2],start[1]),to=nav.nearest(end[0],end[2],end[1]);
  const search=line.powered?poweredPath(nav,from,to):nav.search(from,{athletic:line.id!=='slalom'&&!continuous,allow:(nx,ny,nz)=>{const along=(nx-x)*ux+(nz-z)*uz,off=-(nx-x)*uz+(nz-z)*ux;const branch=['twinbeam','splitdeck'].includes(line.id)&&along>2.7&&along<10.7;return (line.connect||(!branch||off*side>.65))&&(line.connect||along>=-3&&along<=L+3.5&&Math.abs(off)<=4.2&&ny>=Math.min(line.h0,line.h1)-.5&&ny<=Math.max(line.h0,line.h1)+5);}});
  if(to<0||!search.reached(to))return {ok:false,why:'no section path'};
  way=nav.pathTo(search.prev,to);
 }
 if(process.env.NAV_TRACE)console.log('path',start,end,way.slice(0,12));let s={x:start[0],y:start[1],z:start[2],vy:0},k=0;
 let still=0,wait=0,lastX=s.x,lastZ=s.z;
 for(let frame=0;frame<60*60&&k<way.length;frame++){
  const t=t0+frame*DT;dyn?.update(t);const w=dyn?dyn.wrap(world):world,q=way[k],dx=q.x-s.x,dz=q.z-s.z,d=Math.hypot(dx,dz);
  if(d<(continuous?.025:line.powered?.16:line.connect ? .01 : .1)&&s.y>=q.h-.15&&(line.powered||s.y<q.h+(line.indoor ? WALKING.stepHeight+.05 : 2))&&(!line.indoor||line.powered||Math.abs(s.vy)<.01)){k++;continue;}
  if(process.env.NAV_TRACE&&frame%6===0)console.log('walk',frame,s,q,w.floor(s.x,s.z,s.y+.02,.05));
  const centreFloor=w.floor(s.x,s.z,s.y+.02,.05);
  const floor=Number.isFinite(centreFloor)?centreFloor:Math.max(w.ledge?.(s.x,s.z,s.y)??-Infinity,w.support?.(s.x,s.z,s.y)??-Infinity),ground=Number.isFinite(floor)&&Math.abs(s.y-floor)<.08&&s.vy<=.01;
  // Do not look past a nearby turn into empty space. The next waypoint is
  // the landing we are approaching; longer jump edges still look .65 m out.
  const aheadDistance=Math.min(d,.65);
  const ahead=w.floor(s.x+dx/Math.max(d,.001)*aheadDistance,s.z+dz/Math.max(d,.001)*aheadDistance,s.y,1.25);
  // Indoor furniture: land before taking the next gap. A body can stand up
  // to one walking step above a sampled node on overlapping footholds.
  // Adjacent walking nodes are <= sqrt(.5²+.5²) apart; a longer edge needs
  // takeoff even when both platforms are level. Other courses keep their bot.
  const springHere=line.powered&&world.parts.some(p=>p.spring&&Math.abs(p.pos[1]+p.size[1]/2-s.y)<.1&&Math.abs(s.x-p.pos[0])<p.size[0]/2&&Math.abs(s.z-p.pos[2])<p.size[2]/2);
  const liftHere=line.powered&&dyn?.current().some(c=>c.walk&&c.anim.type==='lift'&&Math.abs(c.pos[1]+c.size[1]/2-s.y)<.1&&Math.hypot(c.pos[0]-s.x,c.pos[2]-s.z)<Math.max(...c.size)/2);
  if(ground&&!springHere&&!liftHere&&!FINAL_MODULES[line.id]?.continuous&&(line.indoor&&d>.9||q.h>s.y+WALKING.stepHeight-.05||ahead<Math.min(s.y,q.h)-WALKING.stepHeight-.05))s.vy=JUMP;
  const speed=liftHere&&q.h>s.y+.5?0:Math.min(d,WALKING.speed*DT);
  s=advanceWalker(w,s,dx/Math.max(d,.001)*speed,dz/Math.max(d,.001)*speed,DT);
  if(dyn){const m=dyn.act(s,DT,t,w);if(!w.blocked(m.x,m.z,m.y))s={...s,x:m.x,z:m.z};s.vy=m.vy;}
  if(w.dangerous(s.x,s.z,s.y)||s.y<Math.min(line.h0,line.h1)-2)return {ok:false,why:'fell or hit hazard',at:[s.x,s.y,s.z],next:q};
  if(Math.hypot(s.x-lastX,s.z-lastZ)<.001)still++;else still=0;
  if(still>120){wait++;if(wait>5)return {ok:false,why:'blocked',at:s,next:q};still=0;}
  lastX=s.x;lastZ=s.z;
 }
 if(k>=way.length)for(let f=0;f<120&&Math.abs(s.vy)>.001;f++){const t=t0+60+f*DT;dyn?.update(t);const w=dyn?dyn.wrap(world):world;s=advanceWalker(w,s,0,0,DT);}
 return {ok:k>=way.length&&Math.abs(s.y-line.h1)<.7,why:k>=way.length?'landing':'time',method:'actual jump path'};
}
function walkTwoLifts(objects,line,t0=0){
 const world=createSpatialWorld(objects),dyn=createDioramaDynamics(objects);
 if(!dyn)return {ok:false,why:'two lifts absent'};
 const L=Math.hypot(line.p1[0]-line.p0[0],line.p1[1]-line.p0[1]),ux=(line.p1[0]-line.p0[0])/L,uz=(line.p1[1]-line.p0[1])/L;
 let s={x:line.p0[0]+ux*.75,y:line.h0,z:line.p0[1]+uz*.75,vy:0},phase=0,lastPhase=-1,previousTop=Infinity;const trace=[];
 const along=()=> (s.x-line.p0[0])*ux+(s.z-line.p0[1])*uz;
 dyn.restart(t0);
 for(let f=0;f<60*40;f++){
  const t=t0+f*DT;dyn.update(t);const w=dyn.wrap(world),a=along();
  const lifts=dyn.current().filter(c=>c.tag==='stepped_lift'&&Math.abs(-(c.pos[0]-line.p0[0])*uz+(c.pos[2]-line.p0[1])*ux)<2&&((c.pos[0]-line.p0[0])*ux+(c.pos[2]-line.p0[1])*uz)>1&&((c.pos[0]-line.p0[0])*ux+(c.pos[2]-line.p0[1])*uz)<L-1).sort((a,b)=>(a.pos[0]-b.pos[0])*ux+(a.pos[2]-b.pos[2])*uz);
  if(lifts.length!==2){dyn.stop();return {ok:false,why:'two lift positions'};}
  const top=c=>c.pos[1]+c.size[1]/2;
  const descending=top(lifts[1])<=previousTop;previousTop=top(lifts[1]);
  let target=[2.1,4,4,6.8,9,9,10,12.3,L-.4][phase],move=true;
  if(phase===0&&Math.abs(a-2.1)<.035){if(top(lifts[0])<=line.h0+.16)phase++;else move=false;}
  else if(phase===1&&Math.abs(a-4)<.035)phase++;
  else if(phase===2){move=false;if(top(lifts[0])>=line.h0+2.32&&s.y>=line.h0+2.25)phase++;}
  else if(phase===3&&Math.abs(a-6.8)<.035){if(top(lifts[1])<=line.h0+2.56)phase++;else move=false;}
  else if(phase===4&&Math.abs(a-9)<.035)phase++;
  else if(phase===5){move=false;if(top(lifts[1])>=line.h1-.08&&s.y>=line.h1-.15)phase++;}
  else if(phase===6&&Math.abs(a-10)<.035&&descending&&Math.abs(w.floor(s.x,s.z,s.y+.02,.05)-s.y)<.08&&Math.abs(s.vy)<.01){s.vy=JUMP;phase++;}
  else if(phase===7&&Math.abs(a-12.3)<.035){move=false;if(Math.abs(s.y-line.h1)<.08&&Math.abs(s.vy)<.01)phase++;}
  else if(phase===8&&Math.abs(a-(L-.4))<.035&&Math.abs(s.y-line.h1)<.08&&Math.abs(s.vy)<.01){dyn.stop();return {ok:true,t:+(f*DT).toFixed(1),method:'actual two lift rides, waiting and final jump'};}
  target=[2.1,4,4,6.8,9,9,10,12.3,L-.4][phase];
  if(phase!==lastPhase){trace.push({phase,a,y:s.y,vy:s.vy,t:f*DT});lastPhase=phase;}
  const d=target-a,v=move?Math.sign(d)*Math.min(Math.abs(d),WALKING.speed*DT):0;
  s=advanceWalker(w,s,ux*v,uz*v,DT);const q=dyn.act(s,DT,t,w);if(!w.blocked(q.x,q.z,q.y))s={...s,x:q.x,z:q.z};s.vy=q.vy;
  if(w.dangerous(s.x,s.z,s.y)||s.y<line.h0-1){dyn.stop();return {ok:false,why:'two lift fall or hazard',phase,a,y:s.y,trace};}
 }
 dyn.stop();return {ok:false,why:'two lift timeout',phase,a:along(),y:s.y};
}
export function walkSections73(result) {
 if(result.plan.underwater){const r=inspectUnderwaterStage(result.objects,result.plan,{audit:false});return r.routes.map((s,i)=>({id:`underwater_${i}`,...s,method:'actual underwater route'}));}
 const world=createSpatialWorld(result.objects),dyn=createDioramaDynamics(result.objects);
 const dives=checkDiveRoutes(result.objects);
 return (result.plan.sectionLines||[]).map(line=>{
  if(line.id==='dive') {
   const r=dives.find(r=>Math.hypot(r.at.x-line.p1[0],r.at.z-line.p1[1])<1);
   return {id:line.id,...(r||{ok:false,why:'no swimming route'}),method:'actual underwater route'};
  }
  if(line.id==='stepped_lift')return {id:line.id,...walkTwoLifts(result.objects,line)};
  // A static curved path needs its bends, rather than repeated straight runs
  // aimed through the gap inside it. Its full traversal still uses the game.
  if(FINAL_MODULES[line.id]?.continuous)return {id:line.id,...walkNavSection(result.objects,line)};
  let best=null;
  for(let t=0;t<=8&&!best?.ok;t+=.5){dyn?.restart(t);const r=walkOnce(world,dyn,line,t);if(!best||r.ok)best=r;}
  if(!best?.ok)best=walkNavSection(result.objects,line);
  if(!best?.ok)best=walkNavSection(result.objects,line,0,-1);
  return {id:line.id,...best};
 });
}
