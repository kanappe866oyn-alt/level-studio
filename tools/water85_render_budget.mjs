// Structural rendering budget, NOT a GPU frame-time measurement.
import fs from 'node:fs';
import { WATER85_CASES } from './water85_cases.mjs';
const root='../output/water-1-look-2026-12-17/logs/baseline-source/src/';
const beforeGen=await import(root+'diorama/generate.js'),beforeRender=await import(root+'diorama/render/geometry.js');
const afterGen=await import('../src/diorama/generate.js'),afterRender=await import('../src/diorama/render/geometry.js');
const cases=[...WATER85_CASES,['canal-course','運河の上のジグザグのコース','athletic'],['syrup-course','お菓子の国のジグザグのコース','athletic']];
const budget=(r,render)=>{
 let groups=0,triangles=0;
 for(const o of r.objects){
  if(!o.diorama?.parts)continue;
  const parts=new Map();
  for(const p of o.diorama.parts){const a=p.a??'still';if(!parts.has(a))parts.set(a,[]);parts.get(a).push(p);}
  for(const partGroup of parts.values())for(const m of render.mergeParts(partGroup)){
   groups++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;m.geometry.dispose();
  }
 }
 return {groups,triangles};
};
const rows=[];
for(const [id,text,mode] of cases){
 const request={text,mode,seed:7};
 rows.push({id,text,mode,seed:7,before:budget(beforeGen.generateDiorama(request),beforeRender),after:budget(afterGen.generateDiorama(request),afterRender)});
 console.log(id,rows.at(-1));
}
const label=process.argv[2]||'render-budget';
if(!/^[a-z0-9-]+$/.test(label))throw new Error('Invalid record name');
fs.writeFileSync(`output/water-1-look-2026-12-17/logs/${label}.json`,JSON.stringify({note:'Node structural counts only; frame time not measured',rows},null,2),{flag:'wx'});
