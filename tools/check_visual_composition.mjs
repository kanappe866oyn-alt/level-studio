import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { inspectNativeModelSelection } from '../src/core/modelLibrary.js';
import { inspectNativeModelPlacement } from '../src/core/nativeModelPlacement.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { describeRequestedModelCoverage } from '../src/core/requestedModelCoverage.js';
const root = 'output/composition-visual';
await mkdir(root, {recursive:true});
const results=[];
for (const [id,run] of [['garden','visual-garden-final'],['studio','visual-studio-walls']]) {
  const dir=`output/requested-town/${run}`, project=JSON.parse(await readFile(`${dir}/project.json`,'utf8'));
  const report=JSON.parse(await readFile(`${dir}/report.json`,'utf8'));assert.equal(report.passed,true);
  const rationale=project.metadata.design_rationale;
  assert.equal(rationale.generation_review_layout.kind,'top-down-footprints');
  assert.equal(rationale.generation_review_layout.appearanceVerified,false);
  const snapshot=createDraftSnapshot(project,{inputText:'',dummyPos:[0,0,5],showDummy:true,isPartialEdit:false});
  const restored=validateDraft({id,savedAt:new Date().toISOString(),...JSON.parse(JSON.stringify(snapshot))});
  const forms=[project.objects,validateObjects(project.objects),validateObjects(JSON.parse(serializeSceneForAI(project.objects))),validateProjectImport(project,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG).objects,restored.project.objects];
  for(const objects of forms) {
    assert.equal(objects.length,project.objects.length);
    assert.deepEqual(inspectNativeModelSelection(objects).issues,[]);
    assert.deepEqual(inspectNativeModelPlacement(objects),[]);
    assert.deepEqual(inspectGeneratedNavigation(objects).issues,[]);
    for(const o of objects) {
      const before=project.objects.find(b=>b.id===o.id);
      for(const key of ['role','variant','pos','size','rot','color','material','surface','modelDimensions','modelGrounding'])assert.deepEqual(o[key],before[key],`${id}/${o.id}/${key}`);
    }
  }
  const coverage=describeRequestedModelCoverage(report.request,project.objects);
  if(id==='garden') for(const term of ['花','草','シダ','木','背なしベンチ']) assert.ok(coverage.terms.find(t=>t.term===term)?.matchingObjects.length,term);
  if(id==='studio') for(const term of ['デスク','事務椅子','モニター','キーボード','ソファ','ローテーブル','本棚','ごみ箱']) assert.ok(coverage.terms.find(t=>t.term===term)?.matchingObjects.length,term);
  const imageCalls=report.calls.filter(c=>c.kind==='review');
  for(const call of imageCalls) {
    const png=await readFile(`${dir}/${call.id}-review-layout.png`);assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
    const prompt=await readFile(`${dir}/${call.id}-review-prompt.txt`,'utf8'); assert.match(prompt,/添付する最終配置図/);
  }
  await copyFile(`${dir}/project.json`,`${root}/${id}.project.json`);
  results.push({id,run,objects:project.objects.length,savedForms:forms.length,layoutImages:imageCalls.length,coverage,manuallyEdited:false});
}
const runNames=['visual-garden','visual-studio','visual-studio-walls','visual-garden-coverage','visual-garden-layered','visual-garden-final'];
const runs=await Promise.all(runNames.map(async run=>{const r=JSON.parse(await readFile(`output/requested-town/${run}/report.json`,'utf8'));return {run,passed:r.passed,liveCalls:r.liveCalls,...(r.reusedDesign?{reusedDesign:r.reusedDesign}:{}),...(r.code?{code:r.code}:{})};}));
const result={passed:true,liveCalls:runs.reduce((n,r)=>n+r.liveCalls,0),runs,results,excluded:['visual-garden and visual-garden-coverage: provider passed but grass and fern absent. Intermediate only.','visual-garden-layered: improved 30-object design but invalid review evidence; final run reuses the unedited design.'],limitations:['AI map review is not a 3D appearance guarantee.','No universal density threshold or scene template.','No manual full-route walking or new FPS test.']};
await writeFile(`${root}/verification.json`,JSON.stringify(result,null,2));
console.log(JSON.stringify({passed:true,liveCalls:result.liveCalls,projects:results.map(({id,objects,savedForms})=>({id,objects,savedForms}))}));
