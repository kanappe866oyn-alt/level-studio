// Node CPU/geometry supplement. This does not measure a rendered frame.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {generateDiorama as beforeGenerate} from '../output/water-5-course-2026-12-18/logs/baseline-source/src/diorama/generate.js';
import {generateDiorama} from '../src/diorama/generate.js';
import {BLUEPRINT_SCHEMA as beforeSchema,blueprintPrompt as beforePrompt} from '../output/water-5-course-2026-12-18/logs/baseline-source/src/diorama/ai.js';
import {BLUEPRINT_SCHEMA,blueprintPrompt} from '../src/diorama/ai.js';
import {createSpatialWorld} from '../src/core/spatialGeometry.js';
import {advanceWalker} from '../src/core/walkingPhysics.js';
import {mergeParts} from '../src/diorama/render/geometry.js';
import {LAYOUTS} from '../src/diorama/layouts.js';
import {waterNamedCourse} from '../src/diorama/courseWaterIntent.js';
const root='output/water-5-course-2026-12-18/logs';
const proof=process.env.PROOF||'tested-source';
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
const own=['src/diorama/ai.js','src/diorama/aiPromptPack.js','src/diorama/courseWaterIntent.js','src/diorama/fidelity.js','src/diorama/generate.js','src/diorama/plans/assembled.js','src/diorama/plans/course.js','src/diorama/stage.js','src/diorama/terrain.js','tests/water89.test.mjs'];
if(process.argv[2]==='freeze') {
  fs.writeFileSync(`${root}/${proof}.json`,JSON.stringify({at:new Date().toISOString(),files:Object.fromEntries(own.map(p=>[p,hash(fs.readFileSync(p))]))},null,2),{flag:'wx'});
} else if(process.argv[2]==='verify') {
  const before=JSON.parse(fs.readFileSync(`${root}/${proof}.json`));
  const changes=own.filter(p=>hash(fs.readFileSync(p))!==before.files[p]);
  fs.writeFileSync(`${root}/${proof}-verification.json`,JSON.stringify({at:new Date().toISOString(),checked:own.length,changes},null,2),{flag:'wx'});
  if(changes.length)process.exitCode=1;
} else {
  const rows=[];
  for(const [text,mode,layout] of [
    ['水の上を跳んで渡るコース','athletic'],['運河の上のジグザグのコース','athletic'],['蓮池の飛び石','athletic'],['海上油田','athletic'],
    ['お菓子の国の水の上を跳んで渡るコース','athletic'],['水の上を渡り、途中で潜るコース','athletic'],['森の中のアスレチック','athletic'],['湖のほとりの小さな村','free'],['川を挟んで撃ち合う','fps'],
  ]) {
    const row={text,mode,seed:7};
    for(const [side,generate] of [['before',beforeGenerate],['after',generateDiorama]]) {
      const r=generate({text,mode,layout,seed:7}),w=createSpatialWorld(r.objects,{swimming:mode==='free'?true:mode==='athletic'?'dive':false}),p=r.report.playStart;
      let s={x:p[0],y:p[1],z:p[2],vy:0};const times=[];
      for(let i=0;i<12600;i++) {const t=performance.now();s=advanceWalker(w,s,0,0,1/60);w.dangerous(s.x,s.z,s.y);if(i>=600)times.push(performance.now()-t);}
      times.sort((a,b)=>a-b);let groups=0,triangles=0,animations=0;
      for(const o of r.objects) {
        const parts=new Map();animations+=o.diorama?.anims?.length||0;
        for(const p of o.diorama?.parts||[]) {const a=p.a??'still';if(!parts.has(a))parts.set(a,[]);parts.get(a).push(p);}
        for(const ps of parts.values())for(const m of mergeParts(ps)) {groups++;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;m.geometry.dispose();}
      }
      row[side]={layout:r.report.layout,meanMs:times.reduce((a,b)=>a+b,0)/times.length,p95Ms:times[Math.floor(times.length*.95)],samples:times.length,groups,triangles,animations};
    }
    rows.push(row);console.log(text,JSON.stringify(row));
  }
  fs.writeFileSync(`${root}/cpu-and-geometry.json`,JSON.stringify({scope:'CPU movement and primitive geometry only; no renderer, GPU, React, input or model substitution',rows},null,2),{flag:'wx'});
  const named=Object.entries(LAYOUTS.athletic).filter(([,d])=>/水|川|池|湖|沼|海|滝|河口|運河|港|蓮|湾|湿地|入り江|潮|堤防/.test([d.name,...d.words].join(' '))).map(([id,d])=>({id,name:d.name,water:waterNamedCourse(d),...(waterNamedCourse(d)?{}:{reason:/宇宙港/.test(d.name)?'宇宙船の発着場':'水が枯れた川'})}));
  fs.writeFileSync(`${root}/schema-and-type-audit.json`,JSON.stringify({schemaEqual:JSON.stringify(beforeSchema)===JSON.stringify(BLUEPRINT_SCHEMA),schemaChars:JSON.stringify(BLUEPRINT_SCHEMA).length,promptBefore:beforePrompt('例',{mode:'athletic'}).length,promptAfter:blueprintPrompt('例',{mode:'athletic'}).length,named},null,2),{flag:'wx'});
}
