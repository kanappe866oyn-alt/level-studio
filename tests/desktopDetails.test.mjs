import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import REGISTRY from '../src/data/model_author_registry.json' with {type:'json'};
import ASSETS from '../src/assets.json' with {type:'json'};
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {getModelDefault} from '../src/core/modelCatalog.js';
import {getModelInfo} from '../src/core/modelLibrary.js';
import {measureVisibleModel} from '../src/core/modelSizing.js';
import {selectModelContext} from '../src/core/modelSelectionContext.js';
import {compileCompositionUnits} from '../src/core/compositionUnits.js';
import {assembleGeneration} from '../src/core/generationAssembly.js';
import {validateObjects} from '../src/core/rules.js';
import {inspectNativeModelPlacement} from '../src/core/nativeModelPlacement.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {createDraftSnapshot,validateDraft} from '../src/core/draftStorage.js';
import {serializeSceneForAI} from '../src/core/sceneSerialization.js';
import {createEmptyLogs} from '../src/core/sampleProjects.js';
const ids=['book_notebook_stack','ceramic_mug_stationery','craft_tool_tray'];
const variants=ids.map(id=>REGISTRY[id]?.variant);

test('new tabletop props load with real small dimensions, original materials and bounded draw calls',async()=>{
 for(const [i,id]of ids.entries()){
  const variant=variants[i];assert.ok(Number.isInteger(variant));const info=getModelInfo('prop',variant),model=getModelDefault('prop',variant);
  assert.equal(info.authoredKey,id);assert.equal(info.category,'desktop');assert.equal(info.externalAssets,false);
  const bytes=await readFile(new URL(`../public/prop/${variant}.glb`,import.meta.url));assert.equal(createHash('sha256').update(bytes).digest('hex'),info.sha256);
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));assert.ok(!json.images?.length);assert.ok(json.buffers.every(b=>!b.uri));assert.ok(json.materials.length>=2);
  const scene=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'')).scene,measured=measureVisibleModel(scene);
  assert.deepEqual(measured.size,model.size);assert.ok(measured.size[0]<=.42&&measured.size[2]<=.42&&measured.size[1]<=.26);assert.ok(Math.abs(measured.minY)<1e-6);
  let meshes=0;scene.traverse(o=>{if(o.isMesh){meshes++;for(const a of Object.values(o.geometry.attributes))assert.ok([...a.array].every(Number.isFinite));o.geometry.dispose();[].concat(o.material).forEach(m=>m.dispose());}});assert.ok(meshes<=8);
 }
});

test('the ordinary request catalogue offers actual books, stationery and tools without introducing objects',()=>{
 const context=selectModelContext('資料や本、文具、制作道具が使われる共同制作室。');
 for(const variant of variants)assert.ok(context.models.some(m=>m.key===`prop/${variant}`));
 const excluded=selectModelContext('机だけ。本とノートの束、マグカップとペン立て、制作道具のトレーは不要。');
 for(const variant of variants)assert.ok(!excluded.models.some(m=>m.key===`prop/${variant}`));
 assert.ok(context.models.every(m=>m.pos===undefined&&m.count===undefined));
});

test('tabletop details retain their native scale and support through rotated assembly and five persistence paths',()=>{
 const floor={id:'floor',name:'床',role:'ground',variant:1,type:'box',material:0,pos:[0,-.1,0],size:[8,.2,6],rot:[0,0,0]},deskSize=getModelDefault('prop',11).size;
 const single={mode:'single',width:0,depth:0,gap_width:0,gap_depth:0,stagger:false};
 const member=(id,variant,x=0,support_member='')=>({id,name:getModelInfo('prop',variant).label,model_key:`prop/${variant}`,position:[x,0,0],yaw:0,support_member,facing_member:'',coverage:single});
 for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  const plan={overall_intent:'資料と道具を実際の机上へ',spatial_plan:'用途に合う一組',tradeoffs:[],units:[{id:'work',label:'制作',purpose:'天板を使う',spacing_layer:'none',max_gap:0,target_span:[0,0],placements:[{position:[0,0,0],yaw}],members:[member('desk',11),...variants.map((v,i)=>member(ids[i],v,(i-1)*.42,'desk'))]}]};
  const compiled=compileCompositionUnits({objects:[floor]},plan);assert.deepEqual(compiled.issues,[]);
  const assembled=assembleGeneration(compiled.draft.objects,validateObjects(compiled.draft.objects),{requirements:[]});assert.deepEqual(assembled.issues,[]);assert.deepEqual(inspectNativeModelPlacement(assembled.objects),[]);
  const project={metadata:{game_mode:'free',theme:'机上の実寸検査',design_rationale:compiled.draft.design_rationale},logs:createEmptyLogs(),objects:assembled.objects};
  const restored=validateDraft({id:'details',savedAt:new Date().toISOString(),...createDraftSnapshot(project,{inputText:'机上の小物',dummyPos:[0,0,0],showDummy:false,isPartialEdit:false})});
  const forms=[project.objects,validateObjects(project.objects),validateObjects(JSON.parse(serializeSceneForAI(project.objects))),validateProjectImport(project,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG).objects,restored.project.objects];
  for(const objects of forms)for(const variant of variants){const o=objects.find(o=>o.role==='prop'&&o.variant===variant);assert.ok(o);assert.deepEqual(o.size,getModelDefault('prop',variant).size);assert.equal(o.modelGrounding.surfaceId,'work__1__desk');assert.ok(Math.abs(o.pos[1]-o.size[1]/2-deskSize[1])<.001);assert.equal(o.material,0);}
 }
});
