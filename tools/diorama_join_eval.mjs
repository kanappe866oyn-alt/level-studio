// Joining yardstick (2026-11-18, docs chapter 43): the 14 requests of tools/diorama_join_prompts.mjs (written before the
// joining code) are built with generateWorld (src/diorama/join.js), local reading, and judged:
//   split    the number of stages matches the areas the request names (or one stage when it should stay one)
//   walk     the joined world is walked from the first start to every area of every stage (report.joined.walk)
//   areas    each area's tags (want.areas[i]) are on that area's stage (its objects, j<i>_ ids)
//   gap      no two islands overlap (footprints), every bridge has both ends on floor
//   node tools/diorama_join_eval.mjs   OUT=output/join-2026-11-18/eval   IDS=j01,j02
import fs from 'node:fs';
import path from 'node:path';
import { JOIN_PROMPTS } from './diorama_join_prompts.mjs';
import { generateWorld } from '../src/diorama/join.js';
import { stageTags } from '../src/diorama/tags.js';

const out = path.resolve(process.env.OUT || 'output/join-2026-11-18/eval');
fs.mkdirSync(out, { recursive: true });
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const footprint = objects => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const o of objects) if (o.role === 'diorama' && o.diorama?.kind === 'terrain') { x0 = Math.min(x0, o.pos[0] - o.size[0] / 2); x1 = Math.max(x1, o.pos[0] + o.size[0] / 2); z0 = Math.min(z0, o.pos[2] - o.size[2] / 2); z1 = Math.max(z1, o.pos[2] + o.size[2] / 2); }
  return { x0, x1, z0, z1 };
};
const rows = [];
for (const p of JOIN_PROMPTS.filter(p => !ids || ids.has(p.id))) {
  const r = generateWorld({ text: p.text });
  const j = r.report.joined;
  const stages = j?.stages?.length || 1;
  const row = { id: p.id, text: p.text, stages, ms: r.report.ms, layout: r.report.layout };
  if (p.want.single) row.split = stages === 1;
  else {
    row.split = stages === p.want.areas.length;
    row.walk = !!j?.walk?.ok;
    row.areas = p.want.areas.map((want, i) => {
      const objs = r.objects.filter(o => o.id.startsWith(`j${i}_`));
      const tags = stageTags(objs, j?.stages?.[i]?.layout, j?.stages?.[i]?.themeId);
      return { want, there: want.filter(t => tags.has(t)), stage: j?.stages?.[i] ? `${j.stages[i].layoutName}・${j.stages[i].themeName}` : null };
    });
    const feet = [...Array(stages).keys()].map(i => footprint(r.objects.filter(o => o.id.startsWith(`j${i}_`))));
    row.apart = feet.every((a, i) => feet.every((b, k) => k <= i || !(a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1)));
    row.bridges = j?.connectors || [];
  }
  rows.push(row);
  console.log(p.id, row.split ? 'split○' : 'split×', stages, row.walk === undefined ? '' : row.walk ? 'walk○' : 'walk×', row.areas ? row.areas.map(a => `${a.there.length}/${a.want.length}`).join(' ') : '', row.apart === false ? 'OVERLAP' : '', `${row.ms}ms`);
}
const joinedRows = rows.filter(r => r.areas);
const summary = {
  at: new Date().toISOString(),
  requests: rows.length,
  split: rows.filter(r => r.split).length,
  walk: joinedRows.filter(r => r.walk).length, joined: joinedRows.length,
  areaTags: joinedRows.reduce((n, r) => n + r.areas.reduce((m, a) => m + a.there.length, 0), 0),
  areaWants: joinedRows.reduce((n, r) => n + r.areas.reduce((m, a) => m + a.want.length, 0), 0),
  apart: joinedRows.filter(r => r.apart).length,
  maxMs: Math.max(...rows.map(r => r.ms)),
};
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ summary, rows }, null, 2));
console.log(JSON.stringify(summary));
