import { isNativeModelSupport, getModelInfo, modelSupportFraction } from './modelLibrary.js';
import { isWalkable, isUpright, surfaceTop, worldXZ, localXZ, boxesOverlap, getCollisionParts } from './spatialGeometry.js';

// Where a thing can be put on a support, in the words a repair can act on: its largest free rectangle in world coordinates and the height of
// the top. The top is rarely the whole footprint (something stands on part of it), so "outside the top" alone sends the AI to guess.
export function describeNativeSupportTop(support) {
  const triangles=getModelInfo(support?.role,support?.variant)?.supportTriangles;
  if(!triangles?.length||!Array.isArray(support.size))return null;
  const cell=.05,columns=Math.max(1,Math.round(support.size[0]/cell)),rows=Math.max(1,Math.round(support.size[2]/cell));
  const inside=(p,[a,b,c])=>{const d=(u,v,w)=>(u[0]-w[0])*(v[1]-w[1])-(v[0]-w[0])*(u[1]-w[1]);const d1=d(p,a,b),d2=d(p,b,c),d3=d(p,c,a);return !((d1<-1e-9||d2<-1e-9||d3<-1e-9)&&(d1>1e-9||d2>1e-9||d3>1e-9));};
  const grid=Array.from({length:rows},(_,r)=>Array.from({length:columns},(_,c)=>{const p=[((c+.5)/columns)-.5,((r+.5)/rows)-.5];return triangles.some(t=>inside(p,t));}));
  // the largest rectangle of free cells, by the histogram method
  const heights=new Array(columns).fill(0);let best=null;
  for(let r=0;r<rows;r++){
    for(let c=0;c<columns;c++)heights[c]=grid[r][c]?heights[c]+1:0;
    const stack=[];
    for(let c=0;c<=columns;c++){
      const h=c===columns?0:heights[c];let start=c;
      while(stack.length&&stack.at(-1).h>=h){const top=stack.pop();const area=top.h*(c-top.start);if(!best||area>best.area)best={area,c0:top.start,c1:c,r0:r-top.h+1,r1:r+1};start=top.start;}
      stack.push({h,start});
    }
  }
  if(!best||best.area===0)return null;
  const corners=[[best.c0,best.r0],[best.c1,best.r0],[best.c1,best.r1],[best.c0,best.r1]].map(([c,r])=>worldXZ(support,(c/columns-.5)*support.size[0],(r/rows-.5)*support.size[2]));
  const xs=corners.map(p=>p[0]),zs=corners.map(p=>p[1]),height=support.pos[1]-support.size[1]/2+support.size[1]*modelSupportFraction(support);
  const range=values=>`${Math.min(...values).toFixed(2)}〜${Math.max(...values).toFixed(2)}`;
  return `最も広く載せられる所は世界座標でx=${range(xs)}, z=${range(zs)}（天板の高さ${height.toFixed(2)}m。それ以外は何かが立っていて載せられない）`;
}

export function requiresNativeTabletop(object,request='') {
  const info=getModelInfo(object.role,object.variant);
  if(object.role!=='prop'||object.customModelUrl||object.surface||object.spatialAppearance?.moduleId==='direct_generation'||info?.category!=='desktop')return false;
  const aliases=[info.label,...(info.aliases||[])].filter(a=>a.length>1).map(a=>a.normalize('NFKC').toLowerCase());
  return String(request).normalize('NFKC').toLowerCase().split(/[。！？!?\n]/).some(clause=>{
    if(!/机上|天板.{0,12}(?:載|乗|置)|(?:机|デスク|テーブル)(?:の)?上(?:に|へ|の)/.test(clause)||/載せない|乗せない|置かない|不要|浮遊|浮か|吊り|吊る|ぶら下/.test(clause))return false;
    return aliases.some(alias=>{
      const at=clause.indexOf(alias);if(at<0)return false;
      const before=clause.slice(0,at),after=clause.slice(at+alias.length);
      return !/床(?:置き)?(?:の|に|へ)?$/.test(before)&&!/^(?:は|を)?床(?:に|へ)/.test(after);
    });
  });
}

export function inspectRequestedTabletopPlacement(objects,request) {
  const byId=new Map(objects.map(o=>[o.id,o]));
  return objects.filter(o=>requiresNativeTabletop(o,request)).flatMap(o=>isNativeModelSupport(byId.get(o.modelGrounding?.surfaceId)||{})?[]:[`${o.id}: 天板へ載せる指定の${getModelInfo(o.role,o.variant).label}が机に接地していません。床のsupportIdで代用せず、実際の机・テーブルのIDをsupportIdへ指定し、実物の天板の範囲へ収めてください。`]);
}

// A few centimetres of rounding at a desk edge must not drop a keyboard to the
// floor. Fit only a declared native tabletop, within 30 cm, preserving the model.
export function fitNativeModelSupport(object, support) {
  if (!isNativeModelSupport(support) || !isUpright(support) || !isUpright(object)) return null;
  const fits = o => [[0, 0], ...[-.5, .5].flatMap(u => [-.5, .5].map(v => [o.size[0] * u, o.size[2] * v]))].every(([u, v]) => Number.isFinite(surfaceTop(support, ...worldXZ(o, u, v))));
  if (fits(object)) return null;
  for (let distance = .02; distance <= .301; distance += .02) for (let i = 0; i < 16; i++) {
    const angle = i * Math.PI / 8 + support.rot[1], at = { ...object, pos: [object.pos[0] + Math.cos(angle) * distance, object.pos[1], object.pos[2] + Math.sin(angle) * distance] };
    if (fits(at)) return at.pos;
  }
  return null;
}

// A fixed-size model the AI turned by a free angle can hang over the edge of the top it stands on (a 0.71 m x 0.59 m book turned
// 30 degrees on a 0.77 m deep desk). Sliding up to 30 cm did not help, so it is turned the least to line up with the top's own
// axes (a multiple of 90 degrees from the support's turn) and slid the same way. Null when it already fits or nothing fits.
export function fitNativeModelSupportTurned(object, support) {
  if (!isNativeModelSupport(support) || !isUpright(support) || !isUpright(object)) return null;
  const fitsAt = o => [[0, 0], ...[-.5, .5].flatMap(u => [-.5, .5].map(v => [o.size[0] * u, o.size[2] * v]))].every(([u, v]) => Number.isFinite(surfaceTop(support, ...worldXZ(o, u, v))));
  if (fitsAt(object)) return null;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const yaws = [0, 1, 2, 3].map(k => wrap(support.rot[1] + k * Math.PI / 2)).sort((a, b) => Math.abs(wrap(a - object.rot[1])) - Math.abs(wrap(b - object.rot[1])));
  for (const yaw of yaws) {
    const turned = { ...object, rot: [object.rot[0], yaw, object.rot[2]] };
    const pos = fitsAt(turned) ? turned.pos : fitNativeModelSupport(turned, support);
    if (pos) return { pos: [...pos], rot: turned.rot };
  }
  return null;
}
export function inspectNativeModelPlacement(objects) {
  const byId = new Map(objects.map(o => [o.id, o]));
  const floorFurniture=objects.filter(o=>o.role==='prop'&&!o.modelGrounding&&!o.customModelUrl&&!o.attachment&&!o.surface&&!o.spatialAppearance&&isUpright(o)&&['seat','table','storage'].includes(getModelInfo(o.role,o.variant)?.category));
  const floors=objects.filter(o=>isWalkable(o)&&isUpright(o));
  const walls=objects.filter(o=>o.role==='wall'&&!o.customModelUrl&&isUpright(o)).flatMap(getCollisionParts);
  const floorIssues=floorFurniture.flatMap(o=>{
    const bottom=o.pos[1]-o.size[1]/2,atHeight=(floor,x,z)=>{const y=surfaceTop(floor,x,z);return Number.isFinite(y)&&Math.abs(y-bottom)<=.12;};
    // Floating/attached pieces have separate checks. Here the centre is already
    // on a floor, but the measured furniture body must not leave its support.
    if(!floors.some(f=>atHeight(f,o.pos[0],o.pos[2])))return [];
    const corners=[-.5,.5].flatMap(u=>[-.5,.5].map(v=>worldXZ(o,u*Math.max(0,o.size[0]-.04),v*Math.max(0,o.size[2]-.04))));
    const outside=!corners.every(([x,z])=>floors.some(f=>atHeight(f,x,z))),touching=walls.filter(w=>boxesOverlap({...o,size:o.size.map(n=>Math.max(.001,n-.04))},w));
    if(!outside&&!touching.length)return [];
    const floor=floors.find(f=>atHeight(f,o.pos[0],o.pos[2])),[x,z]=localXZ(floor,o.pos[0],o.pos[2]),angle=o.rot[1]-floor.rot[1],c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
    const hx=(o.size[0]*c+o.size[2]*s)/2,hz=(o.size[0]*s+o.size[2]*c)/2;
    return [`${o.id}: 家具の中心は床上ですが、${outside?'回転後の実寸の外縁が床からはみ出しています。':''}${touching.length?`壁 ${touching.map(w=>w.id).join(', ')} の近似形状と交差しています。`:''}世界XZ=[${o.pos[0].toFixed(3)},${o.pos[2].toFixed(3)}]、実寸=[${o.size[0].toFixed(3)},${o.size[2].toFixed(3)}]m。床 ${floor.id} のローカルXZ=[${x.toFixed(3)},${z.toFixed(3)}]に対し、家具中心を置ける床内の範囲はX=[${(-floor.size[0]/2+hx).toFixed(3)},${(floor.size[0]/2-hx).toFixed(3)}]、Z=[${(-floor.size[2]/2+hz).toFixed(3)},${(floor.size[2]/2-hz).toFixed(3)}]です。壁の厚みも空け、モデルを縮めず同じunit内の部材の張り出しと向きを読んで配置してください。`];
  });
  return [...floorIssues,...objects.filter(o => o.role === 'prop' && o.modelGrounding).flatMap(o => {
    const support = byId.get(o.modelGrounding.surfaceId);
    const top = support && support !== o && isUpright(support) && (isWalkable(support) || isNativeModelSupport(support)) ? surfaceTop(support, o.pos[0], o.pos[2]) : null;
    const contained = support && [[0, 0], ...[-.5, .5].flatMap(u => [-.5, .5].map(v => [o.size[0] * u, o.size[2] * v]))].every(([u, v]) => Number.isFinite(surfaceTop(support, ...worldXZ(o, u, v))));
    return contained && Number.isFinite(top) && Math.abs(o.pos[1] - o.size[1] / 2 - top) <= .02 ? [] : [`${o.id}: 指定した机・支持面に載っていません。回転後の物の四隅もsupportIdの天板の実在する部分へ収め、床やL字机の空いた角へ落とさないでください。`];
  })];
}
