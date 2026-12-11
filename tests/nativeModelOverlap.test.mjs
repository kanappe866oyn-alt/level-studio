import { fixture, hasFixture } from './support/fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import DATA from '../src/data/native_overlap_geometry.json' with {type:'json'};
import {nativeModelsIntersect} from '../src/core/nativeModelOverlap.js';
import {getModelDefault} from '../src/core/modelCatalog.js';
import {checkCollisions,inspectCollisions} from '../src/core/rules.js';
const native=(id,variant,x=0,z=0)=>{const size=getModelDefault('prop',variant).size;return {id,name:id,role:'prop',variant,type:'box',pos:[x,size[1]/2,z],size,rot:[0,0,0]};};

test('review geometry is tied to shipped GLB hashes and valid finite triangle indices',async()=>{
 assert.ok(Object.keys(DATA).length>=25);
 for(const [key,data]of Object.entries(DATA)){
  assert.equal(createHash('sha256').update(await readFile(new URL(`../public/${key}.glb`,import.meta.url))).digest('hex'),data.sha256);
  assert.equal(data.positions.length%3,0);assert.equal(data.index.length%3,0);assert.ok(data.positions.every(Number.isFinite));assert.ok(data.index.every(i=>Number.isInteger(i)&&i>=0&&i<data.positions.length/3));
  assert.equal(data.components.reduce((n,c)=>n+c.count,0),data.index.length);
 }
});

test('desk-chair clearance stays clear in four orientations while a chair through the desktop remains a candidate',()=>{
 for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const desk=native('desk',11),chair=native('chair',5,0,.6);desk.rot[1]=yaw;chair.rot[1]=yaw+Math.PI;chair.pos[0]=Math.sin(yaw)*.6;chair.pos[2]=Math.cos(yaw)*.6;
  assert.equal(nativeModelsIntersect(desk,chair),false);assert.equal(checkCollisions([desk,chair]),0);
  chair.pos[0]=0;chair.pos[2]=0;assert.equal(nativeModelsIntersect(desk,chair),true);assert.equal(checkCollisions([desk,chair]),1);
 }
});

test('complete containment, duplicates and unsupported geometry do not disappear from the review',()=>{
 const cabinet=native('cabinet',15),book=native('book',72);book.pos[1]=cabinet.pos[1];
 assert.equal(nativeModelsIntersect(cabinet,book),true);assert.equal(checkCollisions([cabinet,book]),1);
 const desk=native('desk',11);assert.equal(checkCollisions([desk,{...desk,id:'duplicate'}]),1);
 for(const change of [{customModelUrl:'custom.glb'},{surface:'wood'},{profile:{kind:'box'}},{rot:[.2,0,0]},{variant:1}])assert.equal(nativeModelsIntersect({...desk,...change},book),null);
});

// (2026-12-10, docs chapter 71) skipped when the saved studio is missing
test('the earlier recorded studio (before assembly clearance) removes box-only chair warnings, retains actual intersections, and never edits objects',{ skip: hasFixture('output/requested-town/desktop-details-studio-fitted/project.json') ? false : 'output/requested-town is missing: the studio was made by real model requests and was lost with output/ on 2026-12-09; it cannot be made again without calling the AI' },async()=>{
 const project=JSON.parse(await readFile(fixture('output/requested-town/desktop-details-studio-fitted/project.json'))),before=structuredClone(project),byId=new Map(project.objects.map(o=>[o.id,o]));
 const broad=checkCollisions(project.objects.map(o=>o.role==='prop'?{...o,customModelUrl:'review-box-only'}:o)),review=inspectCollisions(project.objects);
 assert.equal(broad,18);assert.equal(review.count,10);assert.equal(checkCollisions(project.objects),review.count);
 assert.ok(!review.pairs.some(p=>p.ids.map(id=>byId.get(id).variant).sort((a,b)=>a-b).join(',')==='5,11'));
 assert.equal(review.pairs.filter(p=>p.ids.map(id=>byId.get(id).variant).sort((a,b)=>a-b).join(',')==='23,72').length,8);
 assert.equal(new Set(review.pairs.map(p=>[...p.ids].sort().join(':'))).size,review.count);assert.deepEqual(project,before);
});
