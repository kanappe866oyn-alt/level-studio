import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { OUTDOOR_WORLDS } from '../src/diorama/outdoorCatalog.js';
import { RECORD83 } from './outdoor_eval83.mjs';
const label=process.argv[2]||'quality';
if(!/^[a-z0-9-]+$/.test(label))throw Error('new label required');
const fd=fs.openSync(`${RECORD83}/logs/${label}.jsonl`,'wx');let bad=0;
for(const mode of ['free','fps','athletic'])for(const themeId of Object.keys(OUTDOOR_WORLDS)){
 const r=generateDiorama({text:'確認',mode,themeId});
 const row={mode,themeId,seed:r.report.seed,layout:r.report.layout,checks:r.report.checks.filter(c=>!c.ok),repairs:r.report.repairs};
 fs.writeSync(fd,JSON.stringify(row)+'\n');
 if(row.checks.length||row.repairs.length){bad++;console.log(row);}
}
fs.closeSync(fd);console.log(JSON.stringify({label,cases:216,bad}));process.exitCode=bad?1:0;
