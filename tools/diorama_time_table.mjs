// (2026-11-24, docs chapter 49) where a build's time goes, with saved AI readings (REUSE, AI 0 calls) and the local
// reading: report.timings of the first build per request (generate.js), summed by mode.
//   node tools/diorama_time_table.mjs <outDir> [ids comma separated]
import fs from 'node:fs';
import path from 'node:path';
import { generateDiorama } from '../src/diorama/generate.js';
import { SKELETON_PROMPTS } from './diorama_skeleton_prompts.mjs';
const out = path.resolve(process.argv[2] || 'output/fix-2026-11-24/time');
fs.mkdirSync(out, { recursive: true });
const bps = JSON.parse(fs.readFileSync('output/skeleton-2026-11-18/stage2-ai/blueprints.json', 'utf8'));
const only = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
const rows = [];
for (const p of SKELETON_PROMPTS.filter(p => !only || only.has(p.id))) {
  for (const reading of ['local', 'ai']) {
    if (reading === 'ai' && !bps[p.id]) continue;
    const t0 = Date.now();
    const r = generateDiorama({ text: p.text, mode: p.intent, seed: 20261124, ...(reading === 'ai' ? { blueprint: bps[p.id] } : {}) });
    rows.push({ id: p.id, reading, mode: r.report.mode, layout: r.report.layout, total: Date.now() - t0, redesigns: r.report.redesigns, ...r.report.timings });
    console.log(JSON.stringify(rows[rows.length - 1]));
  }
}
fs.writeFileSync(path.join(out, 'rows.json'), JSON.stringify(rows, null, 1));
const keys = ['read', 'build', 'contents', 'ambient', 'fill', 'cover', 'report', 'startView', 'fidelity'];
const lines = ['| 読み取り | モード | 件数 | 全体の平均 | 全体の最長 | ' + keys.join(' | ') + ' |', '|' + '---|'.repeat(5 + keys.length)];
for (const reading of ['local', 'ai']) for (const mode of ['free', 'fps', 'athletic']) {
  const g = rows.filter(r => r.reading === reading && r.mode === mode);
  if (!g.length) continue;
  const avg = k => (g.reduce((a, r) => a + (r[k] || 0), 0) / g.length / 1000).toFixed(2);
  lines.push(`| ${reading === 'ai' ? 'AI' : '手元'} | ${mode} | ${g.length} | ${avg('total')} | ${(Math.max(...g.map(r => r.total)) / 1000).toFixed(2)} | ${keys.map(avg).join(' | ')} |`);
}
fs.writeFileSync(path.join(out, 'table.md'), lines.join('\n') + '\n');
console.log(lines.join('\n'));
