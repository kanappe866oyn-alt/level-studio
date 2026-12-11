import test from 'node:test';
import assert from 'node:assert/strict';
import ASSETS from '../src/assets.json' with {type:'json'};
import {conceptsInText} from '../src/core/sensibility.js';
import {selectModelContext} from '../src/core/modelSelectionContext.js';
import {unsupportedPlayFeatures,unsupportedPlayNotes} from '../src/core/unsupportedPlay.js';
import {inspectRequestedDimensionFit} from '../src/core/dimensionFit.js';
import {explicitGenerationRequirements,validateGenerationBrief,generateFaithfulStage,generationBriefPrompt} from '../src/core/generationFidelity.js';
import {CASES} from '../tools/natural_wording_cases.mjs';
import {observe,judge} from '../tools/audit_natural_wording.mjs';

const roles=ASSETS.MODE_CONFIG.free.roles;
const labelOf=m=>m.label;
const brief=(extra={})=>({imageObservations:[],requirements:[],designGoals:[],spatialStrategy:'配置の方針',unsupported:[],...extra});

test('people refuse in many ways, not only with ない: 嫌, ではなく, 苦手 ban a feeling; the clause ends where the noun met its predicate',()=>{
 const banned=text=>conceptsInText(text).excluded;
 assert.ok(banned('ごちゃごちゃして見づらいのも嫌。').has('cluttered'));
 assert.ok(banned('和風は嫌だ。').has('wafu'));
 assert.ok(banned('ホラーは苦手なので避けたい。').has('ruins'));
 assert.ok(banned('荒れた感じではなく、和風にしたい。').has('ruins'));
 // 洋風 is another clause of its own: the 嫌 that follows it is not 和風's
 const mixed=conceptsInText('和風にしたい、洋風は嫌');
 assert.ok(mixed.invoked.has('wafu'));assert.ok(mixed.excluded.has('european'));assert.ok(!mixed.excluded.has('wafu'));
 // a list shares one refusal
 const listed=conceptsInText('SF機械や軍隊っぽい物は使わず、子どもがこっそり作った感じがいい。');
 assert.ok(listed.excluded.has('future')&&listed.excluded.has('military'));assert.ok(listed.invoked.has('hideout'));
});

test('words that merely contain a refusal are not refusals: ファイヤー (イヤ), ご機嫌 (嫌)',()=>{
 const camp=conceptsInText('キャンプファイヤーを囲む夜。');
 assert.ok(camp.invoked.has('camp'));assert.ok(!camp.excluded.has('camp'));
 const mood=conceptsInText('ご機嫌な和風の庭。');
 assert.ok(mood.invoked.has('wafu'));assert.ok(!mood.excluded.has('wafu'));
});

test('a limit on the degree (寄せすぎない, 控えめ) is neither asking for the feeling nor banning it',()=>{
 for(const text of ['少し寂しいけど落ち着く場所。ホラーには寄せすぎないで。','ホラーはあまり強くしない。','ホラーは控えめにして。']){
  const found=conceptsInText(text);
  assert.ok(!found.invoked.has('ruins')&&!found.excluded.has('ruins'),text);
 }
 // a plain refusal still bans it
 assert.ok(conceptsInText('ホラーは不要。').excluded.has('ruins'));
 // and the model selection's own word matching reads a limit the same way
 const limited=selectModelContext('放課後の学校みたいな場所にして。ホラーには寄せすぎないで。',{roles});
 assert.ok(limited.models.some(m=>/学校|黒板|机/.test(m.label)));
 assert.ok(!limited.models.some(m=>m.matchedTerms.includes('ホラー')));
});

test('a density word asked against lowers a boost but never bans the tools a workshop is made of',()=>{
 const request='スカスカにはしたくないけど、ごちゃごちゃして見づらいのも嫌。作業している感じの工房がほしい。';
 const found=conceptsInText(request);
 assert.ok(found.excluded.has('cluttered'));assert.ok(!found.invoked.has('cluttered'));assert.ok(found.invoked.has('workshop'));
 const selection=selectModelContext(request,{roles});
 const labels=selection.models.map(labelOf);
 assert.ok(labels.filter(l=>/作業台|旋盤|ボール盤|工具|万力|金床/.test(l)).length>=4,labels.join('、'));
});

test('探検 is not seafaring: an expedition to a ruin brings ruins and a chest, not ships',()=>{
 const selection=selectModelContext('インディ・ジョーンズみたいな、古い遺跡を探検している感じがほしい。',{roles});
 const found=conceptsInText('古い遺跡を探検している感じ');
 assert.ok(found.invoked.has('ruins_site')&&found.invoked.has('adventure')&&!found.invoked.has('pirate'));
 assert.ok(!selection.models.some(m=>/帆船|海賊|潜水艇|漁船/.test(m.label)),selection.models.map(labelOf).join('、'));
 assert.ok(conceptsInText('海賊船で航海したい').invoked.has('pirate'));
});

test('spoken endings and quantities are not evidence: 「〜にして」「見える」「2m」 pull in no unrelated model',()=>{
 const request='ちょっと手応えのある中ボス戦の場所にして。狭さで無理やり難しくする感じにはしないで。';
 const selection=selectModelContext(request,{roles});
 // nothing in this request names a thing, so the diverse sample is shown instead of three models that shared the ending にし
 assert.equal(selection.selectionMode,'diverse-fallback');
 assert.ok(selection.models.length>=20);
 for(const model of selectModelContext('遠くに見える塔に行きたくなるようにして。',{roles}).models)assert.ok(!model.matchedTerms.includes('見える'),model.label);
 assert.ok(!selectModelContext('床は8m四方。',{roles}).models.some(m=>m.matchedTerms.includes('8m')));
});

test('a role named in plain words brings that role in (塔, 見どころ), but only as a whole word',()=>{
 const towers=selectModelContext('遠くに見える塔に行きたくなるようにして。最初から塔まで一直線に行ける感じにはしないで。',{roles}).models;
 assert.ok(towers.filter(m=>m.role==='tower').length>=8,towers.map(labelOf).join('、'));
 const sights=selectModelContext('歩いていると次の見どころが見えてくる場所にして。',{roles}).models;
 assert.ok(sights.filter(m=>m.role==='landmark'||m.role==='tower').length>=8,sights.map(labelOf).join('、'));
 // 木箱 is a box, not a tree: the whole word 木 brings the tree models in (24), the box does not (a few come from the tag 木 inside the word, as before)
 const trees=request=>selectModelContext(request,{roles}).models.filter(m=>m.role==='tree').length;
 assert.ok(trees('木を置いて。')>=20);
 assert.ok(trees('木箱をいくつか置いて。')<8);
 // a refused role is not brought in
 const refused=selectModelContext('塔は置かない。公園にしたい。',{roles}).models;
 assert.ok(!refused.some(m=>m.matchedTerms.includes('塔')));
});

test('「花はなし」 bans flowers: ICU reads はなし as the word 話, and flowering plants are named for their flower',()=>{
 const found=conceptsInText('花はなしで、草木がわさっとしている庭にして。');
 assert.ok(found.excluded.has('flower')&&found.invoked.has('garden'));
 const labels=selectModelContext('花はなしで、草木がわさっとしている庭にして。放置された感じではなく、手入れされている感じがいい。',{roles}).models.map(labelOf);
 assert.ok(labels.length>=10);
 assert.ok(!labels.some(l=>/花/.test(l)),labels.join('、'));
 // asked for, flowers are brought in; 花火 and 花見 are not 花
 assert.ok(conceptsInText('花を植えた庭にしたい。').invoked.has('flower'));
 assert.ok(!conceptsInText('花火大会を見る。').invoked.has('flower'));
});

test('play the test play cannot do is recorded in the request’s own words; a refusal of it, 素敵 and another mode’s own 敵 are not',()=>{
 const features=request=>unsupportedPlayFeatures(request).map(f=>f.feature);
 assert.deepEqual(features('二段ジャンプを使わせたい。届きそうで普通のジャンプでは届かない足場にして。'),['jump']);
 assert.deepEqual(features('ちょっと手応えのある中ボス戦の場所にして。'),['enemy']);
 assert.deepEqual(features('敵に見つかったらヤバそうな基地にして。'),['enemy']);
 assert.deepEqual(features('じっくり謎解きできる部屋がほしい。仕掛けを調べている間は落ち着いていられる感じ。'),['puzzle']);
 assert.deepEqual(features('制限時間つきで、はしごを登って進む。'),['ladder','timer']);
 for(const quiet of ['ジャンプは不要です。','敵は出さない。','ジャンプ操作はなしでいい。','素敵な庭にして。','動く足場は使わない。'])assert.deepEqual(features(quiet),[],quiet);
 // the evidence is the request's sentence, unchanged
 const request='広い庭にして。二段ジャンプを使わせたい。';
 assert.equal(unsupportedPlayFeatures(request)[0].evidence,'二段ジャンプを使わせたい。');
 assert.ok(request.includes(unsupportedPlayFeatures(request)[0].evidence));
 // combat mode is a match between opposing players: its own 敵 is not a computer enemy, but a boss is
 assert.deepEqual(unsupportedPlayFeatures('敵の射線を切る遮蔽物を置く。',{mode:'combat'}),[]);
 assert.deepEqual(unsupportedPlayFeatures('敵の射線を切る遮蔽物を置く。').map(f=>f.feature),['enemy']);
 assert.deepEqual(unsupportedPlayFeatures('ボス戦の部屋。',{mode:'combat'}).map(f=>f.feature),['enemy']);
 // the reading may already have said it; then it is not said twice
 assert.deepEqual(unsupportedPlayNotes('二段ジャンプを使わせたい。',['二段ジャンプは再現できません']),[]);
 assert.equal(unsupportedPlayNotes('二段ジャンプを使わせたい。',[]).length,1);
});

test('the reading’s unsupported list carries them, so the result says they were not achieved',()=>{
 const request='二段ジャンプを使わせたい。届きそうで普通のジャンプでは届かない足場にして。高さはそっちで考えて。';
 const result=validateGenerationBrief(brief(),{request,theme:'',mode:'free'});
 assert.equal(result.unsupported.length,1);
 assert.match(result.unsupported[0],/二段ジャンプを使わせたい/);
 assert.match(result.unsupported[0],/達成扱いにしません/);
 const said=validateGenerationBrief(brief({unsupported:['二段ジャンプはこのアプリで再現できません']}),{request,theme:'',mode:'free'});
 assert.equal(said.unsupported.length,1);
 assert.equal(validateGenerationBrief(brief(),{request:'広い公園にして。',theme:'',mode:'free'}).unsupported.length,0);
});

test('sizes that cannot all hold are reported with the arithmetic, never shrunk or dropped; sizes that fit are left alone',()=>{
 const request='床は8m四方。その中に幅6mの建物を2棟、横に並べて、間には幅2mの道も入れて。建物は縮めないで。';
 const issues=inspectRequestedDimensionFit(request);
 assert.equal(issues.length,1);
 assert.match(issues[0],/6m×2 \+ 間2m×1 = 14m/);assert.match(issues[0],/床の幅は8m/);assert.match(issues[0],/ことはしません/);
 // the same wording on a floor that is large enough
 assert.deepEqual(inspectRequestedDimensionFit('床は20m四方。その中に幅6mの建物を2棟、横に並べて、間には幅2mの道も入れて。'),[]);
 // other wording and numbers: three stalls and two gaps on a 10 m floor need 11 m
 assert.equal(inspectRequestedDimensionFit('地面の幅10m、奥行10m。幅3mの屋台を3つ横に並べて、間に幅1mの通路を入れる。',{width:10,depth:10}).length,1);
 assert.deepEqual(inspectRequestedDimensionFit('地面の幅12m。幅3mの屋台を3つ横に並べて、間に幅1mの通路を入れる。',{width:12}),[]);
 // not said to stand in a row, or a floor side that is not stated: nothing is proven
 assert.deepEqual(inspectRequestedDimensionFit('床は8m四方。幅6mの建物を2棟置く。'),[]);
 assert.deepEqual(inspectRequestedDimensionFit('幅6mの建物を2棟、横に並べて、間に幅2mの道を入れる。'),[]);
 // along the depth
 assert.equal(inspectRequestedDimensionFit('床は幅20m、奥行8m。幅6mの建物を2棟、縦に並べて、間に幅2mの道。',{width:20,depth:8}).length,1);
});

test('「床は8m四方」 states both sides of the floor, and the reading may quote it',()=>{
 const ground=explicitGenerationRequirements('床は8m四方。その中に建物を置く。','free').filter(r=>r.role==='ground');
 assert.deepEqual(ground.map(r=>`${r.kind}=${r.value}`).sort(),['groundDepth=8','groundWidth=8']);
 assert.equal(ground[0].evidence,'床は8m四方');
 const read=validateGenerationBrief(brief({requirements:[{kind:'groundWidth',role:'ground',targetRole:'ground',comparison:'exact',value:'8',evidence:'床は8m四方'}]}),{request:'床は8m四方。',theme:'',mode:'free'});
 assert.equal(read.requirements.filter(r=>r.kind==='groundWidth').length,1);
 assert.ok(read.requirements.some(r=>r.kind==='groundDepth'&&r.value===8));
});

test('a contradiction between stated sizes stops generation before any AI request, with the message the user sees',async()=>{
 const request='床は8m四方。その中に幅6mの建物を2棟、横に並べて、間には幅2mの道も入れて。建物は縮めないで。';
 let calls=0;
 const ask=async()=>{calls++;return brief();};
 await assert.rejects(generateFaithfulStage({request,theme:'',mode:'free',hasImage:false,signal:new AbortController().signal,requestBrief:ask,requestDraft:ask,requestReview:ask,normalize:x=>x,validateStage:()=>({}),basePrompt:''}),error=>{
  assert.equal(error.code,'GENERATION_VALIDATION');
  assert.match(error.message,/指示の寸法が両立しません/);assert.match(error.message,/14m/);
  return true;
 });
 assert.equal(calls,0);
});

test('the natural-wording audit reads every request offline and keeps its honest revisions',()=>{
 assert.equal(CASES.length,24);
 assert.deepEqual(CASES.filter(c=>c.set==='improve').map(c=>c.n),Array.from({length:16},(_,i)=>i+1));
 assert.deepEqual(CASES.filter(c=>c.set==='heldout').map(c=>c.n),Array.from({length:8},(_,i)=>i+17));
 for(const c of CASES){
  const seen=observe(c.request);
  assert.ok(seen.models.length>0,`#${c.n}`);
  const verdict=judge(c,seen);
  assert.ok(Array.isArray(verdict.problems)&&Array.isArray(verdict.ok));
 }
 // every expectation changed after the readers had been run says so
 for(const c of CASES.filter(c=>c.revised))assert.ok(c.revised.length>20);
 assert.deepEqual(CASES.filter(c=>c.revised).map(c=>c.n),[5,9,11,13]);
});

test('a cluttered alley is things piled up, not a workshop: ごちゃっと does not bring lathes and workbenches into a 下町',()=>{
 const request='路地がごちゃっと入り組んでて、生活感がある下町にして。歩くところまで物で埋めないでね。';
 const found=conceptsInText(request);
 assert.ok(found.invoked.has('cluttered')&&found.invoked.has('downtown')&&found.invoked.has('living'));
 const labels=selectModelContext(request,{roles}).models.map(labelOf);
 assert.ok(labels.length>=20);
 assert.ok(!labels.some(l=>/旋盤|ボール盤|溶接機|金床|万力/.test(l)),labels.join('、'));
 assert.ok(labels.filter(l=>/町家|看板|ガス灯|自転車|ポスト|木箱|パレット/.test(l)).length>=4,labels.join('、'));
});

test('the reading guide keeps priority, degree, order and compatible demands, and never invents numbers for subjective words',()=>{
 const prompt=generationBriefPrompt('密度は高いが通路は残す','',"free",false);
 for(const part of ['優先する側','程度の上限','順序','両立する要求は片方を落とさず','根拠のない数値を与えて必須条件にしない','「両立しない」理由'])assert.ok(prompt.includes(part),part);
 // the existing rule about unsupported requests is still there, after the new guidance
 assert.ok(prompt.indexOf('両立しない')<prompt.indexOf('unsupportedは現在の歩行専用操作'));
});

test('a thing put on a model that has no top to hold it is told why, so the repair can choose another support or the floor',async()=>{
 const {assembleGeneration}=await import('../src/core/generationAssembly.js');
 const {validateObjects}=await import('../src/core/rules.js');
 const ground={id:'g1',name:'地面',role:'ground',type:'box',pos:[0,-.05,0],size:[12,.1,12],rot:[0,0,0],variant:1,material:0};
 const prop=(id,variant,pos,size,extra={})=>({id,name:id,role:'prop',type:'box',variant,material:0,pos,size,rot:[0,0,0],...extra});
 // prop/123 (a school desk with its chair) has no registered top; prop/74 is a tray
 const raw=[ground,prop('p1',123,[0,.44,0],[.65,.88,1.01],{supportId:'g1'}),prop('p3',74,[0,.9,0],[.36,.05,.23],{supportId:'p1'})];
 const issues=assembleGeneration(raw,validateObjects(raw),{requirements:[]}).issues;
 const line=issues.find(i=>i.startsWith('p3:'));
 assert.ok(line,issues.join('|'));
 assert.match(line,/天板が登録されていないモデル/);assert.match(line,/hasSupportSurface=true/);assert.doesNotMatch(line,/配置位置にありません/);
 // a real support (prop/8, a table) is not affected
 const table=[ground,prop('t1',8,[0,.4,0],[1.2,.8,.7],{supportId:'g1'}),prop('p3',74,[0,.825,0],[.36,.05,.23],{supportId:'t1'})];
 assert.ok(!assembleGeneration(table,validateObjects(table),{requirements:[]}).issues.some(i=>i.startsWith('p3:')));
});

test('a goal that only restates the unachievable play is not carried as a goal, so the stage is still made; the play is listed as unmet in every sentence that asked for it',()=>{
 const request='二段ジャンプを使わせたい。届きそうで普通のジャンプでは届かない足場にして。高さはそっちで考えて。';
 const goal=(description,evidence)=>({description,source:'request',evidence});
 const result=validateGenerationBrief(brief({designGoals:[goal('二段ジャンプを使わせる','二段ジャンプを使わせたい。'),goal('届きそうで普通のジャンプでは届かない足場にする','届きそうで普通のジャンプでは届かない足場にして。'),goal('高さは自分で考える','高さはそっちで考えて。')]}),{request,theme:'',mode:'free'});
 assert.deepEqual(result.designGoals.map(g=>g.description),['高さは自分で考える']);
 assert.equal(result.unsupported.length,1);
 assert.match(result.unsupported[0],/「二段ジャンプを使わせたい。」「届きそうで普通のジャンプでは届かない足場にして。」/);
 // a goal of the same sentence that does not name the play stays
 const base=validateGenerationBrief(brief({designGoals:[goal('ヤバそうな基地にする','ヤバそうな基地にして。'),goal('敵に見つかると危険','敵に見つかったら')]}),{request:'敵に見つかったらヤバそうな基地にして。隠れながら少しずつ奥へ進む感じ。',theme:'',mode:'free'});
 assert.deepEqual(base.designGoals.map(g=>g.description),['ヤバそうな基地にする']);
 // a refused play is the request, not a gap: its goals stay
 const refused=validateGenerationBrief(brief({designGoals:[goal('敵は置かない','敵は出さない。')]}),{request:'静かな庭にして。敵は出さない。',theme:'',mode:'free'});
 assert.equal(refused.designGoals.length,1);assert.equal(refused.unsupported.length,0);
});

test('a blocked terrain road says where it is blocked and by which object, so the repair can move that object',async()=>{
 const {compileTerrainDesign}=await import('../src/core/terrainDesign.js');
 const {inspectTerrainRoutes}=await import('../src/core/terrainRouteInspection.js');
 const {validateObjects}=await import('../src/core/rules.js');
 const draft={objects:[{id:'g',role:'ground',type:'box',pos:[0,-.5,0],size:[64,1,64],rot:[0,0,0]}],
  terrainDesign:{enabled:true,baseHeight:0,material:'rock',hills:[],ridges:[],pads:[],paths:[{width:6,points:[{x:0,z:20,height:0},{x:0,z:0,height:0},{x:0,z:-15,height:0}]}],rivers:[],terraces:[],formations:[]}};
 const open=compileTerrainDesign(draft);
 assert.deepEqual(inspectTerrainRoutes(validateObjects(open.objects),open.terrainCompilation).issues,[]);
 // a statue standing where the road ends
 const blocked=compileTerrainDesign({...draft,objects:[...draft.objects,{id:'lm1',name:'古代の王の巨大な座像',role:'landmark',type:'box',variant:22,pos:[0,6.9,-14],size:[9.6,13.9,13],rot:[0,0,0]}]});
 const issues=inspectTerrainRoutes(validateObjects(blocked.objects),blocked.terrainCompilation).issues;
 assert.equal(issues.length,1);
 assert.match(issues[0],/指定幅の閉塞/);assert.match(issues[0],/lm1/);assert.match(issues[0],/z=-/);
});

test('a rock cluster that cannot stand says why (too near the road), not that it is outside the ground',async()=>{
 const {expandDesignFeatures}=await import('../src/core/designFeatures.js');
 const ground={id:'g1',role:'ground',type:'box',pos:[0,-.1,0],size:[44,.2,44],rot:[0,0,0],variant:1,material:0};
 const design=formations=>({objects:[ground],terrainDesign:{enabled:true,baseHeight:0,material:'rock',hills:[],ridges:[],pads:[],paths:[{width:20,points:[{x:0,z:20,height:0},{x:0,z:-15,height:0}]}],rivers:[],terraces:[],formations}});
 // The reason is what is asked here, so the group is not moved to free ground (that repair has its own test); it is switched off for this call.
 process.env.LEVEL_STUDIO_NO_LOCAL_REPAIR='1';
 let near;try{near=expandDesignFeatures(design([{x:0,z:0,count:2,height:8,spread:1}]));}finally{delete process.env.LEVEL_STUDIO_NO_LOCAL_REPAIR;}
 assert.equal(near.unbuilt.length,1);
 assert.equal(expandDesignFeatures(design([{x:0,z:0,count:2,height:8,spread:1}])).unbuilt.length,0,'with the repair on, the group moves off the road');
 assert.match(near.unbuilt[0].reason??near.unbuilt[0],/道に近すぎます/);
 assert.doesNotMatch(String(near.unbuilt[0].reason??near.unbuilt[0]),/地面の内側に1つも/);
 const far=expandDesignFeatures(design([{x:-18,z:0,count:2,height:8,spread:2}]));
 assert.equal(far.unbuilt.length,0);
 assert.ok(far.draft.objects.filter(o=>o.designFeature==='formation').length>=1);
});

test('「スカスカにはしたくない」 asks for a developed scene as 作り込み does; wanting it sparse does not',async()=>{
 const {compositionDevelopmentRequested}=await import('../src/core/compositionDevelopment.js');
 assert.ok(compositionDevelopmentRequested('スカスカにはしたくないけど、ごちゃごちゃして見づらいのも嫌。作業している感じの工房がほしい。'));
 assert.ok(compositionDevelopmentRequested('殺風景にはしないで。広場にして。'));
 assert.ok(!compositionDevelopmentRequested('スカスカにしたい。広い野原。'));
 assert.ok(!compositionDevelopmentRequested('広い野原にして。'));
 // the refusal of 作り込み itself still wins
 assert.ok(!compositionDevelopmentRequested('作り込まないで、スカスカにはしないで。'));
});

test('the working top of a workbench is part-way up its box, and what is put on it is seated at that height',async()=>{
 const {isNativeModelSupport,modelSupportFraction,getModelInfo}=await import('../src/core/modelLibrary.js');
 const {surfaceTop}=await import('../src/core/spatialGeometry.js');
 const {assembleGeneration}=await import('../src/core/generationAssembly.js');
 const {validateObjects}=await import('../src/core/rules.js');
 // prop/115 is 2 m high with a pegboard behind a top at 0.965 m; before, it had no top at all
 const bench={id:'p1',role:'prop',variant:115,type:'box',material:0,pos:[0,1,0],size:[1.6,2,.81],rot:[0,0,0]};
 assert.ok(isNativeModelSupport(bench));
 assert.ok(Math.abs(modelSupportFraction(bench)-.4825)<1e-3);
 const front=surfaceTop(bench,0,.25);
 assert.ok(Math.abs(front-.965)<.01,String(front));
 // the first tables keep their top at the top of the box
 assert.equal(modelSupportFraction({role:'prop',variant:8}),1);
 assert.equal(modelSupportFraction({role:'prop',variant:99999}),1);
 // a tray put on the bench is seated on the top, not on the pegboard's edge and not left floating
 const ground={id:'g1',name:'地面',role:'ground',type:'box',pos:[0,-.05,0],size:[12,.1,12],rot:[0,0,0],variant:1,material:0};
 const tray={id:'p3',name:'tray',role:'prop',type:'box',variant:74,material:0,pos:[0,1.5,.25],size:[.36,.05,.23],rot:[0,0,0],supportId:'p1'};
 const raw=[ground,{...bench,supportId:'g1'},tray];
 const result=assembleGeneration(raw,validateObjects(raw),{requirements:[]});
 assert.ok(!result.issues.some(i=>i.startsWith('p3:')),result.issues.join('|'));
 const seated=result.objects.find(o=>o.id==='p3');
 assert.ok(Math.abs(seated.pos[1]-seated.size[1]/2-.965)<.02,String(seated.pos[1]));
});

test('every recorded top is a real fraction of the model and lies inside its box; the first tables are unchanged',async()=>{
 const LIB=(await import('../src/data/model_library.json',{with:{type:'json'}})).default;
 let withTop=0;
 for(const [key,info] of Object.entries(LIB)){
  if(!info.supportTriangles){assert.equal(info.supportHeight,undefined,key);continue;}
  withTop++;
  if(info.supportHeight!==undefined)assert.ok(info.supportHeight>0&&info.supportHeight<1,key);
  for(const tri of info.supportTriangles){assert.equal(tri.length,3,key);for(const [x,z] of tri)assert.ok(Math.abs(x)<=.5+1e-6&&Math.abs(z)<=.5+1e-6,key);}
 }
 assert.equal(withTop,8+44+2); // +2: the bookshop display table and counter (world-set-10)
 for(const key of ['prop/8','prop/9','prop/10','prop/11','prop/12','prop/14','prop/15','prop/50'])assert.equal(LIB[key].supportHeight,undefined,key);
});

test('the tool finds the working top under a pegboard and leaves out what stands on it',async()=>{
 const {Group,Mesh,BoxGeometry}=await import('three');
 const {chooseSupport}=await import('../tools/build_native_support_surfaces.mjs');
 const box=(w,h,d,x,y,z)=>{const m=new Mesh(new BoxGeometry(w,h,d));m.position.set(x,y,z);return m;};
 const scene=new Group();
 scene.add(box(1.6,.06,.8,0,.9,0));            // the top, 0.93 m
 scene.add(box(1.6,1.1,.05,0,1.5,-.375));      // a pegboard to 2.05 m along the back
 scene.add(box(.4,.3,.4,-.5,1.11,.1));         // a vise on the top
 scene.updateMatrixWorld(true);
 const measured={size:[1.6,2.05,.8],center:[0,1.025,0],minY:0};
 const found=chooseSupport(scene,measured);
 assert.ok(found,'a top is found');
 assert.ok(Math.abs(found.height-.93)<.01,String(found.height));
 assert.ok(found.fraction>.4&&found.fraction<.5,String(found.fraction));
 // the vise (0.16 m^2) and the strip under the pegboard are not free: less than the whole 1.28 m^2
 assert.ok(found.area<1.28-.14&&found.area>.7,String(found.area));
 // a bare top records itself at the top of the box (fraction 1)
 const bare=new Group();bare.add(box(1.2,.05,.6,0,.7,0));bare.updateMatrixWorld(true);
 const bareTop=chooseSupport(bare,{size:[1.2,.05,.6],center:[0,.7,0],minY:.675});
 assert.equal(bareTop,null,'a flat slab alone is lower than 40 cm above its own bottom: nothing to record');
});

test('a thing put outside the free part of a top is told where the free part is, in world coordinates, with its height',async()=>{
 const {describeNativeSupportTop}=await import('../src/core/nativeModelPlacement.js');
 const {assembleGeneration}=await import('../src/core/generationAssembly.js');
 const {validateObjects}=await import('../src/core/rules.js');
 // prop/186, a stainless kitchen bench 1.5 m x 0.7 m whose top is at 0.925 m; standing at x=1 it covers x 0.25..1.75
 const bench={id:'w1',role:'prop',variant:186,type:'box',material:0,pos:[1,.595,-1],size:[1.5,1.19,.7],rot:[0,0,0]};
 const text=describeNativeSupportTop(bench);
 assert.match(text,/世界座標でx=[0-9.-]+〜[0-9.-]+, z=[0-9.-]+〜[0-9.-]+/);
 assert.match(text,/天板の高さ0\.9[0-9]m/);
 const x=text.match(/x=([0-9.-]+)〜([0-9.-]+)/).slice(1).map(Number);
 assert.ok(x[0]>=.25-1e-6&&x[1]<=1.75+1e-6&&x[1]-x[0]>.4,text);
 assert.equal(describeNativeSupportTop({role:'prop',variant:123,size:[.65,.88,1.01],pos:[0,.44,0],rot:[0,0,0]}),null);
 // an item whose centre is beyond the end of the bench gets that sentence in the repair message
 const ground={id:'g1',name:'地面',role:'ground',type:'box',pos:[0,-.05,0],size:[8,.1,8],rot:[0,0,0],variant:1,material:0};
 const basket={id:'s1',name:'basket',role:'prop',type:'box',variant:106,material:0,pos:[.1,1.35,-1],size:[.51,.32,.37],rot:[0,0,0],supportId:'w1'};
 const raw=[ground,{...bench,supportId:'g1'},basket];
 const issues=assembleGeneration(raw,validateObjects(raw),{requirements:[]}).issues;
 const line=issues.find(i=>i.startsWith('s1:'));
 assert.ok(line&&/最も広く載せられる所は世界座標で/.test(line),issues.join('|'));
});

test('a refusal of a kind of scene that the reader turned into a count stays a reviewed goal, so the generation is not stopped for it',()=>{
 const goal=(description,evidence)=>({description,source:'request',evidence});
 const count=(role,comparison,value,evidence)=>({kind:'count',role,targetRole:role,comparison,value,evidence});
 // 「ただの四角い部屋にはしないで」 read as zero rooms; 「単調な一本道は嫌」 (一本道 is a kind of road) read as at least two paths
 const room=validateGenerationBrief(brief({requirements:[count('room','exact','0','ただの四角い部屋にはしないで。')],designGoals:[goal('四角い部屋にしない','ただの四角い部屋にはしないで。')]}),{request:'ただの四角い部屋にはしないで。どこに立っても全部見渡せる感じも避けたい。',theme:'',mode:'free'});
 assert.ok(!room.requirements.some(r=>r.role==='room'));
 assert.ok(room.designGoals.some(g=>g.evidence==='ただの四角い部屋にはしないで。'));
 const path=validateGenerationBrief(brief({requirements:[count('path','atLeast','2','単調な一本道は嫌だけど')]}),{request:'単調な一本道は嫌だけど、どっちへ行けばいいか分からなくなるほど広くはしないで。',theme:'',mode:'free'});
 assert.ok(!path.requirements.some(r=>r.role==='path'));
 assert.ok(path.designGoals.some(g=>g.evidence==='単調な一本道は嫌だけど'&&/最終配置で照合/.test(g.description)));
 // a number misread from a quote that really counts is still sent back, and so is a count with a refusal that names no wish
 assert.throws(()=>validateGenerationBrief(brief({requirements:[count('tree','exact','4','木を3本')]}),{request:'木を3本置く。',theme:'',mode:'free'}));
 assert.throws(()=>validateGenerationBrief(brief({requirements:[count('lava','exact','0','水なし')]}),{request:'水なし。',theme:'',mode:'free'}));
});

test('a design goal whose quote the reader reworded is anchored on the clause of the request it came from; an unrelated quote is still refused',()=>{
 const request='秘密基地っぽくして。でもSF機械や軍隊っぽい物は使わず、子どもがこっそり作った感じがいい。';
 const goal=(description,evidence)=>({description,source:'request',evidence});
 const read=validateGenerationBrief(brief({designGoals:[goal('SF機械や軍隊っぽい物を使わない','SF機械や軍隊っぽい物は使わない'),goal('子どもが作った感じ','子どもがこっそり作った感じがいい')]}),{request,theme:'',mode:'free'});
 assert.deepEqual(read.designGoals.map(g=>g.evidence),['SF機械や軍隊っぽい物は使わず、','子どもがこっそり作った感じがいい']);
 assert.ok(read.designGoals.every(g=>request.includes(g.evidence)));
 assert.equal(read.designGoals[0].description,'SF機械や軍隊っぽい物を使わない');
 assert.throws(()=>validateGenerationBrief(brief({designGoals:[goal('宇宙船にする','宇宙船のような操縦室にする')]}),{request,theme:'',mode:'free'}));
 // too short a shared beginning is not enough
 assert.throws(()=>validateGenerationBrief(brief({designGoals:[goal('基地','秘密の洞窟にしたい')]}),{request,theme:'',mode:'free'}));
});

test('an unreachable goal says where the walk stops and how far apart the floors are, so the repair adds the stair or clears the way',async()=>{
 const {analyzeWalkability}=await import('../src/core/walkability.js');
 const {generatedPlacementIssues}=await import('../src/core/generatedStageInspection.js');
 const box=(id,role,pos,size,extra={})=>({id,name:id,role,type:'box',variant:1,material:0,pos,size,rot:[0,0,0],...extra});
 const ground=box('g1','ground',[0,-.05,0],[20,.1,20]);
 // a platform 4 m up with a goal on it and no stair
 const high=[ground,box('sp1','spawn',[0,.05,6],[1,.1,1]),box('p1','platform',[0,3.95,-4],[6,.1,6]),box('go1','goal',[0,4.05,-4],[1,.1,1])];
 const noStair=analyzeWalkability(high);
 const line=noStair.issues.find(i=>i.startsWith('sp1 から go1'));
 assert.ok(line,noStair.issues.join('|'));
 assert.match(line,/高さ4\.0\dm/);assert.match(line,/差4\.0\dm|差3\.9\dm|差4\.1\dm/);assert.match(line,/role=climbの階段/);
 // a goal on the same floor behind a wall: nothing is said about stairs, the wall in the way is
 const walled=[ground,box('sp1','spawn',[0,.05,6],[1,.1,1]),box('w1','wall',[0,1.5,0],[20,3,.5]),box('go1','goal',[0,.05,-6],[1,.1,1])];
 const blocked=analyzeWalkability(walled).issues.find(i=>i.startsWith('sp1 から go1'));
 assert.ok(blocked);assert.match(blocked,/壁・穴・危険な床・頭上の足りない所/);assert.doesNotMatch(blocked,/role=climbの階段/);
 // a ceiling light hung at 2.9 m: the light role stands on the floor
 const ceiling=generatedPlacementIssues([ground,box('lt1','light',[0,2.9,0],[.5,.2,.5])]).find(i=>i.startsWith('lt1:'));
 assert.ok(ceiling);assert.match(ceiling,/天井から吊れません/);assert.match(ceiling,/propモデル/);
 // a floating prop gets only the ordinary message
 const plain=generatedPlacementIssues([ground,box('t1','tree',[0,5,0],[1,2,1])]).find(i=>i.startsWith('t1:'));
 assert.ok(plain&&!/天井/.test(plain));
});

test('a refusal-of-a-kind-of-scene count whose quote the reader mistyped is anchored on the real clause and kept as a goal; a fabricated quote is still refused',()=>{
 const request='単調な一本道は嫌だけど、どっちへ行けばいいか分からなくなるほど広くはしないで。';
 const count=(role,value,evidence)=>({kind:'count',role,targetRole:role,comparison:'atLeast',value,evidence});
 const read=validateGenerationBrief(brief({requirements:[count('platform','2','どっちへ行けばいいか分かなくなるほど広くはしないで')]}),{request,theme:'',mode:'free'});
 assert.ok(!read.requirements.some(r=>r.role==='platform'));
 assert.ok(read.designGoals.some(g=>g.evidence==='どっちへ行けばいいか分からなくなるほど広くはしないで。'&&/最終配置で照合/.test(g.description)),JSON.stringify(read.designGoals));
 // a quote that is not a refusal of anything, or not in the request at all, is still sent back
 assert.throws(()=>validateGenerationBrief(brief({requirements:[count('platform','2','宇宙船を二つ置いてほしい')]}),{request,theme:'',mode:'free'}));
 assert.throws(()=>validateGenerationBrief(brief({requirements:[count('platform','2','どっちへ行けばいいか分かなくなる')]}),{request:'広い庭を作る。どっちへ行けばいいか分からなくなる。',theme:'',mode:'free'}));
});

test('a quote that keeps or drops the closing mark, or slips in the middle, is anchored on the same clause',()=>{
 const request='単調な一本道は嫌だけど、どっちへ行けばいいか分からなくなるほど広くはしないで。';
 const goal=(description,evidence)=>({description,source:'request',evidence});
 for(const evidence of ['どっちへ行けばいいか分かなくなるほど広くはしないで。','どっちへ行けばいいか分かなくなるほど広くはしないで','単調な一本道は嫌だけど、どっちへ行けばいいか分かなくなるほど広くはしないで。']){
  const read=validateGenerationBrief(brief({designGoals:[goal('迷うほど広くしない',evidence)]}),{request,theme:'',mode:'free'});
  assert.equal(read.designGoals.length,1,evidence);
  assert.ok(request.includes(read.designGoals[0].evidence),evidence);
  assert.ok(read.designGoals[0].evidence.includes('広くはしないで'),evidence);
 }
});

test('a room volume on the road is not blamed for blocking it, and a goal buried in a hill is said to be buried',async()=>{
 const {compileTerrainDesign}=await import('../src/core/terrainDesign.js');
 const {inspectTerrainRoutes}=await import('../src/core/terrainRouteInspection.js');
 const {analyzeWalkability}=await import('../src/core/walkability.js');
 const {validateObjects}=await import('../src/core/rules.js');
 const box=(id,role,pos,size,extra={})=>({id,name:id,role,type:'box',variant:1,material:0,pos,size,rot:[0,0,0],...extra});
 const base={objects:[box('g',"ground",[0,-.5,0],[64,1,64])],terrainDesign:{enabled:true,baseHeight:0,material:'rock',hills:[],ridges:[],pads:[],paths:[{width:6,points:[{x:0,z:20,height:0},{x:0,z:-15,height:0}]}],rivers:[],terraces:[],formations:[]}};
 // a statue ends the road and a room volume (a marker) lies over it as well: only the statue is named
 const both=compileTerrainDesign({...base,objects:[...base.objects,box('lm1','landmark',[0,6.9,-14],[9.6,13.9,13]),box('r1','room',[0,2.5,-5],[20,5,40])]});
 const issues=inspectTerrainRoutes(validateObjects(both.objects),both.terrainCompilation).issues;
 assert.equal(issues.length,1);assert.match(issues[0],/lm1/);assert.doesNotMatch(issues[0],/r1/);
 // a goal placed at ground height inside a 10 m hill cannot be stood on, whatever stair is added
 const hill=compileTerrainDesign({objects:[box('g','ground',[0,-.5,0],[64,1,64]),box('sp1','spawn',[0,.05,24],[2,.1,2]),box('go1','goal',[0,.5,-12],[2,1,2])],terrainDesign:{enabled:true,baseHeight:0,material:'rock',hills:[{x:0,z:-12,radius:12,rise:10}],ridges:[],pads:[],paths:[],rivers:[],terraces:[],formations:[]}});
 const walk=analyzeWalkability(validateObjects(hill.objects));
 const line=walk.issues.find(i=>i.startsWith('sp1 から go1'));
 assert.ok(line,walk.issues.join('|'));
 assert.match(line,/go1は高さ[0-9.-]+mに置かれていますが、そこは高さ[0-9.]+mの地形・床の中に埋まっていて立てません/);
});
