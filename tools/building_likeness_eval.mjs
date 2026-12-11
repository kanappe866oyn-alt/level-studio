// (2026-12-04, docs chapter 61) The likeness yardstick (src/diorama/buildingMeasure.js) on the fixed requests: the 35 of
// chapter 60 (tools/diorama_interior_prompts.mjs, their first seeds as tools/diorama_interior_eval.mjs) and the 17 of
// tools/building_likeness_prompts.mjs (their own seeds). Each request built 5 times as the editor does (the first build
// and 4 presses of 「別の配置で作る」). Local reading only; never calls the AI.
//   node tools/building_likeness_eval.mjs   OUT=output/inside-outside-2026-12-04/before   IDS=r-i2,g01
// Writes likeness.json (per request: layout, title, floors, the items met on each build) and prints a summary per
// building kind and group.
import fs from 'node:fs';
import path from 'node:path';
import { INTERIOR_PROMPTS } from './diorama_interior_prompts.mjs';
import { LIKENESS_PROMPTS } from './building_likeness_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { measuringSeed, editorSeed } from '../src/diorama/seeds.js';
import { buildingLikeness, askedKind } from '../src/diorama/buildingMeasure.js';

const out = path.resolve(process.env.OUT || 'output/inside-outside-2026-12-04/eval');
fs.mkdirSync(out, { recursive: true });
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const all = [...INTERIOR_PROMPTS.map((p, i) => ({ ...p, seed: measuringSeed(i) })), ...LIKENESS_PROMPTS].filter(p => !ids || ids.has(p.id));
const fid = r => (r.report?.fidelity ? (r.report.fidelity.met || 0) + 0.5 * (r.report.fidelity.partial || 0) : 0);
const rows = [];
for (const p of all) {
  const seeds = [p.seed];
  for (let i = 1; i < 5; i++) seeds.push(editorSeed({ variation: true, previousSeed: seeds[i - 1] }));
  const builds = [];
  let first = null;
  for (let i = 0; i < 5; i++) {
    const t = Date.now();
    const r = generateDiorama({ text: p.text, mode: p.intent, seed: seeds[i], ...(i ? { vary: i, keepMet: first.fid, firstLayout: first.layout, firstStage: first.stage } : {}) });
    const ms = Date.now() - t;
    if (!i) first = { fid: fid(r), layout: r.report.layout, stage: { objects: r.objects, plan: r.plan } };
    const L = buildingLikeness(r, p.text);
    builds.push({ seed: seeds[i], layout: r.report.layout, title: r.report.title, ms, checks: `${r.report.checks.filter(c => c.ok).length}/${r.report.checks.length}`, ...L });
  }
  const b0 = builds[0];
  const mean = builds.every(b => b.score !== null) ? +(builds.reduce((s, b) => s + b.score, 0) / builds.length).toFixed(2) : null;
  rows.push({ id: p.id, group: p.group, text: p.text, kind: askedKind(p.text), mean, builds });
  console.log(`${p.id} ${p.text} | ${b0.layout} 「${b0.title}」 kind ${b0.kind} floors ${b0.floors} rooms ${b0.rooms} win ${b0.windows ?? '-'} likeness ${builds.map(b => b.score ?? '-').join(' ')} | missing: ${b0.items.filter(x => !x.ok).map(x => x.id + (x.value !== undefined ? '=' + x.value : '')).join(',')}`);
}
// summary: per building kind (requests whose kind has rules), mean likeness over the 5 builds, and how often each item
const kinds = [...new Set(rows.filter(r => r.mean !== null).map(r => r.kind))];
const summary = {};
for (const k of kinds) {
  const rs = rows.filter(r => r.kind === k && r.mean !== null);
  const bs = rs.flatMap(r => r.builds);
  const items = {};
  for (const b of bs) for (const x of b.items) { items[x.id] ??= { label: x.label, ok: 0, n: 0 }; items[x.id].n++; if (x.ok) items[x.id].ok++; }
  summary[k] = { requests: rs.length, builds: bs.length, likeness: +(bs.reduce((s, b) => s + b.score, 0) / bs.length).toFixed(2), notBuilding: bs.filter(b => b.building === false).length, floors: [...new Set(bs.map(b => b.floors))], items: Object.fromEntries(Object.entries(items).map(([id, v]) => [id, `${v.ok}/${v.n} ${v.label}`])) };
}
const byGroup = {};
for (const g of [...new Set(rows.map(r => r.group))]) { const bs = rows.filter(r => r.group === g && r.mean !== null).flatMap(r => r.builds); byGroup[g] = { builds: bs.length, likeness: bs.length ? +(bs.reduce((s, b) => s + b.score, 0) / bs.length).toFixed(2) : null }; }
fs.writeFileSync(path.join(out, 'likeness.json'), JSON.stringify({ summary, byGroup, rows }, null, 1));
console.log(JSON.stringify({ byGroup, summary }, null, 1));
