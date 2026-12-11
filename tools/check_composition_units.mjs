import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,copyFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import ASSETS from '../src/assets.json' with {type:'json'};
import {validateObjects} from '../src/core/rules.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {createDraftSnapshot,validateDraft} from '../src/core/draftStorage.js';
import {serializeSceneForAI} from '../src/core/sceneSerialization.js';
import {inspectNativeModelSelection,getModelInfo,inspectRequestedVegetationTextures} from '../src/core/modelLibrary.js';
import {requirementIssues} from '../src/core/generationFidelity.js';
import {assembleGeneration,finishGenerationSurfaces} from '../src/core/generationAssembly.js';
import {inspectNativeModelPlacement,inspectRequestedTabletopPlacement} from '../src/core/nativeModelPlacement.js';
import {inspectGeneratedNavigation,inspectRequestedClearPaths,inspectRequestedVisiblePaths} from '../src/core/generatedStageInspection.js';
import {describeGeneratedComposition} from '../src/core/generatedComposition.js';
import {inspectCompositionSpacing} from '../src/core/compositionReview.js';
import {compileCompositionUnits} from '../src/core/compositionUnits.js';
import {compactReviewObjects,compactReviewComposition} from '../src/core/generationReviewContext.js';

const root='output/composition-units';await mkdir(root,{recursive:true});
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const records=[];
async function verify(id,p,request){
 const r=p.metadata.design_rationale;
 const restored=validateDraft({id,savedAt:new Date().toISOString(),...createDraftSnapshot(p,{inputText:request,dummyPos:[0,0,0],showDummy:true,isPartialEdit:false})});
 const importedSource=structuredClone(p),imported=validateProjectImport(importedSource,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
 assert.deepEqual(restored.project.metadata.design_rationale,r);assert.deepEqual(importedSource.metadata.design_rationale,r);
 const forms=[p.objects,validateObjects(p.objects),validateObjects(JSON.parse(serializeSceneForAI(p.objects))),imported.objects,restored.project.objects];
 for(const objects of forms){
  assert.equal(objects.length,p.objects.length);
  assert.deepEqual(inspectNativeModelSelection(objects).issues,[]);
  assert.deepEqual(inspectRequestedVegetationTextures(objects,request),[]);
  assert.deepEqual(requirementIssues(objects,r.generation_contract),[]);
  assert.deepEqual(inspectNativeModelPlacement(objects),[]);
  assert.deepEqual(inspectRequestedTabletopPlacement(objects,request),[]);
  assert.deepEqual(inspectRequestedClearPaths(objects,request),[]);
  assert.deepEqual(inspectRequestedVisiblePaths(objects,request),[]);
  assert.deepEqual(inspectGeneratedNavigation(objects).issues,[]);
  for(const o of objects){const before=p.objects.find(b=>b.id===o.id);assert.ok(before);
   for(const key of ['role','variant','pos','size','rot','material','color','color2','color3','points','modelDimensions','modelGrounding'])assert.deepEqual(o[key],before[key],`${id}/${o.id}/${key}`);
   assert.equal(o.spatialAppearance?.surface,before.spatialAppearance?.surface,`${id}/${o.id}/surface`);
  }
  assert.deepEqual(inspectCompositionSpacing(r.generation_spacing_plan,describeGeneratedComposition(objects,{groups:r.composition_groups})).map(s=>s.split('。')[0]),r.generation_spacing_unmet||[]);
 }
 const composition=describeGeneratedComposition(p.objects,{groups:r.composition_groups});
 return {id,objects:p.objects.length,savedForms:5,manuallyEdited:false,unmetOwnPlans:r.generation_spacing_unmet||[],unitCount:r.generation_units?.plan.units.length||0,
  excludedPlantRootsOnRequestedWalk:(r.generation_units?.expansion||[]).reduce((n,m)=>n+(m.excludedOnRequestedWalk||0),0),
  excludedAreaRootsOutsideGround:(r.generation_units?.expansion||[]).reduce((n,m)=>n+(m.excludedOutsideGround||0),0),
  reviewInput:{geometryBytes:Buffer.byteLength(serializeSceneForAI(p.objects,{compactTerrain:true})),packedGeometryBytes:Buffer.byteLength(JSON.stringify(compactReviewObjects(p.objects))),compositionBytes:Buffer.byteLength(JSON.stringify(composition)),summaryCompositionBytes:Buffer.byteLength(JSON.stringify(compactReviewComposition(composition)))}};
}
for(const [id,run]of [['garden','units-garden-texture-check'],['studio','units-studio-program-resolved'],['space','units-space-program'],['sparse','units-sparse']]){
 const dir=`output/requested-town/${run}`,report=await read(`${dir}/report.json`),p=await read(`${dir}/project.json`);assert.equal(report.passed,true);
 const record=await verify(id,p,report.request);record.run=run;
 if(id!=='sparse'){
  const source=await read(`${dir}/1-design.json`),compiled=compileCompositionUnits(source.stage,p.metadata.design_rationale.generation_units.plan,{request:report.request,fitFurniture:!!p.metadata.design_rationale.generation_units.geometryFit});
  assert.deepEqual(compiled.issues,[]);assert.equal(compiled.draft.objects.length,p.objects.length,'final unit plan must reproduce the final instance count');
  const assembled=assembleGeneration(compiled.draft.objects,validateObjects(compiled.draft.objects),rBrief(p));assert.deepEqual(assembled.issues,[]);
  const rebuilt=finishGenerationSurfaces(assembled.objects,rBrief(p));
  for(const obj of rebuilt){const saved=p.objects.find(o=>o.id===obj.id);for(const key of ['pos','size','rot','variant','color','material'])assert.deepEqual(obj[key],saved[key],`${id}/${obj.id}/recompiled-${key}`);assert.equal(obj.spatialAppearance?.surface,saved.spatialAppearance?.surface);}
  record.recompiledCount=compiled.draft.objects.length;
 }
 if(id==='studio'){
  const desktop=p.objects.filter(o=>getModelInfo(o.role,o.variant)?.category==='desktop');
  assert.ok(desktop.some(o=>getModelInfo(o.role,o.variant).family==='monitor'));assert.ok(desktop.some(o=>getModelInfo(o.role,o.variant).family==='computerKeyboard'));
  assert.ok(new Set(desktop.map(o=>o.modelGrounding?.surfaceId)).size>=2);record.desktopModels=desktop.length;
 }
 if(id==='sparse'){assert.equal(p.objects.length,2);assert.deepEqual(p.objects.find(o=>o.role==='ground').size.filter((_,i)=>i!==1),[14,12]);assert.ok(!report.calls.some(c=>['units','unit-repair','develop'].includes(c.kind)));}
 await copyFile(`${dir}/project.json`,`${root}/${id}.project.json`);records.push(record);
}
const uiPath=`${root}/ui-studio.project.json`,uiBytes=await readFile(uiPath),ui=JSON.parse(uiBytes),sceneCase=await read('eval/case.development-shared-studio.json');
const uiRecord=await verify('ui-studio',ui,sceneCase.request);assert.equal(ui.logs.manualEditCount,0);assert.ok(ui.logs.aiGenerateCount>=1);assert.deepEqual(ui.objects.find(o=>o.role==='ground').size.filter((_,i)=>i!==1),[11,10]);
records.push({...uiRecord,source:'normal editor new generation and Save download',sha256:createHash('sha256').update(uiBytes).digest('hex')});
const runs=[];for(const run of (await readdir('output/requested-town')).filter(n=>/^units-/.test(n))){let r;try{r=await read(`output/requested-town/${run}/report.json`);}catch{continue;}runs.push({run,passed:r.passed,liveCalls:r.liveCalls||0,code:r.code,reusedDesign:r.reusedDesign,reusedUnits:r.reusedUnits});}
const result={date:new Date().toISOString(),passed:true,sceneQualityAccepted:false,records,runs,liveCallsCLI:runs.reduce((n,r)=>n+r.liveCalls,0),
 limitations:['見た目の受入確認は別の実画面記録で行う。','AI自身の間隔・範囲の未達は保持し、合格のために消さない。','全経路の手動歩行や全モデルの負荷保証ではない。']};
await writeFile(`${root}/verification.json`,JSON.stringify(result,null,2));console.log(JSON.stringify({passed:true,liveCallsCLI:result.liveCallsCLI,records:records.map(r=>({id:r.id,objects:r.objects,forms:r.savedForms,unmet:r.unmetOwnPlans.length}))}));

function rBrief(project){return project.metadata.design_rationale.generation_contract;}
