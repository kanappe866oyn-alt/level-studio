import {createSpatialWorld,WALKING} from '../src/core/spatialGeometry.js';
import {advanceWalker} from '../src/core/walkingPhysics.js';
export function surfacePath(world,line,start,end){
 const [x,z]=line.p0,L=Math.hypot(line.p1[0]-x,line.p1[1]-z),ux=(line.p1[0]-x)/L,uz=(line.p1[1]-z)/L;
 const step=.25,nx=Math.ceil((L+6)/step),nz=34,nodes=[],cols=new Map();
 for(let iz=0;iz<nz;iz++)for(let ix=0;ix<nx;ix++){
  const a=-3+ix*step,b=-4.125+iz*step,xx=x+ux*a-uz*b,zz=z+uz*a+ux*b,list=[];
  for(const h of [...new Set(world.heights(xx,zz))])if(h>=Math.min(line.h0,line.h1)-.5&&h<=Math.max(line.h0,line.h1)+3&&!world.blocked(xx,zz,h)&&!world.dangerous(xx,zz,h)){list.push(nodes.length);nodes.push({x:xx,z:zz,h,ix,iz});}
  if(list.length)cols.set(`${ix},${iz}`,list);
 }
 const at=p=>{let best=-1,d=.8;nodes.forEach((n,i)=>{const q=Math.hypot(n.x-p[0],n.z-p[2]);if(Math.abs(n.h-p[1])<.4&&q<d){best=i;d=q;}});return best;};
 const from=at(start),to=at(end);if(from<0||to<0)return null;
 // A descending tread can still support the body's rim above the next
 // sample. This only proposes a route; the caller traverses it continuously
 // and verifies the final height and landing with the unmodified physics.
 const reaches=(a,b)=>{let s={x:a.x,y:a.h,z:a.z,vy:0};for(let i=0;i<24;i++){const dx=b.x-s.x,dz=b.z-s.z,d=Math.hypot(dx,dz);if(d<.025)return Math.abs(s.y-b.h)<WALKING.stepHeight+.05;const v=Math.min(d,.06)/d;s=advanceWalker(world,s,dx*v,dz*v,1/120);if(world.dangerous(s.x,s.z,s.y))return false;}return false;};
 const prev=new Int32Array(nodes.length).fill(-2),queue=[from];prev[from]=-1;
 for(let k=0;k<queue.length&&prev[to]===-2;k++){const i=queue[k],a=nodes[i];for(const [dx,dz]of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]])for(const j of cols.get(`${a.ix+dx},${a.iz+dz}`)||[]){const b=nodes[j];if(prev[j]!==-2||Math.abs(b.h-a.h)>WALKING.stepHeight+.01||!reaches(a,b))continue;prev[j]=i;queue.push(j);}}
 if(prev[to]===-2)return null;const way=[];for(let i=to;i>=0;i=prev[i])way.push(nodes[i]);return way.reverse();
}
