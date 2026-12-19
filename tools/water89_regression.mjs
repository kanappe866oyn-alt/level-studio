import fs from 'node:fs';
import crypto from 'node:crypto';
import {generateDiorama} from '../src/diorama/generate.js';
import {generateDiorama as beforeGenerate} from '../output/water-5-course-2026-12-18/logs/baseline-source/src/diorama/generate.js';
import {SAME_CASES,fingerprint} from './same_shape_check.mjs';
import {waterNamedCourse,wantsCourseWater} from '../src/diorama/courseWaterIntent.js';
import {LAYOUTS} from '../src/diorama/layouts.js';
import {walkSections73} from './athletic_walk73.mjs';
import {walkConnections73} from './athletic_connections73.mjs';
import {walkRooms} from './diorama_room_walk.mjs';
import {WATER89_REGRESSION} from './water89_cases.mjs';
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const out=process.env.OUT;if(!out)throw Error('OUT required');
fs.writeFileSync(out,'',{flag:'wx'});
const summary={total:0,identical:0,intended:0,shapeOnly:0,walkPassed:0,sections:0,places:0,failed:[]};
const cases=[...SAME_CASES,...WATER89_REGRESSION.flatMap(([text,mode])=>Array.from({length:10},(_,i)=>[text,mode,i+1]))];
let caseIndex=0;
for(const [text,mode,seed] of cases){
 const shapeOnly=caseIndex++<SAME_CASES.length;
 const before=beforeGenerate({text,mode,seed}),after=generateDiorama({text,mode,seed});
 const objectsSame=hash(before.objects)===hash(after.objects),checksSame=JSON.stringify(before.report.checks)===JSON.stringify(after.report.checks);
 const f0=fingerprint(before),f1=fingerprint(after);
 const sameShape=['title','layout','shape','checks'].every(k=>f0[k]===f1[k]);
 const intended=mode==='athletic'&&(wantsCourseWater(text)||waterNamedCourse(LAYOUTS.athletic[before.report.layout]));
 let walk;
 if(shapeOnly) walk={method:'exact shape corpus',shapeOnly:true,missed:[]};
 else if(after.plan.underwater){const s=walkSections73(after);walk={method:'actual underwater route',sections:s.length,missed:s.filter(x=>!x.ok)};}
 else if(mode==='athletic'){const s=walkSections73(after);walk={sections:s.length,missed:s.filter(x=>!x.ok),connections:walkConnections73(after,s)};}
 else {const p=walkRooms(after);walk={places:p.length,missed:p.filter(x=>!x.ok)};}
 const walkOk=!walk.missed.length&&(!walk.connections||walk.connections.ok);
 const row={text,mode,seed,objectsSame,checksSame,sameShape,intended,before:f0,after:f1,walk,ok:((objectsSame&&checksSame&&sameShape)||intended)&&walkOk};
 fs.appendFileSync(out,JSON.stringify(row)+'\n');summary.total++;summary.identical+=+(objectsSame&&checksSame&&sameShape);summary.intended+=+intended;summary.shapeOnly+=+shapeOnly;summary.walkPassed+=+(!shapeOnly&&walkOk);summary.sections+=walk.sections||0;summary.places+=walk.places||walk.connections?.reached||0;
 if(!row.ok)summary.failed.push({text,mode,seed,objectsSame,checksSame,sameShape,walkOk});
 console.log(summary.total,text,seed,'same',objectsSame,checksSame,sameShape,'intended',intended,'walk',walkOk);
}
fs.writeFileSync(out+'.summary.json',JSON.stringify(summary,null,2),{flag:'wx'});
if(summary.failed.length)process.exitCode=1;
