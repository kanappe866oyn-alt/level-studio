import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { generatedPlacementIssues } from '../src/core/generatedStageInspection.js';
import { validateObjects } from '../src/core/rules.js';
import { surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const source = (variant=1,yaw=0) => ({objects:[
 {id:'g',role:'ground',name:'地面',type:'box',pos:[0,-.5,0],size:[64,1,64],rot:[0,0,0]},
 {id:'house',role:'building',name:'丘の建物',type:'box',pos:[12,5,8],size:[2,2,2],rot:[0,yaw,0],variant,supportId:'__generated_terrain'}
],terrainDesign:{enabled:true,baseHeight:0,material:'grass',hills:[{x:16,z:4,radius:28,rise:6}],pads:[{x:12,z:8,width:2,depth:2,height:4}],paths:[{width:4,points:[{x:-24,z:-14,height:0},{x:24,z:-14,height:0}]}]}});
const assemble = draft => {const c=compileTerrainDesign(draft);const a=assembleGeneration(c.objects,validateObjects(c.objects),{requirements:[]});assert.deepEqual(a.issues,[]);return {c,objects:validateObjects(a.objects)};};

test('real building dimensions and rotations reserve a complete level footprint',()=>{
 for(const variant of [1,2,3])for(const yaw of [0,Math.PI/4]){
  const draft=source(variant,yaw),before=structuredClone(draft),{c,objects}=assemble(draft),house=objects.find(o=>o.id==='house'),terrain=objects.find(o=>o.role==='landform');
  assert.deepEqual(draft,before);assert.deepEqual(house.size,getModelDefault('building',variant).size);
  for(const u of [-.5,0,.5])for(const v of [-.5,0,.5]){const [x,z]=worldXZ(house,u*house.size[0],v*house.size[2]);assert.ok(Math.abs(surfaceTop(terrain,x,z)-4)<.001);}
  assert.deepEqual(generatedPlacementIssues(objects),[]);
  assert.equal(c.terrainCompilation.buildingSites[0].height,4);
  const saved=validateProjectImport(JSON.parse(JSON.stringify({objects,metadata:{game_mode:'free'}})),ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
  assert.deepEqual(saved.objects.find(o=>o.id==='house').size,house.size);
 }
});
test('centre-only grounding no longer accepts floating building corners',()=>{
 const draft=source();draft.objects=draft.objects.filter(o=>o.role!=='building');draft.terrainDesign.pads=[];
 const terrain=compileTerrainDesign(draft).objects.find(o=>o.role==='landform');
 const y=surfaceTop(terrain,12,8),house={...source().objects[1],size:[8,6,8],pos:[12,y+3,8]};
 assert.ok(generatedPlacementIssues([terrain,house]).some(s=>s.includes('底面全体')));
});
test('a building cannot erase a route crossing its footprint or exceed the terrain boundary',()=>{
 // A road through the footprint is cleared by sliding the building aside when there is room.
 const crossing=source();crossing.terrainDesign.paths=[{width:4,points:[{x:-24,z:8,height:4},{x:24,z:8,height:4}]}];
 const slid=compileTerrainDesign(crossing).terrainCompilation.buildingSites.find(site=>site.shifted);
 assert.ok(slid&&slid.shifted.distance<=10);
 // With no room anywhere, it is still refused rather than erasing the route.
 const blocked=source();blocked.terrainDesign.paths=[-24,0,24].map(z=>({width:12,points:[{x:-24,z,height:4},{x:24,z,height:4}]}));
 assert.throws(()=>compileTerrainDesign(blocked),/道を塞/);
 const outside=source();outside.objects[1].pos[0]=29;
 assert.throws(()=>compileTerrainDesign(outside),/地形の外/);
});
test('models supported by a bridge are not flattened into the terrain',()=>{
 const draft=source();draft.objects[1].supportId='bridge';
 assert.deepEqual(compileTerrainDesign(draft).terrainCompilation.buildingSites,[]);
});
