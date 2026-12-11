import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compileTerrainDesign} from '../src/core/terrainDesign.js';
import {inspectExplicitTerrainDirections} from '../src/core/terrainRequirements.js';
import recorded from './fixtures/terrainDirectionAiRepair.json' with {type:'json'};
import {inspectTerrainRoutes} from '../src/core/terrainRouteInspection.js';
import {validateObjects} from '../src/core/rules.js';
function scene(x,z){return compileTerrainDesign({objects:[{id:'g',role:'ground',pos:[20,-.5,20],size:[40,1,40],rot:[0,0,0]}],terrainDesign:{enabled:true,baseHeight:0,material:'grass',hills:[],paths:[],pads:[{x,z,width:6,depth:6,height:2}]}});}
test('absolute plaza direction uses ground centre and actual surface',()=>{
  for(const [dir,x,z] of [['北',20,10],['南',20,30],['東',30,20],['西',10,20]]){
    const s=scene(x,z);assert.deepEqual(inspectExplicitTerrainDirections(s.objects,s.terrainCompilation,`${dir}の小さな平場につながる道`),[]);
    const opposite=scene(40-x,40-z);assert.equal(inspectExplicitTerrainDirections(opposite.objects,opposite.terrainCompilation,`${dir}の小さな平場につながる道`).length,1);
  }
});
test('relative and negated requests are left to semantic review',()=>{
  const s=scene(20,30);
  for(const request of ['建物の北の広場','北の広場ではなく南の広場','北東の広場','広場の北側に木'])assert.deepEqual(inspectExplicitTerrainDirections(s.objects,s.terrainCompilation,request),[]);
});

test('ridge bend checks its end location and direction independent of point order',()=>{
  const s=scene(20,10),points=[{x:10,z:30,rise:5},{x:10,z:10,rise:5},{x:20,z:10,rise:5}];
  s.terrainCompilation.source.ridges=[{radius:5,points}];
  assert.deepEqual(inspectExplicitTerrainDirections(s.objects,s.terrainCompilation,'北端で東へ曲がる尾根'),[]);
  points.reverse();assert.deepEqual(inspectExplicitTerrainDirections(s.objects,s.terrainCompilation,'北端で東へ曲がる尾根'),[]);
  assert.equal(inspectExplicitTerrainDirections(s.objects,s.terrainCompilation,'南端で東へ曲がる尾根').length,1);
  assert.equal(inspectExplicitTerrainDirections(s.objects,s.terrainCompilation,'北端で西へ曲がる尾根').length,1);
});

test('actual AI correction preserves north plaza, northward ridge turn and walkable route',()=>{
  const stage=compileTerrainDesign(recorded),objects=validateObjects(stage.objects);
  assert.deepEqual(inspectExplicitTerrainDirections(objects,stage.terrainCompilation,'北端で東へ曲がる尾根。北の小さな平場'),[]);
  assert.deepEqual(inspectTerrainRoutes(objects,stage.terrainCompilation),{checked:1,issues:[]});
});

test('a ridge that bends at its end and then hooks back is read by its longer spine',()=>{
  // Recorded Gemini ridge: west spine north, east at the north end, short hook south.
  const s=scene(20,10),points=[{x:-28,z:28,rise:8},{x:-28,z:-28,rise:8},{x:-10,z:-28,rise:6},{x:-10,z:-10,rise:4}];
  s.terrainCompilation.source.ridges=[{radius:12,points}];
  const check=request=>inspectExplicitTerrainDirections(s.objects,s.terrainCompilation,request).length;
  assert.equal(check('北端で東へ曲がる尾根'),0);
  points.reverse();assert.equal(check('北端で東へ曲がる尾根'),0);
  assert.equal(check('北端で西へ曲がる尾根'),1);
  assert.equal(check('南端で東へ曲がる尾根'),1);
});
