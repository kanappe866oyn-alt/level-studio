// (2026-12-07, docs chapter 62, B) The likeness yardstick (src/diorama/buildingMeasure.js) on the main buildings added in
// chapter 62: one 「〜の中」 request per kind, each built 3 times as the editor does (the first build and 2 presses of
// 「別の配置で作る」). ROOT: the copy whose generator builds (the before copy of the repository, or this one); the
// yardstick is always this repository's. Local reading only; never calls the AI.
//   node tools/building_kinds_eval.mjs   ROOT=<before copy>   OUT=output/town-2026-12-07/kinds-before
// Also, with TOWNS=1: every building one walks into in the town requests of tools/town_check.mjs, measured as its kind.
import fs from 'node:fs';
import path from 'node:path';
import { buildingLikeness, buildingFacts, RULES } from '../src/diorama/buildingMeasure.js';

export const KIND_PROMPTS = [
  { id: 'k-station', text: '駅の中を歩く' }, { id: 'k-shop', text: '商店の中を歩く' }, { id: 'k-bakery', text: 'パン屋の中を歩く' },
  { id: 'k-cafe', text: 'カフェの中を歩く' }, { id: 'k-diner', text: 'レストランの中を歩く' }, { id: 'k-church', text: '古い教会の中を歩く' },
  { id: 'k-shrine', text: '神社の中を歩く' }, { id: 'k-temple', text: 'お寺の本堂の中を歩く' }, { id: 'k-factory', text: '工場の中を歩く' },
  { id: 'k-warehouse', text: '倉庫の中を歩く' }, { id: 'k-lighthouse', text: '灯台の中を上る' }, { id: 'k-tower', text: '見張りの塔の中を歩く' },
  { id: 'k-spacebase', text: '宇宙ステーションの中を歩く' }, { id: 'k-library', text: '図書館の中を歩く' }, { id: 'k-museum', text: '美術館の中を歩く' },
];
const root = (process.env.ROOT || '.').split(path.sep).join('/');
const abs = path.resolve(root).split(path.sep).join('/');
const { generateDiorama } = await import(`file:///${abs}/src/diorama/generate.js`);
const { measuringSeed, editorSeed } = await import(`file:///${abs}/src/diorama/seeds.js`);
const out = path.resolve(process.env.OUT || 'output/town-2026-12-07/kinds');
fs.mkdirSync(out, { recursive: true });
const rows = [];
for (const [n, p] of KIND_PROMPTS.entries()) {
  const seeds = [measuringSeed(200 + n)];
  for (let i = 1; i < 3; i++) seeds.push(editorSeed({ variation: true, previousSeed: seeds[i - 1] }));
  const builds = [];
  let first = null;
  for (let i = 0; i < 3; i++) {
    const r = generateDiorama({ text: p.text, mode: 'free', seed: seeds[i], ...(i ? { vary: i, firstLayout: first.layout, firstStage: first.stage } : {}) });
    if (!i) first = { layout: r.report.layout, stage: { objects: r.objects, plan: r.plan } };
    const L = buildingLikeness(r, p.text);
    builds.push({ layout: r.report.layout, title: r.report.title, building: r.plan?.floorGraph?.building || null, checks: `${r.report.checks.filter(c => c.ok).length}/${r.report.checks.length}`, ...L });
  }
  const mean = +(builds.reduce((s, b) => s + (b.score ?? 0), 0) / builds.length).toFixed(2);
  rows.push({ id: p.id, text: p.text, mean, builds });
  console.log(`${p.id} ${p.text} | ${builds.map(b => `${b.layout}/${b.building}「${b.title}」${b.score}`).join('  ')} | mean ${mean} | missing ${[...new Set(builds.flatMap(b => b.items.filter(x => !x.ok).map(x => x.id)))].join(',')}`);
}
const all = rows.flatMap(r => r.builds);
const summary = { requests: rows.length, builds: all.length, likeness: +(all.reduce((s, b) => s + (b.score ?? 0), 0) / all.length).toFixed(2) };
let towns = null;
if (process.env.TOWNS) {
  const { TOWN_PROMPTS } = await import('./town_check.mjs');
  const per = {};
  for (const [i, p] of TOWN_PROMPTS.entries()) {
    const r = generateDiorama({ text: p.text, mode: 'free', seed: measuringSeed(i) });
    for (const fg of r.plan.floorGraphs || []) {
      const kind = fg.kind === 'home' ? 'house' : fg.kind;
      if (!RULES[kind] && kind !== 'diner') continue;
      const L = buildingLikeness({ objects: r.objects, plan: { floorGraph: fg }, report: {} }, '');
      const F = buildingFacts({ objects: r.objects, plan: { floorGraph: fg }, report: {} });
      const rules = RULES[kind] || RULES.cafe;
      const items = rules.map(x => ({ id: x.id, ok: !!x.f(F).ok }));
      const score = items.filter(x => x.ok).length / items.length;
      (per[kind] ??= []).push({ town: p.id, name: fg.name, score, missing: items.filter(x => !x.ok).map(x => x.id) });
      void L;
    }
  }
  towns = Object.fromEntries(Object.entries(per).map(([k, v]) => [k, { n: v.length, likeness: +(v.reduce((s, x) => s + x.score, 0) / v.length).toFixed(2), missing: [...new Set(v.flatMap(x => x.missing))] }]));
  console.log('towns', JSON.stringify(towns));
}
fs.writeFileSync(path.join(out, 'kinds.json'), JSON.stringify({ summary, towns, rows }, null, 1));
console.log(JSON.stringify(summary));
