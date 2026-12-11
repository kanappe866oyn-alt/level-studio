import test from 'node:test';
import assert from 'node:assert/strict';
import DATA from '../src/data/native_overlap_geometry.json' with {type:'json'};
import LIBRARY from '../src/data/model_library.json' with {type:'json'};
import {nativeModelsIntersect} from '../src/core/nativeModelOverlap.js';
import {fitObjectClearance} from '../src/core/assemblyClearance.js';
import {inspectCollisions,validateObjects} from '../src/core/rules.js';
import {getModelDefault} from '../src/core/modelCatalog.js';

const model=(id,role,variant,x,z,extra={})=>{const size=getModelDefault(role,variant).size;return {id,name:id,role,variant,type:'box',material:0,pos:[x,size[1]/2,z],size,rot:[0,0,0],...extra};};
const floor={id:'floor',name:'地面',role:'ground',type:'box',pos:[0,-.1,0],size:[60,.2,60],rot:[0,0,0],variant:1,material:0};
const boxesOverlap=(a,b)=>[0,1,2].every(i=>Math.abs(a.pos[i]-b.pos[i])<(a.size[i]+b.size[i])/2);
const BUS_STOP=154,BENCH=153,SWING=152,TRAFFIC_LIGHT=157,HELICOPTER=21,TANK=15,SHIP=13,LANTERN=78;

test('every prop and vehicle of the world sets is in the shape review data, bound to its shipped bytes',()=>{
 const keys=Object.entries(LIBRARY).filter(([k,v])=>/^world-set-\d+$/.test(v.pack)&&['prop','vehicle'].includes(k.split('/')[0])).map(([k])=>k);
 assert.ok(keys.length>=79,`${keys.length} world-set props and vehicles`);
 for(const key of keys){
  assert.ok(DATA[key]?.components?.length,`${key} has no review data`);
  assert.equal(DATA[key].sha256,LIBRARY[key].sha256,`${key} data does not match its GLB`);
 }
 for(const key of Object.keys(DATA))assert.ok(['prop','vehicle'].includes(key.split('/')[0]),`${key}: only props and vehicles are read`);
});

test('a bench beside the bus shelter, where only the boxes meet, is clear; the same bench in the shelter is a model-checked candidate',()=>{
 const stop=model('stop','prop',BUS_STOP,0,0);
 const beside=model('bench','prop',BENCH,-2.5,-1),inside=model('bench','prop',BENCH,0,0);
 assert.ok(boxesOverlap(stop,beside),'the boxes meet');
 assert.equal(nativeModelsIntersect(stop,beside),false);
 assert.equal(nativeModelsIntersect(beside,stop),false,'the order does not matter');
 assert.equal(nativeModelsIntersect(stop,inside),true);
 assert.equal(inspectCollisions(validateObjects([floor,stop,beside])).count,0);
 const flagged=inspectCollisions(validateObjects([floor,stop,inside]));assert.equal(flagged.count,1);assert.equal(flagged.pairs[0].method,'model');
 assert.deepEqual(fitObjectClearance([floor,stop,beside],{request:''}).moves,[],'nothing is moved for a clear pair');
});

test('a vehicle, ship or signal arm is judged by its surfaces: boxes that meet without touching are common, and a real crossing is still found',()=>{
 const pairs=[['vehicle',HELICOPTER,'prop',BENCH],['vehicle',TANK,'prop',LANTERN],['vehicle',SHIP,'prop',LANTERN],['prop',SWING,'prop',BENCH],['prop',TRAFFIC_LIGHT,'prop',BENCH]];
 for(const [bigRole,bigVariant,smallRole,smallVariant] of pairs){
  const big=model('big',bigRole,bigVariant,0,0),reach=Math.max(...big.size)/2+Math.max(...getModelDefault(smallRole,smallVariant).size)/2;
  let boxHits=0,clear=0,crossing=0;
  for(let x=-reach;x<=reach;x+=.25)for(let z=-reach;z<=reach;z+=.25){
   const small=model('small',smallRole,smallVariant,x,z);if(!boxesOverlap(big,small))continue;
   boxHits++;const result=nativeModelsIntersect(big,small);
   assert.notEqual(result,null,`${bigRole}/${bigVariant} is in the data`);
   assert.equal(nativeModelsIntersect(small,big),result,'symmetric');
   if(result===false)clear++;else crossing++;
  }
  assert.ok(boxHits>40,`${bigRole}/${bigVariant}: ${boxHits} placements where the boxes meet`);
  assert.ok(clear>0,`${bigRole}/${bigVariant}: some meeting boxes are clear by surface`);
  assert.ok(crossing>0,`${bigRole}/${bigVariant}: some are real crossings`);
 }
});

test('a lantern standing in a ship is moved out by the ordinary fit; one whose box meets the hull but whose surfaces do not is left',()=>{
 const ship=model('ship','vehicle',SHIP,0,0);
 const search=(wanted)=>{for(let x=-9;x<=9;x+=.25)for(let z=-9;z<=9;z+=.25){const lantern=model('toro','prop',LANTERN,x,z);if(boxesOverlap(ship,lantern)&&nativeModelsIntersect(ship,lantern)===wanted)return lantern;}return null;};
 const clear=search(false),stuck=search(true);
 assert.ok(clear&&stuck);
 assert.deepEqual(fitObjectClearance([floor,ship,clear],{request:''}).moves,[]);
 assert.equal(inspectCollisions(validateObjects([floor,ship,clear])).count,0);
 const result=fitObjectClearance([floor,ship,stuck],{request:''});
 assert.deepEqual(result.moves.map(m=>m.id),['toro']);
 assert.equal(nativeModelsIntersect(ship,{...stuck,pos:result.moves[0].after}),false);
});
