import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import ASSETS from '../src/assets.json' with {type:'json'};
import {validateObjects} from '../src/core/rules.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {createDraftSnapshot,validateDraft} from '../src/core/draftStorage.js';
import {serializeSceneForAI} from '../src/core/sceneSerialization.js';
import {describeGeneratedComposition} from '../src/core/generatedComposition.js';
import {inspectCompositionSpacing} from '../src/core/compositionReview.js';
const root='output/composition-span';await mkdir(root,{recursive:true});
const read=async path=>JSON.parse(await readFile(path,'utf8'));
const runs=await Promise.all(['span-garden','span-studio','span-garden-progress'].map(async run=>({run,...await read(`output/requested-town/${run}/report.json`)})));
const results=[];
for(const [id,run]of [['garden','span-garden-progress'],['studio','span-studio']]){
  const p=await read(`output/requested-town/${run}/project.json`),r=p.metadata.design_rationale;
  assert.equal(runs.find(r=>r.run===run).passed,true);
  const restored=validateDraft({id,savedAt:new Date().toISOString(),...createDraftSnapshot(p,{inputText:'',dummyPos:[0,0,0],showDummy:true,isPartialEdit:false})});
  const importSource=JSON.parse(JSON.stringify(p)),imported=validateProjectImport(importSource,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
  assert.deepEqual(restored.project.metadata.design_rationale,r);
  assert.deepEqual(importSource.metadata.design_rationale,r);
  const forms=[p.objects,validateObjects(p.objects),validateObjects(JSON.parse(serializeSceneForAI(p.objects))),imported.objects,restored.project.objects];
  for(const objects of forms){
    assert.equal(objects.length,p.objects.length);
    for(const o of objects){const b=p.objects.find(b=>b.id===o.id);for(const key of ['role','variant','pos','size','rot','material','modelDimensions','modelGrounding'])assert.deepEqual(o[key],b[key]);}
    const measured=describeGeneratedComposition(objects,{groups:r.composition_groups});
    const misses=inspectCompositionSpacing(r.generation_spacing_plan,measured).map(s=>s.split('。')[0]);
    assert.deepEqual(misses,r.generation_spacing_unmet||[],'unsatisfied plans must remain explicitly recorded through saved forms');
  }
  await copyFile(`output/requested-town/${run}/project.json`,`${root}/${id}.project.json`);
  results.push({id,run,objects:p.objects.length,savedForms:5,groups:r.generation_composition.groups.map(g=>{const e=g.layers[g.spacingLayer]?.localExtents;return{label:g.label,targetSpan:g.targetSpan,spacingLayer:g.spacingLayer,actualLocalExtents:e,actualSpan:e?[+(e[1]-e[0]).toFixed(3),+(e[3]-e[2]).toFixed(3)]:null,gap:g.layers[g.spacingLayer]?.largestConnectionGap};}),unmet:r.generation_spacing_unmet||[],manuallyEdited:false});
}
const verification={passed:true,sceneQualityAccepted:false,liveCalls:runs.reduce((n,r)=>n+r.liveCalls,0),runs:runs.map(r=>({run:r.run,passed:r.passed,liveCalls:r.liveCalls,reusedDesign:r.reusedDesign,reusedStage:r.reusedStage})),results};
await writeFile(`${root}/verification.json`,JSON.stringify(verification,null,2));
console.log(JSON.stringify({passed:true,liveCalls:verification.liveCalls,results:results.map(r=>({id:r.id,objects:r.objects,unmet:r.unmet.length,savedForms:r.savedForms}))}));
