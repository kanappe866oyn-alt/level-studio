import {readFile,writeFile} from 'node:fs/promises';
import {Vector3} from 'three';
import {loadGLBGeometry} from './load_glb_geometry.mjs';
import {connectedGeometryBounds} from './native_overlap_geometry.mjs';
const reports=[];
for(const variant of [4,5,11,12,23,72]){
 const scene=await loadGLBGeometry(await readFile(`public/prop/${variant}.glb`));
 const parts=connectedGeometryBounds(scene).map(({name,bounds})=>({name,min:bounds.min.toArray(),size:bounds.getSize(new Vector3()).toArray()}));
 reports.push({variant,parts});console.log(JSON.stringify({variant,count:parts.length,parts:parts.slice(0,8)}));
}
await writeFile('output/native-overlaps/probe.json',JSON.stringify(reports,null,2));
