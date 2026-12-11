import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPairedStageDesigner } from '../src/core/pairedStageDesign.js';
import { GENERATION_ASSEMBLY_PROMPT } from '../src/core/generationAssembly.js';
import { TERRAIN_DESIGN_PROMPT } from '../src/core/terrainDesign.js';
import { compositionDevelopmentRequested } from '../src/core/compositionDevelopment.js';

test('a requested developed scene gets one concrete design pass before normal validation and repair',async()=>{
  let develops=0;
  const paired=createPairedStageDesigner({request:'部屋の角まで使われている生活感を出す。',basePrompt:'rules',requestDesign:async()=>({brief:{requirements:['unchanged']},stage:{objects:['coarse']}}),requestRepair:async(prompt,context)=>{
    develops++;
    if(develops===1){assert.equal(context.development,true);assert.match(prompt,/検証済み条件/);assert.match(prompt,/初期案の土台/);assert.match(prompt,/実物の量/);return{objects:['developed']};}
    assert.equal(prompt,'ordinary repair');return{objects:['fixed']};
  }});
  assert.deepEqual(await paired.requestBrief('read'),{requirements:['unchanged']});
  assert.deepEqual(await paired.requestDraft('validated requirements'),{objects:['developed']});
  assert.deepEqual(await paired.requestDraft('ordinary repair'),{objects:['fixed']});
  assert.equal(develops,2);
});

test('sparse requests, explicit absence of detail, and game modes do not get an extra composition call',async()=>{
  for(const request of ['地面と屋台だけ。余白を埋めない。','簡素な展示。作り込みは不要。','生活感を出さない。','細部まで作り込まない。','机を一つ置く。'])assert.equal(compositionDevelopmentRequested(request),false,request);
  for(const request of ['周囲まで作り込む。','豊かな庭園。','生活感のある部屋。','細部まで設計する。'])assert.equal(compositionDevelopmentRequested(request),true,request);
  for(const [request,mode]of [['地面と屋台だけ。余白を埋めない。','free'],['周囲まで作り込む。','combat']]){
    const paired=createPairedStageDesigner({basePrompt:'rules',request,mode,requestDesign:async()=>({brief:{},stage:{objects:['original']}}),requestRepair:async()=>{throw Error('unexpected extra request');}});
    await paired.requestBrief('read');assert.deepEqual(await paired.requestDraft('contract'),{objects:['original']});
  }
});

test('a failed composition pass surfaces the error and cannot silently return the coarse draft',async()=>{
  let calls=0;
  const paired=createPairedStageDesigner({basePrompt:'rules',request:'豊かな空間にする。',requestDesign:async()=>({brief:{},stage:{objects:['coarse']}}),requestRepair:async()=>{if(++calls===1)throw Error('aborted');return{objects:['fixed']};}});
  await paired.requestBrief('read');await assert.rejects(paired.requestDraft('contract'),/aborted/);
  assert.deepEqual(await paired.requestDraft('repair'),{objects:['fixed']});
});
test('first brief and draft share one call, repairs receive updated constraints', async () => {
  let designs = 0, repairs = 0;
  const paired = createPairedStageDesigner({ basePrompt: 'geometry rules', requestDesign: async prompt => {
    assert.ok(prompt.includes('geometry rules')); designs++;
    assert.ok(prompt.includes(GENERATION_ASSEMBLY_PROMPT), 'the cached first draft must receive support, stair and roof colour instructions');
    assert.ok(prompt.includes(TERRAIN_DESIGN_PROMPT));
    return { brief: { number: designs }, stage: { objects: [designs] } };
  }, requestRepair: async prompt => { assert.equal(prompt, 'repair with original constraints'); repairs++; return { objects: [99] }; } });
  assert.deepEqual(await paired.requestBrief('user intent'), { number: 1 });
  assert.deepEqual(await paired.requestDraft('validated contract'), { objects: [1] });
  assert.equal(designs, 1); assert.equal(repairs, 0);
  assert.deepEqual(await paired.requestDraft('repair with original constraints'), { objects: [99] });
  await paired.requestBrief('corrected reading');
  await paired.requestBrief('another corrected reading');
  assert.deepEqual(await paired.requestDraft('validated contract'), { objects: [3] });
});
test('failed design never reuses a previous pending draft', async () => {
  let fail = false;
  const paired = createPairedStageDesigner({ basePrompt: '', requestDesign: async () => {
    if (fail) throw new Error('503'); return { brief: {}, stage: { stale: true } };
  }, requestRepair: async () => ({ repaired: true }) });
  await paired.requestBrief('first'); fail = true;
  await assert.rejects(paired.requestBrief('next'));
  assert.deepEqual(await paired.requestDraft('repair'), { repaired: true });
});

test('an incomplete design is retried once with the original requirements and compact JSON instructions', async () => {
  const prompts = [];
  const stage = { objects: [{ id: 'floor' }] };
  const paired = createPairedStageDesigner({ basePrompt: 'geometry rules', requestDesign: async prompt => {
    prompts.push(prompt);
    if (prompts.length === 1) throw Object.assign(new Error('truncated'), { code: 'AI_OUTPUT_LIMIT' });
    return { brief: { requirements: [] }, stage };
  } });
  assert.deepEqual(await paired.requestBrief('original requirements'), { requirements: [] });
  assert.deepEqual(await paired.requestDraft('validated requirements'), stage);
  assert.equal(prompts.length, 2);
  assert.ok(prompts[1].startsWith(prompts[0]));
  assert.match(prompts[1], /必須の配置とフィールドを維持し、説明は短く/);
});

test('a second malformed response is surfaced and a blocked response is not retried', async () => {
  for (const [code, expectedCalls] of [['AI_RESPONSE_FORMAT', 2], ['AI_RESPONSE_BLOCKED', 1]]) {
    const failure = Object.assign(new Error(code), { code });
    let calls = 0;
    const paired = createPairedStageDesigner({ basePrompt: '', requestDesign: async () => {
      calls++;
      throw failure;
    } });
    await assert.rejects(paired.requestBrief('requirements'), { code });
    assert.equal(calls, expectedCalls);
  }
});

const floorStage=(size,content)=>({objects:[{id:'g',role:'ground',size:[size[0],.2,size[1]]},...Array.from({length:content},(_,i)=>({id:`p${i}`,role:i%2?'plant':'prop'}))]});
const developed=async(request,stage,mode='free')=>{
  let calls=0;
  const paired=createPairedStageDesigner({basePrompt:'rules',request,mode,requestDesign:async()=>({brief:{},stage}),requestRepair:async(prompt,context)=>{calls++;assert.equal(context.development,true);assert.match(prompt,/初期案の土台/);return{objects:['developed']};}});
  await paired.requestBrief('read');const draft=await paired.requestDraft('contract');return{calls,draft};
};

test('a large floor left nearly empty gets the same one concrete design pass, unless the request limits what is placed',async()=>{
  const sparse=floorStage([40,60],14);
  const result=await developed('朝霧がかかる静かな神社の境内。入口の鳥居から本殿まで石畳の参道を通す。',sparse);
  assert.equal(result.calls,1);assert.deepEqual(result.draft,{objects:['developed']});
  for(const [request,stage,mode,why] of [
    ['朝霧がかかる静かな神社の境内。入口の鳥居から本殿まで石畳の参道を通す。',floorStage([40,60],120),'free','a floor that already holds plenty'],
    ['小さな休憩所。ベンチと街灯。',floorStage([10,12],2),'free','a small floor'],
    ['広い草原を少なめの木で作る。',sparse,'free','the request asks for few things'],
    ['静かな境内。木を3本、石灯籠を2基置く。',sparse,'free','named quantities'],
    ['ミニマルな展示空間。',sparse,'free','minimal on purpose'],
    ['屋台を1つだけ置く。',sparse,'free','only one thing'],
    ['境内。部材から鳥居を組み立てる。',sparse,'free','a hand-built structure'],
    ['境内。鳥居をX=0,Z=-20に置く。',sparse,'free','pinned coordinates'],
    ['朝霧がかかる静かな神社の境内。',sparse,'combat','a game mode'],
  ]){
    const stagnant=createPairedStageDesigner({basePrompt:'rules',request,mode,requestDesign:async()=>({brief:{},stage}),requestRepair:async()=>{throw Error(`unexpected extra request: ${why}`);}});
    await stagnant.requestBrief('read');assert.deepEqual(await stagnant.requestDraft('contract'),stage,why);
  }
});

test('with no request text the density check does nothing, and spaced coordinates still pin positions',async()=>{
  const sparse=floorStage([40,60],14);
  for(const request of ['','境内。鳥居を X = 0 に置く。']){
    const paired=createPairedStageDesigner({basePrompt:'rules',request,requestDesign:async()=>({brief:{},stage:sparse}),requestRepair:async()=>{throw Error('unexpected extra request');}});
    await paired.requestBrief('read');assert.deepEqual(await paired.requestDraft('contract'),sparse,request);
  }
});
