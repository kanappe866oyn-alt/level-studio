import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { inspectRequirements, validateGenerationBrief } from '../src/core/generationFidelity.js';
const requirement=(value=4,evidence='北の高さ4mの広場')=>({kind:'padElevation',role:'landform',targetRole:'landform',comparison:'exact',value,evidence});
const stage=()=>compileTerrainDesign({objects:[{id:'g',role:'ground',type:'box',pos:[0,-.5,0],size:[40,1,40],rot:[0,0,0]}],terrainDesign:{enabled:true,baseHeight:0,material:'grass',hills:[],pads:[{x:0,z:-10,width:8,depth:8,height:4},{x:0,z:10,width:8,depth:8,height:0}],paths:[]}});
const check=(s,r=requirement())=>inspectRequirements(s.objects,{requirements:[r]},s.terrainCompilation)[0];
test('ground plaza height is measured without adding a platform',()=>{
 const s=stage();assert.equal(check(s).passed,true);assert.ok(!s.objects.some(o=>o.role==='platform'));
 assert.equal(check(s,requirement(4,'南の高さ4mの広場')).passed,false);
 assert.equal(check(s,requirement(3,'北の高さ3mの広場')).passed,false);
});
test('metadata cannot certify a wrong mesh or an occupied plaza',()=>{
 const s=stage();s.objects.find(o=>o.role==='landform').pos[1]+=1;assert.equal(check(s).passed,false);
 const occupied=stage();occupied.objects.push({id:'b',role:'building',type:'box',size:[8,6,8],pos:[0,7,-10],rot:[0,0,0]});assert.equal(check(occupied).passed,false);
});
test('ambiguous or missing ground regions fail explicitly',()=>{
 const s=stage();s.terrainCompilation.source.pads.push({x:10,z:-10,width:4,depth:4,height:4});assert.equal(check(s).passed,false);
 assert.equal(inspectRequirements(s.objects,{requirements:[requirement()]})[0].passed,false);
});
test('legacy AI platform/plaza interpretation preserves the numeric requirement and directional scopes',()=>{
 const request='北の高さ4mの広場。南の高さ0mの広場。';
 const raw={imageObservations:[],requirements:[{...requirement(),kind:'elevation',role:'platform',targetRole:'platform',value:'4'},requirement('0','南の高さ0mの広場')],designGoals:[],spatialStrategy:'北と南の地形の平場を接続',unsupported:[]};
 const brief=validateGenerationBrief(raw,{request,theme:'',mode:'free',hasImage:false});
 assert.equal(brief.requirements[0].kind,'padElevation');assert.equal(brief.requirements[0].value,4);
 assert.throws(()=>validateGenerationBrief({...raw,requirements:[requirement('3')]},{request,theme:'',mode:'free',hasImage:false}));
});
import { generateFaithfulStage } from '../src/core/generationFidelity.js';
import { validateObjects } from '../src/core/rules.js';
import { inspectDraft } from '../src/core/generationQuality.js';
import town from './fixtures/terrainTownAiReading.json' with { type: 'json' };
import repaired from './fixtures/terrainTownAiRepair.json' with { type: 'json' };
test('real town response and repair preserve the plaza height, three buildings and walkable road',async()=>{
 let drafts=0;
 const result=await generateFaithfulStage({request:'幅64m、奥行64m。南の低地から北の高さ4mの広場へ緩い坂道が続く小さな街。建物を3棟、道の両脇の平場に置く。建物の内部は不要。地面そのものに起伏をつける。',theme:'丘の街',mode:'free',hasImage:false,signal:new AbortController().signal,basePrompt:'',requestBrief:async()=>town.brief,requestDraft:async()=>++drafts===1?town.stage:repaired,normalize:validateObjects,validateStage:(objects,raw)=>inspectDraft(objects,'free',{includeCollisions:false,includeNavigation:!raw})});
 assert.equal(drafts,2);assert.equal(result.objects.filter(o=>o.role==='building').length,3);
 assert.equal(result.design_rationale.generation_navigation.terrainRoutes.checked,1);
 assert.deepEqual(result.design_rationale.generation_navigation.terrainRoutes.issues,[]);
 assert.equal(inspectRequirements(result.objects,result.brief,result.design_rationale.terrain_compilation).every(r=>r.passed),true);
});
