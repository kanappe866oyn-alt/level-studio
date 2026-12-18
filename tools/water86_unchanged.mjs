import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const root='output/water-2-free-2026-12-17/logs';
const before=await import(pathToFileURL(path.resolve(root,'baseline-source/src/diorama/generate.js')));
const after=await import('../src/diorama/generate.js');
const hash=r=>createHash('sha256').update(JSON.stringify(r.objects)).digest('hex');
const rows=[];
for(const [text,mode] of [['川と橋を挟んで撃ち合う','fps'],['水門のある港で撃ち合う','fps'],['水の上のジグザグのコース','athletic'],['運河の上のジグザグのコース','athletic'],['おもちゃ工場の湖を散策','free'],['溶岩の湖を散策','free']])for(let seed=1;seed<=10;seed++) {
 const request={text,mode,seed},a=before.generateDiorama(request),b=after.generateDiorama(request);
 rows.push({text,mode,seed,sameObjects:hash(a)===hash(b),sameChecks:JSON.stringify(a.report.checks)===JSON.stringify(b.report.checks)});
 console.log(text,mode,seed,rows.at(-1).sameObjects,rows.at(-1).sameChecks);
}
fs.writeFileSync(`${root}/unchanged-modes.json`,JSON.stringify(rows,null,2),{flag:'wx'});
if(rows.some(r=>!r.sameObjects||!r.sameChecks))process.exitCode=1;
