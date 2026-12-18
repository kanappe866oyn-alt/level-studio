import fs from 'node:fs';
import assert from 'node:assert/strict';
import {generateDiorama} from '../src/diorama/generate.js';
import {generateDiorama as beforeGenerate} from '../output/water-3-athletic-2026-12-17/logs/baseline-source/src/diorama/generate.js';
import {walkSections73} from './athletic_walk73.mjs';
import {walkConnections73} from './athletic_connections73.mjs';
import {walkRooms} from './diorama_room_walk.mjs';
const texts=[['水の上の足場を渡るアスレチック','athletic'],['運河の上のジグザグのコース','athletic'],['いろんな仕掛けを渡るコース','athletic'],['運河と橋のある町で撃ち合い','fps'],['湖のほとりの小さな村','free'],['港と砂浜と灯台の岬と裏山がある小さな島をまるごと','free']];
const rows=[];
for(const [text,mode] of texts)for(let seed=1;seed<=10;seed++){
 const before=beforeGenerate({text,mode,seed}),after=generateDiorama({text,mode,seed});
 assert.deepEqual(after.objects,before.objects,`${text} ${seed}: identical geometry and colliders`);
 assert.deepEqual(after.report.checks,before.report.checks);
 let walked;
 if(mode==='athletic'){const sections=walkSections73(after);walked={sections:sections.length,missed:sections.filter(s=>!s.ok),connections:walkConnections73(after,sections)};}
 else{const points=walkRooms(after);walked={points:points.length,missed:points.filter(p=>!p.ok)};}
 const row={text,mode,seed,identical:true,walked,ok:!walked.missed.length&&(!walked.connections||walked.connections.ok)};
 rows.push(row);fs.writeFileSync('output/water-3-athletic-2026-12-17/logs/unchanged-modes.json',JSON.stringify(rows,null,2));console.log(rows.length,mode,seed,row.ok);
}
if(rows.some(r=>!r.ok))process.exitCode=1;
