import test from 'node:test';
import assert from 'node:assert/strict';
import DATA from '../src/data/native_overlap_geometry.json' with {type:'json'};
import {nativeModelsIntersect} from '../src/core/nativeModelOverlap.js';
import {fitObjectClearance} from '../src/core/assemblyClearance.js';
import {inspectCollisions,validateObjects} from '../src/core/rules.js';
import {getModelDefault} from '../src/core/modelCatalog.js';

const model=(id,role,variant,x,z,extra={})=>{const size=getModelDefault(role,variant).size;return {id,name:id,role,variant,type:'box',material:0,pos:[x,size[1]/2,z],size,rot:[0,0,0],...extra};};
const floor={id:'floor',name:'地面',role:'ground',type:'box',pos:[0,-.1,0],size:[60,.2,60],rot:[0,0,0],variant:1,material:0};
const TOWN=[...Array.from({length:12},(_,i)=>`prop/${93+i}`),'vehicle/4','vehicle/5','vehicle/6'];

test('the town and harbour props and the three vehicles are in the shape review data',()=>{
 for(const key of TOWN)assert.ok(DATA[key]?.components?.length,key);
});

test('a vehicle is checked against its real body: a lantern whose cap overhangs the car above its roof is clear, one standing in the car is a model-checked candidate',()=>{
 const car=model('car','vehicle',4,0,0),lantern=x=>model('toro','prop',78,x,0);
 // the cap is 1.65 m up and the car's roof 1.47 m: the boxes overlap, the surfaces do not
 assert.equal(nativeModelsIntersect(car,lantern(1.4)),false);
 assert.equal(nativeModelsIntersect(lantern(1.4),car),false);
 assert.equal(nativeModelsIntersect(car,lantern(1)),true);
 const beside=inspectCollisions(validateObjects([floor,car,lantern(1.4)])),inside=inspectCollisions(validateObjects([floor,car,lantern(1)]));
 assert.equal(beside.count,0);assert.equal(inside.count,1);assert.equal(inside.pairs[0].method,'model');
 assert.equal(nativeModelsIntersect({...car,customModelUrl:'x.glb'},lantern(1)),null);
 assert.equal(nativeModelsIntersect(model('rover','vehicle',1,0,0),lantern(1)),null,'a vehicle that is not in the data keeps the box check');
});

test('the bollard and the fish crates of the recorded harbour are a real intersection, cleared by the ordinary fit',()=>{
 const bollard=model('bollard','prop',95,-2,-1),crates=model('crates','prop',96,-1,-1,{rot:[0,.5,0]});
 assert.equal(nativeModelsIntersect(bollard,crates),true);
 const result=fitObjectClearance([floor,bollard,crates],{request:''});
 assert.deepEqual(result.moves.map(m=>m.id),['bollard']);assert.ok(result.moves[0].distance<=.5);assert.deepEqual(result.unresolved,[]);
 const moved=[floor,{...bollard,pos:result.moves[0].after},crates];
 assert.equal(nativeModelsIntersect(moved[1],crates),false);assert.equal(inspectCollisions(validateObjects(moved)).count,0);
});

test('a vehicle is moved by the fit only for a real intersection, and a slide never changes whether the centre is over water',()=>{
 const car=model('car','vehicle',4,0,0);
 const moved=fitObjectClearance([floor,car,model('toro','prop',78,1,0)],{request:''});
 assert.deepEqual(moved.moves.map(m=>m.id),['toro'],'the small free model gives way to the car');
 assert.deepEqual(fitObjectClearance([floor,car,model('toro','prop',78,1.4,0)],{request:''}).moves,[],'boxes that overlap without touching surfaces are left');
 // two bollards in a pond only 70 cm wide cannot be separated without leaving the water: left as a visible candidate.
 const pond={id:'pond',name:'池',role:'water',type:'box',variant:1,material:0,pos:[0,-.2,0],size:[.7,.1,.7],rot:[0,0,0]};
 const a=model('a','prop',95,0,0),b=model('b','prop',95,.1,0);a.pos[1]=b.pos[1]=.1;
 const stuck=fitObjectClearance([floor,pond,a,b],{request:''});
 assert.deepEqual(stuck.moves,[]);assert.equal(stuck.unresolved.length,1);
 const dry=fitObjectClearance([floor,{...pond,pos:[40,-.2,40]},a,b],{request:''});
 assert.equal(dry.moves.length,1,'the same pair on dry land is separated');
});
