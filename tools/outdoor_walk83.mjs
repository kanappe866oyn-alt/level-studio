// Audits every addition and the 60 prewritten requests using the game's walker.
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { interpretRequest } from '../src/diorama/interpret.js';
import { readBlueprint } from '../src/diorama/ai.js';
import { OUTDOOR_WORLDS, OUTDOOR_TYPES } from '../src/diorama/outdoorCatalog.js';
import { OUTDOOR_SHAPES } from '../src/diorama/outdoorShapes.js';
import { walkRooms } from './diorama_room_walk.mjs';
import { walkSections73 } from './athletic_walk73.mjs';
import { walkConnections73 } from './athletic_connections73.mjs';
import { walkFlow } from './flow_walk.mjs';
import { CASES83, RECORD83, compact } from './outdoor_eval83.mjs';
export const verb83={free:'を歩く',fps:'でチーム戦',athletic:'を進むアスレチック'};
export function requests83(group,n=1){
 const jobs=[];
 const add=(r)=>{for(let seed=1;seed<=n;seed++)jobs.push({...r,seed});};
 if(Object.hasOwn(CASES83,group))for(const [i,text]of CASES83[group].entries())add({id:`${group}-${i+1}`,text,mode:group});
 else if(group==='worlds')for(const w of Object.values(OUTDOOR_WORLDS))for(const ai of [false,true]){
  const mode=ai?'fps':'free';add({id:w.id,text:w.name+verb83[mode],mode,expectedTheme:w.id,...(ai?{blueprint:readBlueprint({mode,theme:w.name,layout:'auto',requirements:[{kind:'place',value:w.name,quote:w.name}]})}:{})});
 }
 else if(group==='types')for(const mode of Object.keys(CASES83))for(const t of OUTDOOR_TYPES.slice(0,mode==='free'?52:48))for(const ai of [false,true]){
  add({id:t.id,text:t.name+verb83[mode],mode,expectedLayout:t.id,...(ai?{blueprint:readBlueprint({mode,layout:t.name})}:{})});
 }
 else if(group==='shapes')for(const [id,s]of Object.entries(OUTDOOR_SHAPES))for(const mode of Object.keys(CASES83))for(const ai of [false,true]){
  add({id,text:s.name+verb83[mode],mode,expectedShape:id,...(ai?{blueprint:readBlueprint({mode,skeleton:{shape:s.name,areas:[]},requirements:[{kind:'place',value:s.name,quote:s.name}]})}:{})});
 }
 else throw Error('unknown audit group');
 return jobs;
}
export async function audit83(request){
 const t=performance.now(),r=generateDiorama(request),generatedMs=performance.now()-t;
 const rooms=request.mode==='athletic'?[]:walkRooms(r);
 const sections=request.mode==='athletic'?walkSections73(r):[];
 const connections=request.mode==='athletic'?walkConnections73(r,sections):null;
 const tags=[...new Set(r.objects.flatMap(o=>o.diorama?.tags||[]))];
 return {id:request.id,text:request.text,mode:request.mode,seed:request.seed,ai:!!request.blueprint,generatedMs,...compact(r),
  reading:interpretRequest(request.text,{mode:request.mode}),rooms:rooms.length,reached:rooms.filter(s=>s.ok).length,missed:rooms.filter(s=>!s.ok),
  sections,connections,flow:r.plan.flow?await walkFlow(r):null,tags:tags.filter(t=>t.startsWith('outdoor:')||t.startsWith('landscape:')),
  expectedTheme:!request.expectedTheme||r.report.themeId===request.expectedTheme,
  expectedLayout:!request.expectedLayout||r.report.layout===request.expectedLayout,
  expectedShape:!request.expectedShape||(r.report.assembly?.shape||r.plan.variant?.shape)===request.expectedShape,totalMs:performance.now()-t};
}
export const failed83=r=>!!(r.error||r.checks?.length||r.missed?.length||r.sections?.some(s=>!s.ok)||r.connections&&!r.connections.ok||r.flow&&!r.flow.ok||r.expectedTheme===false||r.expectedLayout===false||r.expectedShape===false);
if(process.argv[1]?.endsWith('outdoor_walk83.mjs')){
 const [group,label,n='1',select]=process.argv.slice(2);if(!/^[a-z0-9-]+$/.test(label))throw Error('new label required');
 const jobs=requests83(group,Number(n)).filter(r=>!select||select==='all'||select.split(',').includes(r.id));
 if(!jobs.length)throw Error('No audit cases selected');
 const fd=fs.openSync(`${RECORD83}/logs/${label}.jsonl`,'wx');let bad=0,targets=0;
 const key=r=>`${r.id}|${r.mode}|${r.seed}|${!!r.blueprint||!!r.ai}`;
 const resume=process.argv.find(s=>s.startsWith('--resume='))?.slice(9);
 const done=new Map();
 if(resume){
  if(!/^[a-z0-9-]+$/.test(resume))throw Error('invalid resume log');
  const wanted=new Set(jobs.map(key));
  for(const r of fs.readFileSync(`${RECORD83}/logs/${resume}.jsonl`,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse))if(wanted.has(key(r))&&!failed83(r))done.set(key(r),r);
  for(const r of done.values()){fs.writeSync(fd,JSON.stringify({...r,resumedFrom:resume})+'\n');targets+=(r.rooms||0)+(r.sections?.length||0);}
 }
 const remaining=jobs.filter(r=>!done.has(key(r)));
 console.log(`${label}: kept ${done.size}, remaining ${remaining.length}`);
 for(const [i,request]of remaining.entries()){
  let row;try{row=await audit83(request);}catch(e){row={...request,error:e.stack};}
  if(failed83(row))bad++;
  targets+=(row.rooms||0)+(row.sections?.length||0);
  fs.writeSync(fd,JSON.stringify(row)+'\n');
  if(failed83(row))console.log(JSON.stringify({id:row.id,mode:row.mode,seed:row.seed,ai:row.ai,checks:row.checks,missed:row.missed,sections:row.sections?.filter(s=>!s.ok),connections:row.connections,error:row.error,expectedLayout:row.expectedLayout,expectedShape:row.expectedShape,expectedTheme:row.expectedTheme}));
  else if((i+1)%10===0)console.log(`${label}: ${done.size+i+1}/${jobs.length}, bad=${bad}, targets=${targets}`);
  await new Promise(resolve=>setImmediate(resolve));
 }
 fs.closeSync(fd);console.log(JSON.stringify({label,cases:jobs.length,bad,targets}));process.exitCode=bad?1:0;
}
