// (2026-12-07, docs chapter 62) 「毎回違うか」 for whole towns: each sentence of tools/town_check.mjs built once and
// then pressed 「別の配置で作る」 N-1 times; how many of the presses differ in where the areas sit, in the ways
// between them (road / slope / stairs / bridge) and in the buildings one walks into, and how far apart two
// presses are on average (the share of areas on another block).
//   node tools/town_variety.mjs [N=5] [MODE=free] [OUT=output/town-2026-12-07/variety.json]
import fs from 'node:fs';
import path from 'node:path';
import { generateDiorama } from '../src/diorama/generate.js';
import { TOWN_PROMPTS } from './town_check.mjs';

const N = Number(process.env.N || 5), mode = process.env.MODE || 'free';
const out = process.env.OUT || 'output/town-2026-12-07/variety.json';
const rows = [];
for (const { id, text } of TOWN_PROMPTS) {
  const builds = [];
  let first = null;
  for (let v = 0; v < N; v++) {
    const r = generateDiorama({ text, mode, seed: 500 + v, ...(v ? { vary: v, firstLayout: first } : {}) });
    first = first || r.report.layout;
    const t = r.plan.town;
    builds.push({ layout: r.report.layout, ok: r.report.checks.every(c => c.ok), place: Object.fromEntries((t?.areas || []).map(a => [a.name, `${a.gx},${a.gy}`])), variant: r.plan.variant || {} });
  }
  const distinct = key => new Set(builds.map(b => JSON.stringify(b.variant[key] ?? null))).size;
  let moved = 0, pairs = 0;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const a = builds[i].place, b = builds[j].place, names = Object.keys(a);
    if (!names.length) continue;
    moved += names.filter(n => a[n] !== b[n]).length / names.length; pairs++;
  }
  const row = { id, text, n: N, allTown: builds.every(b => b.layout === 'town'), allPass: builds.every(b => b.ok), places: distinct('town'), ways: distinct('ways'), buildings: distinct('buildings'), movedShare: pairs ? +(moved / pairs).toFixed(2) : 0 };
  rows.push(row);
  console.log(`${id} town ${row.allTown} pass ${row.allPass} | places ${row.places}/${N} ways ${row.ways}/${N} buildings ${row.buildings}/${N} | areas on another block ${Math.round(row.movedShare * 100)}%`);
}
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify({ mode, rows }, null, 1));
