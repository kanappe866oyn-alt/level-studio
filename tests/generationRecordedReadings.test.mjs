import { fixture } from './support/fixtures.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {validateGenerationBrief,requirementIssues} from '../src/core/generationFidelity.js';
const requests={courtyard:'幅40m、奥行32m。白い壁の中庭を中心に、東側の高さ3mの屋上へ幅3mの階段でつなぐ。木を3本。水なし。中庭の入口を南に開け、床は暖かい砂色で統一。',forest:'幅40m、奥行32m。平坦な森の散歩道。木を8本、岩を3個。水なし。建物なし。道は西から東へゆるく曲がり、中央に広い休憩場所を設ける。灰色の道と緑の植栽。高架や階段は不要。'};
for(const family of ['courtyard','forest'])for(const n of [1,2])test(`recorded real ${family} reading ${n} keeps literal goals and numeric requirements`,async()=>{
 const b=JSON.parse(await readFile(fixture(`output/quality-audit/${family}-${n}-before-brief0.json`),'utf8'));
 const parsed=validateGenerationBrief(b,{request:requests[family],mode:'free',theme:'自然で統一した素材',hasImage:false});
 assert.ok(parsed.requirements.find(r=>r.role==='tree'&&r.value===(family==='courtyard'?3:8)));
 if(family==='courtyard'){
 assert.ok(parsed.requirements.find(r=>r.kind==='elevation'&&r.role==='platform'&&r.value===3));
 assert.ok(parsed.requirements.find(r=>r.kind==='width'&&r.role==='climb'&&r.value===3));
 }else assert.ok(parsed.requirements.find(r=>r.role==='building'&&r.value===0));
});
test('a prior AI-approved roof at 3.3m fails literal 3m requirement',async()=>{
 const stage=JSON.parse(await readFile(fixture('output/quality-audit/courtyard-1-after.json'),'utf8'));
 const parsed=validateGenerationBrief({...stage.brief,requirements:stage.brief.requirements.map(r=>({...r,value:String(r.value)}))},{request:requests.courtyard,mode:'free',theme:'自然で統一した素材',hasImage:false});
 assert.ok(requirementIssues(stage.objects,parsed).some(s=>s.includes('elevation/platform')));
});
