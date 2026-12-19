// Offline wording and movement audit; never calls an AI service.
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { UNDERWATER_WORLDS, UNDERWATER_SHAPES } from '../src/diorama/underwaterCatalog.js';
import { inspectUnderwaterStage } from '../src/core/underwaterNavigation.js';
import { evaluate73 } from './variety_walk73.mjs';
import { walkWaterCourse89 } from './water89_routes.mjs';
import { inspectDiveVolumes } from '../src/core/diveNavigation.js';
import { CASES90 } from './words90_eval_cases.mjs';
const group=process.argv[2]||'local', out=process.env.OUT;
if(!out)throw Error('OUT must name a new file');
const fd=fs.openSync(out,'wx'), jobs=[];
const seeds=Number(process.env.SEEDS||1);
if(group==='saved'||group==='savedread')for(const fixture of JSON.parse(fs.readFileSync('tests/fixtures/ai-readings73.json','utf8')))for(let seed=1;seed<=seeds;seed++)jobs.push({id:fixture.id,text:fixture.text,mode:'auto',blueprint:fixture.blueprint,seed});
else if(group==='catalog')for(const [mode,ls]of Object.entries(LAYOUTS))for(const [layout,v]of Object.entries(ls))jobs.push({mode,layout,text:v.name,seed:7});
else if(group==='underwater')for(const world of Object.keys(UNDERWATER_WORLDS))for(const shape of Object.keys(UNDERWATER_SHAPES))for(let seed=1;seed<=seeds;seed++)jobs.push({mode:'athletic',text:'水中ステージ',themeId:`underwater_${world}`,layout:`underwater_${shape}`,seed});
else for(const [mode,texts]of Object.entries(CASES90))for(const text of texts)for(let seed=1;seed<=seeds;seed++)jobs.push({mode,text,seed});
let bad=0;
for(const [i,request]of jobs.entries()){
 const r=generateDiorama(request), f=r.report.fidelity;
 const row={...request,layout:r.report.layout,title:r.report.title,story:r.report.story,items:f.items,names:r.objects.map(o=>o.name),checks:r.report.checks.filter(c=>!c.ok)};
 if(group==='underwater')row.swim=inspectUnderwaterStage(r.objects,r.plan,{audit:false});
 if(group==='walk'||group==='saved'){
  if(r.plan.underwater)row.swim=inspectUnderwaterStage(r.objects,r.plan,{audit:false});
  else {
   row.walk=await evaluate73(request);
   if(r.report.mode==='athletic'&&r.report.layoutName.includes('（水上）'))row.waterCourse=walkWaterCourse89(r);
   if(r.objects.some(o=>o.diorama?.hazards?.some(h=>h.waterKind==='dive')))row.dive=inspectDiveVolumes(r.objects);
  }
 }
 const w=row.walk;
 const course=row.waterCourse;
 const walking=!w || (w.mode==='athletic'||!w.missed.length)&&!(course?.sections||w.sections).some(s=>!s.ok)&&(!(course?.connections||w.connections)||(course?.connections||w.connections).ok)&&(!w.flow||w.flow.ok);
 row.ok=!row.checks.length&&(!row.swim||row.swim.ok)&&(!row.dive||row.dive.ok)&&walking;
 if(!row.ok)bad++;
 fs.writeSync(fd,JSON.stringify(row)+'\n');
 if((i+1)%10===0||!row.ok)console.log(JSON.stringify({done:i+1,total:jobs.length,bad,...(!row.ok?{request,checks:row.checks,missed:w?.missed,sections:w?.sections.filter(s=>!s.ok),connections:w?.connections}:{} )}));
}
fs.closeSync(fd); console.log(JSON.stringify({total:jobs.length,bad}));process.exitCode=bad?1:0;
