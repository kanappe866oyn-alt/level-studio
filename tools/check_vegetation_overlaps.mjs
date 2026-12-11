import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join,basename,dirname} from 'node:path';
import {performance} from 'node:perf_hooks';
import {inspectCollisions} from '../src/core/rules.js';
import {fitObjectClearance} from '../src/core/assemblyClearance.js';
import {inspectNativeModelPlacement} from '../src/core/nativeModelPlacement.js';
import {isSoftVegetation} from '../src/core/vegetationOverlap.js';
// Reads every recorded project (no AI call, nothing saved back) and reports how plants and trees fare in the overlap review
// and in the ordinary-path clearance fit: which candidates are checked against real surfaces, which the fit clears.
async function* projects(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())yield* projects(p);else if(e.name==='project.json')yield p;}}
const isVegetation=o=>['plant','tree'].includes(o?.role);
const result={projects:0,candidates:{model:0,bounds:0},afterFit:{model:0,bounds:0},plantAndTreePairs:{model:0,boundsCurrentFormat:0,boundsOldFormat:0},foliageMoves:[],maxFitMs:0,placementIssuesAdded:0};
for await(const path of projects('output')){
 let project;try{project=JSON.parse(await readFile(path,'utf8'));}catch{continue;}
 if(!Array.isArray(project.objects))continue;
 result.projects++;
 const byId=new Map(project.objects.map(o=>[o.id,o])),review=inspectCollisions(project.objects);
 for(const pair of review.pairs){
  result.candidates[pair.method]++;
  const objects=pair.ids.map(id=>byId.get(id)),veg=objects.filter(isVegetation);
  if(!veg.length)continue;
  if(pair.method==='model')result.plantAndTreePairs.model++;
  else if(veg.every(isSoftVegetation))result.plantAndTreePairs.boundsCurrentFormat++;
  else result.plantAndTreePairs.boundsOldFormat++;
 }
 const start=performance.now(),fit=fitObjectClearance(project.objects,{request:''});result.maxFitMs=Math.max(result.maxFitMs,performance.now()-start);
 const moved=new Map(fit.moves.map(m=>[m.id,m.after])),next=project.objects.map(o=>moved.has(o.id)?{...o,pos:moved.get(o.id)}:o);
 for(const pair of inspectCollisions(next).pairs)result.afterFit[pair.method]++;
 result.placementIssuesAdded+=Math.max(0,inspectNativeModelPlacement(next).length-inspectNativeModelPlacement(project.objects).length);
 for(const m of fit.moves.filter(m=>isVegetation(m.object)))result.foliageMoves.push({project:basename(dirname(path)),id:m.id,metres:+m.distance.toFixed(2),against:m.against});
}
result.maxFitMs=Math.round(result.maxFitMs);
await writeFile('output/native-overlaps/vegetation-overlaps.json',JSON.stringify(result,null,2));
console.log(JSON.stringify({...result,foliageMoves:result.foliageMoves.length,maxMetres:Math.max(0,...result.foliageMoves.map(m=>m.metres))}));
