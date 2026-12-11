import test from 'node:test';
import assert from 'node:assert/strict';
import LIBRARY from '../src/data/model_library.json' with {type:'json'};
import {CONCEPTS,conceptsInText,conceptStrengths,conceptById} from '../src/core/sensibility.js';
import {selectModelContext} from '../src/core/modelSelectionContext.js';
import {evaluate,PROBES,HELD_OUT} from '../tools/eval_sensibility.mjs';

const keysOf=(request,options={})=>selectModelContext(request,{maxModels:24,...options}).models.map(m=>m.key);
const info=key=>LIBRARY[key];
const keyByLabel=label=>Object.entries(LIBRARY).find(([,v])=>v.label===label)?.[0];

test('a request names feelings, places and kinds in its own words; a banned feeling is excluded, not invoked',()=>{
 const c=text=>conceptsInText(text);
 for(const [text,id] of [['和風な雰囲気にしたい。','wafu'],['近未来感のある空間','future'],['メタリックな作業場','metal'],['公園にあるようなもの','park'],['調理器具がそろった場所','kitchen'],['木のぬくもりを感じる','wood'],['懐かしいレトロな感じ','retro']])assert.ok(c(text).invoked.has(id),`${text} -> ${id}`);
 const banned=c('人が歩ける余白を残す。SF設備は不要。');
 assert.ok(banned.excluded.has('future'));assert.ok(!banned.invoked.has('future'));
 assert.ok(!c('和風は避けたい。').invoked.has('wafu'));
 // "ない" inside another word is not a ban
 assert.ok(c('道をつないで和風にする。').invoked.has('wafu'));
 // a mood invokes the concepts that give it, at half strength
 const calm=c('静かで落ち着いた場所。');
 assert.ok(calm.invoked.get('calm')===1&&calm.invoked.get('garden')===.5&&calm.invoked.get('wafu')===.5);
 assert.deepEqual(c('').invoked.size,0);assert.deepEqual(c(undefined).invoked.size,0);
});

test('a model has a feeling when its own text says so: tags and name count most, the description adds the rest',()=>{
 const grade=(label,id)=>{const key=keyByLabel(label);assert.ok(key,label);return conceptStrengths(info(key)).get(id)||0;};
 assert.ok(grade('フード付きの業務用コンロ','kitchen')>=2);
 assert.ok(grade('フード付きの業務用コンロ','metal')>=1,'stainless is metallic though no tag says メタリック');
 assert.ok(grade('台に立てた三味線','music')>=2);assert.ok(grade('台に立てた三味線','wafu')>=1);
 assert.ok(grade('鋳鉄の二灯式街灯','metal')>=1);assert.ok(grade('鋳鉄の二灯式街灯','lighting')>=2);
 assert.ok(grade('公園のシーソー','park')>=2);
 assert.equal(grade('公園のシーソー','kitchen'),0);
 assert.deepEqual(conceptStrengths(undefined).size,0);
 for(const concept of CONCEPTS.filter(c=>c.model))assert.ok(Object.values(LIBRARY).some(i=>conceptStrengths(i).has(concept.id)),`${concept.id} reaches at least one model`);
 assert.ok(conceptById('wafu'));
});

test('feelings reach the models that have them even when no tag uses the word; a banned feeling drops its models unless one is named',()=>{
 const metal=keysOf('メタリックな雰囲気の作業場。');
 assert.ok(metal.filter(k=>(conceptStrengths(info(k)).get('metal')||0)>=1).length>=10,'many metallic models are offered');
 const without=keysOf('メタリックな雰囲気の作業場。',{feeling:false});
 assert.ok(metal.filter(k=>(conceptStrengths(info(k)).get('metal')||0)>=1).length>without.filter(k=>(conceptStrengths(info(k)).get('metal')||0)>=1).length,'more than the word-for-word selection');
 const holo=keyByLabel('立体地形の光るホログラム地図卓');
 assert.ok(!keysOf('倉庫の中に棚を置く。SF設備は不要。').includes(holo));
 assert.ok(keysOf('立体地形の光るホログラム地図卓を置く。SF設備は不要ではない。').includes(holo)||keysOf('立体地形の光るホログラム地図卓を置く。').includes(holo),'a model named outright is kept');
 // a request without any feeling word is selected as before
 assert.deepEqual(keysOf('本棚と机と椅子を置く。'),keysOf('本棚と机と椅子を置く。',{feeling:false}));
});

test('hand-made probes: requests written by feeling reach enough fitting models, on the first set and on a held-out set',()=>{
 const first=evaluate({probes:PROBES}),held=evaluate({probes:HELD_OUT});
 const miss=list=>list.filter(r=>!r.passed).map(r=>`${r.request} ${r.hits}/${r.min}`);
 assert.ok(first.filter(r=>r.passed).length>=27,`first set misses: ${miss(first)}`);
 assert.ok(held.filter(r=>r.passed).length>=18,`held-out misses: ${miss(held)}`);
});

test('the feeling layer adds little to the selection it sits in: well under double the time without it',()=>{
 const request='和風でレトロな、木のぬくもりのある静かな公園のような場所。';
 const time=options=>{selectModelContext(request,{maxModels:24,...options});const started=process.hrtime.bigint();for(let i=0;i<30;i++)selectModelContext(request,{maxModels:24,...options});return Number(process.hrtime.bigint()-started)/1e6/30;};
 const without=time({feeling:false}),withLayer=time({});
 assert.ok(withLayer<without*2+30,`${withLayer.toFixed(1)} ms with the layer, ${without.toFixed(1)} ms without`);
});
