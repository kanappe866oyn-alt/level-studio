// The look yardstick table (2026-11-21, docs chapter 45): for each FPS and athletic request of the 75
// (tools/diorama_skeleton_prompts.mjs), the type's stage and the assembled stage for the same request and seed, side by
// side on the four look numbers (src/diorama/lookMeasure.js). The type and seed are the ones the generator used before
// the skeleton work (BEFORE=<local.json>, ch.44 stage 0), so the type side never moves while the assembler is changed.
// Local reading, 0 AI calls.
//   node tools/diorama_look_eval.mjs   OUT=output/look-2026-11-21/before   BEFORE=output/skeleton-2026-11-18/before/local.json
//   MODES=fps,athletic   IDS=sp01,sa13
import fs from 'node:fs';
import path from 'node:path';
import { SKELETON_PROMPTS } from './diorama_skeleton_prompts.mjs';
import { generateDiorama } from '../src/diorama/generate.js';
import { lookMeasure, LOOK_GROUPS } from '../src/diorama/lookMeasure.js';

const out = path.resolve(process.env.OUT || 'output/look-2026-11-21/eval');
fs.mkdirSync(out, { recursive: true });
const before = JSON.parse(fs.readFileSync(process.env.BEFORE || 'output/skeleton-2026-11-18/before/local.json', 'utf8'));
const beforeRow = Object.fromEntries(before.rows.map(r => [r.id, r]));
const modes = new Set((process.env.MODES || 'fps,athletic').split(','));
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const list = SKELETON_PROMPTS.filter(p => modes.has(p.intent) && (!ids || ids.has(p.id)));

function build(p, layout) {
  const b = beforeRow[p.id];
  const t = Date.now();
  const r = generateDiorama({ text: p.text, mode: p.intent, seed: b.seed, layout });
  return { layout: r.report.layout, ms: Date.now() - t, checks: r.report.checks.every(c => c.ok), repairs: r.report.repairs.length, ...lookMeasure(r) };
}
const rows = [];
for (const p of list) {
  const type = build(p, beforeRow[p.id].layout), asm = build(p, 'assembled');
  rows.push({ id: p.id, mode: p.intent, text: p.text, asked: !!p.want.layout, type, asm });
  const f = m => `種類${m.kinds} 個数${m.items} 段${m.tiers} 近く${m.nearShare} 同じ${m.sameShare}`;
  console.log(p.id, type.layout, f(type), '|', 'assembled', f(asm), asm.checks ? '' : '検査×');
}
const med = xs => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
const KEYS = ['kinds', 'items', 'tiers', 'nearShare', 'sameShare', 'groupsUsed'];
const summary = {};
for (const m of modes) {
  const rs = rows.filter(r => r.mode === m);
  summary[m] = Object.fromEntries(KEYS.map(k => [k, { type: med(rs.map(r => r.type[k])), asm: med(rs.map(r => r.asm[k])) }]));
  summary[m].asmChecks = `${rs.filter(r => r.asm.checks).length}/${rs.length}`;
  summary[m].asmMsMax = Math.max(...rs.map(r => r.asm.ms));
  summary[m].typeMsMax = Math.max(...rs.map(r => r.type.ms));
}
fs.writeFileSync(path.join(out, 'look.json'), JSON.stringify({ summary, rows }, null, 1));
// a markdown table to paste into the record
const cell = m => `${m.kinds} / ${m.items} / ${m.tiers} / ${m.nearShare} / ${m.sameShare}`;
const md = [`| 依頼 | 型 | 型：種類/個数/段/近く/同じ | 組み立て：種類/個数/段/近く/同じ |`, '|---|---|---|---|',
  ...rows.map(r => `| ${r.id} ${r.text.slice(0, 16)} | ${r.type.layout} | ${cell(r.type)} | ${cell(r.asm)}${r.asm.checks ? '' : ' 検査×'} |`)];
md.push('', '| モード | 数字 | 型（中央値） | 組み立て（中央値） |', '|---|---|---|---|');
for (const m of modes) for (const k of KEYS) md.push(`| ${m} | ${k} | ${summary[m][k].type} | ${summary[m][k].asm} |`);
fs.writeFileSync(path.join(out, 'look.md'), md.join('\n'));
console.log(JSON.stringify(summary));
console.log('groups:', LOOK_GROUPS.join(','));
