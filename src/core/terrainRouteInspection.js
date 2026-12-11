import { createSpatialWorld, surfaceTop, getBounds, isWalkable, WALKING } from './spatialGeometry.js';
import { advanceWalker } from './walkingPhysics.js';

// Validate the authored route itself, rather than only one point on the large
// terrain mesh. No temporary gameplay objects are added to the saved scene.
function blockersAt(objects, terrain, x, z) {
  const y = surfaceTop(terrain, x, z);
  if (!Number.isFinite(y)) return [];
  const candidates = objects.filter(o => o !== terrain && !isWalkable(o) && Array.isArray(o.pos) && Array.isArray(o.size)).filter(o => {
    const b = getBounds(o);
    const reach = WALKING.radius + 0.05;
    return x >= b.minX - reach && x <= b.maxX + reach && z >= b.minZ - reach && z <= b.maxZ + reach && o.pos[1] + o.size[1] / 2 > y + 0.05 && o.pos[1] - o.size[1] / 2 < y + WALKING.height;
  });
  // Markers (a room volume, a spawn) sit in the box but stop nobody: only an object whose removal clears the place is named.
  return candidates.filter(c => !createSpatialWorld(objects.filter(o => o !== c)).blocked(x, z, y));
}
export function inspectTerrainRoutes(objects, compilation) {
  const terrain=objects.find(o=>o.id==='__generated_terrain');
  const paths=compilation?.source?.paths;
  if(!terrain || !Array.isArray(paths))return {checked:0,issues:[]};
  const world=createSpatialWorld(objects),issues=[];
  const clear=(x,z)=>{const y=surfaceTop(terrain,x,z);return Number.isFinite(y)&&!world.blocked(x,z,y)&&!world.dangerous(x,z,y);};
  for(let index=0;index<paths.length;index++){
    const path=paths[index];let problem=false,where=null;
    for(let i=1;i<path.points.length&&!problem;i++){
      const a=path.points[i-1],b=path.points[i],length=Math.hypot(b.x-a.x,b.z-a.z);
      const count=Math.max(1,Math.ceil(length/.5)),nx=-(b.z-a.z)/length,nz=(b.x-a.x)/length;
      for(let n=0;n<=count&&!problem;n++)for(const side of [-1,0,1]){
        const offset=side*Math.max(0,path.width/2-.45),x=a.x+(b.x-a.x)*n/count+nx*offset,z=a.z+(b.z-a.z)*n/count+nz*offset;
        if(!clear(x,z)){problem=true;where={x,z};break;}
      }
    }
    for(const points of [path.points,[...path.points].reverse()]){
      if(problem)break;
      let state={x:points[0].x,z:points[0].z,y:surfaceTop(terrain,points[0].x,points[0].z),vy:0};
      for(let i=1;i<points.length&&!problem;i++){
        const a=points[i-1],b=points[i],count=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.08));
        for(let n=0;n<count;n++){
          state=advanceWalker(world,state,(b.x-a.x)/count,(b.z-a.z)/count,.016);
          const x=a.x+(b.x-a.x)*(n+1)/count,z=a.z+(b.z-a.z)*(n+1)/count;
          if(Math.hypot(state.x-x,state.z-z)>.18 || Math.abs(state.y-surfaceTop(terrain,x,z))>.65){problem=true;where={x,z};break;}
        }
      }
    }
    if(problem){
      const blockers=where?blockersAt(objects,terrain,where.x,where.z):[];
      const place=where?`（約x=${where.x.toFixed(1)}, z=${where.z.toFixed(1)}付近${blockers.length?`。そこに立っている物体: ${blockers.slice(0,3).map(o=>`${o.id}${o.name?` ${o.name}`:''}`).join('、')}。道の幅を空けるよう、この物体を動かすか道の経路を変えてください`:''}）`:'';
      issues.push(`地形の道${index+1}: 指定幅の閉塞、段差、または往復歩行できない箇所があります${place}。道と障害物・坂の接続を修正してください。`);
    }
  }
  return {checked:paths.length,issues};
}
