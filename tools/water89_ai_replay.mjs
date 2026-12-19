// Replay ordinary string answers without contacting an AI provider.
import fs from 'node:fs';
import {generateDiorama} from '../src/diorama/generate.js';
import {readBlueprint} from '../src/diorama/ai.js';
import {WATER89_TEXTS} from './water89_cases.mjs';
import {checkCourseFalls} from './water89_eval.mjs';
import {walkWaterCourse89} from './water89_routes.mjs';
const out=process.env.OUT;if(!out)throw Error('OUT required');
fs.writeFileSync(out,'',{flag:'wx'});const rows=[];
for(const text of WATER89_TEXTS) {
  const blueprint=readBlueprint({mode:'athletic',theme:'toy_factory',layout:'水上のコース',requirements:[]});
  const r=generateDiorama({text,mode:'athletic',seed:4,blueprint});
  const {sections,connections}=walkWaterCourse89(r),falls=checkCourseFalls(r);
  const row={text,seed:4,layout:r.report.layout,theme:r.report.themeId,checks:r.report.checks.filter(c=>!c.ok),sections:sections.length,missed:sections.filter(s=>!s.ok),connections,falls,fidelity:r.report.fidelity.items.find(q=>q.value==='course_water')};
  row.ok=!r.plan.underwater&&!row.checks.length&&!row.missed.length&&connections.ok&&falls.ok&&row.fidelity?.status==='met';
  rows.push(row);fs.appendFileSync(out,JSON.stringify(row)+'\n');console.log(rows.length,text,row.ok);
}
fs.writeFileSync(out+'.summary.json',JSON.stringify({total:rows.length,passed:rows.filter(r=>r.ok).length,failed:rows.filter(r=>!r.ok).map(r=>r.text),sections:rows.reduce((n,r)=>n+r.sections,0),places:rows.reduce((n,r)=>n+r.connections.reached,0),recoveries:rows.reduce((n,r)=>n+r.falls.recoveries,0)},null,2),{flag:'wx'});
if(rows.some(r=>!r.ok))process.exitCode=1;
