import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import ASSETS from '../src/assets.json' with {type:'json'};
import {validateObjects} from '../src/core/rules.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {createDraftSnapshot,validateDraft} from '../src/core/draftStorage.js';
import {serializeSceneForAI} from '../src/core/sceneSerialization.js';
import {getModelDefault} from '../src/core/modelCatalog.js';
import {inspectNativeModelPlacement} from '../src/core/nativeModelPlacement.js';
import {requirementIssues} from '../src/core/generationFidelity.js';
import {compileCompositionUnits} from '../src/core/compositionUnits.js';
import {assembleGeneration,finishGenerationSurfaces} from '../src/core/generationAssembly.js';
import {createPairedStageDesigner} from '../src/core/pairedStageDesign.js';
const root='output/desktop-details',run='output/requested-town/desktop-details-native-final',read=async p=>JSON.parse(await readFile(p,'utf8'));
const report=await read(`${run}/report.json`),project=await read(`${run}/project.json`);assert.equal(report.passed,true);
const restored=validateDraft({id:'desktop-details',savedAt:new Date().toISOString(),...createDraftSnapshot(project,{inputText:report.request,dummyPos:[0,0,0],showDummy:false,isPartialEdit:false})});
const forms=[project.objects,validateObjects(project.objects),validateObjects(JSON.parse(serializeSceneForAI(project.objects))),validateProjectImport(project,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG).objects,restored.project.objects];
for(const objects of forms){
 assert.deepEqual(requirementIssues(objects,project.metadata.design_rationale.generation_contract),[]);assert.deepEqual(inspectNativeModelPlacement(objects),[]);
 assert.equal(objects.filter(o=>o.role==='prop'&&o.variant===11).length,2);assert.equal(objects.filter(o=>o.role==='prop'&&o.variant===5).length,2);
 for(const variant of [72,73,74]){
  const o=objects.find(o=>o.role==='prop'&&o.variant===variant);assert.ok(o&&o.modelGrounding);assert.deepEqual(o.size,getModelDefault('prop',variant).size);
  const before=project.objects.find(b=>b.id===o.id);for(const key of ['pos','rot','size','material','variant','color','modelGrounding'])assert.deepEqual(o[key],before[key]);
 }
}
const studioRoot='output/requested-town/desktop-details-studio-fitted',studioReport=await read(`${studioRoot}/report.json`),studio=await read(`${studioRoot}/project.json`);assert.equal(studioReport.passed,true);
const studioDraft=validateDraft({id:'studio',savedAt:new Date().toISOString(),...createDraftSnapshot(studio,{inputText:studioReport.request,dummyPos:[0,0,0],showDummy:false,isPartialEdit:false})});
for(const objects of [studio.objects,validateObjects(studio.objects),validateObjects(JSON.parse(serializeSceneForAI(studio.objects))),validateProjectImport(studio,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG).objects,studioDraft.project.objects]){
 assert.deepEqual(requirementIssues(objects,studio.metadata.design_rationale.generation_contract),[]);assert.deepEqual(inspectNativeModelPlacement(objects),[]);
 assert.equal(objects.length,studio.objects.length);assert.deepEqual(objects.find(o=>o.role==='ground').size.filter((_,i)=>i!==1),[11,10]);
 for(const o of objects){const before=studio.objects.find(b=>b.id===o.id);for(const k of ['pos','rot','size','material','variant','modelGrounding'])assert.deepEqual(o[k],before[k]);}
}
const source=await read(`${studioRoot}/1-design.json`),compiled=compileCompositionUnits(source.stage,studio.metadata.design_rationale.generation_units.plan,{request:studioReport.request,fitFurniture:true});assert.deepEqual(compiled.issues,[]);
let replayPrograms=0,replayDetails=0;
const paired=createPairedStageDesigner({basePrompt:'',request:studioReport.request,requestDesign:async()=>source,requestCompositionProgram:async()=>{assert.equal(++replayPrograms,1,'measured fit must not request another allocation');return read('output/requested-town/desktop-details-studio/4-program.json');},requestCompositionPlan:async()=>{assert.equal(++replayDetails,1,'measured fit must reuse the same prototype');return read('output/requested-town/desktop-details-studio-supported/4-units.json');}});
await paired.requestBrief('recorded original request');const replay=await paired.requestDraft('recorded validated conditions',{brief:source.brief});assert.deepEqual(replay.objects,compiled.draft.objects);
const assembled=assembleGeneration(compiled.draft.objects,validateObjects(compiled.draft.objects),studio.metadata.design_rationale.generation_contract);assert.deepEqual(assembled.issues,[]);
const rebuilt=finishGenerationSurfaces(assembled.objects,studio.metadata.design_rationale.generation_contract);assert.equal(rebuilt.length,studio.objects.length);
for(const o of rebuilt){const saved=studio.objects.find(s=>s.id===o.id);for(const k of ['pos','rot','size','variant','material'])assert.deepEqual(o[k],saved[k]);}
const result={verifiedAt:new Date().toISOString(),passed:true,source:run,objects:project.objects.length,liveCalls:report.liveCalls,savedForms:5,addedModels:[72,73,74],allOnRealTabletops:true,handEdited:false,ordinaryStudioRun:{source:'output/requested-town/desktop-details-studio',passed:false,reason:'領域に最低2組が入らず停止した元の失敗記録。'},studioRecovery:{source:studioRoot,objects:studio.objects.length,liveCalls:studioReport.liveCalls,savedForms:5,recompiled:true,handEdited:false,capacityAdjustments:studio.metadata.design_rationale.generation_units.plan.space_program.geometry_fits.capacityAdjustments}};
await writeFile(`${root}/verification.json`,JSON.stringify(result,null,2));console.log(JSON.stringify(result));
