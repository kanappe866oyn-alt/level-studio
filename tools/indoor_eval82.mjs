// Chapter 82: offline measurements, exclusive new logs, same inputs before and after.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
export const RECORD82 = 'output/variety1000-1-indoor-2026-12-16';
export const TEXTS82 = [
 'ホテルの中', '空港の中を歩く', 'ショッピングモールの中を見て回りたい', '地下鉄の駅の中',
 '体育館の中を探検', '劇場の中を歩きたい', '映画館の中', '研究所の中を調べる',
 '刑務所の中を探検する', '船の中を歩く', '病院の手術室を見たい', '裁判所の中',
 '銀行の中を歩く', 'ゲームセンターの中', 'ボウリング場の中を歩きたい', '温泉旅館の中を探検',
 '忍者屋敷の中', '幽霊屋敷の中を歩く', '宇宙船の中', '潜水艦の中を探検する',
 'ピラミッドの中', '地下迷宮の中を探検', '大聖堂の中', '工場の生産ラインを見て回りたい',
 'データセンターの中', '動物病院の中', '消防署の中', '警察署の中を歩く',
 'コンビニの中', 'スーパーの中を歩く', '学校の体育館と音楽室を見て回りたい', '水族館の中',
 'ホテルの中で撃ち合う', '空港の中でチーム戦', '病院の手術室で近距離戦', '銀行の中でスイッチで扉を開ける',
 '宇宙船の中を家具を足場にして進むアスレチック', '忍者屋敷の中を部屋を順番に抜けるアスレチック',
 '大きな建物の中をゆっくり見たい。待つところと食べるところがあって、奥へ行くと何かありそう',
 '地下2階と屋上のある3階建てのホテルの中。鍵を探して扉を開ける',
];
const load = (root, p) => import(pathToFileURL(path.resolve(root, p)).href);
export async function inventory82(root = '.') {
 const underwater=await load(root,'src/diorama/underwaterCatalog.js').catch(()=>null);
 const [themes, layouts, skeleton, course, rules, contents, flow, mechanics] = await Promise.all([
  'themes','layouts','skeleton','plans/course','buildingRules','contents','flow','mechanics',
 ].map(p => load(root, `src/diorama/${p}.js`)));
 // Modules are course elements counted above; do not count them twice as mechanics.
 // A mechanic is an independently requested rule of play (flow or PLAY_MECHANICS), not
 // an animation name, key/door part, colour, parameter, or combination of existing rules.
 const ids = [...Object.keys(flow.FLOW_KINDS).map(x => `flow:${x}`), ...Object.keys(mechanics.PLAY_MECHANICS).map(x => `play:${x}`)];
 const counts = { themes: Object.keys(themes.THEMES).length,
  free: Object.keys(layouts.LAYOUTS.free).length, fps: Object.keys(layouts.LAYOUTS.fps).length, athletic: Object.keys(layouts.LAYOUTS.athletic).length,
  skeletons: skeleton.SHAPES.filter(x => x !== 'auto').length, modules: Object.keys(course.MODULES).length,
  courseShapes: Object.keys(course.COURSE_SHAPES).length, buildings: rules.BUILDING_KIND_IDS.length,
  rooms: Object.keys(contents.ROOM_KINDS).length, interiors: Object.keys(contents.INTERIORS).length,
  halls: Object.keys(contents.HALL_KINDS).length, looks: Object.keys(rules.BUILDING_LOOKS).length, mechanics: ids.length,
  ...(underwater?{underwaterWorlds:Object.keys(underwater.UNDERWATER_WORLDS).length,underwaterShapes:Object.keys(underwater.UNDERWATER_SHAPES).length}:{}) };
 return { counts, total: Object.values(counts).reduce((a,b) => a+b,0), mechanicIds: ids,
  buildings: rules.BUILDING_KIND_IDS, rooms: Object.keys(contents.ROOM_KINDS), interiors: Object.keys(contents.INTERIORS), halls: Object.keys(contents.HALL_KINDS), looks: Object.keys(rules.BUILDING_LOOKS) };
}
if (process.argv[1]?.endsWith('indoor_eval82.mjs')) {
 const phase = process.argv[2], root = process.argv[3] || '.';
 if (!/^(before|after)[a-z0-9-]*$/.test(phase)) throw Error('new before/after label required');
 const save = (name,v) => fs.writeFileSync(`${RECORD82}/logs/${phase}-${name}.json`,JSON.stringify(v,null,2),{flag:'wx'});
 const {generateDiorama} = await load(root,'src/diorama/generate.js');
 const {interpretRequest} = await load(root,'src/diorama/interpret.js');
 const {stageFingerprint,stageSimilarity} = await load(root,'src/diorama/novelty.js');
 const {contentsPrompt,CONTENTS_SCHEMA} = await load(root,'src/diorama/contents.js');
 const {walkRooms} = await import('./diorama_room_walk.mjs');
 save('inventory',await inventory82(root));
 save('prompt-size',{chars:contentsPrompt().length,schemaChars:JSON.stringify(CONTENTS_SCHEMA).length});
 const fd=fs.openSync(`${RECORD82}/logs/${phase}-readings.jsonl`,'wx');
 for (const [i,text] of TEXTS82.entries()) {
  const mode=i===32||i===33||i===34?'fps':i===36||i===37?'athletic':'free';
  const t=performance.now(), r=generateDiorama({text,mode,seed:1}), ms=performance.now()-t;
  const walked=mode==='athletic'?[]:walkRooms(r);
  const row={id:i+1,text,mode,seed:1,ms,reading:interpretRequest(text,mode),title:r.report.title,layout:r.report.layout,building:r.plan.floorGraph?.building,
   contents:r.report.contents,fidelity:r.report.fidelity,checks:r.report.checks.filter(c=>!c.ok),rooms:walked.length,missed:walked.filter(x=>!x.ok)};
  fs.writeSync(fd,JSON.stringify(row)+'\n');
  if([0,10,18,32].includes(i)) save(`stage-${i+1}`,r);
  console.log(`${phase} ${i+1}/40 ${row.layout} ${row.building||'-'} ${Math.round(ms)}ms bad=${row.checks.length}/${row.missed.length}`);
 }
 fs.closeSync(fd);
 const reps=[];
 for(const text of [TEXTS82[0],TEXTS82[6],TEXTS82[10],TEXTS82[18]]) {
  const prints=[],times=[];let similar=0,sum=0,pairs=0;
  for(let seed=1;seed<=10;seed++) {const t=performance.now(),r=generateDiorama({text,mode:'free',seed}),fp=stageFingerprint(r);times.push(performance.now()-t);for(const p of prints){const s=stageSimilarity(p,fp);sum+=s;pairs++;if(s>=.7)similar++;}prints.push(fp);}
  reps.push({text,times,meanMs:times.reduce((a,b)=>a+b,0)/times.length,meanSimilarity:sum/pairs,similar,pairs});
 }
 save('repeats',reps);
}
