import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { THEMES, resolveTheme } from '../src/diorama/themes.js';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { SHAPES, readSkeleton, readSkeletonLocal } from '../src/diorama/skeleton.js';
import { OUTDOOR_WORLDS, OUTDOOR_TYPES } from '../src/diorama/outdoorCatalog.js';
import { OUTDOOR_SHAPES } from '../src/diorama/outdoorShapes.js';
import { outdoorMotif } from '../src/diorama/outdoorScenery.js';
import { Kit } from '../src/diorama/kit.js';
import { createRng } from '../src/diorama/rng.js';
import { readBlueprint, blueprintPrompt, BLUEPRINT_SCHEMA } from '../src/diorama/ai.js';
import { interpretRequest } from '../src/diorama/interpret.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { walkRooms } from '../tools/diorama_room_walk.mjs';
import { walkSections73 } from '../tools/athletic_walk73.mjs';
import { walkConnections73 } from '../tools/athletic_connections73.mjs';

test('83: inventories and ordinary Japanese reach every new world, type and skeleton',()=>{
 assert.equal(Object.keys(THEMES).length,120);
 for(const [mode,n]of [['free',90],['fps',80],['athletic',80]]){
  assert.ok(Object.keys(LAYOUTS[mode]).length>=n);
  for(const w of Object.values(OUTDOOR_WORLDS)){
   assert.equal(interpretRequest(w.name,{mode}).themeId,w.id,w.name);
   assert.equal(readBlueprint({mode,theme:w.name}).theme,w.id,w.name);
  }
  for(const t of OUTDOOR_TYPES.slice(0,mode==='free'?52:48)){
   assert.equal(interpretRequest(t.name,{mode}).layout,t.id,`${mode} ${t.name}`);
   assert.equal(readBlueprint({mode,layout:t.name}).layout,t.id,t.name);
  }
 }
 assert.equal(SHAPES.length-1,60);
 for(const [id,s]of Object.entries(OUTDOOR_SHAPES)){
  assert.equal(readSkeleton({shape:s.name,areas:[]}).shape,id);
  assert.equal(readSkeletonLocal(s.name).shape,id);
  assert.deepEqual(interpretRequest(s.name,{mode:'athletic'}).modules,[],s.name);
  assert.equal(readBlueprint({requirements:[{kind:'place',value:s.name,quote:s.name}]}).requirements[0].value,`shape:${id}`);
  for(let i=1;i<s.path.length;i++)assert.equal(Math.abs(s.path[i][0]-s.path[i-1][0])+Math.abs(s.path[i][1]-s.path[i-1][1]),1,id);
  assert.equal(new Set(s.path.map(p=>p.join(','))).size,s.path.length,id);
 }
 assert.equal(readBlueprint({theme:'unknown',layout:'unknown'}).theme,undefined);
 assert.equal(readSkeleton({shape:'unknown',areas:[]}).shape,'auto');
});

test('83: worlds have different colour-free landscape geometry, and types carry different land plans',()=>{
 const signatures=[];
 for(const w of Object.values(OUTDOOR_WORLDS)){
  const t=resolveTheme(w.id),k=new Kit(t,createRng(1));
  w.motifs.forEach((m,i)=>k.at(i*15,0,0,0,kk=>outdoorMotif(kk,m,t)));
  assert.ok(k.parts.length>15,w.id);
  const data=k.parts.map(({g,p,s,r})=>({g,p,s,r}));
  signatures.push(createHash('sha256').update(JSON.stringify(data)).digest('hex'));
 }
 assert.equal(new Set(signatures).size,72);
 for(const mode of ['free','fps','athletic']){
  const data=OUTDOOR_TYPES.slice(0,mode==='free'?52:48).map(t=>JSON.stringify({shape:t.shape,count:t.count,roles:t.roles}));
  assert.equal(new Set(data).size,data.length,mode);
 }
});

test('83: the AI schema has bounded branches and the prompt omits the expanded catalogues',()=>{
 const visit=o=>{if(!o||typeof o!=='object')return;if(o.enum)assert.ok(o.enum.length<=12);for(const v of Object.values(o))visit(v);};
 visit(BLUEPRINT_SCHEMA);
 const p=blueprintPrompt('森を歩く');
 assert.ok(p.length<18000);
 assert.equal(BLUEPRINT_SCHEMA.properties.theme.enum,undefined);
 assert.equal(BLUEPRINT_SCHEMA.properties.skeleton.properties.shape.enum,undefined);
 for(const t of OUTDOOR_TYPES)assert.ok(!p.includes(t.id));
});

test('83: outdoor theatres and named routes stay outside, while explicit interiors stay inside',()=>{
 assert.equal(interpretRequest('段状の円形劇場で陣取り',{mode:'fps'}).layout,'out_theatre_arc');
 assert.equal(interpretRequest('円形劇場の中で撃ち合う',{mode:'fps'}).layout,'indoor');
 assert.equal(interpretRequest('北欧の漁港を散策',{mode:'free'}).layout,'out_nordic_quays');
});

test('83: representative worlds survive saved AI fallback and walk to every place and goal',()=>{
 for(const [mode,id]of [['free','wetland'],['fps','solar_farm'],['athletic','windmill_dike']]){
  const w=OUTDOOR_WORLDS[id],text=w.name+{free:'を歩く',fps:'でチーム戦',athletic:'を進むアスレチック'}[mode];
  const r=generateDiorama({text,mode,seed:7,blueprint:readBlueprint({mode,theme:w.parent,layout:'auto'})});
  assert.equal(r.report.themeId,id);
  assert.ok(r.report.checks.every(c=>c.ok),mode);
  assert.ok(r.report.fidelity.items.some(x=>x.value===id&&x.status==='met'),mode);
  if(mode==='athletic'){
   const sections=walkSections73(r);assert.ok(sections.length);assert.ok(sections.every(s=>s.ok));assert.ok(walkConnections73(r,sections).ok);
  }else assert.ok(walkRooms(r).every(s=>s.ok),mode);
 }
});
