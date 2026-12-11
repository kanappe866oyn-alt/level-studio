// Stage-5 yardstick (2026-11-16): size without sparseness. For each request of tools/diorama_stage5_prompts.mjs the stage
// is built, and the same mode / type / world / seed is built again with no size or time words (the type's usual size).
//   bigger   the island's footprint against the usual one (> 1.15 times when asked bigger, < 0.9 when asked smaller)
//   minutes  the play-time estimate (report.fidelity.playTime) against the asked minutes (within 40 %, or the type's
//            reported limit)
//   dense    the open share (tools/diorama_density.mjs measureDensity: walkable floor with nothing within 2.5 m) is at
//            most 1.2 times the usual one plus 0.02
//   node tools/diorama_stage5_eval.mjs   OUT=output/stage5-2026-11-16/eval
import fs from 'node:fs';
import path from 'node:path';
import { STAGE5_PROMPTS } from './diorama_stage5_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { measureDensity } from './diorama_density.mjs';

const out = path.resolve(process.env.OUT || 'output/stage5-2026-11-16/eval');
fs.mkdirSync(out, { recursive: true });
const area = objects => {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const o of objects) if (o.diorama?.kind === 'terrain') { x0 = Math.min(x0, o.pos[0] - o.size[0] / 2); x1 = Math.max(x1, o.pos[0] + o.size[0] / 2); z0 = Math.min(z0, o.pos[2] - o.size[2] / 2); z1 = Math.max(z1, o.pos[2] + o.size[2] / 2); }
  return Number.isFinite(x0) ? (x1 - x0) * (z1 - z0) : 0;
};
const results = [];
for (const p of STAGE5_PROMPTS) {
  const r = generateDiorama({ text: p.text });
  const b = generateDiorama({ text: '', mode: r.report.mode, layout: r.report.layout, themeId: r.report.themeId, seed: r.report.seed });
  const dr = measureDensity(r.objects, r.plan), db = measureDensity(b.objects, b.plan);
  const ar = area(r.objects), ab = area(b.objects), ratio = +(ar / ab).toFixed(2);
  const minutes = r.report.fidelity?.playTime?.minutes ?? null;
  const rows = [];
  if (p.want.bigger === true) rows.push({ what: '大きく', ok: ratio > 1.15, got: ratio });
  if (p.want.bigger === false) rows.push({ what: '小さく', ok: ratio < 0.9, got: ratio });
  if (p.want.minutes) { const lim = (r.report.tuning?.limits || []).length > 0; rows.push({ what: `時間${p.want.minutes}分`, ok: (minutes && Math.abs(minutes - p.want.minutes) <= p.want.minutes * 0.4) || lim, got: minutes, limit: lim }); }
  if (p.want.dense) rows.push({ what: '密度', ok: dr.open <= db.open * 1.2 + 0.02, got: `空き ${dr.open}（ふだん ${db.open}）・物 ${dr.props}/100m²（${db.props}）` });
  const row = { id: p.id, text: p.text, mode: r.report.mode, layout: r.report.layout, theme: r.report.themeId, tuning: r.report.tuning, ratio, minutes, density: dr, usual: db, clean: r.report.checks.every(c => c.ok) && !r.report.repairs.length, ms: r.report.ms, want: { met: rows.filter(x => x.ok).length, total: rows.length, rows } };
  results.push(row);
  console.log(p.id, `${row.mode}/${row.layout}`, `x${ratio}`, `${minutes}分`, `空き${dr.open}/${db.open}`, `${row.want.met}/${row.want.total}`, row.clean ? '' : 'NOT CLEAN', `${row.ms}ms`);
}
const summary = { at: new Date().toISOString(), requests: results.length, met: results.reduce((n, r) => n + r.want.met, 0), total: results.reduce((n, r) => n + r.want.total, 0), clean: results.filter(r => r.clean).length, maxMs: Math.max(...results.map(r => r.ms)) };
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ summary, results }, null, 2));
console.log(JSON.stringify(summary));
