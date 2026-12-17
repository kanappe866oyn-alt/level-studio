import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { generateDiorama } from '../src/diorama/generate.js';
import { generateNovel } from '../src/diorama/novelBuild.js';
import { stageFingerprint, stageSimilarity, stageCell } from '../src/diorama/novelty.js';
import { INDOOR_BUILDINGS } from '../src/diorama/indoorCatalog.js';
import { TEXTS82, RECORD82 } from './indoor_eval82.mjs';
const label=process.argv[2]||'paired';
if(!/^[a-z0-9-]+$/.test(label))throw Error('new log label required');
const base=await import(pathToFileURL(path.resolve(RECORD82,'baseline/src/diorama/generate.js')).href);
const cases=[['お屋敷の中を探検する','free'],[TEXTS82[10],'free'],[TEXTS82[0],'free'],[TEXTS82[33],'fps'],[TEXTS82[36],'athletic'],[TEXTS82[37],'athletic']];
const fd=fs.openSync(`${RECORD82}/logs/${label}-timing.jsonl`,'wx');
// Warm both sets in the same process, then alternate which one runs first.
for(const [text,mode] of cases)for(const g of [base.generateDiorama,generateDiorama])g({text,mode,seed:11});
for(const [i,[text,mode]] of cases.entries())for(let seed=1;seed<=10;seed++) {
 const row={text,mode,seed,index:i};
 for(const side of seed%2?['before','after']:['after','before']) {
  const cpu=process.cpuUsage(),t=performance.now();
  const r=(side==='before'?base.generateDiorama:generateDiorama)({text,mode,seed});
  const ms=performance.now()-t,used=process.cpuUsage(cpu);
  row[side]={ms,cpuMs:(used.user+used.system)/1000,layout:r.report.layout,checks:r.report.checks.filter(c=>!c.ok)};
 }
 fs.writeSync(fd,JSON.stringify(row)+'\n');
 if(seed===10)console.log(`timing ${i+1}/${cases.length}`);
}
fs.closeSync(fd);
const nf=fs.openSync(`${RECORD82}/logs/${label}-novelty.jsonl`,'wx');
for(const b of Object.values(INDOOR_BUILDINGS)) {
 const request={text:`${b.name}の中を歩く`,mode:'free',seed:1};
 const first=generateDiorama(request),fp=stageFingerprint(first),cell=stageCell(fp);
 const out=generateNovel(request,[{fp,cell}],{limitMs:3000,tries:3});
 const row={id:b.id,...out.result.report.novelty,similarity:stageSimilarity(fp,out.fp),checks:out.result.report.checks.filter(c=>!c.ok),building:out.result.plan.floorGraph?.building};
 fs.writeSync(nf,JSON.stringify(row)+'\n');
}
fs.closeSync(nf);console.log(`${label} done`);
