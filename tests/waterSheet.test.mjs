import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleGeneration} from '../src/core/generationAssembly.js';
import {validateObjects} from '../src/core/rules.js';
import {getModelDefault} from '../src/core/modelCatalog.js';

const ground={id:'ground',name:'地面',role:'ground',type:'box',pos:[0,-.05,0],size:[30,.1,30],rot:[0,0,0],variant:1,material:0};
const water=(y,extra={})=>({id:'water',name:'海',role:'water',type:'box',pos:[0,y,-8],size:[30,.1,14],rot:[0,0,0],variant:1,material:0,...extra});
const boat=()=>{const size=getModelDefault('vehicle',6).size;return {id:'boat',name:'漁船',role:'vehicle',type:'box',variant:6,material:0,pos:[-8,size[1]/2,-5],size,rot:[0,0,0]};};
const assemble=(objects,options={})=>{const raw=structuredClone(objects);return assembleGeneration(raw,validateObjects(structuredClone(raw)),{requirements:[]},options);};
const top=o=>o.pos[1]+o.size[1]/2;
const byId=(result,id)=>result.objects.find(o=>o.id===id);

test('a flat water sheet under the ground slab, or level with it, is raised just above the ground; only its height changes',()=>{
 for(const y of [-.2,-1.5,-.05]){
  const input=water(y),result=assemble([ground,input,boat()]);assert.deepEqual(result.issues,[]);
  const raised=byId(result,'water');
  assert.ok(Math.abs(top(raised)-.03)<1e-6,`y=${y} top ${top(raised)}`);
  assert.deepEqual([raised.pos[0],raised.pos[2]],[input.pos[0],input.pos[2]]);assert.deepEqual(raised.size,input.size);
  assert.deepEqual(byId(result,'boat').pos,boat().pos,'what stands on the sheet is not moved');
  const change=result.changes.find(c=>c.id==='water');assert.match(change.reason,/見えない/);assert.equal(change.after.pos[1],raised.pos[1]);
 }
});

test('water that is already seen, water outside a flat ground, river water, custom water and requests to float are left as they are',()=>{
 const cases=[
  ['already above the ground',[ground,water(0)]],
  ['well above the ground',[ground,water(2)]],
  ['centre outside any ground',[ground,water(-.2,{pos:[40,-.2,40]})]],
  ['river water',[ground,water(-.2,{riverProfile:{widthRatio:.3,sections:[[-.5,0],[.5,0]]}})]],
  ['custom model',[ground,water(-.2,{customModelUrl:'water.glb'})]],
  ['tilted',[ground,water(-.2,{rot:[.2,0,0]})]],
  ['generated terrain',[ground,{...ground,id:'__generated_terrain',role:'landform'},water(-.2)]],
 ];
 for(const [name,objects] of cases){
  const before=objects.find(o=>o.id==='water').pos[1],result=assemble(objects);
  assert.equal(byId(result,'water')?.pos[1],before,name);assert.ok(!result.changes.some(c=>c.id==='water'&&/見えない/.test(c.reason)),name);
 }
 assert.equal(byId(assemble([ground,water(-.2)],{allowFloating:true}),'water').pos[1],-.2,'floating allowed');
});
