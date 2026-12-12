import fs from 'node:fs';
import {generateDiorama} from '../src/diorama/generate.js';
import {analyzeSightlines} from '../src/diorama/sightlines.js';
import {CASES75} from './variety_eval75.mjs';
const label=process.argv[2]||'fps-quality1';
const fd=fs.openSync(`output/variety-2026-12-12/logs/${label}.jsonl`,'wx');
for(const text of CASES75.fps.slice(0,8))for(const seed of [1,11,30]){
 const r=generateDiorama({text,mode:'fps',seed}),s=analyzeSightlines(r.objects,r.plan);
 const row={text,seed,layout:r.report.layout,checks:r.report.checks.filter(c=>!c.ok),
  sight:s.summary,unseen:s.cells.filter(c=>c.e===0).length,autoCover:r.report.autoCover,
  routes:r.report.metrics.routes,balance:r.report.metrics.balance,levels:r.report.metrics.levels};
 fs.writeSync(fd,JSON.stringify(row)+'\n');console.log(`${r.report.layout} ${seed}: unseen ${row.unseen}/${s.cells.length}, exposed ${s.summary.exposedShare}%`);
}
fs.closeSync(fd);
