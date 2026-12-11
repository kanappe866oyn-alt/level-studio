import test from 'node:test';
import assert from 'node:assert/strict';
import ORIENTATION from '../src/data/model_orientation.json' with {type:'json'};
import {facePairedModels} from '../src/core/pairFacing.js';
import {assembleGeneration} from '../src/core/generationAssembly.js';
import {validateObjects,inspectCollisions} from '../src/core/rules.js';
import {getModelDefault} from '../src/core/modelCatalog.js';

const floor={id:'floor',name:'地面',role:'ground',type:'box',pos:[0,-.1,0],size:[60,.2,80],rot:[0,0,0],variant:1,material:0};
const path={id:'path',name:'参道',role:'corridor',type:'box',pos:[0,-.04,2],size:[4,.1,36],rot:[0,0,0],variant:1,material:0};
const prop=(id,variant,x,z,yaw=0,extra={})=>{const size=getModelDefault('prop',variant).size;return {id,name:id,role:'prop',variant,type:'box',material:0,pos:[x,size[1]/2,z],size,rot:[0,yaw,0],...extra};};
const KOMAINU=79,LANTERN=78;
const turn=(objects,options)=>{const raw=structuredClone(objects),next=structuredClone(objects),{changes}=facePairedModels(raw,next,options);return {changes,yaw:id=>next.find(o=>o.id===id).rot[1],by:id=>next.find(o=>o.id===id)};};
const front=yaw=>[Math.sin(yaw),Math.cos(yaw)];

test('a left/right pair beside a way, each turned only a little by the AI, is turned to face each other',()=>{
 const objects=[floor,path,prop('left',KOMAINU,-3,-14,.3),prop('right',KOMAINU,3,-14,-.3)];
 const result=turn(objects);
 assert.ok(Math.abs(result.yaw('left')-Math.PI/2)<1e-3&&Math.abs(result.yaw('right')+Math.PI/2)<1e-3,`${result.yaw('left')} ${result.yaw('right')}`);
 const [lx,lz]=front(result.yaw('left')),[rx,rz]=front(result.yaw('right'));assert.ok(lx>.99&&Math.abs(lz)<.01&&rx<-.99&&Math.abs(rz)<.01);
 assert.deepEqual(result.changes.map(c=>c.id).sort(),['left','right']);
 for(const id of ['left','right'])assert.deepEqual(result.by(id).pos,objects.find(o=>o.id===id).pos,'only the turn changes');
 assert.match(result.changes[0].reason,/向かい合わせ/);
 // a pair that is not level with the way's cross-line still faces along the line between them
 const slanted=turn([floor,path,prop('left',KOMAINU,-3,0),prop('right',KOMAINU,3,2)]);
 const [sx,sz]=front(slanted.yaw('left'));assert.ok(Math.abs(sx-6/Math.hypot(6,2))<1e-3&&Math.abs(sz-2/Math.hypot(6,2))<1e-3);
});

test('a front that already faces the partner is left; if only one is off, only that one turns',()=>{
 assert.deepEqual(turn([floor,path,prop('left',KOMAINU,-3,0,Math.PI/2),prop('right',KOMAINU,3,0,-Math.PI/2)]).changes,[]);
 assert.deepEqual(turn([floor,path,prop('left',KOMAINU,-3,0,Math.PI/2+.2),prop('right',KOMAINU,3,0,-Math.PI/2-.2)]).changes,[],'within about 25 degrees');
 const half=turn([floor,path,prop('left',KOMAINU,-3,0,Math.PI/2),prop('right',KOMAINU,3,0,0)]);
 assert.deepEqual(half.changes.map(c=>c.id),['right']);assert.equal(half.yaw('left'),Math.PI/2);
});

test('the nearest two of a kind pair up, two pairs stay two pairs, and an odd one out is left',()=>{
 const four=turn([floor,path,prop('a',KOMAINU,-3,-14),prop('b',KOMAINU,3,-14),prop('c',KOMAINU,-3,10),prop('d',KOMAINU,3,10)]);
 assert.ok(Math.abs(four.yaw('a')-Math.PI/2)<1e-3&&Math.abs(four.yaw('b')+Math.PI/2)<1e-3&&Math.abs(four.yaw('c')-Math.PI/2)<1e-3&&Math.abs(four.yaw('d')+Math.PI/2)<1e-3);
 const odd=turn([floor,path,prop('a',KOMAINU,-3,0),prop('b',KOMAINU,3,0),prop('c',KOMAINU,-3,12)]);
 assert.deepEqual(odd.changes.map(c=>c.id).sort(),['a','b']);assert.equal(odd.yaw('c'),0);
});

test('only models registered as facing pairs, only ordinary ones, never aimed ones; apart, too close, or along the way: nothing is turned',()=>{
 assert.deepEqual(Object.entries(ORIENTATION).filter(([,v])=>v.pair).map(([k])=>k),['prop/79']);
 const none=objects=>assert.deepEqual(turn(objects).changes,[]);
 none([floor,path,prop('a',LANTERN,-3,0),prop('b',LANTERN,3,0)]);                        // not a pair model
 none([floor,path,prop('a',KOMAINU,-3,0),prop('b',KOMAINU,3,0,0,{customModelUrl:'x.glb'})]);
 none([floor,path,prop('a',KOMAINU,-3,0),prop('b',KOMAINU,3,0,0,{rot:[.2,0,0]})]);
 none([floor,path,prop('a',KOMAINU,-12,0),prop('b',KOMAINU,12,0)]);                      // further apart than 16 m
 none([floor,path,prop('a',KOMAINU,0,0),prop('b',KOMAINU,.5,0)]);                          // too close to be a pair
 none([floor,path,prop('a',KOMAINU,-3,-6),prop('b',KOMAINU,-3,6)]);                       // one behind the other along the way
 const raw=[floor,path,prop('a',KOMAINU,-3,0,0,{facingTargetId:'path'}),prop('b',KOMAINU,3,0)];
 assert.deepEqual(facePairedModels(raw,structuredClone(raw)).changes,[],'an aimed model is not paired');
 // without a way there is nothing to tell across from along: the pair still faces each other
 assert.equal(turn([floor,prop('a',KOMAINU,-3,0),prop('b',KOMAINU,3,0)]).changes.length,2);
 // a pair of two different models is not a pair
 assert.deepEqual(turn([floor,path,prop('a',KOMAINU,-3,0),prop('b',KOMAINU,3,0,0,{variant:78})]).changes,[]);
});

test('on the ordinary assembly path the turn is recorded and the pair stays clear; pinned coordinates keep every turn',()=>{
 const objects=[floor,path,prop('left',KOMAINU,-3,-14,.3),prop('right',KOMAINU,3,-14,-.3)];
 const assemble=(request='')=>{const raw=structuredClone(objects);return assembleGeneration(raw,validateObjects(structuredClone(raw)),{requirements:[]},{request});};
 const result=assemble();assert.deepEqual(result.issues,[]);
 assert.ok(Math.abs(result.objects.find(o=>o.id==='left').rot[1]-Math.PI/2)<1e-3);
 assert.equal(result.changes.filter(c=>/向かい合わせ/.test(c.reason)).length,2);assert.equal(inspectCollisions(result.objects).count,0);
 assert.deepEqual(assemble('座標を固定して配置する').objects.find(o=>o.id==='left').rot,[0,.3,0]);
});
