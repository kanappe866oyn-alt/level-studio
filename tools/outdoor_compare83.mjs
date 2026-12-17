import fs from 'node:fs';
import { generateDiorama as before } from '../output/variety1000-2-outdoor-2026-12-16/baseline/src/diorama/generate.js';
import { generateDiorama as after } from '../src/diorama/generate.js';
import { stageFingerprint, stageSimilarity } from '../src/diorama/novelty.js';
import { generateNovel } from '../src/diorama/novelBuild.js';
import { addPrint } from '../src/core/stageMemory.js';
import { OUTDOOR_WORLDS, OUTDOOR_TYPES } from '../src/diorama/outdoorCatalog.js';
import { OUTDOOR_SHAPES } from '../src/diorama/outdoorShapes.js';
import { SAME_CASES, fingerprint } from './same_shape_check.mjs';
import { CASES83, RECORD83 } from './outdoor_eval83.mjs';
const kind=process.argv[2],label=process.argv[3]||kind;
if(!/^[a-z0-9-]+$/.test(label))throw Error('new log required');
const fd=fs.openSync(`${RECORD83}/logs/${label}.jsonl`,'wx');
const write=r=>fs.writeSync(fd,JSON.stringify(r)+'\n');
if(kind==='paired'||kind==='paired-readings'){
 let pairOrder=0;
 for(const [mode,texts]of Object.entries(CASES83)){
  for(const text of kind==='paired-readings'?texts:[texts[0],texts[18]]){
   if(kind==='paired')for(const fn of [before,after])fn({text,mode,seed:27});
   for(let seed=1;seed<=(kind==='paired'?10:1);seed++){
    const request={text,mode,seed},row={...request};
    for(const [side,fn]of ++pairOrder%2?[['before',before],['after',after]]:[['after',after],['before',before]]){
     const cpu=process.cpuUsage(),t=performance.now(),r=fn(request),ms=performance.now()-t,usage=process.cpuUsage(cpu);
     row[side]={ms,cpuMs:(usage.user+usage.system)/1000,layout:r.report.layout,checks:r.report.checks.filter(c=>!c.ok)};
    }
    write(row);
   }
  }
 }
}else if(kind==='same'){
 for(const [text,mode,seed]of SAME_CASES){const request={text,mode,seed};write({...request,before:fingerprint(before(request)),after:fingerprint(after(request))});}
}else if(kind==='novel'){
 const group=process.argv[4]||'worlds';
 const requests=group==='worlds'?Object.values(OUTDOOR_WORLDS).map(w=>({id:w.id,text:w.name,mode:'free',seed:7})):
  group==='types'?Object.entries(CASES83).flatMap(([mode])=>OUTDOOR_TYPES.slice(0,mode==='free'?52:48).map(t=>({id:t.id,text:t.name,mode,seed:7}))):
  Object.entries(OUTDOOR_SHAPES).map(([id,s])=>({id,text:s.name,mode:'free',seed:7}));
 let bad=0;
 for(const [i,request]of requests.entries()){
  const r=after(request),fp=stageFingerprint(r),archive=addPrint([],{fp,cell:'occupied'});
  const next=generateNovel(request,archive),row={...request,novelty:next.result.report.novelty,similarity:stageSimilarity(fp,next.fp),checks:next.result.report.checks.filter(c=>!c.ok),changed:stageSimilarity(fp,next.fp)<.9999};
  if(row.checks.length||!row.changed)bad++;write(row);
  if((i+1)%10===0)console.log(`${label} ${i+1}/${requests.length} bad=${bad}`);
 }
 console.log(JSON.stringify({label,cases:requests.length,bad}));process.exitCode=bad?1:0;
}else throw Error('unknown comparison');
fs.closeSync(fd);
