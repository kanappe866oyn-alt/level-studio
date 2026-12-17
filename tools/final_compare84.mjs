import fs from 'node:fs';
import assert from 'node:assert/strict';
import {generateDiorama as current} from '../src/diorama/generate.js';
import {analyzeSightlines as fast} from '../src/diorama/sightlines.js';
import {generateDiorama as before9} from '../output/variety1000-3-final-2026-12-16/baseline/src/diorama/generate.js';
import {generateDiorama as before8} from '../output/variety1000-1-indoor-2026-12-16/baseline/src/diorama/generate.js';
import {analyzeSightlines as slow} from '../output/variety1000-3-final-2026-12-16/baseline/src/diorama/sightlines.js';
import {stageFingerprint,stageSimilarity} from '../src/diorama/novelty.js';
import {generateNovel} from '../src/diorama/novelBuild.js';
import {addPrint} from '../src/core/stageMemory.js';
import {FINAL_MODULES} from '../src/diorama/plans/courseFinal.js';
import {FINAL_COURSE_SHAPES} from '../src/diorama/plans/courseFinalShapes.js';
import {SAME_CASES,fingerprint} from './same_shape_check.mjs';
import {CASES83} from './outdoor_eval83.mjs';
import {TEXTS82} from './indoor_eval82.mjs';
import {RECORD84} from './final_eval84.mjs';
const [kind,label]=process.argv.slice(2),fd=fs.openSync(`${RECORD84}/logs/${label}.jsonl`,'wx'),write=r=>fs.writeSync(fd,JSON.stringify(r)+'\n');
if(kind==='same')for(const [text,mode,seed]of SAME_CASES){const request={text,mode,seed};write({...request,before:fingerprint(before9(request)),after:fingerprint(current(request))});}
else if(kind==='sight')for(const text of CASES83.fps){const r=before9({text,mode:'fps',seed:1}),row={text};for(const [side,fn]of [['before',slow],['after',fast]]){const cpu=process.cpuUsage(),t=performance.now(),s=fn(r.objects,r.plan),ms=performance.now()-t,u=process.cpuUsage(cpu);row[side]={ms,cpuMs:(u.user+u.system)/1000,result:{...s,summary:{...s.summary,ms:0}}};}assert.deepEqual(row.before.result,row.after.result,text);delete row.before.result;delete row.after.result;write({...row,identical:true});}
else if(kind==='paired'){
 const cases=[...Object.entries(CASES83).flatMap(([mode,texts])=>texts.map(text=>({text,mode,seed:1}))),...TEXTS82.slice(0,20).map(text=>({text,mode:'free',seed:1}))];
 for(const [i,req]of cases.entries()){const row={...req};const order=i%2?[['before8',before8],['before10',before9],['after',current]]:[['after',current],['before10',before9],['before8',before8]];for(const [side,fn]of order){const cpu=process.cpuUsage(),t=performance.now(),r=fn(req),ms=performance.now()-t,u=process.cpuUsage(cpu);row[side]={ms,cpuMs:(u.user+u.system)/1000,checks:r.report.checks.filter(c=>!c.ok),timings:r.report.timings};}write(row);if((i+1)%10===0)console.log(label,i+1,cases.length);}
}else if(kind==='novel'){
 const jobs=[...Object.entries(FINAL_MODULES).map(([id,m])=>({id,text:`${m.words[0]}のアスレチック`,mode:'athletic',seed:7})),...Object.entries(FINAL_COURSE_SHAPES).map(([id,s])=>({id,text:s.name,mode:'athletic',seed:7}))];
 let bad=0;for(const [i,req]of jobs.entries()){const r=current(req),fp=stageFingerprint(r),next=generateNovel(req,addPrint([],{fp,cell:'occupied'}));const row={...req,similarity:stageSimilarity(fp,next.fp),novelty:next.result.report.novelty,checks:next.result.report.checks.filter(c=>!c.ok),fidelity:next.result.report.fidelity,layout:next.result.report.layout,modules:next.result.report.course?.modules};if(row.checks.length||row.similarity>.9999||row.fidelity.missed)bad++;write(row);if((i+1)%10===0)console.log(label,i+1,jobs.length,bad);}process.exitCode=bad?1:0;
}else throw Error('unknown comparison');
fs.closeSync(fd);
