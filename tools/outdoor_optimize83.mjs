// Compare two authored court counts in memory; never patches the source.
import fs from 'node:fs';
import { OUTDOOR_SHAPES } from '../src/diorama/outdoorShapes.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { walkRooms } from './diorama_room_walk.mjs';
import { CASES83, RECORD83 } from './outdoor_eval83.mjs';
const label=process.argv[2]||'courts';
if(!/^[a-z0-9-]+$/.test(label))throw Error('new label required');
const fd=fs.openSync(`${RECORD83}/logs/${label}.jsonl`,'wx');
const old=OUTDOOR_SHAPES.chevron.fps.K;
try{
 for(let seed=1;seed<=20;seed++)for(const courts of seed%2?[2,1]:[1,2]){
  OUTDOOR_SHAPES.chevron.fps.K=courts;
  const cpu=process.cpuUsage(),t=performance.now(),r=generateDiorama({text:CASES83.fps[0],mode:'fps',seed});
  const ms=performance.now()-t,usage=process.cpuUsage(cpu),walks=walkRooms(r);
  const row={seed,courts,ms,cpuMs:(usage.user+usage.system)/1000,checks:r.report.checks.filter(c=>!c.ok),rooms:walks.length,missed:walks.filter(w=>!w.ok),timings:r.report.timings};
  fs.writeSync(fd,JSON.stringify(row)+'\n');console.log(`${label} seed=${seed} courts=${courts} cpu=${Math.round(row.cpuMs)} bad=${row.checks.length+row.missed.length}`);
 }
}finally{OUTDOOR_SHAPES.chevron.fps.K=old;fs.closeSync(fd);}
