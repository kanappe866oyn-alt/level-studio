import test from 'node:test';
import assert from 'node:assert/strict';
import { waterKind, liquidType, fallNotice, createFallSequence, createWaterViewState } from '../src/core/water.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { validateObjects, SEMANTIC_PREFABS } from '../src/core/rules.js';
import { packProject } from '../src/core/modelData.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { createPlayProgress } from '../src/core/playProgress.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { dioramaHazards, dioramaDynamicColliders } from '../src/diorama/collision.js';
import { Kit } from '../src/diorama/kit.js';
import { TileMap, emitTerrain } from '../src/diorama/terrain.js';
import { resolveTheme } from '../src/diorama/themes.js';
import { materialKey, materialFor, mergeParts, updateLiquids } from '../src/diorama/render/geometry.js';
import { createPlayAudioBus, releasePlayAudioBus, setPlayAudioSubmerged } from '../src/components/playAudioBus.js';

const water = {id:'water',role:'water',type:'box',name:'池',pos:[4,0,0],size:[3,0.1,3],rot:[0,0,0]};
test('old JSON defaults to falling water; all kinds survive save/import and unknown labels safely fall back', () => {
 for(const value of [undefined,'fall','wade','dive','unknown','__proto__',null]){
  const input={...water,...(value === undefined ? {} : {waterKind:value})};
  const saved=JSON.parse(JSON.stringify({objects:[input]}));
  const restored=validateProjectImport(saved,{water:{variants:1}},{free:{}}).objects[0];
  assert.equal(waterKind(restored.waterKind),waterKind(value)); assert.deepEqual(restored.pos,input.pos);
  if(value===undefined)assert.deepEqual(restored,input,'legacy JSON must not gain a new field during import');
  assert.deepEqual(restored.size,input.size);
  const normalized=validateObjects([input]).find(o=>o.id==='water');
  assert.equal(waterKind(normalized.waterKind),waterKind(value));
  const project=JSON.parse(JSON.stringify(packProject({objects:[normalized]})));
  const imported=validateProjectImport(project,SEMANTIC_PREFABS,{free:{}}).objects;
  assert.equal(waterKind(validateObjects(imported).find(o=>o.id==='water').waterKind),waterKind(value));
 }
});
test('dry-route checking keeps all water kinds hazardous and retains checkpoint recovery', () => {
 const ground={id:'g',role:'ground',type:'box',pos:[0,-0.5,0],size:[30,1,30]};
 const checkpoint={id:'c',role:'checkpoint',type:'box',name:'岸',pos:[0,0.5,0],size:[1,1,1]};
 const samples=[];
 for(const waterKind of ['fall','wade','dive']){
  const objects=[ground,checkpoint,{...water,waterKind}], w=createSpatialWorld(objects,{swimming:false}), p=createPlayProgress(objects,w,[-5,0,0]);
  p.arrive([0,0,0]); let s={x:2,y:0,z:0,vy:0},falls=0;
  for(let i=0;i<180;i++){s=advanceWalker(w,s,5/60,0,1/60);if(w.dangerous(s.x,s.z,s.y)){falls++;const feet=p.recover().feet;assert.deepEqual(feet,[0,0,0]);s={x:feet[0],y:feet[1],z:feet[2],vy:0};}}
  samples.push({falls,s});assert.equal(w.hazardAt(4,0,0).waterKind,waterKind);
 }
 assert.ok(samples[0].falls>0); assert.deepEqual(samples[1],samples[0]);assert.deepEqual(samples[2],samples[0]);
});
test('adjacent water kinds stay distinct in terrain, JSON, material and hazard metadata', () => {
 const theme=resolveTheme('forest_village'), map=new TileMap(6,2), k=new Kit(theme,()=>0.5);
 for(const [i,waterKind] of ['fall','wade','dive'].entries())map.set(i,0,{s:'water',h:0,depth:0.8,waterKind,shallow:i===1});
 emitTerrain(k,map,theme);
 const parts=k.parts.filter(p=>p.m==='water');assert.deepEqual(parts.map(p=>p.waterKind),['fall','wade','dive']);
 const o={id:'o',role:'diorama',pos:[0,0,0],rot:[0,0,0],diorama:{parts:k.parts,colliders:k.colliders,hazards:k.hazards}};
 assert.deepEqual(dioramaHazards([JSON.parse(JSON.stringify(o))]).map(h=>h.waterKind),['fall','wade','dive']);
 const meshes=mergeParts(parts);assert.equal(meshes.length,3);
 const mats=parts.map(p=>materialFor(materialKey(p)));assert.ok(mats[0].opacity>0.95);assert.ok(mats[1].opacity<0.5);assert.notEqual(mats[1],mats[2]);
 updateLiquids(0,1,null);assert.ok(mats[0].emissiveIntensity<0.1);updateLiquids(0,0,null);
});
test('legacy liquid hazards are identified without changing their boxes, including rotated pieces', () => {
 for(const [m,c,tx,kind] of [['water','#336699',null,'water'],['goo','#336699',null,'water'],['goo','#9b59d0','toy','goo'],['goo','#ff5500',null,'lava'],['goo','#ff5599','candy','syrup']]){
  const h={p:[0,-0.4,0],s:[4,1.2,4],ry:0};
  const obj={id:'old',role:'diorama',pos:[10,0,5],rot:[0,Math.PI/2,0],diorama:{parts:[{m,c,tx,p:[0,-0.05,0],s:[4,0.1,4]}],hazards:[h]}};
  const [out]=dioramaHazards([obj]);assert.equal(out.liquidType,kind);assert.deepEqual(out.pos,[10,-0.4,5]);assert.deepEqual(out.size,h.s);
 }
 assert.equal(liquidType({role:'pit'}),'pit');assert.notEqual(fallNotice('lava'),fallNotice('water'));assert.notEqual(fallNotice('pit'),fallNotice('water'));
});
test('splash precedes recovery, repeated contacts do not duplicate recovery, and restarting clears it', () => {
 const s=createFallSequence();let calls=0;
 assert.equal(s.start('water',[1,2,3]),true);assert.equal(s.start('lava',[4,5,6]),false);
 for(let i=0;i<26;i++)s.tick(1/60,()=>calls++);
 assert.equal(calls,0);s.tick(0.03,()=>calls++);assert.equal(calls,1);
 for(let i=0;i<120;i++)s.tick(1/60,()=>calls++);assert.equal(calls,1);
 s.start('lava',[0,0,0]);s.reset();s.tick(1,()=>calls++);assert.equal(calls,1);
});
test('underwater time has one clock, no breath limit, and resets on exit', () => {
 const v=createWaterViewState();assert.equal(v.update(1),false);v.setSubmerged(true);
 for(let i=0;i<7200;i++)v.update(1);assert.equal(v.seconds,7200);assert.equal(v.submerged,true);
 v.setSubmerged(false);assert.equal(v.seconds,0);assert.equal(v.update(1),false);
});
test('rising water and rising lava keep different recovery notices, including legacy saves', () => {
 for(const [m,c,kind] of [['water','#336699','water'],['glow','#ff5500','lava']]){
  const obj={id:'rising',role:'diorama',pos:[0,0,0],diorama:{parts:[{m,c,a:0,p:[0,-21,0],s:[10,40,10]}],anims:[{type:'rise',amp:4,speed:0.1}],colliders:[{p:[0,-21,0],s:[10,40,10],a:0,hazard:true,tag:'rising'}]}};
  assert.equal(dioramaDynamicColliders([obj])[0].liquidType,kind);
 }
});
test('submerging filters every play-audio bus, including audio created while already underwater', () => {
 const frequencies=[];
 const context={state:'running',currentTime:1,destination:{},createBiquadFilter:()=>({connect(){},disconnect(){},frequency:{value:0,setTargetAtTime(value){frequencies.push(value);}}})};
 const a=createPlayAudioBus(context),b=createPlayAudioBus(context);
 setPlayAudioSubmerged(true);assert.deepEqual(frequencies,[650,650]);
 const c=createPlayAudioBus(context);assert.equal(c.frequency.value,650);
 setPlayAudioSubmerged(false);assert.deepEqual(frequencies.slice(2),[18000,18000,18000]);
 for(const filter of [a,b,c])releasePlayAudioBus(filter);
});
test('both water faces and shore foam receive the procedural shader; goo keeps its established finish', async () => {
 const previousDocument=globalThis.document,previousImageData=globalThis.ImageData;
 try {
  globalThis.document={createElement:()=>({getContext:()=>({putImageData(){}})})};globalThis.ImageData=class {constructor(data,width,height){Object.assign(this,{data,width,height});}};
  const render=await import('../src/diorama/render/geometry.js?water85Shader');
  for(const kind of ['fall','wade','dive']){
   const m=render.materialFor(render.materialKey({m:'water',c:'#336699',waterKind:kind,shallow:true}));
   const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n#include <normalmap_pars_fragment>'};
   m.onBeforeCompile(shader);assert.match(shader.vertexShader,/vWaterUp = normal.y/);assert.match(shader.fragmentShader,/waveNormal\(\)/);
   assert.equal(m.forceSinglePass,true);assert.ok(shader.uniforms.uWaterDay);
   if(kind==='fall')assert.match(shader.fragmentShader,/float foam/);else assert.match(shader.fragmentShader,/vWaterUp < -0.5/);
   const courseWater=render.materialFor(render.materialKey({m:'goo',c:'#3fa8e0',waterKind:kind}));
   assert.equal(courseWater.userData.waterKind,kind,'a course water pit uses the same appearance contract');
  }
  const foam=render.materialFor(render.materialKey({m:'foam',c:'#f2fbff',waterKind:'fall'}));
  const shader={uniforms:{},vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <alphamap_fragment>'};
  foam.onBeforeCompile(shader);assert.match(shader.fragmentShader,/vShore/);assert.ok(shader.uniforms.uTime);
  assert.match(render.materialKey({m:'goo',c:'#ff5599',tx:'candy'}),/gsyrup$/);
  assert.match(render.materialKey({m:'goo',c:'#9b59d0',tx:'toy'}),/gwater$/,'factory liquid retains its established finish');
  for(const p of [{m:'water',c:'#ff5a1a'},{m:'water',c:'#ff9ac8',tx:'candy'},{m:'water',c:'#9b59d0',tx:'toy'}]){
   const material=render.materialFor(render.materialKey(p));assert.equal(material.opacity,0.84);assert.equal(material.userData.waterKind,'legacy');
  }
 } finally { if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;if(previousImageData===undefined)delete globalThis.ImageData;else globalThis.ImageData=previousImageData; }
});
