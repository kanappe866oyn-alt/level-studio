import {readFile,writeFile} from 'node:fs/promises';
import {Box3,Vector3,BufferGeometry,Float32BufferAttribute,Matrix4,Quaternion,Euler} from 'three';
import {MeshBVH} from 'three-mesh-bvh';
import {loadGLBGeometry} from './load_glb_geometry.mjs';
import {boxesOverlap} from '../src/core/spatialGeometry.js';
const project=JSON.parse(await readFile('output/requested-town/desktop-details-studio-fitted/project.json','utf8')),cache=new Map();
async function model(variant){
 if(cache.has(variant))return cache.get(variant);
 const scene=await loadGLBGeometry(await readFile(`public/prop/${variant}.glb`)),bounds=new Box3().setFromObject(scene,true),size=bounds.getSize(new Vector3()),center=bounds.getCenter(new Vector3()),positions=[];
 scene.updateMatrixWorld(true);scene.traverse(o=>{if(!o.isMesh)return;const g=o.geometry,p=g.attributes.position;for(let i=0;i<(g.index?.count??p.count);i++){const v=new Vector3().fromBufferAttribute(p,g.index?g.index.getX(i):i).applyMatrix4(o.matrixWorld).sub(center).divide(size);positions.push(...v.toArray());}});
 const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(positions,3));geometry.boundsTree=new MeshBVH(geometry);const result={geometry,bvh:geometry.boundsTree};cache.set(variant,result);return result;
}
const matrix=o=>new Matrix4().compose(new Vector3(...o.pos),new Quaternion().setFromEuler(new Euler(...o.rot)),new Vector3(...o.size));
const reports=[];
for(const a of project.objects)for(const b of project.objects){
 if(a.id>=b.id||a.role!=='prop'||b.role!=='prop'||!boxesOverlap(a,b))continue;
 const A=await model(a.variant),B=await model(b.variant),transform=matrix(a).invert().multiply(matrix(b));
 reports.push({a:a.id,b:b.id,keys:[a.variant,b.variant],intersects:A.bvh.intersectsGeometry(B.geometry,transform)});
}
await writeFile('output/native-overlaps/mesh-probe.json',JSON.stringify(reports,null,2));console.log(JSON.stringify({boxes:reports.length,triangles:reports.filter(r=>r.intersects).length,pairs:reports.map(r=>({keys:r.keys,intersects:r.intersects})).filter((r,i,a)=>a.findIndex(s=>JSON.stringify(s)===JSON.stringify(r))===i)}));
