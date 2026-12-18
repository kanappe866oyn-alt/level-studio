import fs from 'node:fs';
import {generateDiorama} from '../src/diorama/generate.js';
import {readBlueprint} from '../src/diorama/ai.js';
import {inspectDiveVolumes} from '../src/core/diveNavigation.js';
import {walkSections73} from './athletic_walk73.mjs';
import {walkConnections73} from './athletic_connections73.mjs';
import {WATER87_CASES} from './water87_cases.mjs';
const cases=process.env.WATER87_CASES?JSON.parse(process.env.WATER87_CASES):WATER87_CASES;
const out=process.env.OUT||'output/water-3-athletic-2026-12-17/logs/water-walk.json',rows=[];
for(const [text,mode,seed] of cases){
 const blueprint=process.env.AI_REPLAY?readBlueprint({mode,modules:['水中区間'],requirements:[{kind:'play',value:'水中区間',quote:text,match:'same'}]}):undefined;
 const r=generateDiorama({text,mode,seed,...(blueprint?{blueprint}:{})}),sections=walkSections73(r),connections=walkConnections73(r,sections),water=inspectDiveVolumes(r.objects);
 const checks=r.report.checks.filter(c=>!c.ok),missed=sections.filter(s=>!s.ok);
 const row={text,mode,seed,layout:r.report.layout,checks,sections:sections.length,missed,connections,water};
 row.ok=!checks.length&&!missed.length&&connections.ok&&water.ok;
 rows.push(row);fs.writeFileSync(out,JSON.stringify(rows,null,2),{flag:'w'});
 console.log(rows.length,seed,text,row.ok,`sections ${sections.length-missed.length}/${sections.length}`,`escape ${water.samples}`,checks.map(c=>c.id),missed.map(s=>s.id));
}
if(rows.some(r=>!r.ok))process.exitCode=1;
