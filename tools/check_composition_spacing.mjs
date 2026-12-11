import assert from 'node:assert/strict';
import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import ASSETS from '../src/assets.json' with {type:'json'};
import {validateObjects} from '../src/core/rules.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {createDraftSnapshot,validateDraft} from '../src/core/draftStorage.js';
import {serializeSceneForAI} from '../src/core/sceneSerialization.js';
import {describeGeneratedComposition} from '../src/core/generatedComposition.js';
import {captureCompositionSpacing,inspectCompositionSpacing} from '../src/core/compositionReview.js';
import {expandRepeatedModelPlacements} from '../src/core/repeatedModelPlacement.js';
import {inspectNativeModelSelection} from '../src/core/modelLibrary.js';
import {inspectNativeModelPlacement} from '../src/core/nativeModelPlacement.js';
import {inspectGeneratedNavigation} from '../src/core/generatedStageInspection.js';
const root='output/composition-spacing';await mkdir(root,{recursive:true});
const runs=['spacing-garden','spacing-studio','spacing-garden-checked','spacing-studio-checked','spacing-garden-flash','spacing-planned-garden','spacing-planned-studio','spacing-planned-garden-fixed','spacing-garden-final','spacing-planned-space','spacing-garden-accepted','spacing-garden-flash35','spacing-flash35-garden-fresh','spacing-flash35-studio-fresh','spacing-flash35-studio-resumed'];
const reports=await Promise.all(runs.map(async run=>{const r=JSON.parse(await readFile(`output/requested-town/${run}/report.json`,'utf8'));return {run,passed:r.passed,model:r.model,liveCalls:r.liveCalls,seconds:r.seconds,...(r.code?{code:r.code}:{}),...(r.reusedDesign?{reusedDesign:r.reusedDesign}:{}),...(r.reusedStage?{reusedStage:r.reusedStage}:{})};}));
const results=[];
for(const [id,run,original]of [['garden','spacing-garden-flash35','spacing-planned-garden'],['studio','spacing-planned-studio','spacing-planned-studio'],['space','spacing-planned-space','spacing-planned-space']]){
 const dir=`output/requested-town/${run}`,project=JSON.parse(await readFile(`${dir}/project.json`,'utf8'));
 assert.equal(reports.find(r=>r.run===run).passed,true);
 const first=JSON.parse(await readFile(`output/requested-town/${original}/1-design.json`,'utf8')).stage;
 const expanded=expandRepeatedModelPlacements(first);assert.deepEqual(expanded.issues,[]);
 const originalPlans=captureCompositionSpacing(expanded.draft.design_rationale.composition_groups,expanded.draft.objects).contracts;
 assert.ok(originalPlans.length>0);
 const rationale=project.metadata.design_rationale;
 for(const c of originalPlans){const kept=rationale.generation_spacing_plan.find(p=>p.label===c.label);assert.ok(kept);assert.equal(kept.layer,c.layer);assert.equal(kept.maxGap,c.maxGap);}
 const restored=validateDraft({id,savedAt:new Date().toISOString(),...JSON.parse(JSON.stringify(createDraftSnapshot(project,{inputText:'',dummyPos:[0,0,5],showDummy:true,isPartialEdit:false})))});
 assert.deepEqual(restored.project.metadata.design_rationale.generation_spacing_plan,rationale.generation_spacing_plan);
 const importedSource=JSON.parse(JSON.stringify(project));
 const imported=validateProjectImport(importedSource,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);assert.deepEqual(importedSource.metadata.design_rationale.generation_spacing_plan,rationale.generation_spacing_plan);
 const forms=[project.objects,validateObjects(project.objects),validateObjects(JSON.parse(serializeSceneForAI(project.objects))),imported.objects,restored.project.objects];
 for(const objects of forms){
  assert.equal(objects.length,project.objects.length);assert.deepEqual(inspectNativeModelSelection(objects).issues,[]);assert.deepEqual(inspectNativeModelPlacement(objects),[]);assert.deepEqual(inspectGeneratedNavigation(objects).issues,[]);
  for(const o of objects){const b=project.objects.find(p=>p.id===o.id);for(const key of ['role','variant','pos','size','rot','material','color','surface','modelDimensions','modelGrounding'])assert.deepEqual(o[key],b[key],`${id}/${o.id}/${key}`);}
  assert.deepEqual(inspectCompositionSpacing(originalPlans,describeGeneratedComposition(objects,{groups:rationale.composition_groups})),[]);
 }
 const composition=describeGeneratedComposition(project.objects,{groups:rationale.composition_groups});
 const firstNormalized=validateObjects(expanded.draft.objects);
 const initial=describeGeneratedComposition(firstNormalized,{groups:expanded.draft.design_rationale.composition_groups});
 await copyFile(`${dir}/project.json`,`${root}/${id}.project.json`);
 const measures=originalPlans.map(c=>({label:c.label,layer:c.layer,maxGap:c.maxGap,before:initial.groups.find(g=>g.label===c.label)?.layers[c.layer]?.largestConnectionGap,after:composition.groups.find(g=>g.label===c.label)?.layers[c.layer]?.largestConnectionGap}));
 results.push({id,run,original,objects:project.objects.length,savedForms:forms.length,measures,model:reports.find(r=>r.run===run).model,manuallyEdited:false});
}
const result={passed:true,acceptanceScope:'spacing plans, native model placement, automatic navigation inspection, and saved forms',sceneQualityAccepted:false,liveCalls:reports.reduce((n,r)=>n+r.liveCalls,0),runs:reports,results,defaultModelChanged:false,templateSubstitution:false,automaticScatter:false,limitations:['Gap contracts are the AI\'s design choices, not user-quoted quantities.','A fulfilled spacing plan does not guarantee beauty, completeness, or all-theme reliability.','Early spacing-planned-garden relaxed another valid target during a malformed-group repair; excluded, fixed, and original target re-audited.','Other intermediate passes only confirmed the review mechanism; not accepted as scene improvement.','No new full-route manual walking or FPS measurement.']};
await writeFile(`${root}/verification.json`,JSON.stringify(result,null,2));console.log(JSON.stringify({passed:true,liveCalls:result.liveCalls,projects:results}));
