import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { sampleTerrainRelief } from '../src/core/terrainRelief.js';
import { surfaceTop } from '../src/core/spatialGeometry.js';
const draft=()=>({objects:[{id:'g',role:'ground',pos:[0,-.5,0],size:[60,1,60],rot:[0,0,0]}],terrainDesign:{enabled:true,material:'rock',baseHeight:0,hills:[],pads:[],paths:[],ridges:[{radius:8,points:[{x:-20,z:0,rise:6},{x:0,z:0,rise:6},{x:0,z:20,rise:10}]}]}});
test('bent mountain chain keeps its shape and varying heights in the actual mesh',()=>{
  const d=draft(),before=structuredClone(d),terrain=compileTerrainDesign(d).objects[1];
  for(const [x,z,h] of [[-20,0,6],[0,0,6],[0,10,8],[0,20,10],[15,-15,0]]) assert.ok(Math.abs(surfaceTop(terrain,x,z)-h)<.001);
  assert.deepEqual(d,before);
  const restored=JSON.parse(JSON.stringify(terrain));assert.equal(surfaceTop(restored,0,10),surfaceTop(terrain,0,10));
});
test('valley follows the same authored bends without raising surrounding ground',()=>{
  const d=draft();d.terrainDesign.ridges[0].points.forEach(p=>p.rise=-5);
  const terrain=compileTerrainDesign(d).objects[1];
  assert.ok(Math.abs(surfaceTop(terrain,0,10)+5)<.001);
  assert.ok(Math.abs(surfaceTop(terrain,15,10))<.001);
});
test('subdividing a ridge does not add height at its joints',()=>{
  const d=draft().terrainDesign;d.ridges[0].points=[{x:-20,z:0,rise:6},{x:20,z:0,rise:6}];
  const original=sampleTerrainRelief(d,0,2);d.ridges[0].points.splice(1,0,{x:0,z:0,rise:6});
  assert.equal(sampleTerrainRelief(d,0,2),original);
});
test('flat sites override ridge relief and malformed ridges fail explicitly',()=>{
  const d=draft();d.terrainDesign.pads=[{x:0,z:0,width:8,depth:8,height:3}];
  assert.ok(Math.abs(surfaceTop(compileTerrainDesign(d).objects[1],0,0)-3)<.001);
  d.terrainDesign.ridges[0].points[1]={...d.terrainDesign.ridges[0].points[0]};
  assert.throws(()=>compileTerrainDesign(d),/0.5m/);
});
