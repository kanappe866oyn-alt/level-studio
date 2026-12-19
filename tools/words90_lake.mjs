// The new whole-town lake: real walking and surface swimming, no alternate water math.
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { inspectWater } from '../src/core/waterNavigation.js';
import { walkRooms } from './diorama_room_walk.mjs';
const out=process.env.OUT;if(!out)throw Error('OUT required');
const fd=fs.openSync(out,'wx'), rows=[];
const blueprint={mode:'free',theme:'forest_village',layout:'town',town:{whole:true,scale:'village',island:false,areas:[{name:'住宅地',kind:'homes',size:'medium',height:'level'}],links:[]},requirements:[{kind:'place',value:'lake',quote:'湖'},{kind:'place',value:'village',quote:'村'}]};
for(const reading of ['local','synthetic-ai'])for(let seed=1;seed<=10;seed++){
 const text=reading==='local'?'湖のほとりの村をまるごと歩く':'湖のほとりの村';
 const r=generateDiorama({text,mode:'free',seed,...(reading==='synthetic-ai'?{blueprint}:{})});
 const water=inspectWater(r.objects,{spacing:.5}), walk=walkRooms(r);
 const row={reading,text,seed,layout:r.report.layout,checks:r.report.checks,water,walk,ok:r.report.checks.every(c=>c.ok)&&water.ok&&walk.every(w=>w.ok)};
 rows.push(row);fs.writeSync(fd,JSON.stringify(row)+'\n');
 console.log(JSON.stringify({done:rows.length,reading,seed,ok:row.ok,samples:water.samples,trapped:water.volumes.reduce((n,v)=>n+v.trapped,0),reached:walk.filter(w=>w.ok).length,places:walk.length}));
}
fs.closeSync(fd);console.log(JSON.stringify({total:rows.length,passed:rows.filter(r=>r.ok).length,samples:rows.reduce((n,r)=>n+r.water.samples,0)}));process.exitCode=rows.every(r=>r.ok)?0:1;
