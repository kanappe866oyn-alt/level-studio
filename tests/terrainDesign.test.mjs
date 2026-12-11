import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { surfaceTop, createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const source = () => ({objects:[{id:'ground',role:'ground',type:'box',name:'地面',pos:[0,-.5,0],size:[48,1,40],rot:[0,0,0],variant:1}],terrainDesign:{enabled:true,baseHeight:0,material:'grass',hills:[{x:12,z:0,radius:14,rise:4}],pads:[{x:-12,z:0,width:6,depth:8,height:0},{x:12,z:0,width:6,depth:8,height:4}],paths:[{width:4,points:[{x:-12,z:0,height:0},{x:12,z:0,height:4}]}]}});

test('compact terrain yields real heights, flat pads and a bidirectionally walkable ramp',()=>{
  const draft=source(),before=structuredClone(draft),stage=compileTerrainDesign(draft),objects=validateObjects(stage.objects),terrain=objects.find(o=>o.role==='landform');
  assert.deepEqual(draft,before);
  assert.ok(Math.abs(surfaceTop(terrain,-12,0))<.001);
  assert.ok(Math.abs(surfaceTop(terrain,12,0)-4)<.001);
  assert.ok(Math.abs(surfaceTop(terrain,0,0)-2)<.001);
  const world=createSpatialWorld(objects);
  let state={x:-12,y:0,z:0,vy:0};
  for(let i=0;i<480;i++)state=advanceWalker(world,state,.05,0,.01);
  assert.ok(Math.abs(state.x-12)<.1);assert.ok(Math.abs(state.y-4)<.1);
  for(let i=0;i<480;i++)state=advanceWalker(world,state,-.05,0,.01);
  assert.ok(Math.abs(state.x+12)<.1);assert.ok(Math.abs(state.y)<.1);
  const imported=validateProjectImport(JSON.parse(JSON.stringify({objects,metadata:{game_mode:'free'}})),ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects.find(o=>o.role==='landform').terrainProfile,terrain.terrainProfile);
});
test('different terrain intentions change actual mesh, and flat designs stay flat',()=>{
  const a=source(),b=source();b.terrainDesign.hills=[{x:0,z:10,radius:8,rise:-3}];b.terrainDesign.pads=[];b.terrainDesign.paths=[];
  const ta=compileTerrainDesign(a).objects[1],tb=compileTerrainDesign(b).objects[1];
  assert.ok(surfaceTop(tb,0,10)<-2.9);assert.notDeepEqual(ta.terrainProfile.surfaceGrid,tb.terrainProfile.surfaceGrid);
  b.terrainDesign.enabled=false;assert.equal(compileTerrainDesign(b),b);
});

test('road points in a flat site inherit its height and preserve the original design',()=>{
  const draft=source();draft.terrainDesign.paths[0].points[1].height=2;
  const before=structuredClone(draft),compiled=compileTerrainDesign(draft);
  assert.ok(Math.abs(surfaceTop(compiled.objects[1],12,0)-4)<.001);
  assert.deepEqual(draft,before);
  assert.ok(compiled.terrainCompilation.gradeAdjustments.some(a=>a.fromHeight===2&&a.toHeight===4));
});

test('intermediate flat sites anchor road grades instead of preventing correction',()=>{
  const draft=source();draft.terrainDesign.pads=[{x:-15,z:0,width:4,depth:6,height:0},{x:0,z:0,width:4,depth:6,height:2},{x:15,z:0,width:4,depth:6,height:4}];
  draft.terrainDesign.paths=[{width:3,points:[{x:-15,z:0,height:0},{x:-10,z:0,height:1.9},{x:0,z:0,height:2},{x:10,z:0,height:2.1},{x:15,z:0,height:4}]}];
  const compiled=compileTerrainDesign(draft);
  for(const [x,h] of [[-15,0],[0,2],[15,4]])assert.ok(Math.abs(surfaceTop(compiled.objects[1],x,0)-h)<.001);
  assert.ok(compiled.terrainCompilation.gradeAdjustments.length);
});
test('steep ramps, conflicting crossings and malformed designs fail without fallback',()=>{
  const a=source();a.terrainDesign.paths[0].points[1].height=12;a.terrainDesign.pads[1].height=12;assert.throws(()=>compileTerrainDesign(a),/勾配/);
  const b=source();b.terrainDesign.pads.push({x:0,z:0,width:4,depth:4,height:8});assert.throws(()=>compileTerrainDesign(b),/標高が一致/);
  const c=source();c.terrainDesign.hills[0].rise=NaN;assert.throws(()=>compileTerrainDesign(c),/範囲外/);
});
test('review serialization excludes thousands of locally calculated heights',()=>{
  const stage=compileTerrainDesign(source());
  const compact=serializeSceneForAI(stage.objects,{compactTerrain:true});
  assert.ok(compact.length<2000);assert.ok(!compact.includes('"heights":'));assert.ok(serializeSceneForAI(stage.objects).includes('"heights":'));
});
import { generateFaithfulStage } from '../src/core/generationFidelity.js';
import { inspectDraft } from '../src/core/generationQuality.js';
test('normal generation compiles the AI design before validation and retains it for saving',async()=>{
 const draft=source();draft.design_rationale={overall_intent:'坂でつなぐ丘',key_decisions:[],tradeoffs:[]};
 const result=await generateFaithfulStage({request:'坂でつなぐ丘',theme:'',mode:'free',hasImage:false,signal:new AbortController().signal,
 requestBrief:async()=>({imageObservations:[],requirements:[],designGoals:[],spatialStrategy:'低地と丘を坂で接続',unsupported:[]}),requestDraft:async()=>draft,
 normalize:validateObjects,validateStage:(objects,raw)=>inspectDraft(objects,'free',{includeCollisions:false,includeNavigation:!raw}),basePrompt:''});
 assert.equal(result.design_rationale.terrain_compilation.version,1);
 assert.equal(result.design_rationale.generation_navigation.status,'checked');
 assert.ok(result.objects.some(o=>o.terrainProfile?.surfaceGrid));
});
import recorded from './fixtures/terrainAiReading.json' with { type: 'json' };
test('recorded real Gemini design assembles without another API call and keeps the four-metre hill',async()=>{
 const request='幅48m、奥行40m。西の低地と東の高さ4mの丘を、歩ける坂道でつなぐ。丘には平らな広場を作る。地面自体に起伏がある緑の公園。建物は不要。';
 const result=await generateFaithfulStage({request,theme:'自然公園',mode:'free',hasImage:false,signal:new AbortController().signal,
 requestBrief:async()=>recorded.brief,requestDraft:async()=>recorded.stage,normalize:validateObjects,
 validateStage:(objects,raw)=>inspectDraft(objects,'free',{includeCollisions:false,includeNavigation:!raw}),basePrompt:''});
 const terrain=result.objects.find(o=>o.role==='landform');
 assert.ok(Math.abs(surfaceTop(terrain,15,0)-4)<.001);
 // The road point that was a little off the 4 m plaza is reconciled exactly once, and the change is recorded with
 // its values before and after. The plaza's height, the route (x/z of every road point) and the width stay as authored.
 const regraded=result.design_rationale.generation_assembly.changes.filter(c=>c.kind==='roadRegradedNearPad');
 const snapped=result.design_rationale.terrain_compilation.gradeAdjustments;
 assert.equal(regraded.length+snapped.length,1);
 // here the road ends in the plaza, so the compile reconciles it (and records fromHeight/toHeight); the repair does not repeat it
 assert.equal(regraded.length,0);
 assert.ok(snapped[0].reason&&snapped[0].points.length,'the compile records the regrade of the road');
 const source=result.design_rationale.terrain_compilation.source;
 assert.deepEqual(source.pads.map(p=>p.height),recorded.stage.terrainDesign.pads.map(p=>p.height));
 const authored=recorded.stage.terrainDesign.paths[0].points.map(q=>`${q.x},${q.z}`);
 assert.ok(authored.every(point=>source.paths[0].points.map(q=>`${q.x},${q.z}`).includes(point)),'every authored road point keeps its place');
 assert.equal(source.paths[0].width,recorded.stage.terrainDesign.paths[0].width);
 assert.equal(result.design_rationale.generation_navigation.status,'checked');
 assert.ok(!result.objects.some(o=>o.role==='building'));
});

test('a river is cut as one continuous channel: the flat ground at a road end no longer dams it, while a road keeps its height',()=>{
  const water={id:'river',role:'water',type:'box',pos:[0,-1.9,0],size:[8,.2,64],rot:[0,0,0],supportId:'__generated_terrain'};
  const draft={objects:[{id:'ground',role:'ground',type:'box',name:'地面',pos:[0,-.5,0],size:[64,1,64],rot:[0,0,0],variant:1},water],terrainDesign:{enabled:true,baseHeight:0,material:'grass',hills:[],ridges:[{radius:10,points:[{x:0,z:-32,rise:-3},{x:0,z:32,rise:-3}]}],pads:[],
    paths:[{width:4,points:[{x:-28,z:0,height:1},{x:-6,z:0,height:1}]},{width:4,points:[{x:6,z:0,height:1},{x:28,z:0,height:1}]}]}};
  const terrain=compileTerrainDesign(structuredClone(draft)).objects.find(o=>o.id==='__generated_terrain');
  for(const z of [-12,-4,0,4,12])for(const x of [-3,0,3])assert.ok(surfaceTop(terrain,x,z)<-1.8-.3,`bed at (${x},${z}) is below the water`);
  assert.ok(Math.abs(surfaceTop(terrain,-6,0)-1)<.05,'the road end keeps its height');
  // a road that crosses the river is not cut away
  const ford=structuredClone(draft);ford.terrainDesign.paths=[{width:4,points:[{x:-28,z:0,height:1},{x:28,z:0,height:1}]}];
  const crossed=compileTerrainDesign(ford).objects.find(o=>o.id==='__generated_terrain');
  assert.ok(Math.abs(surfaceTop(crossed,0,0)-1)<.05);
});
