// Verify real AI-produced scenes and their editor save/edit/recovery forms; never fabricate a passing scene.
import assert from 'node:assert/strict';
import { readFile,writeFile,copyFile } from 'node:fs/promises';
import ASSETS from '../src/assets.json' with {type:'json'};
import REGISTRY from '../src/data/vegetation_registry.json' with {type:'json'};
import LIBRARY from '../src/data/model_library.json' with {type:'json'};
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot,validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { inspectNativeModelSelection } from '../src/core/modelLibrary.js';
import { inspectNativeModelPlacement } from '../src/core/nativeModelPlacement.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
const json=async file=>JSON.parse(await readFile(file,'utf8'));
const newKeys=new Set(Object.values(REGISTRY).map(r=>`${r.role}/${r.variant}`));
const reports=[];
for(const [id,run] of [['flowerbed','vegetation-flowerbed'],['woodland','vegetation-woodland-native']]) {
  const project=await json(`output/requested-town/${run}/project.json`),provider=await json(`output/requested-town/${run}/report.json`);
  assert.equal(provider.passed,true);
  const snapshot=createDraftSnapshot(project,{inputText:'',dummyPos:[0,0,0],showDummy:true,isPartialEdit:false});
  const draft=validateDraft({id,savedAt:new Date().toISOString(),...JSON.parse(JSON.stringify(snapshot))});
  const forms=[project.objects,validateObjects(project.objects),validateObjects(JSON.parse(serializeSceneForAI(project.objects))),validateProjectImport(project,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG).objects,draft.project.objects];
  for(const objects of forms) {
    assert.deepEqual(inspectNativeModelSelection(objects).issues,[]);
    assert.deepEqual(inspectNativeModelPlacement(objects),[]);
    assert.deepEqual(inspectGeneratedNavigation(objects).issues,[]);
    assert.equal(objects.length,project.objects.length);
    for(const o of objects) {
      const original=project.objects.find(b=>b.id===o.id);assert.ok(original);
      for(const field of ['role','variant','pos','size','rot','material','color','modelDimensions','supportId','modelGrounding'])assert.deepEqual(o[field],original[field],`${id}/${o.id}/${field}`);
    }
  }
  const counts=Object.fromEntries(Object.entries(Object.groupBy(project.objects,o=>`${o.role}/${o.variant}`)).map(([k,v])=>[k,v.length]));
  if(id==='flowerbed')for(const [key,n] of [['plant/13',10],['plant/15',10],['plant/16',4],['plant/17',4],['plant/20',4],['plant/23',8],['tree/16',1],['tree/20',1],['prop/3',2]])assert.equal(counts[key],n,`${id}/${key}: exact requested native model quantity`);
  if(id==='woodland') {
    for(const key of ['tree/17','tree/18','plant/18','plant/20','plant/23'])assert.ok(counts[key]>0,key);
    assert.equal(counts['plant/29'],3,'Mushrooms are their own models, not a total count of all plants or trees');
  }
  const vegetation=project.objects.filter(o=>['plant','tree'].includes(o.role));
  assert.ok(vegetation.every(o=>newKeys.has(`${o.role}/${o.variant}`)&&o.material===0&&!o.surface&&!o.spatialAppearance),'Requested textured models remain native');
  await copyFile(`output/requested-town/${run}/project.json`,`output/vegetation-intake/${id}.project.json`);
  reports.push({id,run,objects:project.objects.length,newVegetationObjects:vegetation.length,savedForms:forms.length,models:Object.entries(counts).map(([key,count])=>({key,label:LIBRARY[key]?.label||key,count})),liveCalls:provider.liveCalls});
}
const runs=[];
for(const run of ['vegetation-garden','vegetation-woodland','vegetation-garden-native','vegetation-woodland-native','vegetation-flowerbed']) {
  const r=await json(`output/requested-town/${run}/report.json`);
  runs.push({run,passed:r.passed,liveCalls:r.liveCalls,...(r.reusedDesign?{reusedDesign:r.reusedDesign}:{}),...(r.code?{code:r.code}:{})});
}
const result={passed:true,manualSceneEdits:false,templateSubstitution:false,liveCalls:runs.reduce((n,r)=>n+r.liveCalls,0),runs,reports,notes:['First garden-native scene selected new flowers/trees but omitted the requested grass and fern. Retained as an intermediate record, not used as full flowerbed acceptance.','Quantity-specific flowerbed request verifies supplied models, not automatic richness for every open-ended request.','AI review, geometry and save checks do not establish beauty, full manual walkability or FPS.']};
await writeFile('output/vegetation-intake/generation-verification.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({passed:true,liveCalls:result.liveCalls,reports}));
