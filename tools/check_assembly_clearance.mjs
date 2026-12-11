import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import ASSETS from '../src/assets.json' with {type:'json'};
import {validateObjects,inspectCollisions} from '../src/core/rules.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {createDraftSnapshot,validateDraft} from '../src/core/draftStorage.js';
import {serializeSceneForAI} from '../src/core/sceneSerialization.js';
import {inspectNativeModelPlacement} from '../src/core/nativeModelPlacement.js';
import {requirementIssues} from '../src/core/generationFidelity.js';
import {compileCompositionUnits} from '../src/core/compositionUnits.js';
import {assembleGeneration,finishGenerationSurfaces} from '../src/core/generationAssembly.js';
// Replays the recorded AI plan (no new AI call) through the ordinary unit compiler
// and checks that real-surface intersections inside each assembly are resolved.
const root='output/assembly-clearance',source='output/requested-town/desktop-details-studio-fitted',out='output/requested-town/desktop-details-studio-clearance',read=async p=>JSON.parse(await readFile(p,'utf8'));
const old=await read(`${source}/project.json`),report=await read(`${source}/report.json`),design=await read(`${source}/1-design.json`),contract=old.metadata.design_rationale.generation_contract;
const oldGU=old.metadata.design_rationale.generation_units;
const compiled=compileCompositionUnits(design.stage,oldGU.plan,{request:report.request,fitFurniture:true});assert.deepEqual(compiled.issues,[]);
const again=compileCompositionUnits(design.stage,oldGU.plan,{request:report.request,fitFurniture:true});assert.deepEqual(again.draft.objects,compiled.draft.objects,'compilation is deterministic');
const assembled=assembleGeneration(compiled.draft.objects,validateObjects(compiled.draft.objects),contract);assert.deepEqual(assembled.issues,[]);
const rebuilt=finishGenerationSurfaces(assembled.objects,contract);
const project=structuredClone(old);project.objects=rebuilt;
project.metadata.design_rationale.generation_units={...oldGU,...compiled.draft.design_rationale.generation_units};
assert.equal(rebuilt.length,old.objects.length);
const oldById=new Map(old.objects.map(o=>[o.id,o])),changed=rebuilt.filter(o=>['pos','rot','size'].some(k=>JSON.stringify(o[k])!==JSON.stringify(oldById.get(o.id)[k]))).map(o=>o.id);
const expected=compiled.draft.design_rationale.generation_units.clearance.map(c=>c.memberId);
const copies=id=>rebuilt.filter(o=>expected.some(m=>o.id.endsWith('__'+m))).map(o=>o.id);
assert.deepEqual(changed.sort(),copies().sort(),'only the members the clearance fit named moved');
for(const o of rebuilt)assert.deepEqual(o.size,oldById.get(o.id).size,'no model was resized');
const restored=validateDraft({id:'clearance-check',savedAt:new Date().toISOString(),...createDraftSnapshot(project,{inputText:report.request,dummyPos:[0,0,0],showDummy:false,isPartialEdit:false})});
const forms=[project.objects,validateObjects(project.objects),validateObjects(JSON.parse(serializeSceneForAI(project.objects))),validateProjectImport(project,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG).objects,restored.project.objects];
const review=inspectCollisions(project.objects);
for(const objects of forms){
 assert.deepEqual(inspectCollisions(objects),review);assert.deepEqual(inspectNativeModelPlacement(objects),[]);assert.deepEqual(requirementIssues(objects,contract),[]);
 assert.deepEqual(objects.map(({id,pos,size,rot})=>({id,pos,size,rot})),project.objects.map(({id,pos,size,rot})=>({id,pos,size,rot})));
}
assert.equal(review.count,0);
await writeFile(`${out}/project.json`,JSON.stringify(project));
const result={verifiedAt:new Date().toISOString(),passed:true,newAICalls:0,source,output:out,objects:project.objects.length,before:inspectCollisions(old.objects).count,after:review.count,movedObjects:changed.length,clearance:compiled.draft.design_rationale.generation_units.clearance,savedForms:5,deterministic:true,resized:false};
await writeFile(`${root}/verification.json`,JSON.stringify(result,null,2));console.log(JSON.stringify({passed:true,before:result.before,after:result.after,moved:result.movedObjects,clearance:result.clearance.map(c=>[c.unitId,c.memberId,+c.distance.toFixed(3)])}));
