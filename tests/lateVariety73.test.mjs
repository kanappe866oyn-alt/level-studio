import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDiorama} from '../src/diorama/generate.js';
import {walkRooms} from '../tools/diorama_room_walk.mjs';
import {walkFlow} from '../tools/flow_walk.mjs';
import {walkSections73} from '../tools/athletic_walk73.mjs';
import {walkConnections73} from '../tools/athletic_connections73.mjs';
import {applyEdit,roomOf} from '../src/diorama/regenerate.js';
import {readEditLocal} from '../src/diorama/editWords.js';
const checks=(r,label)=>assert.deepEqual(r.report.checks.filter(c=>!c.ok),[],label);

test('lake island walking ring and both bridge openings survive broad landmarks: four worlds, 40 seeds',()=>{
 for(const themeId of ['ruined_park','crystal_cavern','ruined_gardens','coastal_cliffs'])for(let seed=1;seed<=40;seed++){
  const r=generateDiorama({text:'x',mode:'free',layout:'lake',themeId,seed});checks(r,`${themeId} ${seed}`);
  assert.deepEqual(walkRooms(r).filter(x=>!x.ok),[],`${themeId} ${seed}`);
 }
});

test('combined forest-island key and shortcut are both installed and played in 30 seeds',async()=>{
 for(let seed=1;seed<=30;seed++){
  const r=generateDiorama({text:'森の島で鍵を探して扉を開け、奥まで行くと近道がある',mode:'free',seed});checks(r,`seed ${seed}`);
  assert.deepEqual(r.plan.flow?.steps.map(s=>s.kind).sort(),['key','shortcut'],`seed ${seed}`);
  assert.ok((await walkFlow(r)).ok,`seed ${seed}`);
 }
});

test('low old-town monuments stay visible above neighbouring houses in two worlds, 30 seeds',()=>{
 for(const themeId of ['moon_colony','floating_gardens'])for(let seed=1;seed<=30;seed++){
  const r=generateDiorama({text:'x',mode:'free',layout:'oldtown',themeId,seed});checks(r,`${themeId} ${seed}`);
  assert.deepEqual(walkRooms(r).filter(x=>!x.ok),[],`${themeId} ${seed}`);
 }
});

test('a cave entrance at the start preserves every obstacle and connector in 30 seeded courses',()=>{
 for(let seed=1;seed<=30;seed++){
  const r=generateDiorama({text:'宝箱を開けながら進む、洞窟のアスレチック',mode:'athletic',seed});checks(r,`seed ${seed}`);
  assert.ok(r.objects.some(o=>o.diorama?.tags?.includes('cave')),`cave ${seed}`);
  if(r.plan.sectionLines?.length){
   const sections=walkSections73(r);assert.deepEqual(sections.filter(s=>!s.ok),[],`sections ${seed}`);
   assert.ok(walkConnections73(r,sections).ok,`connections ${seed}`);
  }
 }
});

test('shrinking a campus room keeps its new storeroom door and actual room walk in 30 seeds',()=>{
 let changed=0,rooms=0,refused=0;
 for(let seed=1;seed<=30;seed++){
  const request={text:'学校と病院がある町を歩く',seed},r=generateDiorama(request),obj=r.objects.find(o=>/保健室$/.test(o.name));
  // Some generated campus plans are outdoor schools with no editable ward.
  // Exercise every seed that actually supplies that room, on either floor.
  if(!obj)continue;rooms++;const room=roomOf(r.objects,r.plan,obj);
  const before=JSON.stringify(r.objects);
  const e=applyEdit({objects:r.objects,session:{report:r.report,plan:r.plan,request},selection:{id:obj.id,point:obj.pos},reading:readEditLocal('この部屋を狭めて'),serial:2});
  if(room.rects.length<2){assert.equal(e.ok,false);continue;}
  if(!e.ok){refused++;assert.ok(e.reason);assert.equal(JSON.stringify(r.objects),before,'a rejected edit preserves the original');continue;}changed++;
  assert.ok(e.analysis.checks.every(c=>c.ok));
  const store=e.objects.find(o=>/物置$/.test(o.name)&&o.diorama?.roomKind==='storeroom');assert.ok(store,`store ${seed}`);
  assert.ok(e.objects.some(o=>o.diorama?.roomOf===store.name));
  assert.deepEqual(walkRooms({...r,objects:e.objects}).filter(x=>!x.ok),[],`walk ${seed}`);
 }
 console.log(JSON.stringify({campusShrink73:{seeds:30,rooms,changed,refused}}));
 assert.ok(rooms>=20);assert.ok(changed>=20);
});
