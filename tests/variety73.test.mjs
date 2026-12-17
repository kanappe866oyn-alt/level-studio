import test from 'node:test';
import assert from 'node:assert/strict';
import {THEMES,resolveTheme} from '../src/diorama/themes.js';
import {LAYOUTS} from '../src/diorama/layouts.js';
import {SHAPES,readSkeletonLocal,readSkeleton} from '../src/diorama/skeleton.js';
import {VARIETY_SHAPES} from '../src/diorama/varietyShapes.js';
import {EXTRA_MODULES} from '../src/diorama/plans/courseVariety.js';
import {MODULES,COURSE_SHAPES} from '../src/diorama/plans/course.js';
import {generateDiorama} from '../src/diorama/generate.js';
import {interpretRequest} from '../src/diorama/interpret.js';
import {createStage,stageToObjects} from '../src/diorama/stage.js';
import {createRng} from '../src/diorama/rng.js';
import {walkSections73} from '../tools/athletic_walk73.mjs';
import {createDioramaDynamics} from '../src/diorama/dynamics.js';
import {createSpatialWorld} from '../src/core/spatialGeometry.js';
import {walkConnections73} from '../tools/athletic_connections73.mjs';
import {walkRooms} from '../tools/diorama_room_walk.mjs';
import {enterableBuilding} from '../src/diorama/enterable.js';
import fs from 'node:fs';
import {EXTRA_COURSE_SHAPES} from '../src/diorama/plans/courseShapesVariety.js';

test('chapter 73 expands actual registries by at least 1.5 times in every mode',()=>{
 assert.ok(Object.keys(THEMES).length>=48);
 for(const [mode,old] of [['free',19],['fps',16],['athletic',16]])assert.ok(Object.keys(LAYOUTS[mode]).length>=Math.ceil(old*1.5));
 assert.ok(SHAPES.length-1>=25);assert.ok(Object.keys(MODULES).length>=31);assert.ok(Object.keys(COURSE_SHAPES).length>=26);
});

test('allocation-free floor selection preserves layered floors and boundary clearance at 6000 positions',()=>{
 for(let seed=1;seed<=30;seed++){
  const t=resolveTheme('toy_factory'),rng=createRng(seed),s=createStage(t,rng,{seed});
  s.piece('lower','terrain',k=>k.floor([0,-.2,0],[20,.4,20],t.path));
  s.piece('upper','terrain',k=>{k.floor([3,2.2,0],[8,.4,8],t.path);k.solid([0,1,0],[.3,2,8],t.wall[0]);});
  const world=createSpatialWorld(stageToObjects(s,{stageId:`floor${seed}`,title:'floor'}));
  for(let i=0;i<200;i++){
   const x=rng.range(-9,9),z=rng.range(-9,9),y=rng.range(-1,6),rise=rng.range(0,.6);
   const expected=Math.max(-Infinity,...world.heights(x,z).filter(h=>h<=y+rise+1e-5&&!world.blocked(x,z,h)));
   assert.equal(world.floor(x,z,y,rise),expected,`${seed} ${i}`);
  }
 }
});
test('all added worlds and structures are usable through local words in all modes',()=>{
 for(const [id,t] of Object.entries(THEMES).filter(([,t])=>t.family))for(const mode of ['free','fps','athletic'])assert.equal(interpretRequest(t.keywords[0],{mode}).themeId,id);
 for(const [id,d] of Object.entries(VARIETY_SHAPES))assert.equal(readSkeletonLocal(d.words[0]).shape,id);
 const parsed=readSkeleton({shape:'comb',areas:[{role:'森',x:999,z:999}],x:999,z:999});
 assert.equal(parsed.x,undefined);assert.equal(parsed.areas[0].x,undefined);
});
test('every new module is crossed with real physics, in 30 seeded worlds',()=>{
 for(let seed=1;seed<=30;seed++)for(const [id,m] of Object.entries(EXTRA_MODULES)){
  const theme=resolveTheme(seed%2?'toy_factory':'forest_village'),rng=createRng(seed),s=createStage(theme,rng,{seed});
  const ry=seed%4*Math.PI/2;
  s.piece(id,'section',k=>k.at(0,0,0,ry,kk=>m.build(kk,{theme,rng,base:1.2,short:false})));
  s.piece('landings','terrain',k=>k.at(0,0,0,ry,kk=>{kk.floor([-2.5,-.2,0],[5,.4,6],theme.path);kk.floor([m.len+2.5,m.rise-.2,0],[5,.4,6],theme.path);}));
  const result={objects:stageToObjects(s,{stageId:`test${seed}${id}`,title:id}),plan:{sectionLines:[{id,p0:[0,0],p1:[m.len*Math.cos(ry),-m.len*Math.sin(ry)],h0:0,h1:m.rise}]}};
  assert.ok(walkSections73(result).every(x=>x.ok),`${id} seed ${seed}`);
 }
});

test('sampling a future moving platform never changes the current platform or its carry distance',()=>{
 const theme=resolveTheme('toy_factory'),rng=createRng(12),stage=createStage(theme,rng,{seed:12});
 stage.piece('mover','section',k=>MODULES.mover.build(k,{theme,rng,base:1.2,short:false}));
 const objects=stageToObjects(stage,{stageId:'sample73',title:'sample'}),a=createDioramaDynamics(objects),b=createDioramaDynamics(objects),world=createSpatialWorld(objects);
 const live=a.wrap(world);
 a.update(0);b.update(0);a.update(.1);b.update(.1);
 const platform=a.current()[0];
 assert.ok(Math.abs(live.floor(platform.pos[0],platform.pos[2],0))<1e-9,'a world wrapped before update sees the live platform');
 const before=JSON.stringify(a.current());a.sample(.9,world);a.sample(1.2,world);
 assert.equal(JSON.stringify(a.current()),before);
 const c=a.current()[0],state={x:c.pos[0],y:c.pos[1]+c.size[1]/2,z:c.pos[2],vy:0};
 assert.deepEqual(a.act(state,.1,.1,world),b.act(state,.1,.1,world));
});

test('actual obstacle crossings must connect from the start all the way to the goal',()=>{
 const theme=resolveTheme('forest_village'),rng=createRng(7),stage=createStage(theme,rng,{seed:7}),m=MODULES.broadjump;
 stage.piece('jump','section',k=>m.build(k,{theme,rng,base:1.2,short:false}));
 stage.piece('entry','terrain',k=>k.floor([-2, -.2,0],[4,.4,5],theme.path));
 stage.piece('exit','terrain',k=>k.floor([m.len+2,m.rise-.2,0],[4,.4,5],theme.path));
 stage.piece('isolated','terrain',k=>k.floor([-12,-.2,0],[3,.4,5],theme.path));
 const result={objects:stageToObjects(stage,{stageId:'connect73',title:'connect'}),report:{playStart:[-2,0,0]},
  plan:{sectionLines:[{id:'broadjump',p0:[0,0],p1:[m.len,0],h0:0,h1:m.rise,native:true}],districts:[{id:'goal',p:[m.len+2,m.rise,0]}]}};
 const sections=walkSections73(result);assert.ok(sections.every(s=>s.ok));
 assert.ok(walkConnections73(result,sections).ok);
 result.report.playStart=[-12,0,0];
 assert.equal(walkConnections73(result,sections).ok,false);
});
test('course order and count vary across 30 seeds, with progressively harder sections and rest',()=>{
 const sequences=new Set(),counts=new Set(),used=new Set();let rest=0,early=0,late=0;
 for(let seed=1;seed<=30;seed++){
  const r=generateDiorama({text:'周回コースのアスレチック',mode:'athletic',seed});
  assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`seed ${seed}`);
  const modules=r.report.course.modules;sequences.add(modules.join(','));counts.add(modules.length);modules.forEach(id=>used.add(id));
  rest+=modules.includes('rest')?1:0;
  early+=modules.slice(0,3).reduce((s,id)=>s+MODULES[id].level,0)/3;
  late+=modules.filter(id=>id!=='rest').slice(-3).reduce((s,id)=>s+MODULES[id].level,0)/3;
 }
 assert.ok(sequences.size>=28);assert.ok(counts.size>=4);assert.ok(used.size>=20);assert.ok(rest>=15);assert.ok(late>early);
});
test('new structural families pass the normal checks in free and FPS modes',()=>{
 for(const mode of ['free','fps'])for(const shape of Object.keys(VARIETY_SHAPES))for(const seed of VARIETY_SHAPES[shape].outdoor?[7]:[1,2,3]){
  const r=generateDiorama({text:'新しい場所',mode,seed,layout:'assembled',blueprint:{mode,skeleton:{shape,areas:[]}}});
  assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`${mode} ${shape} ${seed}`);
 }
});

test('new worlds on forest and walled native maps retain all walked places across 40 seeds',()=>{
 for(let seed=1;seed<=40;seed++)for(const [layout,themeId] of [['forest','crystal_cavern'],['walled','clockwork_city']]){
  const r=generateDiorama({text:'x',mode:'free',layout,themeId,seed});
  assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`${layout} ${seed}`);
  assert.deepEqual(walkRooms(r).filter(c=>!c.ok),[],`${layout} ${seed}`);
 }
});

test('bamboo battlefields and cave courses retain the requested scenery over 10 seeds each',()=>{
 for(let seed=1;seed<=10;seed++)for(const [text,mode,tag] of [['竹林の中の細い道で、隠れながら撃ち合う','fps','bamboo'],['宝箱を開けながら進む、洞窟のアスレチック','athletic','cave']]){
  const r=generateDiorama({text,mode,seed});
  assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`${tag} ${seed}`);
  assert.ok(r.objects.some(o=>o.diorama?.tags?.includes(tag)),`${tag} ${seed}`);
 }
});

test('an actually built town castle supplies its castle tag in 30 seeded orientations',()=>{
 for(let seed=1;seed<=30;seed++){
  const theme=resolveTheme('japanese_town'),rng=createRng(seed),stage=createStage(theme,rng,{seed});
  const b=enterableBuilding(stage,{kind:'castle',x0:-16,z0:-16,cols:8,rows:8,side:['s','e','n','w'][seed%4],rng,floors:2,prefix:'城・'});
  assert.ok(b,`castle ${seed}`);
  assert.ok(stageToObjects(stage,{stageId:`castle${seed}`,title:'castle'}).some(o=>o.diorama?.tags?.includes('keep')));
 }
});

test('scenery never blocks the jumps or connectors of a long saved AI course, 30 seeds',()=>{
 const a=JSON.parse(fs.readFileSync(new URL('./fixtures/ai-readings73.json',import.meta.url),'utf8')).find(a=>a.id==='A02');
 for(let seed=1;seed<=30;seed++){
  const r=generateDiorama({text:a.text,mode:'auto',seed,blueprint:a.blueprint});
  assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`seed ${seed}`);
  const sections=walkSections73(r);
  assert.deepEqual(sections.filter(s=>!s.ok),[],`sections seed ${seed}`);
  assert.ok(walkConnections73(r,sections).ok,`connections seed ${seed}`);
 }
});

test('varied obstacles keep every new requested course shape instead of changing it to a loop',()=>{
 for(const [id,d] of Object.entries(EXTRA_COURSE_SHAPES))for(const seed of d.final?[7]:[1,2,3]){
  const r=generateDiorama({text:`${d.words[0]}のアスレチックでいろんな仕掛けが次々`,mode:'athletic',seed});
  assert.equal(r.report.layout,id,`${id} ${seed}`);
  assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`${id} ${seed}`);
 }
});
