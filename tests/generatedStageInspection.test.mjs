import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectGeneratedNavigation,generatedPlacementIssues,inspectRequestedClearPaths,inspectRequestedVisiblePaths} from '../src/core/generatedStageInspection.js';
import {validateGenerationReview,generateFaithfulStage} from '../src/core/generationFidelity.js';
const box=(id,role,pos,size)=>({id,role,pos,size,rot:[0,0,0],type:'box',variant:1});
const ground=box('ground','ground',[0,-0.5,0],[20,1,20]);
const upper=box('roof','platform',[0,2.8,4],[6,0.4,4]);
const stairs=box('stairs','climb',[0,1.5,-1],[3,3,6]);

test('explicit curved walks cannot be substituted with unmarked ground, while exclusions and open lawns stay valid',()=>{
 const request='南の入口から曲がる散策路で噴水を巡る。';
 assert.equal(inspectRequestedVisiblePaths([ground],request).length,1);
 const walk=box('walk','corridor',[0,.1,0],[2,.2,8]);
 assert.equal(inspectRequestedVisiblePaths([ground,walk],request).length,1);
 assert.deepEqual(inspectRequestedVisiblePaths([ground,walk,{...walk,id:'turn',pos:[3,.1,3],rot:[0,Math.PI/2,0]}],request),[]);
 assert.deepEqual(inspectRequestedVisiblePaths([ground,{...walk,role:'path',type:'spline',points:[[0,0,-4],[2,0,0],[0,0,4]]}],request),[]);
 assert.equal(inspectRequestedVisiblePaths([ground,{...walk,role:'path',type:'spline',points:[[0,0,-4],[0,0,0],[0,0,4]]}],request).length,1);
 assert.deepEqual(inspectRequestedVisiblePaths([ground],'曲がる散策路は不要。'),[]);
 assert.deepEqual(inspectRequestedVisiblePaths([ground],'芝生の余白を歩ける。'),[]);
});

test('requested clear curved walks reject planted bases on the actual ribbon, allowing borders and other levels',()=>{
 const path={...box('walk','path',[90,0,90],[2,.1,12]),type:'spline',points:[[-4,.08,4],[0,.08,0],[4,.08,4]]};
 const plant=box('flower','plant',[0,.4,0],[1,.8,1]);
 const objects=[path,plant,{...plant,id:'border',pos:[0,.4,-2]},{...plant,id:'raised',pos:[0,4.4,0]}];
 const before=JSON.stringify(objects);
 assert.deepEqual(inspectRequestedClearPaths(objects,'歩く帯と見通しは空ける。').map(s=>s.split(':')[0]),['flower']);
 assert.deepEqual(inspectRequestedClearPaths(objects,'歩く帯と見通しの抜けを残す。').map(s=>s.split(':')[0]),['flower']);
 assert.deepEqual(inspectRequestedClearPaths(objects,'草に覆われた廃道。'),[]);
 assert.deepEqual(inspectRequestedClearPaths(objects,'道を空けなくてよい。'),[]);
 assert.equal(JSON.stringify(objects),before);
});
test('clear walking bands also use rotated box paths and raised corridors at their actual height',()=>{
 const path={...box('rect','path',[3,.05,2],[2,.1,8]),rot:[0,Math.PI/2,0]},plant=box('flower','plant',[5,.5,2],[.5,1,.5]);
 const raised={...box('upper','corridor',[3,3,2],[2,.2,8]),rot:[0,Math.PI/2,0]};
 const scene=[path,raised,plant,{...plant,id:'raisedFlower',pos:[5,3.6,2]},{...plant,id:'outside',pos:[5,.5,3.5]}],before=structuredClone(scene);
 assert.deepEqual(inspectRequestedClearPaths(scene,'通路を塞がない。').map(s=>s.split(':')[0]),['flower','raisedFlower']);assert.deepEqual(scene,before);
 assert.deepEqual(inspectRequestedClearPaths(scene,'通路を残さない。'),[]);
});

test('unmarked free scenes inspect elevated floors without mutating counts',()=>{
 const scene=[ground,upper]; const original=JSON.stringify(scene);
 const r=inspectGeneratedNavigation(scene);
 assert.ok(r.issues.some(s=>s.includes('歩行経路')));
 assert.equal(JSON.stringify(scene),original);
 assert.deepEqual(inspectGeneratedNavigation([...scene,stairs]).issues,[]);
});
test('water and blocked floors are failures, ground-only is inspectable',()=>{
 assert.equal(inspectGeneratedNavigation([ground]).status,'checked');
 const pond=box('water','water',[0,0,0],[20,0.2,20]);
 assert.equal(inspectGeneratedNavigation([ground,pond]).status,'warning');
});
test('a walkable strip outside a building cannot pass when its solid exterior covers equipment and every nearby approach', () => {
 const building=box('exterior','building',[0,2,0],[8,4,10]);
 const desk={...box('desk','prop',[0,.5,0],[1,1,1]),name:'作業台'};
 assert.equal(inspectGeneratedNavigation([ground,building]).status,'checked');
 const issues=inspectGeneratedNavigation([ground,building,desk]).issues;
 assert.ok(issues.some(issue=>issue.startsWith('exterior:')&&issue.includes('作業台')));
 assert.deepEqual(inspectGeneratedNavigation([ground,building,{...desk,pos:[0,.5,5.25]}]).issues,[]);
});
test('overlapping duplicate models fail without flagging a touching foundation',()=>{
 const a=box('a','building',[0,2,0],[4,4,4]);
 assert.equal(generatedPlacementIssues([ground,a,{...a,id:'b'}]).length,1);
 assert.equal(generatedPlacementIssues([ground,a,{...a,id:'b',pos:[4,2,0]}]).length,0);
});
test('semantic review must cover every goal with existing object evidence',()=>{
 const brief={designGoals:[{description:'屋上'}]};
 const good={checks:[{index:0,passed:true,objectIds:['roof'],detail:'接続した床'}],omissions:[]};
 assert.doesNotThrow(()=>validateGenerationReview(good,brief,[upper]));
 for(const bad of [{...good,checks:[]},{...good,checks:[{...good.checks[0],objectIds:[]}]},{...good,checks:[{...good.checks[0],objectIds:['invented']}]}]) assert.throws(()=>validateGenerationReview(bad,brief,[upper]));
 assert.throws(()=>validateGenerationReview({...good,checks:[{...good.checks[0],objectIds:['invented']}]},brief,[upper]), /設計目標0.*根拠ID invented.*存在しません/);
});
test('absence goals may have empty evidence IDs only when every quoted prohibition is verified',()=>{
 const brief={designGoals:[{source:'request',description:'水と建物なし',evidence:'水なし。建物なし。'},{source:'request',description:'上下移動なし',evidence:'高架や階段は不要。'}]};
 const review={checks:[0,1].map(index=>({index,passed:true,objectIds:[],detail:'該当物体なし'})),omissions:[]};
 assert.doesNotThrow(()=>validateGenerationReview(review,brief,[ground]));
 assert.throws(()=>validateGenerationReview(review,brief,[ground,box('w','water',[0,0,0],[2,.1,2])]));
 assert.throws(()=>validateGenerationReview(review,{designGoals:[{...brief.designGoals[0],evidence:'水なし。白い中庭。'},brief.designGoals[1]]},[ground]));
});
test('missing image feature causes repair and reports AI evidence separately',async()=>{
 let calls=0;
 const stage=await generateFaithfulStage({request:'中庭',theme:'',mode:'free',hasImage:false,signal:new AbortController().signal,basePrompt:'作る',normalize:o=>o,validateStage:()=>[],
 requestBrief:async()=>({imageObservations:[],requirements:[],designGoals:[{description:'中庭',source:'request',evidence:'中庭'}],spatialStrategy:'広場',unsupported:[]}),
 requestDraft:async()=>({objects:[ground],design_rationale:{overall_intent:'中庭',key_decisions:[],tradeoffs:[]}}),
 requestReview:async p=>{assert.match(p,/最終配置/);return {checks:[{index:0,passed:++calls>1,objectIds:['ground'],detail:calls>1?'床を確認':'囲いなし'}],omissions:[]};}});
 assert.equal(calls,2);
 assert.equal(stage.design_rationale.generation_navigation.status,'checked');
 assert.match(stage.design_rationale.reference_alignment.preferences[0],/AI照合/);
});
