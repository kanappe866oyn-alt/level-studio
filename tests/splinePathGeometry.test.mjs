import test from 'node:test';
import assert from 'node:assert/strict';
import {createSplinePathGeometry} from '../src/core/splinePathGeometry.js';
import {validateObjects,SEMANTIC_PREFABS,MODE_CONFIG} from '../src/core/rules.js';
import {serializeSceneForAI} from '../src/core/sceneSerialization.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {inspectDraft} from '../src/core/generationQuality.js';
import {assembleGeneration} from '../src/core/generationAssembly.js';

test('flattened path geometry preserves its authored elevation and horizontal width with metre-based UVs',()=>{
  const points=[[0,4,-5],[0,4,0],[0,4,5]],g=createSplinePathGeometry(points,{radius:1.5,flatness:.08,textured:true});
  assert.ok(Math.abs(g.boundingBox.min.y-3.88)<1e-5);
  assert.ok(Math.abs(g.boundingBox.max.y-4.12)<1e-5);
  assert.ok(Math.abs(g.boundingBox.max.x-g.boundingBox.min.x-3)<1e-5);
  const uv=g.attributes.uv;assert.ok(Math.abs(uv.getX(64*9)-10)<1e-5);assert.equal(uv.getY(8),3);
  g.dispose();
});

test('an authored horizontal path top elevation is realized in the actual ribbon without flattening a graded path',()=>{
  const raw=[{id:'p',role:'path',type:'spline',pos:[0,1,0],size:[3,.1,10],rot:[0,0,0],variant:1,material:0,surface:'paving',surfaceY:1,points:[[0,.1,-5],[0,.1,0],[0,.1,5]]}];
  const result=assembleGeneration(raw,validateObjects(raw),{requirements:[]});assert.deepEqual(result.issues,[]);
  const p=result.objects.find(o=>o.id==='p'),g=createSplinePathGeometry(p.points,{radius:1.5,flatness:.08,textured:true});
  assert.ok(Math.abs(g.boundingBox.max.y-1)<1e-5);assert.equal(p.points[0][0],raw[0].points[0][0]);g.dispose();
  const sloped=[{...raw[0],points:[[0,0,-5],[0,1,0],[0,2,5]]}];
  assert.ok(assembleGeneration(sloped,validateObjects(sloped),{requirements:[]}).issues.length);
});

test('a curved ground path accepts paving and retains it through normalization, editing data and import',()=>{
  const raw=[{id:'g',role:'ground',type:'box',pos:[0,-.1,0],size:[20,.2,18],rot:[0,0,0],variant:1,material:0},
    {id:'p',role:'path',type:'spline',name:'散策路',pos:[0,.05,0],size:[2,.1,12],rot:[0,0,0],variant:1,material:0,surface:'paving',points:[[-4,.05,5],[0,.05,0],[3,.05,-5]]}];
  const objects=validateObjects(raw);
  assert.deepEqual(inspectDraft(objects,'free',{includeNavigation:false}),[]);
  const p=objects.find(o=>o.id==='p');assert.equal(p.spatialAppearance.surface,'paving');
  const project={objects,metadata:{game_mode:'free'}};
  for(const saved of [validateObjects(objects),validateObjects(JSON.parse(serializeSceneForAI(objects))),validateProjectImport(project,SEMANTIC_PREFABS,MODE_CONFIG).objects]){
    const path=saved.find(o=>o.id==='p');assert.deepEqual(path.points,p.points);assert.equal(path.spatialAppearance.surface,'paving');
  }
  const g=createSplinePathGeometry(p.points,{radius:1,flatness:.08,textured:true});
  assert.ok(g.attributes.position.array.every(Number.isFinite));g.dispose();
});
