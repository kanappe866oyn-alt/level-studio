import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {checkCollisions,inspectCollisions,validateObjects} from '../src/core/rules.js';
import {validateProjectImport} from '../src/core/projectImport.js';
import {createDraftSnapshot,validateDraft} from '../src/core/draftStorage.js';
import {serializeSceneForAI} from '../src/core/sceneSerialization.js';
import ASSETS from '../src/assets.json' with {type:'json'};
const root='output/native-overlaps',path='output/requested-town/desktop-details-studio-fitted/project.json',project=JSON.parse(await readFile(path,'utf8')),before=structuredClone(project);
const restored=validateDraft({id:'overlap-check',savedAt:new Date().toISOString(),...createDraftSnapshot(project,{inputText:'',dummyPos:[0,0,0],showDummy:false,isPartialEdit:false})});
const forms=[project.objects,validateObjects(project.objects),validateObjects(JSON.parse(serializeSceneForAI(project.objects))),validateProjectImport(project,ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG).objects,restored.project.objects];
const review=inspectCollisions(project.objects);assert.equal(review.count,10);// 12 before wall end joins stopped counting as overlaps; the 10 are this earlier recording's real mesh intersections
for(const objects of forms){assert.deepEqual(inspectCollisions(objects),review);assert.deepEqual(objects.map(({id,pos,size,rot})=>({id,pos,size,rot})),project.objects.map(({id,pos,size,rot})=>({id,pos,size,rot})));}
assert.deepEqual(project,before);
const times=[];for(let i=0;i<30;i++){const start=performance.now();assert.equal(checkCollisions(project.objects),10);times.push(performance.now()-start);}times.sort((a,b)=>a-b);
const result={verifiedAt:new Date().toISOString(),passed:true,source:path,objects:project.objects.length,broadPhaseOnly:checkCollisions(project.objects.map(o=>o.role==='prop'?{...o,customModelUrl:'box-only-check'}:o)),candidates:review.count,pairs:review.pairs,savedForms:5,objectsChanged:false,checks:{medianMs:times[15],p95Ms:times[28]},limitations:['モデル表面の接触と包含を候補にする。意図した接続をすべて除く判定ではない。','未登録形状・カスタム形状・傾いたモデルは従来の外枠判定。','歩行用の衝突や生成済み物体の配置は変更していない。']};
await writeFile(`${root}/verification.json`,JSON.stringify(result,null,2));console.log(JSON.stringify({passed:true,before:result.broadPhaseOnly,after:review.count,savedForms:5,medianMs:result.checks.medianMs,p95Ms:result.checks.p95Ms}));
