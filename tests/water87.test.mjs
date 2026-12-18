import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpatialWorld} from '../src/core/spatialGeometry.js';
import {advanceWalker,waterMotion,swimmingForMode} from '../src/core/walkingPhysics.js';
import {generateDiorama} from '../src/diorama/generate.js';
import {readBlueprint,BLUEPRINT_SCHEMA} from '../src/diorama/ai.js';
import {interpretRequest} from '../src/diorama/interpret.js';
import {inspectDiveVolumes,diveFrames,diveRoute,followDivePath} from '../src/core/diveNavigation.js';
import {createDioramaDynamics} from '../src/diorama/dynamics.js';
import {createFlowPlay} from '../src/diorama/flowPlay.js';
import {walkSections73} from '../tools/athletic_walk73.mjs';
import {walkConnections73} from '../tools/athletic_connections73.mjs';
import {validateProjectImport} from '../src/core/projectImport.js';
import {SEMANTIC_PREFABS,MODE_CONFIG} from '../src/core/rules.js';
import {Kit} from '../src/diorama/kit.js';
import {DIVE_MODULE} from '../src/diorama/plans/courseWater.js';
import {resolveTheme} from '../src/diorama/themes.js';
import {createRng} from '../src/diorama/rng.js';
import {materialKey} from '../src/diorama/render/geometry.js';
import {requirementsFor} from '../src/diorama/fidelity.js';
const box=(id,role,pos,size,extra={})=>({id,role,type:'box',pos,size,rot:[0,0,0],...extra});
const water=box('w','water',[0,-.05,0],[12,.1,12],{waterKind:'dive'});
const bed=box('bed','ground',[0,-4.5,0],[12,1,12]);
const run=(w,s,input={},hz=60,seconds=1)=>{for(let i=0;i<hz*seconds;i++)s=advanceWalker(w,s,0,0,1/hz,input);return s;};

test('the dive tank uses blue diving water even in toy, candy and lava worlds',()=>{
 for(const id of ['toy_factory','candy_land','volcano_forge']){
  const theme=resolveTheme(id),rng=createRng(1),k=new Kit(theme,rng);DIVE_MODULE.build(k,{theme,rng});
  const water=k.parts.find(p=>p.m==='water');assert.ok(materialKey(water).endsWith('|wdive'),`${id}: ${materialKey(water)}`);
 }
});

test('dive has slow sinking, held ascent and descent, view pitch, and no time limit at 30/60/120 Hz',()=>{
 for(const hz of [30,60,120]){
  const w=createSpatialWorld([water,bed],{swimming:'dive'}),s={x:0,y:-2,z:0,vy:0};
  const idle=run(w,s,{},hz);assert.ok(idle.y<-2.07&&idle.y>-2.15);
  const up=run(w,s,{vertical:1},hz);assert.ok(up.y>s.y+.7);assert.ok(up.y<=-.95);
  const down=run(w,s,{vertical:-1},hz);assert.ok(down.y<s.y-1.6);
  const pitch=run(w,s,{dy:-5/hz},hz);assert.ok(pitch.y<s.y-1.6);
  const long=run(w,s,{},hz,120);assert.ok(long.y>=-4&&waterMotion(w,long).diving);
 }
});
test('dive cannot cross thin ceilings, floors, walls, or unsupported water edges',()=>{
 const roof=box('roof','platform',[0,-.9,0],[12,.1,12]);
 const w=createSpatialWorld([water,bed,roof],{swimming:'dive'});
 let s=run(w,{x:0,y:-3.5,z:0,vy:0},{vertical:1},60,3);
 assert.ok(s.y<=-2.75+.01);assert.equal(w.blocked(s.x,s.z,s.y,false),false);
 s={x:5.6,y:-2,z:0,vy:0};const edge=createSpatialWorld([water,bed],{swimming:'dive'});
 for(let i=0;i<300;i++)s=advanceWalker(edge,s,5/60,0,1/60);
 assert.ok(s.x<=6+1e-5);assert.ok(s.y>=-4);
 s={x:5.6,y:-4,z:0,vy:0};
 for(let i=0;i<600;i++)s=advanceWalker(edge,s,5/60,0,1/60);
 assert.ok(s.x<=6+1e-5,'a bed rim must not let a deep diver walk out beyond the map');assert.ok(s.y>=-4);
});
test('dive is opt-in, FPS retains hazards, and wade still floats without descending',()=>{
 assert.equal(swimmingForMode('platforming'),'dive');assert.equal(swimmingForMode('athletic'),'dive');assert.equal(swimmingForMode('combat'),false);assert.equal(swimmingForMode('fps'),false);
 for(const swimming of [false,'dive',true]){
  const w=createSpatialWorld([water,bed],{swimming});assert.equal(!!w.waterAt(0,0,-2),!!swimming);assert.equal(w.dangerous(0,0,-2),!swimming);
 }
 const w=createSpatialWorld([{...water,waterKind:'wade'},bed],{swimming:'dive'});assert.equal(w.waters.length,0);
 const free=createSpatialWorld([{...water,waterKind:'wade'},bed],{swimming:true});
 assert.ok(Math.abs(run(free,{x:0,y:-2,z:0,vy:0},{vertical:-1}).y+.95)<1e-8);
});
test('local words and plain AI strings select dive without an enum; refused or ordinary water does not',()=>{
 for(const text of ['途中で潜るコース','水路をくぐる','水中トンネル','沈んだ大広間を抜ける','泳いで進むコース'])assert.ok(interpretRequest(text,{mode:'athletic'}).modules.includes('dive'),text);
 for(const text of ['水中区間は不要、踏み石を渡る','水中区間なしのアスレチック','水の上のコース','池で泳ぐ'])assert.ok(!interpretRequest(text,{mode:text==='池で泳ぐ'?'fps':'athletic'}).modules.includes('dive'),text);
 assert.deepEqual(readBlueprint({mode:'athletic',modules:['水中区間','水中の区間','unknown']}).modules,['dive']);
 assert.deepEqual(BLUEPRINT_SCHEMA.properties.modules.items,{type:'string'});
 for(const mode of ['free','fps'])assert.ok(!requirementsFor({text:'湖で泳ぐ',mode}).list.some(r=>r.value==='dive'));
 assert.equal(requirementsFor({text:'途中で泳ぐ',mode:'athletic'}).list.filter(r=>r.value==='dive').length,1);
 const auto=generateDiorama({text:'途中で潜るアスレチック',seed:1});
 assert.equal(auto.report.mode,'athletic');assert.ok(auto.report.fidelity.items.some(r=>r.value==='dive'&&r.status==='met'));
});
test('generated dive traverses with live forces and hoop feedback; land connectors still reach goal',()=>{
 const r=generateDiorama({text:'途中で潜る初心者向けのアスレチック',mode:'athletic',seed:3});
 assert.ok(r.report.checks.every(c=>c.ok));assert.ok(r.report.fidelity.items.some(i=>i.value==='dive'&&i.status==='met'));
 const world=createSpatialWorld(r.objects,{swimming:'dive'}),dyn=createDioramaDynamics(r.objects),flow=createFlowPlay(r.objects);
 dyn.restart(0);flow.reset();const way=diveRoute(diveFrames(r.objects)[0]);
 const crossed=followDivePath(world,way.slice(1),way[0],{dynamics:dyn,flow});
 assert.ok(crossed.ok);assert.ok(crossed.submerged>100);assert.equal(flow.snapshot().hoops,3);
 const sections=walkSections73(r);assert.ok(sections.every(s=>s.ok));assert.ok(walkConnections73(r,sections).ok);dyn.stop();flow.reset();
});
test('every sampled underwater pocket escapes even with a mirrored hard course and a low roof',()=>{
 const r=generateDiorama({text:'水中トンネルを潜って抜ける上級者向けコース',mode:'athletic',seed:4,variant:{mirror:true}});
 const audit=inspectDiveVolumes(r.objects);assert.ok(audit.ok,JSON.stringify(audit));assert.ok(audit.samples>100);
 const w=createSpatialWorld(r.objects,{swimming:'dive'}),d=createDioramaDynamics(r.objects),f=diveFrames(r.objects)[0];d.update(0);
 const current=f.p(10,.35),bubble=f.p(14,.35);
 assert.ok(Math.hypot(...d.wrap(w).waterFlowAt(current[0],current[2],current[1]))>.7);
 assert.ok(d.wrap(w).waterFlowAt(bubble[0],bubble[2],bubble[1])[1]>1.5);d.stop();
});
test('AI request replay installs the section, retains save data, and small courses reserve enough space',()=>{
 const bp=readBlueprint({mode:'athletic',layout:'tower',modules:['水中区間'],requirements:[{kind:'play',value:'水中区間',quote:'途中で潜る',match:'same'}]});
 const r=generateDiorama({text:'途中で潜る小さなコース',mode:'athletic',seed:8,blueprint:bp});
 assert.ok(r.report.course.modules.includes('dive'));assert.ok(r.report.checks.every(c=>c.ok));
 const saved=JSON.parse(JSON.stringify({metadata:{game_mode:'platforming'},objects:r.objects}));
 const loaded=validateProjectImport(saved,SEMANTIC_PREFABS,MODE_CONFIG).objects;assert.ok(inspectDiveVolumes(loaded).ok);
});

test('a tank after stepping stones exits onto its raised bank instead of landing on the distant terrain below',()=>{
 const r=generateDiorama({text:'遺跡の水中トンネルと踏み石を渡るコース',mode:'athletic',seed:1});
 assert.ok(r.plan.sectionLines.some(l=>l.id==='dive'&&l.h0>.6));
 assert.ok(r.report.checks.every(c=>c.ok),JSON.stringify(r.report.checks.filter(c=>!c.ok)));
 const sections=walkSections73(r);assert.ok(sections.every(s=>s.ok),JSON.stringify(sections.filter(s=>!s.ok)));
 assert.ok(walkConnections73(r,sections).ok);
});
