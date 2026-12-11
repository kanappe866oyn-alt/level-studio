// Stage-7 yardstick (2026-11-16): the gate record (report.gates, src/diorama/gates.js) for the 12 stage-7 requests and
// for every type of every mode (one build each, canal_city world, seed 7): an entrance and an exit, each with a point on
// standable floor, a unit facing, a height equal to the floor there, a width across the facing of at least 1.0 m (one
// walker passes) and the nearest island edge.
//   node tools/diorama_gates_eval.mjs   OUT=output/stage7-2026-11-16/gates.json
import fs from 'node:fs';
import path from 'node:path';
import { STAGE7_PROMPTS } from './diorama_stage7_prompts.mjs';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';

export function checkGates(r) {
  const g = r.report.gates;
  const problems = [];
  if (!g || !g.entrances?.length || !g.exits?.length) return ['no gates'];
  const world = createSpatialWorld(r.objects);
  for (const x of [...g.entrances, ...g.exits]) {
    if (!x.p?.every(Number.isFinite)) problems.push(`${x.id}: point`);
    if (Math.abs(Math.hypot(...x.facing) - 1) > 0.02) problems.push(`${x.id}: facing ${x.facing}`);
    const f = world.floor(x.p[0], x.p[2], x.p[1] + 0.6);
    if (!Number.isFinite(f) || Math.abs(f - x.height) > 0.05) problems.push(`${x.id}: height ${x.height} vs floor ${f}`);
    if (!(x.width >= 1.0)) problems.push(`${x.id}: width ${x.width}`);
    if (!x.edge?.side) problems.push(`${x.id}: edge`);
  }
  return problems;
}
if (import.meta.url === `file:///${(process.argv[1] || '').split(String.fromCharCode(92)).join('/')}`) {
  const rows = [];
  for (const p of STAGE7_PROMPTS) { const r = generateDiorama({ text: p.text }); rows.push({ id: p.id, mode: r.report.mode, layout: r.report.layout, gates: r.report.gates, problems: checkGates(r) }); }
  for (const [mode, types] of Object.entries(LAYOUTS)) for (const layout of Object.keys(types)) { const r = generateDiorama({ text: '', mode, layout, themeId: 'canal_city', seed: 7 }); rows.push({ id: `${mode}/${layout}`, mode, layout, gates: r.report.gates, problems: checkGates(r) }); }
  for (const r of rows) console.log(r.id.padEnd(20), r.layout.padEnd(11), r.gates.entrances.map(g => `${g.id}(${g.p.join(',')}) →${g.facing} h${g.height} w${g.width} ${g.edge?.side}`).join(' | '), '||', r.gates.exits.filter(g => g.id === 'goal').map(g => `goal(${g.p.join(',')}) w${g.width}`).join(''), r.problems.length ? 'PROBLEMS ' + r.problems.join('; ') : '');
  const out = path.resolve(process.env.OUT || 'output/stage7-2026-11-16/gates.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(rows, null, 1));
  console.log(`${rows.length} stages, ${rows.filter(r => !r.problems.length).length} with a complete record`);
}
