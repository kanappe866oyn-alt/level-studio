import fs from 'node:fs';
import {generateDiorama} from '../src/diorama/generate.js';
import {readBlueprint,BLUEPRINT_SCHEMA,blueprintPrompt} from '../src/diorama/ai.js';
import {stageFingerprint,stageSimilarity} from '../src/diorama/novelty.js';
import {fingerprint} from './same_shape_check.mjs';
import {inspectUnderwaterStage} from '../src/core/underwaterNavigation.js';
import {createPlayProgress} from '../src/core/playProgress.js';
import {resolvePlayStart} from '../src/core/playStart.js';
import {createSpatialWorld} from '../src/core/spatialGeometry.js';
import {inventory82} from './indoor_eval82.mjs';
import {WATER88_CASES} from './water88_cases.mjs';
const out=process.env.WATER88_OUT_DIR||'output/water-4-underwater-2026-12-17/logs',kind=process.argv[2]||'measure';
const cases=process.env.WATER88_CASES?JSON.parse(process.env.WATER88_CASES):WATER88_CASES;
const rows=[],prints=[];
const file=`${out}/${kind}.jsonl`,fd=fs.openSync(file,'wx');
for(const [text,mode,seed]of cases){
 const blueprint=kind==='ai-walk'?readBlueprint({mode:'athletic',theme:text,layout:`水中ステージ・${text}`,requirements:[{kind:'play',value:'水中区間',quote:text}]}):undefined;
 const r=generateDiorama({text,mode,seed,...(blueprint?{blueprint}:{})}),world=createSpatialWorld(r.objects,{swimming:'dive'});
 const swim=inspectUnderwaterStage(r.objects,r.plan,{audit:kind.includes('walk')});
 const start=resolvePlayStart(r.objects,world,r.report.playStart),progress=createPlayProgress(r.objects,world,start);
 for(const p of r.plan.underwater.route)progress.arrive(p);
 const markers=progress.snapshot();
 const row={text,mode,seed,title:r.report.title,world:r.report.underwater.world,shape:r.report.underwater.shape,fingerprint:fingerprint(r),print:stageFingerprint(r),checks:r.report.checks.filter(c=>!c.ok),fidelity:r.report.fidelity,markers,start,swim};
 const reflected=row.fidelity.items.filter(i=>i.value===`underwater_world:${row.world}`||i.value===`underwater_shape:${row.shape}`);
 row.ok=swim.ok&&markers.goalReached&&markers.checkpointCount===markers.checkpointTotal&&JSON.stringify(start)===JSON.stringify(r.report.playStart)&&!row.checks.length&&reflected.length===2&&reflected.every(i=>i.status==='met');
 rows.push(row);prints.push(row.print);fs.writeSync(fd,JSON.stringify(row)+'\n');
 if(rows.length%10===0||!row.ok)console.log(kind,rows.length,seed,text,row.ok,swim.samples,swim.trapped?.length,swim.failed?.length);
}fs.closeSync(fd);
const compare=group=>{let pairs=0,similar=0,sum=0;for(let i=0;i<group.length;i++)for(let j=0;j<i;j++){const s=stageSimilarity(group[i],group[j]);sum+=s;pairs++;if(s>=.7)similar++;}return {pairs,similar,ratio:similar/Math.max(1,pairs),mean:sum/Math.max(1,pairs)};};
const repeats=[...new Set(rows.map(r=>r.text))].map(text=>({text,...compare(rows.filter(r=>r.text===text).map(r=>r.print)),unique:new Set(rows.filter(r=>r.text===text).map(r=>r.fingerprint.shape)).size}));
const summary={cases:rows.length,passed:rows.filter(r=>r.ok).length,samples:rows.reduce((n,r)=>n+(r.swim.samples||0),0),escaped:rows.reduce((n,r)=>n+(r.swim.escaped||0),0),trapped:rows.reduce((n,r)=>n+(r.swim.trapped?.length||0),0),failed:rows.reduce((n,r)=>n+(r.swim.failed?.length||0),0),worlds:[...new Set(rows.map(r=>r.world))],shapes:[...new Set(rows.map(r=>r.shape))],repeats,allPairs:compare(prints)};
if(kind.startsWith('measure')){
 const land=[];
 for(const text of ['森のアスレチック','遺跡のアスレチック','海辺のアスレチック','雪山のアスレチック']){
  const ps=[];for(let seed=1;seed<=10;seed++)ps.push(stageFingerprint(generateDiorama({text,mode:'athletic',seed})));
  land.push({text,...compare(ps)});
 }summary.land=land;summary.inventory=await inventory82();summary.schema=BLUEPRINT_SCHEMA;summary.promptChars=blueprintPrompt('').length;
}
fs.writeFileSync(`${out}/${kind}-summary.json`,JSON.stringify(summary,null,2),{flag:'wx'});console.log(JSON.stringify(summary));if(summary.passed!==summary.cases)process.exitCode=1;
