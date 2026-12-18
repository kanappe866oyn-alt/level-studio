import fs from 'node:fs';
import {generateDiorama} from '../src/diorama/generate.js';
import {inspectWater} from '../src/core/waterNavigation.js';
import {walkRooms} from './diorama_room_walk.mjs';
import {WATER86_CASES} from './water86_cases.mjs';
const cases=process.env.WATER86_CASES ? JSON.parse(process.env.WATER86_CASES) : WATER86_CASES;
const out=process.env.OUT || 'output/water-2-free-2026-12-17/logs/water-walk.json';
const rows=[];
for(const [text,mode,seed] of cases) {
 const r=generateDiorama({text,mode,seed}),w=inspectWater(r.objects),dry=walkRooms(r);
 const row={text,mode,seed,layout:r.report.layout,checks:r.report.checks.filter(c=>!c.ok),water:w,dry:{areas:dry.length,walked:dry.filter(d=>d.ok).length,missed:dry.filter(d=>!d.ok)}};
 rows.push(row);fs.writeFileSync(out,JSON.stringify(rows,null,2));
 console.log(rows.length,text,seed,w.ok,w.waters,w.samples,w.swimSamples,w.trapped.length,w.routes.filter(r=>!r.ok).length,`${row.dry.walked}/${row.dry.areas}`,row.checks.map(c=>c.id).join(','));
}
if(rows.some(r=>!r.water.ok||r.checks.length||r.dry.missed.length||!r.water.waters||!r.water.swimSamples))process.exitCode=1;
