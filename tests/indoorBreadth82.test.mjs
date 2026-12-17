import test from 'node:test';
import assert from 'node:assert/strict';
import { readBlueprint } from '../src/diorama/ai.js';
import { CONTENTS_SCHEMA, contentsPrompt, extractContentsLocal } from '../src/diorama/contents.js';
import { readEditAI, EDIT_SCHEMA } from '../src/diorama/editWords.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { walkRooms } from '../tools/diorama_room_walk.mjs';
import { walkNavSection } from '../tools/athletic_walk73.mjs';
import { indoorBuildingRequest } from '../src/diorama/indoorCatalog.js';

test('Japanese AI room/building names are normalised and unknown values never become coordinates',()=>{
 const b=readBlueprint({contents:{building:'ホテル',rooms:[{kind:'手術室',count:1,name:'手術室'},{kind:'invented-room',name:'unknown',count:2}],hall:'フロント'}});
 assert.equal(b.contents.building,'hotel');assert.equal(b.contents.rooms.length,1);assert.equal(b.contents.rooms[0].kind,'operating_room');
 assert.equal(b.contents.hall,'reception');
 assert.equal(readEditAI({action:'kind',unit:'room',value:'音楽室'}).value,'music_room');
 assert.equal(readEditAI({action:'kind',unit:'building',value:'病院'}).value,'hospital');
 assert.equal(readEditAI({action:'kind',unit:'area',value:'森'}).value,'forest');
 assert.equal(readEditAI({action:'kind',unit:'building',value:'倉庫'}).value,'warehouse');
 assert.equal(readEditAI({action:'kind',unit:'building',value:'library'}).kindOf,'building');
 assert.equal(readBlueprint({contents:{building:'旅館'}}).contents.building,'inn');
 const enums=[];const visit=v=>{if(!v||typeof v!=='object')return;if(v.enum)enums.push(v.enum);Object.values(v).forEach(x=>{if(Array.isArray(x))x.forEach(visit);else visit(x);});};visit(CONTENTS_SCHEMA);visit(EDIT_SCHEMA);
 assert.ok(enums.every(a=>a.length<=24));assert.ok(contentsPrompt().length<4500);
});
test('an indoor course can actually jump to every room checkpoint and the goal',()=>{
 const r=generateDiorama({text:'ホテルの中を家具を足場にして進むアスレチック',mode:'athletic',seed:1});
 assert.equal(r.report.layout,'rooms');
 const a=r.report.playStart;
 for(const d of r.plan.districts.slice(1)) assert.equal(walkNavSection(r.objects,{connect:true,indoor:true,p0:[a[0],a[2]],p1:[d.p[0],d.p[2]],h0:a[1],h1:d.p[1]}).ok,true,d.name);
});
test('a closed indoor key door leaves the key reachable after the final grid is built',()=>{
 const r=generateDiorama({text:'温泉旅館の中を探検して鍵を探して扉を開ける',mode:'free',seed:3});
 assert.ok(r.plan.flow?.steps.some(s=>s.kind==='key'));
 assert.ok(r.report.checks.every(c=>c.ok),JSON.stringify(r.report.checks.filter(c=>!c.ok)));
});
test('a requested screening hall is central even when the seed would choose corridor hubs',()=>{
 for(const text of ['建物の中に上映室がある','学校の中に上映室がある']) {
  const r=generateDiorama({text,mode:'free',seed:1});
  assert.ok(r.plan.floorGraph.rooms.some(x=>x.role==='hall'&&x.kind==='screening_room'));
  assert.ok(r.report.checks.every(c=>c.ok));
  assert.ok(walkRooms(r).every(x=>x.ok));
 }
});
test('spacecraft is not mistaken for a sea ship; room details survive a school/hospital name',()=>{
 assert.equal(indoorBuildingRequest('砂漠のオアシスとピラミッド'),null);
 assert.equal(indoorBuildingRequest('宇宙船の甲板で撃ち合う'),null);
 assert.equal(indoorBuildingRequest('宇宙船の中で撃ち合う'),'spaceship');
 assert.equal(indoorBuildingRequest('遊園地に観覧車とお化け屋敷がある'),null);
 assert.equal(extractContentsLocal('大きな客船の上で、甲板と船室を行き来しながら撃ち合う').rooms,undefined);
 assert.ok(extractContentsLocal('客船の中の船室を歩く').rooms.some(r=>r.kind==='ship_cabin'));
 assert.equal(extractContentsLocal('宇宙船の中').building,'spaceship');
 for(const [text,kind] of [['病院の手術室を見たい','operating_room'],['学校の音楽室の中','music_room']]){
  const r=generateDiorama({text,mode:'free',seed:3});
  assert.ok(r.report.checks.every(c=>c.ok));
  assert.ok(r.plan.floorGraph.rooms.some(x=>x.kind===kind));
  assert.ok(r.objects.some(o=>o.diorama?.tags?.includes(`equipment:${kind==='operating_room'?'operatingtable':'piano'}`)));
  assert.ok(walkRooms(r).every(x=>x.ok));
 }
});
