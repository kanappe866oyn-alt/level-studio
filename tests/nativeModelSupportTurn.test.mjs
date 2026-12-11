import test from 'node:test';
import assert from 'node:assert/strict';
import {fitNativeModelSupportTurned,inspectNativeModelPlacement} from '../src/core/nativeModelPlacement.js';
import {assembleGeneration} from '../src/core/generationAssembly.js';
import {validateObjects} from '../src/core/rules.js';
import {getModelDefault} from '../src/core/modelCatalog.js';

const ground={id:'g1',name:'地面',role:'ground',type:'box',pos:[0,-.05,0],size:[10,.1,10],rot:[0,0,0],variant:1,material:0};
const desk=(rot=0)=>{const size=getModelDefault('prop',11).size;return {id:'dk1',name:'机',role:'prop',type:'box',variant:11,material:0,pos:[0,size[1]/2,0],size,rot:[0,rot,0],supportId:'g1'};};
const book=(yaw,x=-.1)=>{const size=getModelDefault('prop',2).size,top=getModelDefault('prop',11).size[1];return {id:'bk1',name:'本',role:'prop',type:'box',variant:2,material:0,pos:[x,top+size[1]/2,0],size,rot:[0,yaw,0],supportId:'dk1'};};
const assemble=objects=>assembleGeneration(structuredClone(objects),validateObjects(structuredClone(objects)),{requirements:[]},{request:''});

test('the live library: a 0.71 m x 0.59 m book turned 29 degrees on a 0.77 m deep desk is turned the least to line up with the desk, and stays on it',()=>{
 assert.ok(fitNativeModelSupportTurned(book(.5),desk()),'as written it hangs over the edge, so a turn is found');
 const result=assemble([ground,desk(),book(.5)]),placed=result.objects.find(o=>o.id==='bk1');
 assert.deepEqual(inspectNativeModelPlacement(result.objects),[]);
 assert.equal(placed.rot[1],0,'the nearest axis of the desk');
 assert.deepEqual(placed.size,book(.5).size,'never resized');
 assert.ok(result.changes.some(c=>c.id==='bk1'&&/最小の回転/.test(c.reason)));
});

test('a book that already fits keeps the turn it was given; the axes follow a turned desk; a floor is not a native top',()=>{
 assert.equal(fitNativeModelSupportTurned(book(.05),desk()),null,'fits as written');
 const kept=assemble([ground,desk(),book(.05)]).objects.find(o=>o.id==='bk1');
 assert.equal(kept.rot[1],.05);
 const turned=fitNativeModelSupportTurned({...book(.5),pos:[0,book(.5).pos[1],0]},desk(Math.PI/2));
 assert.ok(turned);
 const quarter=Math.abs(Math.sin(turned.rot[1]*2));assert.ok(quarter<1e-9,'one of the desk axes (a multiple of 90 degrees)');
 assert.equal(fitNativeModelSupportTurned(book(.5),ground),null);
});
