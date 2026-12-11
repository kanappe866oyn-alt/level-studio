import test from 'node:test';
import assert from 'node:assert/strict';
import {readRequestFeelings,needsFeelingRead,cleanFeelings,feelingsPrompt,FEELING_IDS,FEELINGS_SCHEMA,MAX_FEELINGS} from '../src/core/requestFeelings.js';
import {selectModelContext} from '../src/core/modelSelectionContext.js';
import {buildGenerationPrompt} from '../src/core/generationPrompt.js';
import {compositionUnitPlanContext} from '../src/core/compositionUnitPlan.js';
import LIBRARY from '../src/data/model_library.json' with {type:'json'};

test('only a request the word table left nearly unread is worth one more request',()=>{
 assert.equal(needsFeelingRead('ほっこりする喫茶店。'),false,'ほっこり and 喫茶 are in the table');
 assert.equal(needsFeelingRead('忍者っぽいところ。'),true);
 assert.equal(needsFeelingRead('和風で落ち着いた雰囲気の庭先。'),false,'already two feelings');
 assert.equal(needsFeelingRead('机'),false,'too short to read');
 assert.equal(needsFeelingRead('あ'.repeat(700)),false,'too long');
 assert.equal(needsFeelingRead(undefined),false);
 assert.equal(needsFeelingRead('忍者っぽいところ。','和風の庭'),false,'the theme already names two feelings');
 assert.equal(needsFeelingRead('忍者っぽいところ。','和風'),true,'one feeling from the theme is still few');
});

test('the answer is reduced to known ids, no repeats, at most six; any failure means no help, a cancel is passed on',async()=>{
 assert.deepEqual(cleanFeelings(['wafu','wafu','nonsense',3,'garden']),['wafu','garden']);
 assert.equal(cleanFeelings(FEELING_IDS).length,MAX_FEELINGS);
 assert.deepEqual(cleanFeelings(null),[]);
 const ask=async prompt=>{assert.match(prompt,/忍者っぽい/);assert.match(prompt,/wafu=和風/);assert.ok(!/calm=/.test(prompt),'moods are not offered');return {concepts:['wafu','castle','medieval']};};
 assert.deepEqual(await readRequestFeelings({request:'忍者っぽいところ。',ask}),['wafu','medieval']);
 assert.deepEqual(await readRequestFeelings({request:'忍者っぽいところ。',ask:async()=>{throw Object.assign(new Error('busy'),{status:503});}}),[]);
 assert.deepEqual(await readRequestFeelings({request:'忍者っぽいところ。',ask:async()=>({})}),[]);
 let asked=0;
 assert.deepEqual(await readRequestFeelings({request:'和風で落ち着いた雰囲気の庭先。',ask:async()=>{asked++;return {concepts:['wafu']};}}),[]);assert.equal(asked,0,'no request when the table already read it');
 assert.deepEqual(await readRequestFeelings({request:'忍者っぽいところ。'}),[]);
 const controller=new AbortController();controller.abort(new Error('cancelled'));
 await assert.rejects(readRequestFeelings({request:'忍者っぽいところ。',ask:async()=>({concepts:[]}),signal:controller.signal}),/cancelled/);
 const later=new AbortController();
 await assert.rejects(readRequestFeelings({request:'忍者っぽいところ。',ask:async()=>{later.abort(new Error('cancelled during'));throw new Error('x');},signal:later.signal}),/cancelled during/);
 assert.ok(feelingsPrompt({request:'a',theme:'t'}).includes('テーマ: t'));
 assert.deepEqual(FEELINGS_SCHEMA.properties.concepts.items.enum,FEELING_IDS);
});

test('feelings named by the AI reach the candidate models, the generation prompt and the units stage; a request that bans the feeling keeps it out',()=>{
 const request='忍者っぽいところ。';
 const plain=selectModelContext(request,{maxModels:24}).models.map(m=>m.key);
 const named=selectModelContext(request,{maxModels:24,feelings:['wafu']}).models;
 const wafuLabels=named.filter(m=>/鳥居|灯籠|提灯|行灯|縁台|茶屋|町家|門松|琴|三味線|障子|畳|竹垣|茅葺|風鈴/.test(m.label)).length;
 assert.ok(wafuLabels>plain.filter(k=>/鳥居|灯籠|提灯|行灯|縁台|茶屋|町家|門松|琴|三味線|障子|畳|竹垣|茅葺|風鈴/.test(LIBRARY[k]?.label||'')).length,'more wafu models than from the words alone');
 assert.ok(named.some(m=>m.reason==='related'&&m.matchedTerms.includes('和風')),'the reason names the feeling');
 assert.deepEqual(selectModelContext(request,{maxModels:24,feelings:[]}).models.map(m=>m.key),plain);
 assert.deepEqual(selectModelContext(request,{maxModels:24,feelings:['nope']}).models.map(m=>m.key),plain,'an unknown id is ignored');
 const banned=selectModelContext('忍者っぽいところ。和風は避けたい。',{maxModels:24,feelings:['wafu']}).models.map(m=>m.key);
 assert.deepEqual(banned,selectModelContext('忍者っぽいところ。和風は避けたい。',{maxModels:24}).models.map(m=>m.key),'a banned feeling is not invoked by the AI either');
 const promptWith=buildGenerationPrompt({request,mode:'free',feelings:['wafu']}),promptWithout=buildGenerationPrompt({request,mode:'free'});
 assert.notEqual(promptWith,promptWithout,'the generation prompt follows');
 const stage={objects:[{id:'g',role:'ground',type:'box',pos:[0,-.1,0],size:[20,.2,20],rot:[0,0,0],variant:1,material:0}]};
 assert.notDeepEqual(compositionUnitPlanContext({request,stage,feelings:['wafu']}).modelKeys,compositionUnitPlanContext({request,stage}).modelKeys,'the units stage follows');
});
