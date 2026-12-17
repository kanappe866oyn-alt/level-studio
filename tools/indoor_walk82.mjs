// Physical room/flow/course audit. Every run creates a NEW log.
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { readBlueprint } from '../src/diorama/ai.js';
import { ROOM_KINDS } from '../src/diorama/contents.js';
import { INDOOR_BUILDINGS, INDOOR_ROOMS, INDOOR_STYLES, INDOOR_HALL_IDS } from '../src/diorama/indoorCatalog.js';
import { walkRooms } from './diorama_room_walk.mjs';
import { walkNavSection } from './athletic_walk73.mjs';
import { walkFlow } from './flow_walk.mjs';
import { flowStateObjects } from '../src/diorama/flow.js';
const kind=process.argv[2]||'free',label=process.argv[3]||kind;
const dir='output/variety1000-1-indoor-2026-12-16/logs';
if(!/^[a-z0-9-]+$/.test(label))throw Error('new log label required');
const fd=fs.openSync(`${dir}/${label}.jsonl`,'wx'),jobs=[];
const selected=process.argv[4]&&process.argv[4]!=='all'?new Set(process.argv[4].split(',')):null;
const wide=process.argv.includes('--wide');
if(['free','fps','athletic','flow','gate','vertical','ai'].includes(kind)) for(const b of Object.values(INDOOR_BUILDINGS)) {
 if(selected&&!selected.has(b.id))continue;
 const n=wide||kind==='free'||kind==='vertical'?10:kind==='fps'||kind==='flow'||kind==='gate'?3:1;
 for(let variant=0;variant<(wide||kind==='free'?2:1);variant++)for(let seed=1;seed<=n;seed++) {
  const name=variant?b.words.at(-1):b.name;
  const mode=kind==='fps'?'fps':kind==='athletic'?'athletic':'free';
  const text=kind==='flow'?`${name}の中を探検して鍵を探して扉を開ける`:kind==='gate'?`${name}の中でスイッチで扉を開ける`:kind==='vertical'?`地下2階と屋上のある3階建ての${name}の中を歩く`:kind==='athletic'?(variant?`${name}の内部を、床に降りず家具を跳んで次の部屋へ進むアスレチック`:`${name}の中を家具を足場にして進むアスレチック`):kind==='fps'?(variant?`${name}の内部で、部屋と廊下を使う近距離のチーム戦`:`${name}の中で撃ち合うチーム戦`):variant?`${name}の内部をゆっくり見て回りたい。どの部屋へも入って探検する`:`${name}の中`;
  jobs.push({id:b.id,text,mode,seed,expected:b.id,...(kind==='ai'?{blueprint:readBlueprint({mode:'free',layout:'mansion',contents:{building:b.name,rooms:b.rooms.map(id=>({kind:ROOM_KINDS[id].name,count:1,name:ROOM_KINDS[id].name})),hall:ROOM_KINDS[b.hall].name}})}:{})});
 }
} else if(kind==='rooms'||kind==='halls') for(const id of kind==='rooms'?Object.keys(INDOOR_ROOMS):INDOOR_HALL_IDS) {
 if(selected&&!selected.has(id))continue;
 const room=INDOOR_ROOMS[id];
 for(const ai of [false,true])jobs.push({id,expectedRoom:id,text:`建物の中に${room.name}がある。部屋を見て回りたい`,mode:'free',seed:1,
 ...(ai?{blueprint:readBlueprint({mode:'free',layout:'mansion',contents:{rooms:[{kind:room.name,count:1,name:room.name}],...(kind==='halls'?{hall:room.name}:{})}})}:{})});
} else if(kind==='styles') for(const [id,s] of Object.entries(INDOOR_STYLES)) {
 jobs.push({id,expectedStyle:id,text:`建物の中。${s.name}で手術室と休憩室を歩く`,mode:'free',seed:1});
 jobs.push({id,expectedStyle:id,text:'建物の中の手術室を歩く',mode:'free',seed:1,blueprint:readBlueprint({mode:'free',layout:'mansion',contents:{interior:s.name,rooms:[{kind:'手術室',count:1,name:'手術室'}]}})});
} else throw Error('unknown audit group');
let bad=0,totalRooms=0;
for(const [i,request] of jobs.entries()) {
 const t=performance.now();let row;
 try {
  const r=generateDiorama(request),generatedMs=performance.now()-t;
  const open=new Set(r.objects.flatMap(o=>o.diorama?.flow?.id?[o.diorama.flow.id]:[]));
  const objects=flowStateObjects(r.objects,{open,doors:true,bridges:false});
  const rooms=request.mode==='athletic'?[]:walkRooms({...r,objects});
  const course=request.mode==='athletic'?r.plan.districts.slice(1).map(d=>({name:d.name,...walkNavSection(objects,{connect:true,indoor:true,p0:[r.report.playStart[0],r.report.playStart[2]],p1:[d.p[0],d.p[2]],h0:r.report.playStart[1],h1:d.p[1]})})):[];
  const tags=[...new Set(r.objects.flatMap(o=>o.diorama?.tags||[]))];
  const expectedEquipment=request.expectedRoom?INDOOR_ROOMS[request.expectedRoom].equipment:null;
  row={id:request.id,text:request.text,mode:request.mode,seed:request.seed,ai:!!request.blueprint,layout:r.report.layout,building:r.plan.floorGraph?.building||r.plan.indoorBuilding,
   generatedMs,totalMs:performance.now()-t,title:r.report.title,checks:r.report.checks.filter(c=>!c.ok),rooms:rooms.length,missed:rooms.filter(x=>!x.ok),course:course.filter(x=>!x.ok),courseTargets:course.length,
   flow:r.plan.flow?await walkFlow(r):null,flowMissing:(kind==='flow'||kind==='gate')&&!r.plan.flow,
   evidence:tags.filter(x=>INDOOR_ROOMS[x]||x.startsWith('equipment:')||x.startsWith('interior:')||x.startsWith('building-profile:')),
   expected:!request.expected||(r.plan.floorGraph?.building||r.plan.indoorBuilding)===request.expected,
   expectedRoom:!expectedEquipment||(tags.includes(request.expectedRoom)&&tags.includes(`equipment:${expectedEquipment}`)),
   expectedStyle:!request.expectedStyle||tags.includes(`interior:${request.expectedStyle}`),fidelity:r.report.fidelity};
  totalRooms+=rooms.length;
 } catch(e){row={id:request.id,text:request.text,mode:request.mode,seed:request.seed,error:e.stack};}
 const failed=row.error||row.checks?.length||row.missed?.length||row.course?.length||row.flow&&!row.flow.ok||row.flowMissing||!row.expected||!row.expectedRoom||!row.expectedStyle;
 if(failed)bad++;
 fs.writeSync(fd,JSON.stringify(row)+'\n');
 if(failed)console.log(JSON.stringify(row));else if((i+1)%10===0)console.log(`${label} ${i+1}/${jobs.length} bad=${bad} rooms=${totalRooms}`);
 await new Promise(resolve=>setImmediate(resolve));
}
fs.closeSync(fd);console.log(JSON.stringify({label,cases:jobs.length,bad,totalRooms}));process.exitCode=bad?1:0;
