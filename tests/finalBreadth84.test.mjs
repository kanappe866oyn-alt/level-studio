import test from 'node:test';
import assert from 'node:assert/strict';
import {inventory82} from '../tools/indoor_eval82.mjs';
import {FINAL_MODULES} from '../src/diorama/plans/courseFinal.js';
import {FINAL_COURSE_SHAPES} from '../src/diorama/plans/courseFinalShapes.js';
import {MODULES} from '../src/diorama/plans/course.js';
import {interpretRequest} from '../src/diorama/interpret.js';
import {readBlueprint,BLUEPRINT_SCHEMA,blueprintPrompt} from '../src/diorama/ai.js';
import {createStage,stageToObjects} from '../src/diorama/stage.js';
import {createRng} from '../src/diorama/rng.js';
import {resolveTheme} from '../src/diorama/themes.js';
import {walkSections73} from '../tools/athletic_walk73.mjs';
import {createFlowPlay} from '../src/diorama/flowPlay.js';
import {playClock,playFlow,touchedFloors,animState} from '../src/diorama/render/geometry.js';
import {createDioramaDynamics} from '../src/diorama/dynamics.js';
import {createSpatialWorld} from '../src/core/spatialGeometry.js';
import {generateDiorama} from '../src/diorama/generate.js';
import {walkRooms} from '../tools/diorama_room_walk.mjs';
import {flowStateObjects} from '../src/diorama/flow.js';
import {createDraftSnapshot,validateDraft} from '../src/core/draftStorage.js';
import {createEmptyLogs} from '../src/core/sampleProjects.js';

test('84: the unchanged inventory method reaches 1000 without counting obstacles twice',async()=>{
 // Water 87 adds one distinct requested course section. Keep the same
 // inventory method and never count it again as an independent mechanic.
 const inv=await inventory82();assert.ok(inv.total>=1000);assert.equal(inv.counts.modules,81);assert.equal(inv.counts.courseShapes,67);assert.equal(inv.counts.mechanics,12);
 assert.equal(inv.mechanicIds.some(id=>id.endsWith(':dive')),false);
 assert.equal(inv.mechanicIds.filter(id=>id.includes('lift')||id.includes('collapse')).length,0);
});

test('84: every addition is selected by Japanese words and plain AI strings, without growing enumerations',()=>{
 for(const [id,m]of Object.entries(FINAL_MODULES)){
  assert.ok(interpretRequest(`${m.name}のアスレチック`,{mode:'athletic'}).modules.includes(id),id);
  assert.ok(readBlueprint({mode:'athletic',modules:[m.name]}).modules.includes(id),id);
  assert.equal(readBlueprint({requirements:[{kind:'play',value:m.name,quote:m.name}]}).requirements[0].value,id);
 }
 for(const [id,s]of Object.entries(FINAL_COURSE_SHAPES)){
  assert.equal(interpretRequest(s.name,{mode:'athletic'}).layout,id,id);
  assert.equal(readBlueprint({mode:'athletic',layout:s.name}).layout,id,id);
 }
 assert.equal(BLUEPRINT_SCHEMA.properties.modules.items.enum,undefined);
 assert.equal(BLUEPRINT_SCHEMA.properties.flow.items.enum,undefined);
 assert.equal(BLUEPRINT_SCHEMA.properties.layout.enum,undefined);
 assert.deepEqual(readBlueprint({flow:['sequence','timed','pressure']}).flow,['sequence','timed','pressure']);
 assert.ok(blueprintPrompt('森を歩く').length<18000);
 assert.deepEqual(interpretRequest('ボウリング場の中を歩く',{mode:'free'}).modules,[]);
 for(const id of Object.keys(FINAL_COURSE_SHAPES))assert.ok(!blueprintPrompt('').includes(id));
});

test('84: each of the 49 colour-free modules is distinct and physically crossed at representative seed 7',()=>{
 const signatures=new Set(),theme=resolveTheme('toy_factory');
 for(const [id,m]of Object.entries(FINAL_MODULES)){
  const stage=createStage(theme,createRng(7),{seed:7});stage.piece(m.name,'terrain',k=>m.build(k,{theme,rng:createRng(7),base:2,short:true}));
  const sig=JSON.stringify(stage.pieces.map(p=>({parts:p.parts.map(({g,p,s,r,a})=>({g,p,s,r,a})),colliders:p.colliders,anims:p.anims})));
  assert.ok(!signatures.has(sig),id);signatures.add(sig);
  const r={objects:stageToObjects(stage,{stageId:id}),plan:{sectionLines:[{id,p0:[0,0],p1:[m.len,0],h0:0,h1:m.rise,native:true}]}};
  assert.ok(walkSections73(r).every(s=>s.ok),id);
 }
 assert.equal(signatures.size,49);
});

test('84: ordered switches reject wrong order, require all three, and reset cleanly',()=>{
 const controls=['a','b','c'],pieces=controls.map((id,order)=>({diorama:{flow:{id,role:'switch',kind:'sequence',opens:'door',order,controls,p:[order*4,0,0]}}}));
 pieces.push({diorama:{flow:{id:'door',role:'door',kind:'sequence',p:[16,0,0],controls}}});
 const play=createFlowPlay(pieces);play.reset();play.update([4,0,0],0);assert.deepEqual(play.snapshot().opened,[]);
 for(let i=0;i<3;i++){play.update([100,0,0],i+.1);play.update([i*4,0,0],i+.2);assert.equal(play.snapshot().opened.includes('door'),i===2);}
 play.reset();assert.deepEqual(play.snapshot().opened,[]);assert.deepEqual(play.snapshot().pressed,[]);
});

test('84: an expired pressure door blocks entry but always lets the player return from inside',()=>{
 const play=createFlowPlay([{diorama:{flow:{id:'plate',role:'switch',kind:'pressure',opens:'door',p:[0,0,0]}}},{diorama:{flow:{id:'door',role:'door',kind:'pressure',needs:'plate',p:[4,0,0],direction:[1,0],holdSeconds:3}}}]);
 play.reset();play.update([0,0,0],0);assert.ok(play.snapshot().opened.includes('door'));
 play.update([-10,0,0],4);assert.deepEqual(play.snapshot().opened,[]);
 play.update([3,0,0],4.1);assert.deepEqual(play.snapshot().opened,[]);
 play.update([5,0,0],4.2);assert.ok(play.snapshot().opened.includes('door'));play.reset();
});

test('84: a stepped-on floor falls after its delay and recovers; rendering and collisions agree',()=>{
 const theme=resolveTheme('toy_factory'),stage=createStage(theme,createRng(7),{seed:7}),m=MODULES.falling_floor;
 stage.piece('floor','terrain',k=>m.build(k,{theme,rng:createRng(7),base:2,short:true}));const objects=stageToObjects(stage,{stageId:'fall-test'});objects.push({...objects[0],id:'floor-copy',pos:objects[0].pos.map((v,i)=>v+(i===0?20:0))});const dyn=createDioramaDynamics(objects),world=createSpatialWorld(objects);
 dyn.restart(0);dyn.update(0);dyn.act({x:4,y:0,z:0,vy:0},1/60,0,world);assert.equal(touchedFloors.size,1);
 const c=dyn.current().find(c=>c.anim.type==='collapse');assert.ok(c.active);dyn.update(2);const fallen=dyn.current().find(d=>d.id===c.id);
 assert.equal(fallen.active,false);assert.equal(animState(c.anim,2).active,false);assert.ok(dyn.current().filter(d=>d.id.startsWith('floor-copy')).every(d=>d.active));dyn.update(4.1);assert.ok(dyn.current().find(d=>d.id===c.id).active);dyn.stop();assert.equal(touchedFloors.size,0);
});

test('84: free and FPS play can visit both ends of a working lift without losing main routes',()=>{
 for(const mode of ['free','fps']){
  const r=generateDiorama({text:'リフトのある基地',mode,seed:7});assert.deepEqual(r.report.checks.filter(c=>!c.ok),[]);
  assert.ok(r.report.playAreas.placed.includes('lift'),mode);assert.ok(walkRooms(r).every(s=>s.ok),mode);
  // (2026-12-17, final check) the stage as the editor keeps it (no validateObjects) is autosaved and read back:
  // the play bounds once had a height of 0, which autosave and project files refuse
  const snapshot=createDraftSnapshot({objects:r.objects,logs:createEmptyLogs(),metadata:{game_mode:mode==='fps'?'combat':'free',theme:'',design_rationale:null},aiReview:null},{inputText:'リフトのある基地',dummyPos:[0,0,0],showDummy:true,isPartialEdit:false});
  assert.doesNotThrow(()=>validateDraft({id:'doc',savedAt:new Date().toISOString(),...snapshot}),mode);
 }
 playClock.start=null;playFlow.at.clear();
});

test('84: requested storeys, basement and roof remain reachable in FPS and the indoor stair course',()=>{
 const text='地下2階と屋上のある3階建てのホテルの中。鍵を探して扉を開ける';
 assert.equal(readBlueprint({mode:'athletic',layout:'階を巡る屋内コース'}).layout,'indoor_stairs');
 for(const mode of ['fps','athletic']){
  const r=generateDiorama({text,mode,seed:7});assert.deepEqual(r.report.checks.filter(c=>!c.ok),[]);
  assert.equal(r.report.metrics.basement,2);assert.ok(r.report.metrics.roofDeck);
  assert.ok(r.report.flow?.steps.some(s=>s.kind==='key'));assert.equal(r.report.fidelity.missed,0);
  const open=new Set(r.objects.flatMap(o=>o.diorama?.flow?.id?[o.diorama.flow.id]:[]));
  // All rooms in the open-door state, with the same collision and step physics.
  const objects=flowStateObjects(r.objects,{open,doors:true,bridges:false});
  assert.ok(walkRooms({...r,objects}).every(s=>s.ok),mode);
 }
});

test('84: ordered outdoor places keep their named districts and physical walking legs in both non-course modes',()=>{
 const text='砂丘の基地から水場と廃墟へ、遮蔽物と高い道を使って回り込む対戦';
 for(const mode of ['free','fps']){
  const r=generateDiorama({text,mode,seed:7});assert.deepEqual(r.report.checks.filter(c=>!c.ok),[]);
  assert.ok(r.report.checks.find(c=>c.id==='requestedOrder')?.ok);assert.equal(r.report.fidelity.unknown,0);
  assert.equal(r.report.fidelity.missed,0);assert.ok(walkRooms(r).every(s=>s.ok));
  assert.ok(r.objects.some(o=>o.name.includes('水場の順路の目印')));
 }
});
