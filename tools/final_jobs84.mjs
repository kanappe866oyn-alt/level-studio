import fs from 'node:fs';
import {FINAL_MODULES} from '../src/diorama/plans/courseFinal.js';
import {FINAL_COURSE_SHAPES} from '../src/diorama/plans/courseFinalShapes.js';
import {readBlueprint} from '../src/diorama/ai.js';
import {RECORD84,CASES84,allTexts84} from './final_eval84.mjs';
const [group,label,n='1']=process.argv.slice(2),jobs=[];
const add=r=>{for(let seed=1;seed<=Number(n);seed++)jobs.push({...r,seed});};
if(group==='modules')for(const [id,m]of Object.entries(FINAL_MODULES))for(const ai of [false,true])add({id,expectedModule:id,text:`${m.words[0]}を進むアスレチック`,mode:'athletic',...(ai?{blueprint:readBlueprint({mode:'athletic',layout:'side',modules:[m.name]})}:{})});
else if(group==='shapes')for(const [id,s]of Object.entries(FINAL_COURSE_SHAPES))for(const ai of [false,true])add({id,expectedLayout:id,text:s.name,mode:'athletic',...(ai?{blueprint:readBlueprint({mode:'athletic',layout:s.name})}:{})});
else if(group==='all')for(const [i,text]of allTexts84().entries())for(const mode of ['free','fps','athletic'])add({id:`text-${i+1}`,text,mode});
else if(group==='forty')for(const [mode,texts]of Object.entries(CASES84))for(const text of texts)add({text,mode});
else if(group==='flows')for(const mode of ['free','fps','athletic'])for(const word of ['順番に押すスイッチ','時間で開く扉','圧力板で扉を開ける'])add({id:word,text:mode==='free'?`屋敷の中を探索して、${word}`:mode==='fps'?`学校の中でチーム戦、${word}`:`周回のアスレチック、${word}`,mode});
else if(group==='saved'){for(const f of JSON.parse(fs.readFileSync('tests/fixtures/ai-readings73.json','utf8')))add({id:f.id,text:f.text,mode:'auto',blueprint:f.blueprint});}
else throw Error('unknown jobs');
fs.writeFileSync(`${RECORD84}/logs/${label}.json`,JSON.stringify(jobs,null,2),{flag:'wx'});
console.log(label,jobs.length);
