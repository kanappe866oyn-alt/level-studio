import fs from 'node:fs';
import crypto from 'node:crypto';
import { generateDiorama } from '../src/diorama/generate.js';
import { generateDiorama as before } from '../output/final-words-2026-12-18/logs/baseline-source/src/diorama/generate.js';
import { SAME_CASES, fingerprint } from './same_shape_check.mjs';
import { CASES90 } from './words90_eval_cases.mjs';
const out=process.env.OUT;if(!out)throw Error('OUT required');
const rows=[],fd=fs.openSync(out,'wx');
const geometry=r=>crypto.createHash('sha256').update(JSON.stringify(r.objects.map(o=>({role:o.role,type:o.type,pos:o.pos,size:o.size,rot:o.rot,color:o.color,kind:o.diorama?.kind,parts:o.diorama?.parts,colliders:o.diorama?.colliders,hazards:o.diorama?.hazards,anims:o.diorama?.anims,models:o.diorama?.models})))).digest('hex');
// Names are intentionally changed; the standard tool still compares layout, bounds and check outcomes.
const standard=r=>fingerprint({...r,objects:r.objects.map(o=>({...o,name:''}))});
const jobs=[...SAME_CASES,...Object.entries(CASES90).flatMap(([mode,texts])=>texts.filter(text=>!text.includes('沈没船')).map(text=>[text,mode,1]))];
for(const [i,[text,mode,seed]]of jobs.entries()){
 const a=before({text,mode,seed}),b=generateDiorama({text,mode,seed});
 const row={text,mode,seed,before:standard(a),after:standard(b),geometryBefore:geometry(a),geometryAfter:geometry(b)};
 row.same=JSON.stringify(row.before)===JSON.stringify(row.after)&&row.geometryBefore===row.geometryAfter;
 row.expectedChange=text==='学校の中のアスレチック'&&mode==='athletic'&&b.report.layout==='rooms'&&b.report.checks.every(c=>c.ok)&&b.objects.some(o=>o.name.includes('教室'));
 row.ok=row.same||row.expectedChange;
 rows.push(row);fs.writeSync(fd,JSON.stringify(row)+'\n');
 if((i+1)%10===0||!row.ok)console.log(JSON.stringify({done:i+1,total:jobs.length,bad:rows.filter(r=>!r.ok).length,...(!row.ok?row:{})}));
}
fs.closeSync(fd);console.log(JSON.stringify({total:rows.length,passed:rows.filter(r=>r.ok).length,same:rows.filter(r=>r.same).length,expectedChanges:rows.filter(r=>!r.same&&r.expectedChange).length}));process.exitCode=rows.every(r=>r.ok)?0:1;
