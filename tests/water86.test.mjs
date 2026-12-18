import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpatialWorld} from '../src/core/spatialGeometry.js';
import {advanceWalker,waterMotion,SWIMMING} from '../src/core/walkingPhysics.js';
import {unsupportedPlayFeatures} from '../src/core/unsupportedPlay.js';
import {resolvePlayStart} from '../src/core/playStart.js';
import {generateDiorama} from '../src/diorama/generate.js';
import {inspectWater} from '../src/core/waterNavigation.js';
import {freeSpot} from '../src/diorama/editing.js';
import {Kit} from '../src/diorama/kit.js';
import {TileMap,emitTerrain} from '../src/diorama/terrain.js';
import {resolveTheme} from '../src/diorama/themes.js';

const box=(id,role,pos,size,extra={})=>({id,role,type:'box',pos,size,rot:[0,0,0],...extra});
const water=box('w','water',[0,-0.05,0],[12,0.1,10],{waterKind:'wade'});
const bed=box('bed','ground',[0,-3.5,0],[12,1,10]);
const walk=(world,start,dx,dz,seconds=2)=>{let s={...start,vy:start.vy||0};for(let i=0;i<seconds*60;i++)s=advanceWalker(world,s,dx/60,dz/60,1/60);return s;};
test('shallow water slows walking; deep water floats and slows further, at 30/60/120 Hz',()=>{
 for(const hz of [30,60,120]) {
  const shallow=createSpatialWorld([water,box('bed','ground',[0,-1,0],[12,1,10])],{swimming:true});
  const deep=createSpatialWorld([water,bed],{swimming:true});
  for(const [world,y,speed,swim] of [[shallow,-0.5,SWIMMING.wadeSpeed,false],[deep,-SWIMMING.waist,SWIMMING.swimSpeed,true]]) {
   let s={x:-3,y,z:0,vy:0};for(let i=0;i<hz;i++)s=advanceWalker(world,s,5/hz,0,1/hz);
   assert.ok(Math.abs(s.x-(-3+5*speed))<0.002);
   assert.ok(Math.abs(s.y-y)<0.001);assert.equal(waterMotion(world,s).swimming,swim);
   assert.equal(world.dangerous(s.x,s.z,s.y),false);
  }
 }
});
test('low bank is climbable and the outer water edge is closed',()=>{
 const bank=box('bank','ground',[16,-0.2,0],[20,1,10]);
 const w=createSpatialWorld([water,bed,bank],{swimming:true});
 const out=walk(w,{x:4,y:-0.95,z:0},5,0,3);
 assert.ok(out.x>6.5);assert.ok(Math.abs(out.y-0.3)<0.001);
 const edge=walk(w,{x:-4,y:-0.95,z:0},-5,0,20);
 assert.ok(edge.x>=-6.001);assert.ok(edge.y>-1);
});
test('a low ceiling cannot capture swimmers; a high bank cannot be climbed',()=>{
 const roof=box('roof','wall',[0,0.5,0],[2,0.3,10]);
 const w=createSpatialWorld([water,bed,roof,box('bank','ground',[7,0.5,0],[2,1,10])],{swimming:true});
 const s=walk(w,{x:-3,y:-0.95,z:0},5,0,4);
 assert.ok(s.x<-1.3);assert.ok(s.y>-1);
 const back=walk(w,s,-5,0,1);assert.ok(back.x<s.x-1);
 const high=walk(w,{x:4,y:-0.95,z:3},5,0,3);assert.ok(high.x<5.7);
});
test('dry navigation excludes water beds; old water and dangerous liquids retain falling behavior',()=>{
 const dry=createSpatialWorld([water,bed],{swimming:false});assert.equal(dry.dangerous(0,0,-3),true);
 assert.equal(createSpatialWorld([water,bed]).dangerous(0,0,-3),true,'ordinary placement and checkers keep their dry behavior by default');
 for(const extra of [{waterKind:undefined},{waterKind:'fall'},{waterKind:'dive'},{waterKind:'wade',liquidType:'goo'}]) {
  const w=createSpatialWorld([{...water,...extra},bed]);assert.equal(w.waters.length,0);assert.equal(w.dangerous(0,0,-0.1),true);
 }
 assert.equal(unsupportedPlayFeatures('湖で泳ぐ',{mode:'free'}).length,0);
 assert.ok(unsupportedPlayFeatures('湖で泳ぐ',{mode:'fps'}).some(f=>f.feature==='swim'));
 assert.equal(unsupportedPlayFeatures('湖で泳ぐ',{mode:'athletic'}).length,0);
});
test('water lookup includes the same edge epsilon as the water footprint, across index cells',()=>{
 const w=createSpatialWorld([{...water,pos:[-86,-0.05,0]}, {...bed,pos:[-86,-3.5,0]}],{swimming:true});
 assert.ok(w.waterAt(-92-1.4e-14,0,-0.95));
 const state=walk(w,{x:-92-1.4e-14,y:-0.95,z:0},0,-5,0.5);
 assert.ok(state.z<-1);assert.ok(state.y>-1);
});
test('play starts on dry ground, never on the newly safe water bed',()=>{
 const ground=box('shore','ground',[8,-0.5,0],[4,1,10]),objects=[water,bed,ground];
 const s=resolvePlayStart(objects,createSpatialWorld(objects,{swimming:true}),[0,-3,0]);assert.ok(s[0]>=6);
 const placed=freeSpot(objects,[0,0],1,1);assert.ok(placed);assert.equal(placed[1],0,'editor placement must not place new pieces on the water bed');
});
test('generated lake and canal have exits from every sampled water spot and enter/swim/exit routes',()=>{
 for(const text of ['湖のほとりの小さな村','川と橋のある町']) {
  const r=generateDiorama({text,mode:'free',seed:7}),c=inspectWater(r.objects);
  assert.ok(r.report.checks.every(c=>c.ok));assert.ok(c.waters>0);assert.ok(c.swimSamples>0);
  assert.equal(c.ok,true,JSON.stringify(c.trapped));assert.ok(c.routes.length>0);
 }
});

test('water access preserves protected road banks for both deep and shallow water',()=>{
 for(const shallow of [false,true]) {
  const map=new TileMap(4,2),theme=resolveTheme('forest_village'),k=new Kit(theme,()=>0.5);
  k.mode='free';
  map.set(0,0,{h:0.6,s:'path'});
  map.set(1,0,{h:0,s:'water',depth:shallow ? 0.25 : 1.6,...(shallow ? {shallow:true} : {})});
  emitTerrain(k,map,theme,{bedDrop:true});
  assert.ok(k.colliders.some(c=>!c.walk && Math.abs(c.p[0]+0.15)<1e-6 && c.s[1]===1.2 && c.s[2]===2),'retain the complete road parapet');
 }
});

test('water checks refine narrow passages and still reject a truly closed water area',()=>{
 const pool={...water,size:[12,0.1,6]},floor={...bed,size:[12,1,6]};
 const bank=box('shore','ground',[8,-0.2,0],[4,1,6]);
 const upper=box('upper','wall',[0,0.5,1.475],[6,2,3.05]);
 const lower=edge=>box('lower','wall',[0,0.5,(-3+edge)/2],[6,2,edge+3]);
 const open=inspectWater([pool,floor,bank,upper,lower(-0.85)]);
 assert.equal(open.refinedFromSpacing,1);assert.equal(open.spacing,0.5);
 assert.ok(open.coarseTrapped>0);assert.equal(open.ok,true);assert.ok(open.routes.length>0);
 const closed=inspectWater([pool,floor,bank,upper,lower(-0.65)]);
 assert.equal(closed.ok,false);assert.ok(closed.trapped.length>0);
});
