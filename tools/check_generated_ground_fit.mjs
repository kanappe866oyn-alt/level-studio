import assert from 'node:assert/strict';
import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import ASSETS from '../src/assets.json' with {type:'json'};
import {validateObjects} from '../src/core/rules.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {createDraftSnapshot,validateDraft} from '../src/core/draftStorage.js';
import {serializeSceneForAI} from '../src/core/sceneSerialization.js';
import {fitGeneratedGround} from '../src/core/generatedGroundFit.js';
import {inspectNativeModelSelection} from '../src/core/modelLibrary.js';
import {inspectNativeModelPlacement} from '../src/core/nativeModelPlacement.js';
import {inspectGeneratedNavigation} from '../src/core/generatedStageInspection.js';
import {resolvePlayStart} from '../src/core/playStart.js';
import {createSpatialWorld,footprintContains} from '../src/core/spatialGeometry.js';
const root='output/ground-fit';await mkdir(root,{recursive:true});
const runs=['ground-fit-space','ground-fit-lounge','ground-fit-space-final','ground-fit-lounge-final','ground-fit-lounge-native'];
const provider=await Promise.all(runs.map(async run=>{const r=JSON.parse(await readFile(`output/requested-town/${run}/report.json`,'utf8'));return{run,passed:r.passed,liveCalls:r.liveCalls,...(r.code?{code:r.code}:{}),...(r.reusedDesign?{reusedDesign:r.reusedDesign}:{}),...(r.reusedStage?{reusedStage:r.reusedStage}:{})};}));
const results=[];
for(const [id,run]of [['space','ground-fit-space-final'],['lounge','ground-fit-lounge-native']]){
 const p=JSON.parse(await readFile(`output/requested-town/${run}/project.json`,'utf8')),r=p.metadata.design_rationale,f=r.generation_ground_fit;
 assert.equal(provider.find(p=>p.run===run).passed,true);assert.equal(f.applied,true);
 const g=p.objects.find(o=>o.role==='ground');assert.deepEqual(g.pos,f.after.pos);assert.deepEqual(g.size,f.after.size);
 const original=p.objects.map(o=>o.id===g.id?{...o,pos:f.before.pos,size:f.before.size}:o);
 const request=JSON.parse(await readFile(`output/requested-town/${run}/report.json`,'utf8')).request;
 const recomputed=fitGeneratedGround(original,{plan:{mode:'content',margin:f.margin},request,brief:r.generation_contract});
 assert.equal(recomputed.report.applied,true);assert.deepEqual(recomputed.objects,p.objects,'independent sizing must reproduce the final objects exactly');
 for(const o of p.objects.filter(o=>o.id!==g.id))assert.deepEqual(o,original.find(b=>b.id===o.id));
 const beforeArea=f.before.size[0]*f.before.size[2],afterArea=g.size[0]*g.size[2];assert.ok(afterArea<beforeArea);
 const importedSource=JSON.parse(JSON.stringify(p)),imported=validateProjectImport(importedSource,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
 const snapshot=createDraftSnapshot(p,{inputText:'',dummyPos:[0,0,0],showDummy:true,isPartialEdit:false});
 const restored=validateDraft({id,savedAt:new Date().toISOString(),...JSON.parse(JSON.stringify(snapshot))});
 assert.deepEqual(restored.project.metadata.design_rationale.generation_ground_fit,f);assert.deepEqual(importedSource.metadata.design_rationale.generation_ground_fit,f);
 const forms=[p.objects,validateObjects(p.objects),validateObjects(JSON.parse(serializeSceneForAI(p.objects))),imported.objects,restored.project.objects];
 for(const objects of forms){
  assert.equal(objects.length,p.objects.length);assert.deepEqual(inspectNativeModelSelection(objects).issues,[]);assert.deepEqual(inspectNativeModelPlacement(objects),[]);assert.deepEqual(inspectGeneratedNavigation(objects).issues,[]);
  for(const o of objects){const b=p.objects.find(b=>b.id===o.id);for(const key of ['role','variant','pos','size','rot','material','color','surface','modelDimensions','modelGrounding'])assert.deepEqual(o[key],b[key]);}
  const world=createSpatialWorld(objects),feet=resolvePlayStart(objects,world,[-50,0,-50]);assert.ok(Number.isFinite(world.floor(feet[0],feet[2],feet[1])));assert.equal(world.blocked(feet[0],feet[2],feet[1]),false);assert.ok(footprintContains(objects.find(o=>o.role==='ground'),feet[0],feet[2]));
 }
 if(id==='lounge'){const table=p.objects.find(o=>o.id==='lt1');assert.equal(table.modelDimensions.path,'/prop/10.glb');assert.equal(table.surface,undefined);assert.ok(r.generation_assembly.changes.some(c=>c.id==='lt1'&&c.reason.includes('冗長指定')));}
 await copyFile(`output/requested-town/${run}/project.json`,`${root}/${id}.project.json`);
 // A controlled display comparison of the compiler's before state. This is
 // derived, explicitly labelled, and never substituted for a generated result.
 const before={...p,objects:original,metadata:{...p.metadata,comparison:{kind:'before-ground-fit',derivedFrom:run,displayOnly:true},design_rationale:{...r,ground_size:[f.before.size[0],f.before.size[2]],generation_ground_fit:{...f,applied:false,comparison:'before-ground-fit'}}}};
 await writeFile(`${root}/${id}.before-fit.project.json`,JSON.stringify(before,null,2));
 results.push({id,run,objects:p.objects.length,margin:f.margin,achievedMargins:f.achievedMargins,limitedByOriginalDomain:f.limitedByOriginalDomain,before:f.before,after:f.after,areaReduction:1-afterArea/beforeArea,savedForms:5,contentsMovedOrResized:false,manuallyEditedResult:false});
}
const result={passed:true,scope:'AI-selected flat ground fit, native model identity, automatic navigation, saved forms; overall scene quality remains unaccepted',sceneQualityAccepted:false,liveCalls:provider.reduce((n,r)=>n+r.liveCalls,0),runs:provider,results,comparisonFiles:'Derived pre-fit ground only, for controlled display comparison; final generated projects are exact copies.',limitations:['The original domain is never enlarged; achieved margins are reported when the chosen margin is clipped.','Explicit dimensions/whitespace, images, legacy scenes and terrain are preserved.','Manual full-route walking and new FPS measurements are not performed.']};
await writeFile(`${root}/verification.json`,JSON.stringify(result,null,2));console.log(JSON.stringify(result));
