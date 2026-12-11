import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateGenerationBrief, requirementIssues, inspectRequirements, explicitGenerationRequirements, generateFaithfulStage, inspectExplicitRoofPalette, generationReviewSchemaForIds, GENERATION_REVIEW_SCHEMA } from '../src/core/generationFidelity.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { createEmptyLogs } from '../src/core/sampleProjects.js';

test('review ID domains contain only final objects without changing shared schemas', () => {
  const schema = generationReviewSchemaForIds(['desk', 'monitor__copy1', 'desk', '', null]);
  assert.deepEqual(schema.properties.checks.items.properties.objectIds.items.enum, ['desk', 'monitor__copy1']);
  for (const key of ['fromId', 'toId']) assert.deepEqual(schema.properties.compositionChecks.items.properties[key].enum, ['desk', 'monitor__copy1']);
  schema.properties.checks.items.properties.objectIds.items.enum.push('changed');
  assert.equal(GENERATION_REVIEW_SCHEMA.properties.checks.items.properties.objectIds.items.enum, undefined);
  assert.deepEqual(generationReviewSchemaForIds(['other']).properties.checks.items.properties.objectIds.items.enum, ['other']);
  assert.equal(generationReviewSchemaForIds([]).properties.checks.items.properties.objectIds.items.enum, undefined);
});

test('literal roof palettes reject an AI-approved red/green roof in a teal-roof request', () => {
  const objects = ['#208e8a', '#cc5544', '#459944'].map((color2,i)=>({id:`b${i}`,role:'building',color2}));
  assert.equal(inspectExplicitRoofPalette(objects,'白壁と青緑の屋根').length,2);
  assert.equal(inspectExplicitRoofPalette(objects,'青緑の屋根。画像と同一の復元ではなく、特徴を反映。').length,2);
  assert.equal(inspectExplicitRoofPalette(objects,'赤の屋根と青緑の屋根').length,0);
  assert.equal(inspectExplicitRoofPalette(objects,'一部だけ青緑の屋根').length,0);
  assert.equal(inspectExplicitRoofPalette([{id:'b',role:'building'}],'青緑の屋根').length,1);
});

const request = '幅40m、奥行32m、木を3本。水なし。中庭と屋上と路地をつなぐ。';
const context = { request, theme: '街区', mode: 'free', hasImage: false };
const brief = () => ({ imageObservations: [], requirements: [{ kind: 'count', role: 'water', targetRole: 'water', comparison: 'exact', value: '0', evidence: '水なし' }], designGoals: [{ description: '中庭から路地と屋上へ接続', source: 'request', evidence: '中庭と屋上と路地をつなぐ' }], spatialStrategy: '路地を曲げ、屋上と中庭を上下に組み合わせる。', unsupported: [] });
const box = (id, role, pos = [0, 0.5, 0], size = [1, 1, 1]) => ({ id, role, name: id, pos, size, rot: [0, 0, 0], type: 'box', variant: 1, material: 0, color: '#669988' });
const scene = (count = 3) => [box('g', 'ground', [0, -0.5, 0], [40, 1, 32]), ...Array.from({ length: count }, (_, i) => box(`t${i}`, 'tree', [i * 4, 0.5, 0]))];
const rationale = { overall_intent: '中庭と路地と屋上', ground_size: [40, 32], spatial_plan: '自由な構成', key_decisions: [], tradeoffs: [] };
const options = overrides => ({ request, theme: '街区', mode: 'free', hasImage: false, signal: new AbortController().signal, requestBrief: async () => brief(), requestDraft: async () => ({ objects: scene(), design_rationale: rationale }), normalize: objects => objects, validateStage: () => [], basePrompt: '配置してください', ...overrides });

test('three-sided room walls remain an enclosure goal rather than an invented count of three objects', () => {
  for (const evidence of ['三方の壁', '3方向の壁', '東西北の壁']) {
    const b = { imageObservations: [], requirements: [{ kind: 'count', role: 'wall', targetRole: 'wall', comparison: 'exact', value: '3', evidence }], designGoals: [], spatialStrategy: '南を開ける', unsupported: [] };
    const read = validateGenerationBrief(b, { request: evidence, mode: 'free' });
    assert.ok(!read.requirements.some(r => r.kind === 'count' && r.role === 'wall'));
    assert.ok(read.designGoals.some(g => g.evidence === evidence && /囲い方/.test(g.description)));
  }
  const evidence = '壁を3枚';
  const read = validateGenerationBrief({ imageObservations: [], requirements: [{ kind: 'count', role: 'wall', targetRole: 'wall', comparison: 'exact', value: '3', evidence }], designGoals: [], spatialStrategy: '指定数を配置', unsupported: [] }, { request: evidence, mode: 'free' });
  assert.equal(read.requirements.find(r => r.role === 'wall').value, 3);
});

test('schematic review preserves an explicitly sparse scene without adding decoration to fill its map', async () => {
  const request='広い余白を保つ。地面と展示品だけ。装飾を追加しない。';
  const objects=[box('g','ground',[0,-.5,0],[20,1,18]),{...box('exhibit','prop',[0,.5,4]),surface:'metal'}];
  const brief={imageObservations:[],requirements:[],designGoals:[{description:'広い余白を保つ',source:'request',evidence:'広い余白を保つ'}],spatialStrategy:'手前の余白を保つ',unsupported:[]};
  const sparseRationale={...rationale,composition_groups:[{label:'単体展示',purpose:'広い余白',object_ids:['exhibit'],spacing_layer:'none',max_gap:0,target_span:[0,0]}]};
  const result=await generateFaithfulStage(options({request,requestBrief:async()=>brief,requestDraft:async()=>({objects,ground_fit:{mode:'content',margin:1},design_rationale:sparseRationale}),requestReview:async(prompt,context)=>{assert.ok(context.layoutImagePart);return {checks:[{index:0,passed:true,objectIds:['g','exhibit'],detail:'広い余白を保った展示'}],omissions:[]};}}));
  assert.equal(result.objects.length,2);assert.ok(result.objects.every(o=>['g','exhibit'].includes(o.id)));
  assert.deepEqual(result.objects.find(o=>o.id==='g').size,[20,1,18]);assert.equal(result.design_rationale.generation_ground_fit.reason,'preserved-open-space');
});

test('AI-selected content fitting reaches review and saved rationale after normalization, without changing the actual props',async()=>{
  const request='設備の実寸と作業の余白に床を合わせる。';
  const raw=[box('g','ground',[0,-.5,0],[50,1,40]),{...box('machine','prop',[12,.5,8],[2,1,2]),surface:'metal'}];
  const result=await generateFaithfulStage(options({request,requestBrief:async()=>({imageObservations:[],requirements:[],designGoals:[],spatialStrategy:'コンパクトな設備の場所',unsupported:[]}),requestDraft:async()=>({objects:raw,ground_fit:{mode:'content',margin:2},design_rationale:rationale}),requestReview:async prompt=>{assert.match(prompt,/"size":\[6,1,6\]/);return{checks:[],omissions:[],compositionChecks:[]};}}));
  assert.deepEqual(result.objects.find(o=>o.id==='g').size,[6,1,6]);
  assert.deepEqual(result.objects.find(o=>o.id==='machine').pos,raw[1].pos);
  assert.equal(result.design_rationale.generation_ground_fit.applied,true);
  assert.deepEqual(result.design_rationale.ground_size,[6,6]);
});

test('full generation cannot use content fit to override explicitly requested ground dimensions',async()=>{
 const request='幅40m、奥行32m、木を3本。水なし。';
 const result=await generateFaithfulStage(options({request,requestBrief:async()=>({imageObservations:[],requirements:[],designGoals:[],spatialStrategy:'指定寸法を保つ',unsupported:[]}),requestDraft:async()=>({objects:scene(),ground_fit:{mode:'content',margin:1},design_rationale:rationale})}));
 assert.deepEqual(result.objects.find(o=>o.role==='ground').size,[40,1,32]);assert.equal(result.design_rationale.generation_ground_fit.reason,'explicit-ground-dimensions');
});

test('generation repairs an AI-authored spacing plan before review without changing that plan or native model IDs',async()=>{
  let drafts=0,reviews=0;
  const request='植栽をまとまりにする。';
  const group={label:'植栽',purpose:'つながる低木',object_ids:['p1','p2'],spacing_layer:'understory',max_gap:.25};
  const objects=[box('g','ground',[0,-.5,0],[20,1,18]),box('p1','plant',[-2,.5,0]),box('p2','plant',[2,.5,0])];
  const result=await generateFaithfulStage(options({request,requestBrief:async()=>({imageObservations:[],requirements:[],designGoals:[],spatialStrategy:'低木を近くに配置',unsupported:[]}),
    requestDraft:async prompt=>{drafts++;if(drafts>1)assert.match(prompt,/最初にAIが設計した間隔の計画/);return{objects:drafts===1?objects:[objects[0],objects[1],{...objects[2],pos:[-.8,.5,0]}],design_rationale:{...rationale,composition_groups:[group]}};},
    requestReview:async()=>{reviews++;return{checks:[],omissions:[],compositionChecks:[{groupIndex:0,layer:'understory',fromId:'p1',toId:'p2',gap:.2,passed:true,detail:'計画した間隔でつながる'}]};},
  }));
  assert.equal(drafts,2);assert.equal(reviews,1);
  assert.equal(result.design_rationale.generation_spacing_plan[0].maxGap,.25);
  assert.equal(result.objects.length,3);
});

test('generation expands a connected patch to its planned span and saves the plan through import and autosave',async()=>{
  let drafts=0;
  const group={label:'低い植栽帯',purpose:'連続した広がり',object_ids:['p1','p2'],spacing_layer:'understory',max_gap:.25,target_span:[4,1]};
  const objects=[box('g','ground',[0,-.5,0],[20,1,18]),box('p1','plant',[-.5,.5,0]),box('p2','plant',[.5,.5,0])];
  const result=await generateFaithfulStage(options({request:'低木の帯を作る。',requestBrief:async()=>({imageObservations:[],requirements:[],designGoals:[],spatialStrategy:'低木の帯を広げる',unsupported:[]}),requestDraft:async prompt=>{
    drafts++;if(drafts>1){assert.match(prompt,/広がり/);assert.match(prompt,/target_span/);}
    const more=drafts===1?[]:[box('p3','plant',[1.5,.5,0]),box('p4','plant',[2.5,.5,0])];
    return{objects:[...objects,...more],design_rationale:{...rationale,composition_groups:[{...group,object_ids:[...group.object_ids,...more.map(o=>o.id)]}]}};
  }}));
  assert.equal(drafts,2);assert.equal(result.objects.length,5);
  assert.deepEqual(result.design_rationale.generation_spacing_plan[0].targetSpan,[4,1]);
  assert.equal(result.design_rationale.generation_spacing_unmet,undefined);
  const project={metadata:{game_mode:'free',design_rationale:result.design_rationale},objects:result.objects,logs:createEmptyLogs()};
  const imported=validateProjectImport(JSON.parse(JSON.stringify(project)),ASSETS.SEMANTIC_PREFABS,ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects,result.objects);
  const saved=validateDraft({id:'span',savedAt:new Date().toISOString(),...createDraftSnapshot(project,{inputText:'低木の帯を作る。',dummyPos:[0,0,0],showDummy:true,isPartialEdit:false})});
  assert.deepEqual(saved.project.metadata.design_rationale.generation_spacing_plan[0].targetSpan,[4,1]);
});

test('an improving span gets the third repair instead of being labelled stalled just because the wording repeats',async()=>{
  let drafts=0;
  const group={label:'植栽帯',purpose:'連続した広がり',object_ids:['p1','p2'],spacing_layer:'understory',max_gap:.25,target_span:[4,1]};
  const objects=[box('g','ground',[0,-.5,0],[20,1,18]),box('p1','plant',[-.5,.5,0]),box('p2','plant',[.5,.5,0])];
  const result=await generateFaithfulStage(options({request:'低木の帯を作る。',requestBrief:async()=>({imageObservations:[],requirements:[],designGoals:[],spatialStrategy:'実物をつなげて帯を広げる',unsupported:[]}),requestDraft:async()=>{
    drafts++;
    const more=Array.from({length:drafts-1},(_,i)=>box(`p${i+3}`,'plant',[i+1.5,.5,0]));
    return{objects:[...objects,...more],design_rationale:{...rationale,composition_groups:[{...group,object_ids:[...group.object_ids,...more.map(o=>o.id)]}]}};
  }}));
  assert.equal(drafts,3);
  assert.equal(result.design_rationale.generation_spacing_unmet,undefined);
  assert.deepEqual(result.design_rationale.generation_spacing_plan[0].targetSpan,[4,1]);
});

test('an invalid second group cannot allow a valid first spacing target to be loosened during repair',async()=>{
  let drafts=0;
  const request='低木をまとまりにする。',objects=[box('g','ground',[0,-.5,0],[20,1,18]),box('p1','plant',[-2,.5,0]),box('p2','plant',[2,.5,0])];
  const group={label:'植栽帯',purpose:'連続',object_ids:['p1','p2'],spacing_layer:'understory',max_gap:.25};
  const result=await generateFaithfulStage(options({request,requestBrief:async()=>({imageObservations:[],requirements:[],designGoals:[],spatialStrategy:'低木を寄せる',unsupported:[]}),requestDraft:async prompt=>{
    drafts++;if(drafts===2)assert.match(prompt,/"maxGap":0.25/);if(drafts===3)assert.match(prompt,/目標の距離/);
    const groups=drafts===1?[group,{label:'誤った単体',purpose:'単体',object_ids:['p1'],spacing_layer:'understory',max_gap:1}]:[{...group,max_gap:drafts===2?2:.25}];
    return {objects:drafts<3?objects:[objects[0],objects[1],{...objects[2],pos:[-.8,.5,0]}],design_rationale:{...rationale,composition_groups:groups}};
  }}));
  assert.equal(drafts,3);assert.equal(result.design_rationale.generation_spacing_plan[0].maxGap,.25);
});

test('final normalized layout is provided to review, failed review feeds repair, and the next layout reflects the new geometry', async () => {
  let drafts = 0, reviews = 0, rejectedMap;
  const read = { imageObservations: [], requirements: [], designGoals: [{ description: '木を眺める', source: 'request', evidence: '木を眺める' }], spatialStrategy: '木の周りを歩く', unsupported: [] };
  const result = await generateFaithfulStage(options({ request: '木を眺める', requestBrief: async () => read,
    requestDraft: async (prompt, context) => {
      drafts++;
      if (drafts === 1) {assert.deepEqual(context.brief.designGoals, read.designGoals);assert.equal(context.layoutImagePart,undefined);}
      else { assert.deepEqual(context.layoutImagePart, rejectedMap); assert.match(prompt, /修正前の最終配置図/); }
      const objects = scene(1); objects[1].pos[0] = drafts === 1 ? 0 : 8;
      return { objects, design_rationale: rationale };
    },
    requestReview: async (prompt, context) => {
      reviews++; assert.equal(context.layoutImagePart.inlineData.mimeType, 'image/png'); assert.match(prompt, /添付する最終配置図/);
      if (reviews === 1) rejectedMap = context.layoutImagePart;
      else assert.notEqual(context.layoutImagePart.inlineData.data, rejectedMap.inlineData.data);
      return { checks: [{ index: 0, passed: reviews > 1, objectIds: ['t0'], detail: reviews > 1 ? '木の周りが使える' : '木が中央に孤立しているため用途へ合わせて配置を直す' }], omissions: [] };
    },
  }));
  assert.equal(drafts, 2); assert.equal(reviews, 2);
  assert.equal(result.objects.find(o => o.id === 't0').pos[0], 8);
  assert.equal(result.design_rationale.generation_review_layout.kind, 'top-down-footprints');
  assert.equal(result.design_rationale.generation_review_layout.appearanceVerified, false);
  assert.ok(!JSON.stringify(result.design_rationale).includes('base64'));
});

test('modified street and stair measurements keep their subject instead of contradicting the site size', () => {
  const request = '幅72m、奥行64m。幅4mの歩行用の通りと、幅3mの灰色の石の階段。';
  const conditions = explicitGenerationRequirements(request, 'free');
  assert.deepEqual(conditions.filter(r => r.kind === 'groundWidth').map(r => r.value), [72]);
  assert.ok(conditions.some(r => r.kind === 'width' && r.role === 'path' && r.value === 4));
  assert.ok(conditions.some(r => r.kind === 'width' && r.role === 'climb' && r.value === 3));
  const reading = validateGenerationBrief({ imageObservations: [], requirements: [], designGoals: [], unsupported: [], spatialStrategy: '通りと階段を接続する' }, { request, mode: 'free' });
  const objects = [box('g', 'ground', [0, -.5, 0], [72, 1, 64]), box('stairs', 'climb', [10, 1, 0], [3, 2, 4])];
  const compilation = { source: { paths: [{ width: 4 }] } };
  assert.deepEqual(requirementIssues(objects, reading, compilation), []);
  assert.ok(requirementIssues(objects, reading, { source: { paths: [{ width: 2 }] } }).some(s => s.includes('path')));
  assert.ok(requirementIssues(objects, reading, { source: { paths: [] } }).some(s => s.includes('path')));
  for (const sentence of ['幅40mの公園に幅3mの歩道橋を架ける', '幅40mの公園に幅3mの通路を作る']) {
    const parsed = explicitGenerationRequirements(sentence, 'free');
    assert.deepEqual(parsed.filter(r => r.role === 'ground').map(r => r.value), [40]);
    assert.equal(parsed.some(r => r.role === 'path'), false);
  }
});

test('invalid review evidence retries only review and reports the offending goal without regenerating geometry', async () => {
  let drafts = 0, reviews = 0;
  const emptyEvidence = { checks: [{ index: 0, passed: true, objectIds: [], detail: '確認した' }], omissions: [] };
  const reading = () => ({ ...brief(), designGoals: [{ description: '白い壁', source: 'request', evidence: '白い壁' }] });
  const opts = options({ request: '幅40m、奥行32m、木を3本。水なし。白い壁', requestBrief: async () => reading(),
    requestDraft: async () => { drafts++; return { objects: scene(), design_rationale: rationale }; },
    requestReview: async prompt => { reviews++; if (reviews === 2) assert.match(prompt, /設計目標0.*根拠ID/); return emptyEvidence; } });
  await assert.rejects(generateFaithfulStage(opts), e => e.code === 'GENERATION_VALIDATION' && e.natureStep === 'reviewing');
  assert.equal(drafts, 1); assert.equal(reviews, 2);
});

test('explicit metre dimensions and counts are recovered even when the reader omits them', () => {
  const read = validateGenerationBrief(brief(), context);
  assert.equal(read.requirements.length, 4);
  assert.deepEqual(requirementIssues(scene(), read), []);
  assert.ok(requirementIssues(scene(2), read).some(s => s.includes('count/tree')));
  assert.ok(requirementIssues([scene()[0], ...scene().slice(1), box('w', 'water')], read).some(s => s.includes('count/water')));
  assert.deepEqual(explicitGenerationRequirements('建物の幅8m、川幅6m', 'free'), []);
  assert.equal(explicitGenerationRequirements('木を3本以上、岩を4個以下', 'free')[0].comparison, 'atLeast');
});

test('fabricated evidence, numeric misreadings and conflicting constraints are rejected; observations of an absent image are dropped', () => {
  for (const change of [
    b => { b.requirements[0].evidence = '池を作る'; },
    b => { b.requirements.push({ kind: 'count', role: 'tree', targetRole: 'tree', value: '4', comparison: 'exact', evidence: '木を3本' }); },
    b => { b.requirements.push({ kind: 'count', role: 'tree', targetRole: 'tree', value: '3', comparison: 'atMost', evidence: '木を3本' }); },
    b => { b.designGoals[0].source = 'image'; },
    b => { b.requirements[0].role = 'lava'; },
  ]) {
    const b = brief(); change(b); assert.throws(() => validateGenerationBrief(b, context));
  }
  assert.throws(() => validateGenerationBrief({ ...brief(), requirements: [{ kind: 'groundWidth', role: 'ground', targetRole: 'ground', value: '3', comparison: 'exact', evidence: '木を3本' }] }, context));
  assert.deepEqual(validateGenerationBrief({ ...brief(), imageObservations: ['青い水'] }, context).imageObservations, []);
});

test('image observations inform design without becoming mandatory dimensions', () => {
  const read = validateGenerationBrief({ ...brief(), imageObservations: ['建物と岩が重なる'], designGoals: [{ source: 'image', evidence: '高い建物の手前に広場が見える', description: '建物群と広場の対比' }] }, { ...context, hasImage: true });
  assert.equal(read.requirements.length, 4);
  assert.equal(read.designGoals[0].source, 'image');
});

test('omitted prohibitions and full-width counts remain mandatory through draft repairs', async () => {
  const input = '幅４０m、奥行３２m、木を３本。水なし。岩は置かない。';
  const emptyBrief = { ...brief(), requirements: [], designGoals: [] };
  const read = validateGenerationBrief(emptyBrief, { ...context, request: input });
  assert.equal(read.requirements.find(r => r.role === 'tree').value, 3);
  assert.equal(read.requirements.find(r => r.role === 'water').value, 0);
  assert.equal(read.requirements.find(r => r.role === 'rock').value, 0);
  assert.ok(read.requirements.every(r => input.includes(r.evidence)));
  let calls = 0;
  const result = await generateFaithfulStage(options({ request: input, requestBrief: async () => emptyBrief,
    requestDraft: async prompt => {
      calls++;
      if (calls === 2) assert.match(prompt, /count\/water/);
      return { objects: calls === 1 ? [...scene(), box('water', 'water')] : scene(), design_rationale: rationale };
    },
  }));
  assert.equal(calls, 2);
  assert.equal(result.objects.some(o => o.role === 'water'), false);
});

test('a different subject count cannot justify a requirement in a multi-number quote', () => {
  const input = '木を3本、岩を4個';
  const item = { kind: 'count', role: 'tree', targetRole: 'tree', comparison: 'exact', value: '4', evidence: input };
  assert.throws(() => validateGenerationBrief({ ...brief(), requirements: [item], designGoals: [] }, { ...context, request: input }), /対象の個数/);
  assert.doesNotThrow(() => validateGenerationBrief({ ...brief(), requirements: [{ ...item, value: '3' }], designGoals: [] }, { ...context, request: input }));
  assert.deepEqual(explicitGenerationRequirements('水なしではなく川を作る。岩は不要ではない', 'free'), []);
});

test('horizontal and vertical relations are checked geometrically, including headroom', () => {
  const req = (kind, role, targetRole, value = 0) => ({ kind, role, targetRole, value, comparison: kind === 'clearance' ? 'atLeast' : 'exact', evidence: 'test' });
  const b = { requirements: [req('leftOf', 'tree', 'water'), req('above', 'bridge', 'water'), req('clearance', 'bridge', 'water', 2.2)] };
  const objects = [box('t', 'tree', [-6, 0.5, 0]), box('w', 'water', [0, -0.5, 0], [4, 1, 4]), box('b', 'bridge', [0, 3, 0], [4, 0.3, 2])];
  assert.deepEqual(requirementIssues(objects, b), []);
  const moved = objects.map(o => o.id === 'b' ? { ...o, pos: [8, 3, 0] } : o);
  assert.equal(requirementIssues(moved, b).length, 2);
  const tooLow = objects.map(o => o.id === 'b' ? { ...o, pos: [0, 2, 0] } : o);
  assert.equal(requirementIssues(tooLow, b).length, 1);
  assert.equal(inspectRequirements([], b).every(r => !r.passed), true);
});

test('repairs retain original conditions, arbitrary spatial strategy and design goals', async () => {
  const prompts = [];
  const result = await generateFaithfulStage(options({ requestDraft: async prompt => {
    prompts.push(prompt); return { objects: scene(prompts.length === 1 ? 2 : 3), design_rationale: rationale };
  } }));
  assert.equal(prompts.length, 2);
  for (const p of prompts) { assert.match(p, /木を3本/); assert.match(p, /中庭から路地と屋上/); assert.match(p, /路地を曲げ/); }
  assert.match(prompts[1], /要求不一致/);
  assert.equal(result.objects.filter(o => o.role === 'tree').length, 3);
  assert.equal(result.design_rationale.reference_alignment.instructions.length, 4);
  assert.match(result.design_rationale.reference_alignment.preferences[0], /自動一致判定の対象外/);
});

test('final-model sizing and support corrections cannot silently violate requested height', async () => {
  const read = { ...brief(), requirements: [...brief().requirements, { kind: 'height', role: 'tree', targetRole: 'tree', value: '5', comparison: 'exact', evidence: '木の高さ5m' }] };
  let calls = 0;
  await assert.rejects(generateFaithfulStage(options({ request: request + '木の高さ5m', requestBrief: async () => read,
    requestDraft: async () => { calls++; return { objects: scene().map(o => o.role === 'tree' ? { ...o, size: [1, 5, 1] } : o), design_rationale: rationale }; },
    normalize: objects => objects.map(o => o.role === 'tree' ? { ...o, size: [1, 2, 1] } : o),
  })), /height\/tree/);
  // The same problem after one repair means a further repair would not help: stop at two requests.
  assert.equal(calls, 2);
});

test('a repair that changes the problem is still given its third attempt; the same problem is not', async () => {
  const run = async texts => {
    let calls = 0;
    const outcome = await generateFaithfulStage(options({
      requestDraft: async () => { calls++; return { objects: scene(), design_rationale: rationale }; },
      // the second argument is true for the raw check before assembly; only the final check reports
      validateStage: (objects, raw) => raw ? [] : [texts[Math.min(calls - 1, texts.length - 1)]],
    })).then(() => 'passed', error => error.message);
    return { calls, outcome };
  };
  const changing = await run(['問題A: 高さ4m', '問題B: 位置が重なる', '問題C: 経路がない']);
  assert.equal(changing.calls, 3);
  assert.match(changing.outcome, /経路がない/);
  const repeated = await run(['問題A: 道1の有効長7.2m', '問題A: 道1の有効長6.8m']);
  assert.equal(repeated.calls, 2); // only the number differs: the same problem
  assert.match(repeated.outcome, /同じ種類の問題が修正されなかった/);
});

test('malformed output is repaired and cancellation discards a late result', async () => {
  let calls = 0;
  const result = await generateFaithfulStage(options({ requestDraft: async () => ++calls === 1 ? { objects: 'bad' } : { objects: scene(), design_rationale: rationale } }));
  assert.equal(calls, 2); assert.ok(result.objects.length);
  const controller = new AbortController();
  await assert.rejects(generateFaithfulStage(options({ signal: controller.signal, requestDraft: async () => {
    controller.abort(); return { objects: scene(), design_rationale: rationale };
  }, normalize: () => assert.fail('cancelled result must be discarded') })), { name: 'AbortError' });
});

test('reading repairs never drop original evidence and stop after two failed readings', async () => {
  let calls = 0, drafted = false;
  await assert.rejects(generateFaithfulStage(options({ requestBrief: async prompt => {
    calls++; assert.match(prompt, /木を3本/); const b = brief(); b.requirements[0].evidence = '池を作る'; return b;
  }, requestDraft: () => { drafted = true; } })), /要求整理|根拠が指示にありません/);
  assert.equal(calls, 2); assert.equal(drafted, false);
});

test('contract and honest alignment report round-trip through project import and autosave', async () => {
  const stage = await generateFaithfulStage(options());
  const project = { objects: stage.objects, metadata: { game_mode: 'free', theme: '街区', design_rationale: stage.design_rationale }, logs: { participantId: 'Test', aiGenerateCount: 1, manualEditCount: 0, undoCount: 0, redoCount: 0, generationTimes: [], promptHistory: [] }, aiReview: null };
  assert.deepEqual(validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, stage.objects);
  const saved = validateDraft({ id: 'fidelity', savedAt: new Date().toISOString(), ...createDraftSnapshot(project, { inputText: request, dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: false }) });
  assert.deepEqual(saved.project.metadata.design_rationale.generation_contract, stage.brief);
});

test('a count quoted for one named prop or light is a reviewed goal, not a count of every prop or light', () => {
  const request = '幅20m、奥行18mの屋外広場。中央付近に屋根付きの石井戸を1つ、広場の東西の端に街灯を1本ずつ置く。';
  const reading = evidence => ({ imageObservations: [], requirements: [
    { kind: 'groundWidth', role: 'ground', targetRole: 'ground', comparison: 'exact', value: '20', evidence: '幅20m' },
    ...evidence ], designGoals: [{ description: '広場', source: 'request', evidence: '屋外広場' }], spatialStrategy: '広場', unsupported: [] });
  const count = (role, evidence) => ({ kind: 'count', role, targetRole: role, comparison: 'exact', value: '1', evidence });
  const valid = validateGenerationBrief(reading([count('prop', '中央付近に屋根付きの石井戸を1つ'), count('light', '広場の東西の端に街灯を1本')]), { request, theme: '広場', mode: 'free' });
  assert.ok(!valid.requirements.some(r => ['prop', 'light'].includes(r.role) && r.kind === 'count' && r.value === 1 && /井戸|街灯/.test(r.evidence)));
  assert.ok(valid.designGoals.some(g => g.evidence === '中央付近に屋根付きの石井戸を1つ') && valid.designGoals.some(g => g.evidence === '広場の東西の端に街灯を1本'));
});

test('a prohibition restated as unsupported is a met exclusion; a real limitation stays unmet', () => {
  const input = { ...brief(), unsupported: ['家の外観モデル、樹木、岩、水辺は不要の指示に反するため配置しない', '滝の落差は設計データで再現できません', '水辺は不要だが滝は表現できない'] };
  const result = validateGenerationBrief(input, context);
  assert.deepEqual(result.unsupported, ['滝の落差は設計データで再現できません', '水辺は不要だが滝は表現できない']);
});

test('an AI-chosen atmosphere is stored in the rationale; preserve or a bad colour stores nothing', async () => {
  const run = async atmosphere => (await generateFaithfulStage(options({ request: '霧の深い展示室。', requestBrief: async () => ({ imageObservations: [], requirements: [], designGoals: [], spatialStrategy: '展示', unsupported: [] }),
    requestDraft: async () => ({ objects: [box('g', 'ground', [0, -.5, 0], [10, 1, 10]), box('p', 'prop', [0, .5, 0])], ground_fit: { mode: 'preserve', margin: 0 }, atmosphere, design_rationale: rationale }),
    requestReview: async () => ({ checks: [], omissions: [], compositionChecks: [] }) }))).design_rationale;
  const stored = await run({ mode: 'custom', horizon_color: '#C8D0D2', fog_amount: 0.8 });
  assert.equal(stored.generation_atmosphere.horizon_color, '#c8d0d2');
  assert.equal(stored.generation_atmosphere.fog_amount, 0.8);
  assert.equal((await run({ mode: 'preserve' })).generation_atmosphere, undefined);
  assert.equal((await run({ mode: 'custom', horizon_color: 'misty' })).generation_atmosphere, undefined);
});

test('an AI spacing plan still missed after the last repair is delivered as unmet, not as a failed generation', async () => {
  let drafts = 0;
  const group = { label: '植栽', purpose: 'つながる低木', object_ids: ['p1', 'p2'], spacing_layer: 'understory', max_gap: .25 };
  const objects = [box('g', 'ground', [0, -.5, 0], [20, 1, 18]), box('p1', 'plant', [-2, .5, 0]), box('p2', 'plant', [2, .5, 0])];
  // Each repair improves the gap, so use all three bounded attempts, then report the remaining miss.
  const result = await generateFaithfulStage(options({ request: '植栽をまとまりにする。', requestBrief: async () => ({ imageObservations: [], requirements: [], designGoals: [], spatialStrategy: '低木を近くに配置', unsupported: [] }),
    requestDraft: async () => { drafts++; return { objects: [objects[0], objects[1], { ...objects[2], pos: [2 - drafts * .3, .5, 0] }], design_rationale: { ...rationale, composition_groups: [group] } }; },
    requestReview: async () => ({ checks: [], omissions: [], compositionChecks: [{ groupIndex: 0, layer: 'understory', fromId: 'p1', toId: 'p2', gap: 2.1, passed: true, detail: '実測の切れ目で判断' }] }) }));
  assert.equal(drafts, 3);
  assert.equal(result.objects.length, 3);
  assert.equal(result.design_rationale.generation_spacing_unmet.length, 1);
  assert.match(result.design_rationale.generation_spacing_unmet[0], /切れ目を最大0.25m/);
  assert.ok(result.design_rationale.tradeoffs.some(t => t.startsWith('未達の間隔計画')));
  assert.equal(result.design_rationale.generation_spacing_plan[0].maxGap, .25);
});

test('a list of excluded things reads every item with a known role, even with modifiers like 樹木 and 水辺', () => {
  const roles = text => explicitGenerationRequirements(text, 'free').filter(r => r.kind === 'count' && r.value === 0).map(r => r.role).sort();
  assert.deepEqual(roles('家の外観モデル、樹木、岩、水辺は不要。'), ['building', 'rock', 'tree', 'water']);
  assert.deepEqual(roles('橋と階段は不要。'), ['bridge', 'climb']);
  assert.deepEqual(roles('木と岩を置く。'), []);
});

test('split paraphrases of a shared exclusion retain the original quote without turning a forest or ceiling into a blanket role ban',()=>{
 const request='天井、住宅の外観モデル、森、岩、水辺、階段は不要。木を1本。';
 const input={imageObservations:[],requirements:[['cover','天井'],['building','住宅の外観モデル'],['tree','森'],['rock','岩'],['water','水辺']].map(([role,noun])=>({kind:'count',role,targetRole:role,comparison:'exact',value:'0',evidence:noun+'は不要'})),designGoals:[],spatialStrategy:'禁止を守る',unsupported:[]},before=structuredClone(input);
 const result=validateGenerationBrief(input,{request,mode:'free'});
 assert.ok(result.designGoals.some(g=>g.evidence==='天井、住宅の外観モデル、森、岩、水辺、階段は不要。'));
 assert.ok(result.requirements.some(r=>r.role==='tree'&&r.value===1));assert.ok(!result.requirements.some(r=>['tree','cover'].includes(r.role)&&r.value===0));
 for(const role of ['rock','water','climb'])assert.ok(result.requirements.some(r=>r.role===role&&r.value===0));
 assert.deepEqual(input,before);
 for(const text of ['水を置く。岩は不要。','岩、木は不要ではない。'])assert.throws(()=>validateGenerationBrief({...input,requirements:[{kind:'count',role:'water',targetRole:'water',comparison:'exact',value:'0',evidence:'水は不要'}]},{request:text,mode:'free'}),/根拠が指示/);
});

test('not adding requested-excluded functionality is not displayed as an unmet feature',()=>{
  const b=validateGenerationBrief({imageObservations:[],requirements:[],designGoals:[],spatialStrategy:'設備の外観を作る',unsupported:['操作機能は追加しない','操作機能は実装しない','クリック動作は実装できない','追加しない代わりに未実装の機能がある']},{request:'設備は外観で、操作機能は不要。',mode:'free',hasImage:false});
  assert.deepEqual(b.unsupported,['クリック動作は実装できない','追加しない代わりに未実装の機能がある']);
  const excluded=validateGenerationBrief({imageObservations:[],requirements:[],designGoals:[],spatialStrategy:'不要条件を守る',unsupported:['天井','森','水辺','階段の形は再現できない','噴水の動作']},{request:'天井、森、水辺は不要。',mode:'free'});
  assert.deepEqual(excluded.unsupported,['階段の形は再現できない','噴水の動作']);
});

test('a zero-count requirement for furniture quoted from a shared exclusion clause is accepted', () => {
  const request = '幅48m、奥行48mの森。建物、家具、水辺は不要。';
  const input = { imageObservations: [], requirements: [{ kind: 'count', role: 'prop', targetRole: 'prop', comparison: 'exact', value: '0', evidence: '建物、家具、水辺は不要。' }], designGoals: [], spatialStrategy: '森', unsupported: [] };
  const result = validateGenerationBrief(input, { request, theme: '森', mode: 'free', hasImage: false });
  assert.ok(result.requirements.some(r => r.role === 'prop' && Number(r.value) === 0));
});

test('readings that cannot be role requirements become reviewed goals or are dropped, not a failed generation', () => {
  const request = '森の近くの夜のキャンプ場。入口の鳥居から本殿まで石畳を通す。建物と車は不要。';
  const req = (kind, role, value, evidence, comparison = 'exact') => ({ kind, role, targetRole: role, comparison, value: String(value), evidence });
  const result = validateGenerationBrief({ imageObservations: [], designGoals: [], spatialStrategy: '野営地', unsupported: [],
    requirements: [req('groundWidth', 'ground', 30, '森の近くの夜のキャンプ場。'), req('groundDepth', 'ground', 30, '森の近くの夜のキャンプ場。'),
      req('count', 'landmark', 1, '入口の鳥居', 'atLeast'), req('count', 'building', 1, '本殿', 'atLeast'), req('count', 'vehicle', 0, '建物と車は不要。')] },
  { request, theme: 'キャンプ場', mode: 'free', hasImage: false });
  assert.ok(!result.requirements.some(r => r.kind === 'groundWidth' || r.kind === 'groundDepth'));
  assert.ok(!result.requirements.some(r => ['landmark', 'building'].includes(r.role) && r.value > 0));
  assert.ok(result.designGoals.some(g => g.evidence === '入口の鳥居') && result.designGoals.some(g => g.evidence === '本殿'));
});

test('a zero count that cites the whole request names no excluded thing and is dropped', () => {
  const request = '朝霧がかかる静かな神社の境内。入口の鳥居から本殿まで参道を通す。屋台と車は不要。';
  const bogus = { kind: 'count', role: 'boundary', targetRole: 'boundary', comparison: 'exact', value: '0', evidence: request };
  const result = validateGenerationBrief({ imageObservations: [], requirements: [bogus], designGoals: [], spatialStrategy: '境内', unsupported: [] }, { request, theme: '神社', mode: 'free', hasImage: false });
  assert.ok(!result.requirements.some(r => r.role === 'boundary'));
});

test('a zero prop count quoted from named kinds (屋台・車・SF設備) is a reviewed goal, not a ban on every prop; a bare 家具/設備 still bans them', () => {
  const request = '朝霧がかかる静かな神社の境内。入口の鳥居から本殿まで参道を通す。屋台と車、SF設備は不要。';
  const input = evidence => ({ imageObservations: [], requirements: [{ kind: 'count', role: 'prop', targetRole: 'prop', comparison: 'exact', value: '0', evidence }], designGoals: [], spatialStrategy: '境内', unsupported: [] });
  const result = validateGenerationBrief(input('屋台と車、SF設備は不要'), { request, theme: '神社', mode: 'free', hasImage: false });
  assert.ok(!result.requirements.some(r => r.role === 'prop' && Number(r.value) === 0), 'the torii and the halls are props');
  assert.ok(result.designGoals.some(g => g.evidence === '屋台と車、SF設備は不要'));
  for (const quote of ['家具は不要', '屋台と設備は不要', '建物、小物は不要']) {
    const asked = `森の境内。${quote}。`;
    const hard = validateGenerationBrief(input(quote), { request: asked, theme: '森', mode: 'free', hasImage: false });
    assert.ok(hard.requirements.some(r => r.role === 'prop' && Number(r.value) === 0), quote);
  }
});

test('a plain presence quoted with an embellishment (「木の桟橋」 for 「桟橋」) becomes a goal on the words that are in the request; other mismatched quotes still fail', () => {
  const request = '夕暮れの小さな漁港。桟橋に漁船を泊め、岸壁にボラードと魚の木箱を置く。';
  const input = (evidence, extra = {}) => ({ imageObservations: [], requirements: [{ kind: 'count', role: 'prop', targetRole: 'prop', comparison: 'atLeast', value: '1', evidence, ...extra }], designGoals: [], spatialStrategy: '漁港', unsupported: [] });
  const context = { request, theme: '漁港', mode: 'free', hasImage: false };
  const result = validateGenerationBrief(input('木の桟橋'), context);
  assert.ok(!result.requirements.some(r => r.role === 'prop'));
  assert.ok(result.designGoals.some(g => g.evidence === '桟橋'));
  assert.throws(() => validateGenerationBrief(input('灯台と屋台'), context), /根拠が指示にありません/);
  assert.throws(() => validateGenerationBrief(input('木の桟橋', { value: '2' }), context), /根拠が指示にありません/);
  assert.throws(() => validateGenerationBrief(input('木の桟橋', { comparison: 'exact', value: '0' }), context), /根拠が指示にありません/);
});

test('a count of at least two that the reader made up for a quote without any number stays a reviewed goal; a quoted number is still held', () => {
  const request = '朝霧がかかる静かな神社の境内。参道の両脇に木と低木を置く。屋台と車は不要。';
  const evidence = '参道の両脇に木と低木を置く';
  const read = validateGenerationBrief({ imageObservations: [], requirements: ['tree', 'plant'].map(role => ({ kind: 'count', role, targetRole: role, comparison: 'atLeast', value: '2', evidence })), designGoals: [], spatialStrategy: '参道の両脇', unsupported: [] }, { request, mode: 'free' });
  assert.equal(read.requirements.filter(r => r.kind === 'count' && ['tree', 'plant'].includes(r.role)).length, 0);
  assert.ok(read.designGoals.some(g => g.evidence === evidence), 'the quoted wording is kept as a goal');
  // a number the user wrote is still enforced, and a wrong one is still rejected
  const written = '参道の両脇に木を3本以上置く。';
  const kept = validateGenerationBrief({ imageObservations: [], requirements: [{ kind: 'count', role: 'tree', targetRole: 'tree', comparison: 'atLeast', value: '3', evidence: written }], designGoals: [], spatialStrategy: '参道の両脇', unsupported: [] }, { request: written, mode: 'free' });
  assert.ok(kept.requirements.some(r => r.role === 'tree' && r.value === 3));
  assert.throws(() => validateGenerationBrief({ imageObservations: [], requirements: [{ kind: 'count', role: 'tree', targetRole: 'tree', comparison: 'atLeast', value: '5', evidence: written }], designGoals: [], spatialStrategy: '参道の両脇', unsupported: [] }, { request: written, mode: 'free' }), /数値|個数/);
});

test('two quoted counts of one role with different values name different things: both stay reviewed goals instead of contradicting each other', () => {
  const request = '辺境の城塞。角に石造りの砲台塔を二基置く。狼煙を焚く石の塔も一基立てる。';
  const read = validateGenerationBrief({ imageObservations: [], requirements: [
    { kind: 'count', role: 'tower', targetRole: 'tower', comparison: 'exact', value: '2', evidence: '角に石造りの砲台塔を二基置く' },
    { kind: 'count', role: 'tower', targetRole: 'tower', comparison: 'exact', value: '1', evidence: '狼煙を焚く石の塔も一基立てる' }], designGoals: [], spatialStrategy: '角に塔', unsupported: [] }, { request, mode: 'free' });
  assert.equal(read.requirements.filter(r => r.kind === 'count' && r.role === 'tower').length, 0);
  for (const evidence of ['角に石造りの砲台塔を二基置く', '狼煙を焚く石の塔も一基立てる']) assert.ok(read.designGoals.some(g => g.evidence === evidence), evidence);
  // one quoted count of a role is still a hard count, and a number that is not in the quote is still rejected
  const single = '角に石造りの砲台塔を二基置く。';
  const kept = validateGenerationBrief({ imageObservations: [], requirements: [{ kind: 'count', role: 'tower', targetRole: 'tower', comparison: 'exact', value: '2', evidence: '角に石造りの砲台塔を二基置く' }], designGoals: [], spatialStrategy: '角に塔', unsupported: [] }, { request: single, mode: 'free' });
  assert.ok(kept.requirements.some(r => r.role === 'tower' && r.value === 2));
  assert.throws(() => validateGenerationBrief({ imageObservations: [], requirements: [{ kind: 'count', role: 'tower', targetRole: 'tower', comparison: 'exact', value: '3', evidence: '角に石造りの砲台塔を二基置く' }], designGoals: [], spatialStrategy: '角に塔', unsupported: [] }, { request: single, mode: 'free' }));
});
