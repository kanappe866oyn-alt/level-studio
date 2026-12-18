import { shade } from '../kit.js';

const distance=(p,a,b)=>{
 const dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[2]-a[2])*dz)/(dx*dx+dz*dz||1)));
 return Math.hypot(p[0]-a[0]-t*dx,p[2]-a[2]-t*dz);
};
export function swimDirection(a,b){const l=Math.hypot(b[0]-a[0],b[2]-a[2]);return [(b[0]-a[0])/l,(b[2]-a[2])/l];}

// Keep tall decorations off the initial forward view as well as off every
// swim lane. In particular, a world-X offset is not sideways on an X route.
export function clearStartView(p,route,margin=3.2){
 const [ux,uz]=swimDirection(route[0],route[1]),dx=p[0]-route[0][0],dz=p[2]-route[0][2];
 return dx*ux+dz*uz<=0||Math.abs(-dx*uz+dz*ux)>=margin;
}
export function underwaterScenerySite(p,a,b,segments,route){
 const [ux,uz]=swimDirection(a,b),normal=Math.atan2(ux,-uz);
 for(const radius of [6.4,9.2,12])for(const offset of [0,Math.PI,...Array.from({length:16},(_,i)=>i*Math.PI/8)]){
  const q=[p[0]+Math.cos(normal+offset)*radius,0,p[2]+Math.sin(normal+offset)*radius];
  if(clearStartView(q,route,3.6)&&segments.every(s=>distance(q,s.a,s.b)>=6))return {p:q,angle:-Math.atan2(uz,ux)};
 }
 return null;
}

// A visual seabed skirt and continuous rock banks explain the water boundary.
// These are static batched scenery, never extra water or walkable platforms.
export function addUnderwaterBanks(stage,{world,worldId,segments,boxes,route}){
 stage.piece(`${world.name}の海底の外縁`,'scenery',k=>{
  for(const b of boxes)k.box([b.p[0],-.65,b.p[2]],[b.s[0]+7,.25,b.s[2]+7],shade(world.bed,.82),{tx:'rock',shadow:false});
 });
 stage.piece(`${world.name}の水際の景物`,'scenery',k=>{
  k.tags.add(`underwater:${worldId}`);
  let index=0;
  for(const {a,b}of segments){
   const [ux,uz]=swimDirection(a,b),length=Math.hypot(b[0]-a[0],b[2]-a[2]),angle=-Math.atan2(uz,ux);
   const point=(t,side)=>[a[0]+ux*t-uz*side*4.3,0,a[2]+uz*t+ux*side*4.3];
   const outside=(p,along,across)=>{
    const hx=Math.abs(ux)*along+Math.abs(uz)*across,hz=Math.abs(uz)*along+Math.abs(ux)*across;
    return boxes.every(w=>Math.min(p[0]+hx,w.p[0]+w.s[0]/2)-Math.max(p[0]-hx,w.p[0]-w.s[0]/2)<=.01||Math.min(p[2]+hz,w.p[2]+w.s[2]/2)-Math.max(p[2]-hz,w.p[2]-w.s[2]/2)<=.01);
   };
   for(const side of [-1,1]){
    const count=Math.ceil(length/3),unit=length/count;
    for(let j=0;j<count;j++){
     const p=point(unit*(j+.5),side);
     if(!outside(p,unit/2+.04,.75)||!clearStartView(p,route))continue;
     k.at(...p,angle,kk=>kk.part('rock',[0,.25,0],[unit+.08,1.15,1.5],shade(world.bed,.67),{shadow:false}));
    }
    const clusters=Math.max(1,Math.ceil(length/7));
    for(let j=0;j<clusters;j++){
     const p=point(length*(j+.5)/clusters,side);
     if(!outside(p,1.25,.75)||!clearStartView(p,route))continue;
     const first=k.parts.length;
     k.at(...p,angle,kk=>bankMotif(kk,world,index++));
     for(const part of k.parts.slice(first))part.underwaterWorld=worldId;
    }
   }
  }
 });
}

function bankMotif(k,w,i){
 const c=w.accent,b=w.bed,h=3.2+(i%3)*.65,base=.65;
 const cyl=(p,s,color=b)=>k.cyl(p,s,color,{seg:8,shadow:false});
 const box=(p,s,color=b,o={})=>k.box(p,s,color,{shadow:false,...o});
 switch(w.style){
 case 'coral':
  for(let j=0;j<3;j++){const hh=h-.7+j*.45,x=(j-1)*.6,color=j%2?'#edbd74':c;
   cyl([x,base+hh/2,0],[.22,hh,.22],color);
   k.part('oct',[x,base+hh,0],[1.05,.95,.9],color,{shadow:false});
  }break;
 case 'ship':
  for(const x of [-.8,.8])box([x,base+h/2,0],[.2,h,.55],b,{rz:x*.15});
  box([0,1.25,0],[2.3,.22,1.3],c,{rz:.15});break;
 case 'cave':
  k.part('rock',[0,1.7,0],[2.3,3.4,1.4],b,{shadow:false});k.part('cone',[.3,base+h/2,0],[1,h,1],c,{seg:7,shadow:false});break;
 case 'ruins':
  for(const x of [-.75,.75])cyl([x,base+h/2,0],[.55,h,.55]);box([0,base+h,0],[2.2,.4,1.2],c);break;
 case 'kelp':
  for(let j=0;j<3;j++)box([(j-1)*.55,base+(h+j*.4)/2,0],[.22,h+j*.4,.5],j%2?'#378252':c,{rz:(j-1)*.15});break;
 case 'jelly':
  k.part('dome',[0,base+h,0],[1.6,.8,1.3],c,{m:'glow',shadow:false});
  for(const x of [-.45,0,.45])cyl([x,base+h-1,0],[.06,2,.06],c);break;
 case 'ice':
  k.part('cone',[0,base+h/2,0],[1.7,h,1.4],c,{seg:7,shadow:false});k.part('rock',[.4,.7,0],[2.1,1.3,1.3],b,{shadow:false});break;
 case 'aquarium':
  for(const x of [-.9,.9])box([x,base+h/2,0],[.25,h,.65],'#789aa6');box([0,base+h,0],[2.2,.3,1.1],c);break;
 case 'vents':
  for(const x of [-.55,.55]){const hh=h+x;cyl([x,base+hh/2,0],[.65,hh,.65]);k.cyl([x,base+hh,0],[.4,.12,.4],c,{seg:8,m:'glow',shadow:false});}break;
 case 'forest':
  cyl([0,base+h/2,0],[.7,h,.7]);for(const x of [-.65,.65])box([x,base+h*.7,0],[1.6,.22,.4],c,{rz:x*.6});break;
 case 'roots':
  k.part('torus',[0,base+h/2,0],[2,h,.25],b,{shadow:false});cyl([.65,base+h/2,0],[.35,h,.35],c);break;
 case 'village':
  box([0,1.5,0],[2.3,2.2,1.3]);k.part('gable',[0,3,0],[2.4,1.1,1.4],c,{shadow:false});box([0,1.7,-.67],[.65,.7,.04],'#94cddd');break;
 }
}
