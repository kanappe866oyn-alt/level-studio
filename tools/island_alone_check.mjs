// (2026-12-22, docs chapter 92) An island said alone (「無人島から脱出する」「南の島を冒険する」「灯台のある小さな島」) is the
// island of chapter 66, not the lake town: for each sentence and seed, the type, the headline, the areas, the checks, the
// walk from the start to every area (tools/town_walk.mjs, the test play's own walking) and the outline in numbers
// (tools/island_shape_check.mjs outline). OUT=<file.json> node tools/island_alone_check.mjs
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { walkTown } from './town_walk.mjs';
import { outline } from './island_shape_check.mjs';

export const ALONE_CASES = ['無人島から脱出する', '南の島を冒険する', '灯台のある小さな島', '島を探検する', '孤島で宝探し'];
const SEEDS = process.env.SEEDS ? JSON.parse(process.env.SEEDS) : [1, 2, 3, 7, 12, 2201];
const out = [];
for (const text of ALONE_CASES) for (const seed of SEEDS) {
  const t0 = Date.now();
  const r = generateDiorama({ text, mode: 'free', seed });
  const ms = Date.now() - t0;
  const w = await walkTown(text, 'free', seed);
  const row = { text, seed, layout: r.report.layout, title: r.report.title, areas: (r.plan.town?.areas || []).map(a => a.name), ms,
    failed: r.report.checks.filter(c => !c.ok).map(c => `${c.id}:${c.detail}`), walked: `${w.walked}/${w.areas}`, missed: w.missed, outline: outline(r) };
  out.push(row);
  console.log(`${text} ${seed}: ${row.layout} 「${row.title}」 ${row.areas.join('・')} ${ms}ms walk ${row.walked} failed ${row.failed.length} fill ${row.outline?.fill}`);
}
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
const bad = out.filter(r => r.layout !== 'town' || r.failed.length || r.missed.length);
console.log(bad.length ? `NOT OK: ${bad.length}` : `all ${out.length} ok`);
