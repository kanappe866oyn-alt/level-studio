import fs from 'node:fs';
import { INDOOR_HALL_IDS, INDOOR_ROOMS } from '../src/diorama/indoorCatalog.js';
import { readContents } from '../src/diorama/contents.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { walkRooms } from './diorama_room_walk.mjs';
const rows=[];
for(const id of INDOOR_HALL_IDS)for(const ai of [false,true]) {
 const name=INDOOR_ROOMS[id].name,text=`建物の中に${name}がある。部屋を見て回りたい`;
 const req={text,mode:'free',seed:1,...(ai?{blueprint:{mode:'free',layout:'mansion',contents:readContents({hall:name,rooms:[{kind:name,count:1,name}]})}}:{})};
 const r=generateDiorama(req),walk=walkRooms(r);
 rows.push({id,text,ai,centralKinds:r.plan.floorGraph.rooms.filter(x=>x.role==='hall').map(x=>x.kind),checks:r.report.checks.filter(c=>!c.ok),missed:walk.filter(x=>!x.ok),rooms:walk.length});
}
fs.writeFileSync('output/variety1000-1-indoor-2026-12-16/logs/hall-centres-final.json',JSON.stringify(rows,null,2),{flag:'wx'});
const bad=rows.filter(r=>!r.centralKinds.includes(r.id)||r.checks.length||r.missed.length);console.log(JSON.stringify({cases:rows.length,bad}));process.exitCode=bad.length?1:0;
