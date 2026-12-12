// Same process, paired timings. No network and no overwrite of prior logs.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { REPS75 } from './variety_eval75.mjs';
import { measuringSeed } from '../src/diorama/seeds.js';
const load=(root,p)=>import(pathToFileURL(path.resolve(root,p)).href);
const label=process.argv[2]||'timing-paired1';
const fd=fs.openSync(`output/variety-2026-12-12/logs/${label}.jsonl`,'wx');
if(process.argv[3]==='graph-equivalence'){
 const before=await load('output/variety-2026-12-12/baseline','src/diorama/validate.js');
 const after=await load('.','src/diorama/validate.js');
 for(const mode of ['free','fps','athletic']){
  const r=JSON.parse(fs.readFileSync(`output/variety-2026-12-12/before-${mode}.json`,'utf8'));
  const a=before.buildNavigation(r.objects,{athletic:mode==='athletic'}),b=after.buildNavigation(r.objects,{athletic:mode==='athletic'});
  assert.deepEqual(b.nodes,a.nodes);
  let edges=0;
  for(let i=0;i<a.nodes.length;i++){const old=a.neighbours(i);assert.deepEqual(b.neighbours(i),old);edges+=old.length;}
  fs.writeSync(fd,JSON.stringify({mode,equal:true,nodes:a.nodes.length,edges})+'\n');console.log(`${mode}: ${a.nodes.length} nodes, ${edges} edges, identical`);
 }
}else if(process.argv[3]==='equivalence'){
 const before=await load('output/variety-2026-12-12/baseline','src/diorama/sightlines.js');
 const after=await load('.','src/diorama/sightlines.js');
 for(const mode of ['free','fps','athletic']){
  const r=JSON.parse(fs.readFileSync(`output/variety-2026-12-12/before-${mode}.json`,'utf8'));
  const a=before.analyzeSightlines(r.objects,r.plan),b=after.analyzeSightlines(r.objects,r.plan);
  delete a.summary.ms;delete b.summary.ms;assert.deepEqual(b,a);
  fs.writeSync(fd,JSON.stringify({mode,equal:true,spots:a.cells.length,summary:a.summary})+'\n');
 }
}else{
 const engines={pre73:await load('output/variety-2026-12-10/baseline-source','src/diorama/generate.js'),
  before:await load('output/variety-2026-12-12/baseline','src/diorama/generate.js'),after:await load('.','src/diorama/generate.js')};
 const count=Number(process.argv[3]||10);
 for(const [mode,texts] of Object.entries(REPS75)){if(process.argv[4]&&process.argv[4]!==mode)continue;for(const text of texts.slice(0,2))for(let i=1;i<=count;i++){
  const request={text,mode,seed:measuringSeed(i)};
  const row={...request};
  for(const side of i%2?['pre73','before','after']:['after','before','pre73']){
   const t=performance.now(),r=engines[side].generateDiorama(request);
   row[side]={ms:performance.now()-t,checks:r.report.checks.filter(c=>!c.ok),timings:r.report.timings};
  }
  fs.writeSync(fd,JSON.stringify(row)+'\n');console.log(`${label}: ${mode} ${i}/${count}`);
 }}
}
fs.closeSync(fd);
