import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { inspectTerrainRoutes } from '../src/core/terrainRouteInspection.js';
const stage=()=>compileTerrainDesign({objects:[{id:'g',role:'ground',type:'box',pos:[0,-.5,0],size:[40,1,32],rot:[0,0,0]}],terrainDesign:{enabled:true,baseHeight:0,material:'grass',hills:[],pads:[],paths:[{width:4,points:[{x:-12,z:0,height:0},{x:12,z:0,height:4}]}]}});
const box=(id,role,pos,size)=>({id,role,type:'box',pos,size,rot:[0,0,0],variant:1});
test('the entire terrain route is traversed both ways, independently of gameplay markers',()=>{
 const s=stage();assert.deepEqual(inspectTerrainRoutes(s.objects,s.terrainCompilation),{checked:1,issues:[]});
});
test('a wall anywhere along the route cannot pass the single-surface navigation check',()=>{
 const s=stage();s.objects.push(box('wall','wall',[4,4,0],[1,5,6]));
 assert.equal(inspectTerrainRoutes(s.objects,s.terrainCompilation).issues.length,1);
});
test('side obstruction rejects insufficient road width even if the centre is open',()=>{
 const s=stage();s.objects.push(box('wall','wall',[4,4,1.7],[1,5,.6]));
 assert.equal(inspectTerrainRoutes(s.objects,s.terrainCompilation).issues.length,1);
});
test('an overhead bridge preserves the lower route only with sufficient headroom',()=>{
 const s=stage();const high=box('bridge','bridge',[0,6,0],[4,.5,10]);
 assert.equal(inspectTerrainRoutes([...s.objects,high],s.terrainCompilation).issues.length,0);
 assert.equal(inspectTerrainRoutes([...s.objects,{...high,pos:[0,3,0]}],s.terrainCompilation).issues.length,1);
});
