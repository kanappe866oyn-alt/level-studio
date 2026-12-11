import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import REGISTRY from '../src/data/vegetation_registry.json' with {type:'json'};
import LIBRARY from '../src/data/model_library.json' with {type:'json'};
import ASSETS from '../src/assets.json' with {type:'json'};
import { getModelDefault } from '../src/core/modelCatalog.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { selectModelContext } from '../src/core/modelSelectionContext.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { validateGenerationBrief, inspectRequirements } from '../src/core/generationFidelity.js';
const prefix='quaternius-stylized-nature/';

test('detailed vegetation retains stable IDs and original alpha-masked PNG materials',async()=>{
  assert.equal(Object.keys(REGISTRY).length,24);
  assert.equal(REGISTRY[`${prefix}Flower_3_Single`].variant,12);
  assert.equal(REGISTRY[`${prefix}TwistedTree_1`].variant,20);
  for(const [key,entry] of Object.entries(REGISTRY)) {
    const libKey=`${entry.role}/${entry.variant}`, info=LIBRARY[libKey];
    assert.equal(info.intakeKey,key);assert.equal(info.nativeMaterials,true);
    assert.equal(info.license,'CC0-1.0');assert.equal(info.front,'unverified');
    const bytes=await readFile(new URL(`../public/${libKey}.glb`,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256);
    const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
    assert.ok(gltf.materials.some(m=>m.pbrMetallicRoughness?.baseColorTexture));
    assert.ok(gltf.images.every(i=>i.uri===undefined&&i.bufferView!==undefined));
    for(const m of gltf.materials.filter(m=>m.alphaMode==='MASK')) {
      assert.equal(m.doubleSided,true);assert.ok(m.alphaCutoff>0);
    }
    if(info.family==='flower')assert.ok(gltf.materials.some(m=>m.alphaMode==='MASK'));
  }
});

test('plant calibration keeps single flowers human-scaled and broad foliage within its footprint cap',()=>{
  for(const variant of [12,14]) assert.ok(getModelDefault('plant',variant).size[1]<=.75+1e-6);
  for(const [variant,cap] of [[20,1.4],[27,1.1],[28,1.8]]) {
    const size=getModelDefault('plant',variant).size;
    assert.ok(Math.max(size[0],size[2])<=cap+1e-6);
  }
  assert.equal(LIBRARY['plant/12'].placementForm,'single');
  assert.equal(LIBRARY['plant/13'].placementForm,'cluster');
  assert.match(LIBRARY['plant/13'].description,/1株を意味しない/);
});

test('all detailed vegetation stays native across editing serialization, JSON import and draft recovery',()=>{
  const objects=validateObjects([{id:'floor',role:'ground',size:[100,.2,80],pos:[0,-.1,0]},...Object.values(REGISTRY).map((r,i)=>{
    const model=getModelDefault(r.role,r.variant);
    return {id:`v${i}`,name:LIBRARY[`${r.role}/${r.variant}`].label,role:r.role,variant:r.variant,material:0,size:model.size,pos:[-35+i%6*14,model.size[1]/2,-22+Math.floor(i/6)*14],rot:[0,i*.17,0]};
  })]);
  const project={metadata:{game_mode:'free'},objects,logs:createEmptyLogs()};
  const snapshot=createDraftSnapshot(project,{inputText:'',dummyPos:[0,0,0],showDummy:false,isPartialEdit:false});
  const forms=[validateObjects(objects),validateObjects(JSON.parse(serializeSceneForAI(objects))),validateProjectImport(project,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG).objects,validateDraft({id:'vegetation',savedAt:new Date().toISOString(),...JSON.parse(JSON.stringify(snapshot))}).project.objects];
  for(const form of forms) for(const original of objects) {
    const actual=form.find(o=>o.id===original.id);assert.ok(actual);
    for(const key of ['role','variant','material','color','pos','size','rot','modelDimensions'])assert.deepEqual(actual[key],original[key],`${original.id}/${key}`);
  }
});

test('request-aware candidates expose detailed flowers and trees without adding vegetation to forbidden themes',()=>{
  const garden=selectModelContext('花壇と低木と木立。葉と花弁の細部が見える庭園。');
  for(const key of ['plant/12','plant/13','plant/14','plant/15','tree/16'])assert.ok(garden.models.some(m=>m.key===key),key);
  const explicit=selectModelContext('テクスチャ付き花の群生Bを使う。',{maxModels:1});
  assert.ok(explicit.models.some(m=>m.key==='plant/15'&&m.reason==='explicit'));
  const space=selectModelContext('SF基地。草花や木は不要。');
  assert.ok(space.models.every(m=>!['plant','tree'].includes(m.role)));
});

test('named tree and mushroom counts bind to their actual models rather than every tree or plant',()=>{
  const a='葉と枝が見える広葉樹Aを1本',b='曲がった幹と葉の広葉樹を2本',c='丸い傘のキノコは木陰に3個';
  const request=`${a}、${b}。${c}。木は合計3本。`;
  const reading={imageObservations:[],requirements:[a,b,c].map((evidence,i)=>({kind:'count',role:'tree',targetRole:'tree',comparison:'exact',value:String(i+1),evidence})),designGoals:[],spatialStrategy:'木陰と道を分ける',unsupported:[]};
  const brief=validateGenerationBrief(reading,{request,theme:'木立',mode:'free'});
  assert.equal(brief.requirements.filter(r=>r.modelKeys).length,3);
  const objects=[{role:'tree',variant:16},{role:'tree',variant:20},{role:'tree',variant:20},...Array.from({length:3},()=>({role:'plant',variant:29})),{role:'plant',variant:20}];
  assert.ok(inspectRequirements(objects,brief).every(r=>r.passed));
  const wrong=objects.map((o,i)=>i===2?{...o,variant:16}:o);
  assert.equal(wrong.filter(o=>o.role==='tree').length,3,'Total tree count alone is insufficient');
  assert.equal(inspectRequirements(wrong,brief).filter(r=>!r.passed).length,2);
});
