import test from 'node:test';
import assert from 'node:assert/strict';
import { THEMES, resolveTheme } from '../src/diorama/themes.js';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { SHAPES } from '../src/diorama/skeleton.js';
import { Kit, tree, building } from '../src/diorama/kit.js';
import { createRng } from '../src/diorama/rng.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { interpretRequest } from '../src/diorama/interpret.js';
import { isWorldItself } from '../src/diorama/fidelity.js';
import { analyzeSightlines } from '../src/diorama/sightlines.js';
import { createHash } from 'node:crypto';
import { buildNavigation } from '../src/diorama/validate.js';
import { walkRooms } from '../tools/diorama_room_walk.mjs';
import { walkSections73 } from '../tools/athletic_walk73.mjs';
import { walkConnections73 } from '../tools/athletic_connections73.mjs';
import { frontFinish } from '../src/diorama/plans/assembledFps.js';
import { EDGES, FLOORS, HEIGHT_USES } from '../src/diorama/plans/assembledDress.js';

test('chapter 75 expands the real world, type and skeleton registries by 1.3 times',()=>{
 assert.ok(Object.keys(THEMES).length>=Math.ceil(36*1.3));
 for(const [mode,n] of [['free',29],['fps',24],['athletic',24]])assert.ok(Object.keys(LAYOUTS[mode]).length>=Math.ceil(n*1.3),mode);
 assert.ok(SHAPES.length-1>=Math.ceil(19*1.3));
});

test('FPS finish varies with seed while five presses never repeat, including a fixed harbour rim',()=>{
 for(const [group,options] of Object.entries(EDGES))for(const edges of [options,options.filter(e=>e!=='water'),['water']]){
  const seedLooks=new Set();
  for(let cycle=0;cycle<100;cycle++){
   const rng=createRng(cycle+1),offset=cycle*317;
   const looks=Array.from({length:5},(_,press)=>frontFinish(edges,FLOORS[group],HEIGHT_USES,offset,press,rng.int(0,65535)));
   assert.equal(new Set(looks.map(l=>JSON.stringify(l))).size,5,`${group} ${edges} ${cycle}`);
   assert.equal(new Set(looks.map(l=>l.edge)).size,edges.length);
   seedLooks.add(JSON.stringify(frontFinish(edges,FLOORS[group],HEIGHT_USES,317,0,cycle)));
  }
  assert.ok(seedLooks.size>=2,`${group} seed variation`);
 }
});

test('new words select architecture and structural recipes locally in all three modes',()=>{
 for(const [word,theme] of [['竹林','bamboo_hamlet'],['ラベンダー','lavender_hills'],['キノコの森','mushroom_wood'],['塩湖','salt_lake'],['修道院','cloister_gardens'],['温室','glasshouse_garden'],['西部開拓','frontier_town'],['鉱山集落','mining_settlement'],['造船所','shipyard'],['赤い台地','red_mesa'],['雪祭り','snow_fair'],['干潟','tidal_village']]) {
   for(const mode of ['free','fps','athletic'])assert.equal(interpretRequest(word,{mode}).themeId,theme,`${word} ${mode}`);
 }
 assert.equal(interpretRequest('塩湖の白い交易所を散策する').layout,'salt_quays');
 assert.equal(interpretRequest('お菓子の家を巡るアスレチック').layout,'courtyard_run');
 assert.equal(interpretRequest('跳ぶ').mode,'athletic');
 assert.equal(interpretRequest('静かなところ').mode,'free');
});

test('bamboo, mushroom and glasshouse recipes have distinct geometry with real collision',()=>{
 const kits=[];
 for(const id of ['bamboo_hamlet','mushroom_wood','glasshouse_garden']){
   const theme=resolveTheme(id),rng=createRng(1),k=new Kit(theme,rng);
   if(id==='glasshouse_garden')building(k,theme,rng);else tree(k,theme,rng);
   assert.ok(k.parts.length>=7,id);assert.ok(k.colliders.length,id);kits.push(k);
 }
 assert.ok(kits[0].tags.has('bamboo'));
 assert.ok(kits[1].parts.some(p=>p.g==='dome'));
 assert.ok(kits[2].parts.some(p=>p.m==='glass'&&p.g==='gable'));
});

test('stairs finish before the real high floor even when adjacent snapped areas overlap',()=>{
 for(const [text,seeds] of [['竹林の集落を散歩する',[1,8,11,19,30]],['温室庭園の小道を散歩する',[1,8,11,19,30]]])for(const seed of seeds){
   const r=generateDiorama({text,mode:'free',seed});
   assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`${text} ${seed}`);
   assert.ok(walkRooms(r).every(x=>x.ok),`${text} ${seed}`);
 }
});

test('long mining terraces show their landmark before leaving the start area',()=>{
 for(const seed of [1,3,11,19,30]){
   const r=generateDiorama({text:'鉱山集落の広場と市場を歩く',mode:'free',seed});
   assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`seed ${seed}`);
 }
});

test('cloister FPS destinations lie in the courtyard with three routes and balanced access',()=>{
 for(const seed of [1,3,11,19,30]){
   const r=generateDiorama({text:'修道院の回廊で対戦する',mode:'fps',seed});
   assert.equal(r.report.layout,'cloister_field');
   assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`seed ${seed}`);
   assert.ok(walkRooms(r).every(x=>x.ok),`seed ${seed}`);
 }
});

test('new course shapes connect every actual obstacle crossing to all places and the goal',()=>{
 for(const layout of ['inward_run','courtyard_run','pinwheel_run','escarpment_run','switchyard_run','delta_run','clover_run','stack_run'])for(const seed of [1,9,30]){
   const r=generateDiorama({text:'アスレチック',mode:'athletic',layout,seed});
   assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`${layout} ${seed}`);
   const sections=walkSections73(r);assert.ok(sections.length,layout);
   assert.ok(sections.every(s=>s.ok),`${layout} ${seed} sections`);
   assert.ok(walkConnections73(r,sections).ok,`${layout} ${seed} connections`);
 }
});

test('an exact world name is not a request for a stand-in, but an actual candy house stays requested',()=>{
 assert.ok(isWorldItself({kind:'place',value:'candy_house',quote:'お菓子の国',source:'ai'},'お菓子の国のジャンプコース','candy_land'));
 assert.equal(isWorldItself({kind:'place',value:'candy_house',quote:'お菓子の家',source:'ai'},'お菓子の家を巡るコース','candy_land'),false);
});

test('faster sightline summaries preserve every ray, exposure, gap, route time and shown line',()=>{
 const objects=[{id:'floor',type:'box',role:'ground',pos:[0,-.5,0],size:[28,1,24],rot:[0,0,0]},
   {id:'wall',type:'box',role:'wall',pos:[0,1.5,2],size:[.6,3,11],rot:[0,.4,0]}];
 const r=analyzeSightlines(objects,{mode:'fps',anchors:{spawn:[-10,0,8],goal:[10,0,-8]},districts:[{name:'middle',p:[6,0,0]}]},{longLine:10});
 delete r.summary.ms;
 // Digest captured with the chapter 74 implementation, before optimisation.
 assert.equal(createHash('sha256').update(JSON.stringify(r)).digest('hex'),'92c6cbf9309a6b407896536324c478db741ab4839a9eb02c36181aff17fbb3df');
});

test('numeric graph columns preserve all standing spots and ordered edges, including springs and jumps',()=>{
 const objects=[{id:'g',role:'ground',type:'box',pos:[0,-.5,0],size:[20,1,20],rot:[0,0,0]},
  {id:'upper',role:'platform',type:'box',pos:[2,1,0],size:[5,.4,5],rot:[0,0,0]},
  {id:'angled',role:'wall',type:'box',pos:[-3,1.5,2],size:[.6,3,6],rot:[0,.4,0]},
  {id:'spring',role:'platform',type:'box',pos:[-6,.1,-5],size:[2,.2,2],rot:[0,0,0],spring:12}];
 for(const [athletic,expected] of [[false,'61a2a702c521f1be929dce370b7fb693fe8f504c74e64ab2ef8ad493a0d89e57'],[true,'09d5ca69242b55e08165558f6f4c2059908053479db29ba8c8cfa937a02fb14b']]){
  const r=buildNavigation(objects,{athletic}),data={nodes:r.nodes,edges:r.nodes.map((_,i)=>r.neighbours(i))};
  assert.equal(createHash('sha256').update(JSON.stringify(data)).digest('hex'),expected);
 }
});

test('automatic towns change district count while keeping named places and real walks',()=>{
 const counts=new Set();
 for(let seed=1;seed<=20;seed++){
  const r=generateDiorama({text:'市場と庭園と広場を散歩する',mode:'free',layout:'assembled',seed,
   blueprint:{mode:'free',skeleton:{shape:'auto',areas:[{role:'市場'},{role:'庭園'},{role:'広場'}]}}});
  assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`seed ${seed}`);
  for(const name of ['市場','庭園','広場'])assert.ok(r.plan.districts.some(d=>d.name===name),`${name} ${seed}`);
  assert.ok(walkRooms(r).every(x=>x.ok),`seed ${seed}`);counts.add(r.plan.districts.length);
 }
 assert.ok(counts.size>=3);
});

test('four-row flank stairs keep all three routes independent across their bends',()=>{
 for(const seed of [1,5,9,13,19,23,30]){
  const r=generateDiorama({text:'竹林の基地で撃ち合う',mode:'fps',seed});
  assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],`seed ${seed}`);
  assert.ok(walkRooms(r).every(x=>x.ok),`seed ${seed}`);
 }
});

test('the two failures measured before widening also pass when their original types are forced',()=>{
 for(const [seed,layout] of [[1814986800,'loop'],[1613655372,'race']]){
  const r=generateDiorama({text:'いろんな仕掛けを進むアスレチック',mode:'athletic',layout,seed});
  assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],layout);
  const sections=walkSections73(r);assert.ok(sections.every(s=>s.ok),layout);
  assert.ok(walkConnections73(r,sections).ok,layout);
 }
});

test('tidal village words use the new coastal recipes in every mode and remain playable',()=>{
 for(const [mode,verb,layout] of [['free','散歩する','salt_quays'],['fps','撃ち合う','salt_crossings'],['athletic','アスレチック','delta_run']]){
  const text=`干潟の水上集落で${verb}`,r=generateDiorama({text,mode,seed:11});
  assert.equal(interpretRequest(text,{mode}).layout,layout);
  assert.equal(r.report.layout,layout);assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],mode);
  if(mode==='athletic'){const sections=walkSections73(r);assert.ok(sections.every(s=>s.ok));assert.ok(walkConnections73(r,sections).ok);}
  else assert.ok(walkRooms(r).every(s=>s.ok));
 }
});
