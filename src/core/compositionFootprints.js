import { worldXZ } from './spatialGeometry.js';

const corners = o => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z]) => worldXZ(o,x*o.size[0]/2,z*o.size[2]/2));
const dot = (a,b) => a[0]*b[0]+a[1]*b[1];
const pointSegmentSquared = (p,a,b) => {
  const d=[b[0]-a[0],b[1]-a[1]], n=dot(d,d), t=n ? Math.max(0,Math.min(1,dot([p[0]-a[0],p[1]-a[1]],d)/n)) : 0;
  return (p[0]-a[0]-t*d[0])**2+(p[1]-a[1]-t*d[1])**2;
};

// Distance between yaw-oriented rectangular footprints, not inflated world
// AABBs. Holes, foliage transparency, and pitch/roll remain approximations.
export function orientedFootprintGap(a,b) {
  const aa=corners(a), bb=corners(b);
  let separated=false;
  for(const poly of [aa,bb]) for(let i=0;i<2;i++) {
    const edge=[poly[i+1][0]-poly[i][0],poly[i+1][1]-poly[i][1]], axis=[-edge[1],edge[0]];
    const x=aa.map(p=>dot(p,axis)), y=bb.map(p=>dot(p,axis));
    if(Math.max(...x)<Math.min(...y)-1e-9 || Math.max(...y)<Math.min(...x)-1e-9) separated=true;
  }
  if(!separated)return 0;
  let squared=Infinity;
  for(let i=0;i<4;i++) for(let j=0;j<4;j++) squared=Math.min(squared,pointSegmentSquared(aa[i],bb[j],bb[(j+1)%4]),pointSegmentSquared(bb[j],aa[i],aa[(i+1)%4]));
  return Math.sqrt(squared);
}

// Prim's minimum spanning tree exposes the smallest gaps needed to connect
// the authored members. It makes no decision about whether they should touch.
export function describeFootprintSpacing(objects) {
  if(!objects.length)return {count:0,nearest:[],connectionGaps:[],largestConnectionGap:null};
  const distance=new Map();
  const gap=(a,b)=>{
    const key=a<b?`${a}:${b}`:`${b}:${a}`;
    if(!distance.has(key))distance.set(key,orientedFootprintGap(objects[a],objects[b]));
    return distance.get(key);
  };
  const round=n=>+n.toFixed(3);
  const nearest=objects.map((o,i)=>{
    let at=-1,value=Infinity;
    for(let j=0;j<objects.length;j++)if(i!==j&&gap(i,j)<value){at=j;value=gap(i,j);}
    return {id:o.id,nearestId:at<0?null:objects[at].id,footprintGap:at<0?null:round(value),widthDepth:[round(o.size[0]),round(o.size[2])]};
  }).sort((a,b)=>(b.footprintGap??0)-(a.footprintGap??0)||a.id.localeCompare(b.id));
  const reached=new Set([0]), best=objects.map((_,i)=>({from:0,gap:i?gap(0,i):0})), edges=[];
  while(reached.size<objects.length){
    let next=-1;
    for(let i=0;i<objects.length;i++)if(!reached.has(i)&&(next<0||best[i].gap<best[next].gap))next=i;
    edges.push({from:objects[best[next].from].id,to:objects[next].id,footprintGap:round(best[next].gap)});reached.add(next);
    for(let j=0;j<objects.length;j++)if(!reached.has(j)&&gap(next,j)<best[j].gap)best[j]={from:next,gap:gap(next,j)};
  }
  edges.sort((a,b)=>b.footprintGap-a.footprintGap||a.from.localeCompare(b.from)||a.to.localeCompare(b.to));
  return {count:objects.length,nearest:nearest.slice(0,12),connectionGaps:edges.slice(0,8),largestConnectionGap:edges[0]?.footprintGap??null};
}
