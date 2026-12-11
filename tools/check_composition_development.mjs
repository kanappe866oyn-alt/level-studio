import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,copyFile,readdir} from 'node:fs/promises';
import ASSETS from '../src/assets.json' with {type:'json'};
import {validateObjects} from '../src/core/rules.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {createDraftSnapshot,validateDraft} from '../src/core/draftStorage.js';
import {serializeSceneForAI} from '../src/core/sceneSerialization.js';
import {inspectNativeModelSelection,getModelInfo} from '../src/core/modelLibrary.js';
import {inspectNativeModelPlacement,inspectRequestedTabletopPlacement} from '../src/core/nativeModelPlacement.js';
import {inspectGeneratedNavigation,inspectRequestedClearPaths,inspectRequestedVisiblePaths} from '../src/core/generatedStageInspection.js';
import {describeGeneratedComposition} from '../src/core/generatedComposition.js';
import {inspectCompositionSpacing} from '../src/core/compositionReview.js';

const root='output/composition-development';
await mkdir(root,{recursive:true});
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const garden=process.argv.find(a=>a.startsWith('--garden='))?.slice(9)||'develop-mode-curved-garden';
const studio=process.argv.find(a=>a.startsWith('--studio='))?.slice(9)||'develop-local-studio';
for(const run of [garden,studio])assert.match(run,/^[a-z0-9_-]+$/);
const cases=[['garden',garden],['studio',studio],['space','develop-space'],['sparse','develop-sparse-control']];
const results=[];
for(const [id,run]of cases){
  const dir=`output/requested-town/${run}`,p=await read(`${dir}/project.json`),report=await read(`${dir}/report.json`);
  assert.equal(report.passed,true);
  const r=p.metadata.design_rationale;
  const restored=validateDraft({id,savedAt:new Date().toISOString(),...createDraftSnapshot(p,{inputText:report.request,dummyPos:[0,0,0],showDummy:true,isPartialEdit:false})});
  const importSource=structuredClone(p),imported=validateProjectImport(importSource,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
  assert.deepEqual(restored.project.metadata.design_rationale,r);
  assert.deepEqual(importSource.metadata.design_rationale,r);
  const forms=[p.objects,validateObjects(p.objects),validateObjects(JSON.parse(serializeSceneForAI(p.objects))),imported.objects,restored.project.objects];
  for(const objects of forms){
    assert.equal(objects.length,p.objects.length);
    assert.deepEqual(inspectNativeModelSelection(objects).issues,[]);
    assert.deepEqual(inspectNativeModelPlacement(objects),[]);
    assert.deepEqual(inspectRequestedTabletopPlacement(objects,report.request),[]);
    assert.deepEqual(inspectRequestedClearPaths(objects,report.request),[]);
    assert.deepEqual(inspectRequestedVisiblePaths(objects,report.request),[]);
    assert.deepEqual(inspectGeneratedNavigation(objects).issues,[]);
    for(const o of objects){const before=p.objects.find(b=>b.id===o.id);assert.ok(before);
      for(const key of ['role','variant','pos','size','rot','material','color','color2','color3','points','modelDimensions','modelGrounding'])assert.deepEqual(o[key],before[key],`${id}/${o.id}/${key}`);
      assert.equal(o.spatialAppearance?.surface,before.spatialAppearance?.surface,`${id}/${o.id}/surface`);
    }
    const misses=inspectCompositionSpacing(r.generation_spacing_plan,describeGeneratedComposition(objects,{groups:r.composition_groups})).map(s=>s.split('。')[0]);
    assert.deepEqual(misses,r.generation_spacing_unmet||[]);
  }
  if(id==='studio')assert.ok(p.objects.filter(o=>getModelInfo(o.role,o.variant)?.category==='desktop'&&o.modelGrounding&&p.objects.some(s=>s.id===o.modelGrounding.surfaceId&&s.role==='prop')).length>=4);
  if(id==='garden')assert.ok(p.objects.some(o=>o.role==='plant'&&o.variant>=12));
  if(id==='sparse'){
    assert.equal(p.objects.length,2);assert.deepEqual(p.objects.find(o=>o.role==='ground').size.filter((_,i)=>i!==1),[14,12]);
    assert.equal(report.calls.some(c=>c.kind==='develop'),false);
  }
  await copyFile(`${dir}/project.json`,`${root}/${id}.project.json`);
  results.push({id,run,objects:p.objects.length,savedForms:forms.length,unmetPlans:r.generation_spacing_unmet||[],manuallyEdited:false});
}
const runs=[];
for(const run of (await readdir('output/requested-town')).filter(n=>/^develop(?:2)?[-_]/.test(n))){
  let r;try{r=await read(`output/requested-town/${run}/report.json`);}catch{continue;}
  runs.push({run,passed:r.passed,liveCalls:r.liveCalls||0,code:r.code,reusedDesign:r.reusedDesign,reusedDevelopment:r.reusedDevelopment});
}
const ui=await read(`${root}/ui-garden.project.json`);
const uiReopened=validateProjectImport(structuredClone(ui),ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
assert.deepEqual(uiReopened.objects,ui.objects);
const verification={date:new Date().toISOString(),passed:true,results,runs,liveCallsCLI:runs.reduce((n,r)=>n+r.liveCalls,0),liveCallsUI:5,
  uiGeneration:{artifact:'ui-garden.project.json',objects:ui.objects.length,source:'ordinary editor new generation, normal Save download; reopened with normal Open',manuallyEdited:false,pathIssuesDiscovered:inspectRequestedClearPaths(ui.objects,'歩く帯は空ける。'),acceptedAsFinal:false},
  limitations:['保存形式の検査は美観の保証ではない。実画面記録も参照する。','AI自身の範囲・間隔計画の未達は削除せず残す。','全経路の手動歩行と大規模負荷は対象外。']};
await writeFile(`${root}/verification.json`,JSON.stringify(verification,null,2));
console.log(JSON.stringify({passed:true,liveCallsCLI:verification.liveCallsCLI,liveCallsUI:5,results:results.map(r=>({id:r.id,objects:r.objects,savedForms:r.savedForms,unmet:r.unmetPlans.length}))}));
