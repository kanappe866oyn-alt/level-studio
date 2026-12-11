// Why each build is a type or an assembled skeleton (2026-11-23, docs chapter 47, the check before any change): for the 75
// requests (tools/diorama_skeleton_prompts.mjs), the first build's reason (report.build.why) and what press 1 of
// 「別の配置で作る」 builds, with the local reading and with the saved AI readings (0 AI calls).
//   node tools/diorama_press_why.mjs   (BP=<blueprints.json>  R=ai,local)
import fs from 'node:fs';
import { SKELETON_PROMPTS } from './diorama_skeleton_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import * as seeds from '../src/diorama/seeds.js';
const bp = JSON.parse(fs.readFileSync(process.env.BP || 'output/skeleton-2026-11-18/stage2-ai/blueprints.json', 'utf8'));
const ps = () => { const o=[seeds.measuringSeed(0)]; for(let i=1;i<5;i++) o.push(seeds.editorSeed({variation:true, previousSeed:o[i-1]})); return o; };
const tally = {};
for (const p of SKELETON_PROMPTS) for (const reading of (process.env.R||'ai,local').split(',')) {
  const b = reading==='ai'?bp[p.id]:null; if (reading==='ai'&&!b) continue;
  const s = ps(); const r1 = generateDiorama({ text:p.text, mode:p.intent, ...(b?{blueprint:b}:{}), seed:s[1], vary:1 });
  const r0 = generateDiorama({ text:p.text, mode:p.intent, ...(b?{blueprint:b}:{}), seed:s[0] });
  const k = `${reading} first:${r0.report.build.why} press:${r1.report.build.kind}`;
  tally[k] = (tally[k]||[]); tally[k].push(p.id);
}
for (const [k,v] of Object.entries(tally).sort()) console.log(k, v.length, v.join(','));
