import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assembleGeneration,finishGenerationSurfaces} from '../src/core/generationAssembly.js';
import {validateObjects,SEMANTIC_PREFABS,MODE_CONFIG} from '../src/core/rules.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {inspectGeneratedNavigation} from '../src/core/generatedStageInspection.js';
const b=(id,role,pos,size,extra={})=>({id,role,pos,size,rot:[0,0,0],type:'box',variant:1,...extra});
const ground=b('g','ground',[0,-.5,0],[36,1,30]);
test('relational assembly connects rotated upper landings and measured models on every side',()=>{
 for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  const roof=b('roof','platform',[0,3,0],[8,.4,8],{surfaceY:3,rot:[0,angle,0]});
  const stairs=b('s','climb',[Math.sin(angle)*-7,1.5,Math.cos(angle)*-7],[3,3,6],{stairFrom:'g',stairTo:'roof'});
  const tree=b('t','tree',[0,9,0],[2,2,2],{supportId:'roof'});
  const raw=[ground,roof,stairs,tree], copy=JSON.stringify(raw);
  const assembled=assembleGeneration(raw,validateObjects(raw),{requirements:[]});
  assert.deepEqual(assembled.issues,[]);
  assert.equal(JSON.stringify(raw),copy);
  const upper=assembled.objects.find(o=>o.id==='roof'),plant=assembled.objects.find(o=>o.id==='t');
  assert.equal(upper.pos[1]+upper.size[1]/2,3);
  assert.ok(Math.abs(plant.pos[1]-plant.size[1]/2-3)<1e-8);
  // Tree is omitted in this navigation assertion because its actual canopy box
  // occupies most of this small test roof; grounding is tested independently.
  assert.deepEqual(inspectGeneratedNavigation(assembled.objects.filter(o=>o.id!=='t')).issues,[]);
 }
});
test('invalid support references fail instead of inventing supports; a stair that names no real floor is taken out (the old failure returns with the local repairs off)',()=>{
 const raw=[ground,b('t','tree',[30,2,0],[2,4,2],{supportId:'g'}),b('s','climb',[0,1,0],[3,2,4],{stairFrom:'g',stairTo:'missing'})];
 const out=assembleGeneration(raw,validateObjects(raw),{requirements:[]});
 assert.equal(out.issues.length,1,'the tree with no floor under it still fails');
 assert.ok(out.changes.some(c=>c.kind==='unusableStairDropped'&&c.id==='s'));
 assert.ok(!out.objects.some(o=>o.id==='s'));
 process.env.LEVEL_STUDIO_NO_LOCAL_REPAIR='1';
 try{assert.equal(assembleGeneration(raw,validateObjects(raw),{requirements:[]}).issues.length,2);}finally{delete process.env.LEVEL_STUDIO_NO_LOCAL_REPAIR;}
});
test('cosmetic floor model is replaced by a matching solid and survives save, import and normalization',()=>{
 const scene=finishGenerationSurfaces(validateObjects([ground,b('roof','platform',[0,2.8,4],[6,.4,4]),b('stairs','climb',[0,1.5,-1],[3,3,6])]));
 assert.equal(scene.find(o=>o.id==='roof').spatialAppearance.surface,'paving');
 const imported=validateProjectImport(JSON.parse(JSON.stringify({objects:scene,metadata:{game_mode:'free'}})),SEMANTIC_PREFABS,MODE_CONFIG).objects;
 assert.deepEqual(validateObjects(imported),scene);
 assert.deepEqual(inspectGeneratedNavigation(imported).issues,[]);
});
test('a reachable roof does not excuse an unrelated disconnected staircase',()=>{
 const raw=[ground,b('roof','platform',[0,2.8,4],[6,.4,4]),b('good','climb',[0,1.5,-1],[3,3,6]),b('broken','climb',[10,1.5,-1],[3,3,6])];
 assert.ok(inspectGeneratedNavigation(raw).issues.some(s=>s.includes('broken')&&s.includes('上端')));
});
test('stair opening repairs a wall without destroying its two sides or changing counted walls',()=>{
 const raw=[ground,b('roof','platform',[8,2.8,0],[6,.4,8],{surfaceY:3}),b('s','climb',[4,1.5,0],[3,3,6],{stairFrom:'g',stairTo:'roof'}),b('wall','wall',[5,2,0],[.5,4,20])];
 const result=assembleGeneration(raw,validateObjects(raw),{requirements:[]});
 assert.equal(result.objects.filter(o=>o.id==='wall'||o.id.startsWith('wall_opening')).length,2);
 assert.deepEqual(inspectGeneratedNavigation(result.objects).issues,[]);
 const counted=assembleGeneration(raw,validateObjects(raw),{requirements:[{kind:'count',role:'wall',value:1}]});
 assert.equal(counted.objects.filter(o=>o.role==='wall').length,1);
 assert.ok(inspectGeneratedNavigation(counted.objects).issues.length>0);
});
test('explicit floating intent is not silently grounded or given supporting columns',()=>{
 const raw=[ground,b('t','tree',[8,3,0],[2,4,2]),b('roof','platform',[0,3,0],[6,.4,4])];
 const result=assembleGeneration(raw,raw,{requirements:[]},{allowFloating:true});
 assert.deepEqual(result.objects,raw);
});

test('a bridge over a cut river is level with its banks and the river is as deep as its bed, so the channel is not standable',async()=>{
 const {compileTerrainDesign}=await import('../src/core/terrainDesign.js');
 const {surfaceTop,createSpatialWorld}=await import('../src/core/spatialGeometry.js');
 const draft={objects:[b('g','ground',[0,-.5,0],[64,1,64]),b('river','water',[0,-1.9,0],[8,.2,64],{supportId:'__generated_terrain'}),b('bridge','bridge',[0,0,0],[12,.8,4],{supportId:'__generated_terrain'})],
  terrainDesign:{enabled:true,baseHeight:0,material:'grass',hills:[],ridges:[{radius:10,points:[{x:0,z:-32,rise:-3},{x:0,z:32,rise:-3}]}],pads:[],paths:[{width:4,points:[{x:-28,z:0,height:1},{x:-6,z:0,height:1}]},{width:4,points:[{x:6,z:0,height:1},{x:28,z:0,height:1}]}]}};
 const raw=compileTerrainDesign(draft),out=assembleGeneration(raw.objects,validateObjects(raw.objects),{requirements:[]},{});
 assert.deepEqual(out.issues,[]);
 const objects=validateObjects(out.objects),bridge=objects.find(o=>o.id==='bridge'),river=objects.find(o=>o.id==='river'),terrain=objects.find(o=>o.id==='__generated_terrain');
 assert.ok(Math.abs(bridge.pos[1]+bridge.size[1]/2-1)<.06,'bridge top equals the bank height');
 assert.ok(river.pos[1]-river.size[1]/2<=surfaceTop(terrain,0,0)+.01,'the water reaches the bed');
 assert.ok(Math.abs(river.pos[1]+river.size[1]/2-(-1.8))<1e-6,'the water surface is unchanged');
 assert.ok(createSpatialWorld(objects).dangerous(0,10,surfaceTop(terrain,0,10)+.05));
 assert.ok(out.changes.some(c=>/川底/.test(c.reason))&&out.changes.some(c=>/橋/.test(c.reason)));
});

test('a bridge drawn lying along the river, inside the water, is turned across it; one already across is left alone',()=>{
 const river=b('river','water',[0,0,0],[8,.5,64],{supportId:'g'});
 const along=assembleGeneration([b('g','ground',[0,-.5,0],[64,1,64]),river,b('br','bridge',[0,1,0],[6,.8,14],{surfaceY:1.4})],validateObjects([b('g','ground',[0,-.5,0],[64,1,64]),river,b('br','bridge',[0,1,0],[6,.8,14],{surfaceY:1.4})]),{requirements:[]},{});
 assert.deepEqual(along.objects.find(o=>o.id==='br').size,[14,.8,6]);
 const across=validateObjects([b('g','ground',[0,-.5,0],[64,1,64]),river,b('br','bridge',[0,1,0],[14,.8,6],{surfaceY:1.4})]);
 assert.deepEqual(assembleGeneration(across,across,{requirements:[]},{}).objects.find(o=>o.id==='br').size,[14,.8,6]);
});

test('a tower drawn as a small pillar is reported (the model is 14 m tall), a real tower is not, and a cover pillar is fine', () => {
 const run = obj => { const all = [b('g', 'ground', [0, -.5, 0], [36, 1, 30]), obj]; return assembleGeneration(all, validateObjects(all), { requirements: [] }, {}).issues; };
 assert.match(run(b('pillar', 'tower', [4, 1.5, 4], [1.5, 3, 1.5]))[0], /pillar: towerは実寸固定/);
 assert.deepEqual(run(b('real', 'tower', [4, 7, 4], [4.3, 14.6, 7.3])), []);
 assert.deepEqual(run(b('post', 'cover', [4, 1.25, 4], [1.2, 2.5, 1.2], { variant: 2 })), []);
});
