import fs from 'node:fs';
import {generateDiorama as before} from '../output/variety-2026-12-12/baseline/src/diorama/generate.js';
import {generateDiorama as after} from '../src/diorama/generate.js';
const cases=[['lake','湖のほとりの小さな村を散歩する','free',1],['shipyard','造船所の埠頭で撃ち合う','fps',1],['snowfair','雪祭りの広場を出発し、平均台と飛び石を渡って、休憩しながら少しずつ難しくなるコース','athletic',1]];
const label=process.argv[2];
const selected=process.argv[3]?.split(',');
for(const [id,text,mode,seed] of cases.filter(([id])=>!selected||selected.includes(id)))for(const [phase,engine] of (label?[[`after-${label}`,after]]:[['before',before],['after',after]])){
 const r=engine({text,mode,seed});
 fs.writeFileSync(`output/variety-2026-12-12/${phase}-picture-${id}.json`,JSON.stringify(r),{flag:'wx'});
 console.log(`${phase} ${id}: ${r.report.layout}`);
}
