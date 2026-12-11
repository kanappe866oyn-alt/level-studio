// Derive collision-review geometry from the distributed GLBs. Never edit GLBs.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Box3,Vector3} from 'three';
import LIBRARY from '../src/data/model_library.json' with {type:'json'};
import {loadGLBGeometry} from './load_glb_geometry.mjs';
import {measureVisibleModel} from '../src/core/modelSizing.js';
const records={};
for(const [key,info]of Object.entries(LIBRARY)){
 // The nature kit's props (tent, campfire ring, signboard...) sit among the plants and trees; its plants, trees and rocks are not reviewed as meshes.
 // The world sets' buildings, trees and the like are judged by their boxes; nativeModelOverlap.js reads only props and vehicles.
 if(!['furniture','desktop-details','claude-originals','shrine-set','scene-set','town-set'].includes(info.pack)&&!(info.pack==='nature'&&key.startsWith('prop/'))&&!(/^world-set-\d+$/.test(info.pack)&&['prop','vehicle'].includes(key.split('/')[0])))continue;
 const bytes=await readFile(`public/${key}.glb`),hash=createHash('sha256').update(bytes).digest('hex');if(hash!==info.sha256)throw Error(`Unreviewed model bytes: ${key}`);
 const scene=await loadGLBGeometry(bytes),measured=measureVisibleModel(scene);
 if(!measured)throw Error(`Invalid model bounds: ${key}`);
 const size=new Vector3(...measured.size),center=new Vector3(...measured.center);
 const positions=[],vertices=new Map(),parent=[],triangles=[];
 const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
 const add=p=>{const values=p.toArray().map(v=>+v.toFixed(6)),key=values.join(',');if(!vertices.has(key)){const i=positions.length/3;vertices.set(key,i);positions.push(...values);parent.push(i);}return vertices.get(key);};
 scene.updateMatrixWorld(true);scene.traverseVisible(o=>{
  if(!o.isMesh||o.name.includes('Collider_Stairs'))return;
  const g=o.geometry,p=g.attributes.position;
  for(let i=0;i<(g.index?.count??p.count);i+=3){
   const ids=[0,1,2].map(k=>add(new Vector3().fromBufferAttribute(p,g.index?g.index.getX(i+k):i+k).applyMatrix4(o.matrixWorld).sub(center).divide(size)));
   if(new Set(ids).size<3)continue;triangles.push(ids);for(const j of ids.slice(1))parent[root(j)]=root(ids[0]);
  }
 });
 const groups=new Map();for(const tri of triangles){const r=root(tri[0]);if(!groups.has(r))groups.set(r,[]);groups.get(r).push(tri);}
 const index=[],components=[];
 for(const tris of groups.values()){
  const edges=new Map(),offset=index.length;
  for(const tri of tris){index.push(...tri);for(let k=0;k<3;k++){const a=tri[k],b=tri[(k+1)%3],edge=a<b?`${a}:${b}`:`${b}:${a}`;edges.set(edge,(edges.get(edge)||0)+1);}}
  const partBounds=new Box3();for(const tri of tris)for(const i of tri)partBounds.expandByPoint(new Vector3(...positions.slice(i*3,i*3+3)));
  components.push({offset,count:index.length-offset,closed:[...edges.values()].every(n=>n===2),min:partBounds.min.toArray(),max:partBounds.max.toArray()});
 }
 records[key]={sha256:hash,positions,index,components};
 scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();[].concat(o.material).forEach(m=>m.dispose());}});
}
await writeFile('src/data/native_overlap_geometry.json',JSON.stringify(records));
await writeFile('output/native-overlaps/geometry-report.json',JSON.stringify(Object.entries(records).map(([key,r])=>({key,triangles:r.index.length/3,vertices:r.positions.length/3,components:r.components.length,openComponents:r.components.filter(c=>!c.closed).length})),null,2));
console.log(JSON.stringify({models:Object.keys(records).length,bytes:Buffer.byteLength(JSON.stringify(records)),closed:Object.values(records).filter(r=>r.components.every(c=>c.closed)).length}));
