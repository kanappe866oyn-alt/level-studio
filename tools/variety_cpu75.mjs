// CPU rasterisation of the actual three.js kit geometry. No GPU or downloads.
import fs from 'node:fs';
import * as THREE from 'three';
import {baseGeometry,partMatrix} from '../src/diorama/render/geometry.js';
const dir='output/variety-2026-12-12';
const W=1600,H=1060;
const project=(v,top)=>top?[v.x,v.z,v.y]:[(v.x-v.z)*.7071,(v.x+v.z)*.34-v.y*.88,v.x+v.z+v.y*(.68/.88)];
function triangles(r){
 const out=[],v=new THREE.Vector3(),om=new THREE.Matrix4(),pm=new THREE.Matrix4();
 for(const o of r.objects){
  om.compose(new THREE.Vector3(...o.pos),new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot||[0,0,0]),'YXZ')),new THREE.Vector3(1,1,1));
  for(const p of o.diorama?.parts||[]){
   if(p.m==='cloud'||p.m==='glow'||p.s[1]>60)continue;
   const g=baseGeometry(p),a=g.attributes.position,index=g.index;
   pm.multiplyMatrices(om,partMatrix(p));
   const c=new THREE.Color(p.c||'#aaaaaa').convertLinearToSRGB(),rgb=[c.r,c.g,c.b].map(x=>Math.round(255*x));
   for(let i=0;i<(index?.count||a.count);i+=3){
    const vs=[];
    for(let j=0;j<3;j++){v.fromBufferAttribute(a,index?index.getX(i+j):i+j).applyMatrix4(pm);vs.push(v.clone());}
    const n=new THREE.Vector3().subVectors(vs[1],vs[0]).cross(new THREE.Vector3().subVectors(vs[2],vs[0])).normalize();
    const shade=.62+.38*Math.abs(n.dot(new THREE.Vector3(.3,.8,.4).normalize()));
    out.push({vs,c:rgb.map(x=>Math.round(x*shade))});
   }
  }
 }
 return out;
}
function bmp(pixels,file){
 const row=Math.ceil(W*3/4)*4,buf=Buffer.alloc(54+row*H);buf.write('BM');buf.writeUInt32LE(buf.length,2);buf.writeUInt32LE(54,10);buf.writeUInt32LE(40,14);buf.writeInt32LE(W,18);buf.writeInt32LE(H,22);buf.writeUInt16LE(1,26);buf.writeUInt16LE(24,28);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const a=(y*W+x)*3,b=54+(H-1-y)*row+x*3;buf[b]=pixels[a+2];buf[b+1]=pixels[a+1];buf[b+2]=pixels[a];}
 fs.writeFileSync(file,buf,{flag:'wx'});
}
const label=process.argv[2]||'final',ids=(process.argv[3]||'lake,shipyard,snowfair').split(',');
for(const id of ids){
 const data=['before',`after-${label}`].map(phase=>JSON.parse(fs.readFileSync(`${dir}/${phase}-picture-${id}.json`,'utf8')));
 const meshes=data.map(triangles),pixels=new Uint8Array(W*H*3),depth=new Float64Array(W*H).fill(-Infinity);
 for(let i=0;i<W*H;i++)pixels.set([240,237,230],i*3);
 for(const top of [false,true]){
  const all=meshes.flatMap(tris=>tris.flatMap(t=>t.vs.map(v=>project(v,top))));
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const [x,y]of all){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
  const s=Math.min(750/(x1-x0),420/(y1-y0));
  for(let side=0;side<2;side++)for(const t of meshes[side]){
   const vs=t.vs.map(v=>{const [x,y,z]=project(v,top);return [side*800+400+(x-(x0+x1)/2)*s,top*500+305+(y-(y0+y1)/2)*s,z];});
   const [a,b,c]=vs,den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<1e-8)continue;
   for(let y=Math.max(top*500+90,Math.floor(Math.min(...vs.map(v=>v[1]))));y<=Math.min(top*500+520,Math.ceil(Math.max(...vs.map(v=>v[1]))));y++)
    for(let x=Math.max(side*800+5,Math.floor(Math.min(...vs.map(v=>v[0]))));x<=Math.min(side*800+794,Math.ceil(Math.max(...vs.map(v=>v[0]))));x++){
     const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/den,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/den,w=1-u-v;
     if(u<0||v<0||w<0)continue;
     const z=u*a[2]+v*b[2]+w*c[2],k=y*W+x;if(z<=depth[k])continue;depth[k]=z;pixels.set(t.c,k*3);
    }
  }
 }
 bmp(pixels,`${dir}/cpu-${label}-${id}.bmp`);console.log(`${id}: ${meshes.map(m=>m.length).join('/')} triangles`);
}
