// (2026-12-07, docs chapter 62, A) Builds the town requests (local reading; never calls the AI) and prints each build's
// time, size, areas, buildings walked into and its checks. Writes output/town-2026-12-07/<OUT>/towns.json.
//   node tools/town_check.mjs   IDS=t1,t2   MODES=free,fps,athletic   PRESSES=0   OUT=check
import fs from 'node:fs';
import path from 'node:path';
import { generateDiorama } from '../src/diorama/generate.js';
import { measuringSeed, editorSeed } from '../src/diorama/seeds.js';
import { pathToFileURL } from 'node:url';

export const TOWN_PROMPTS = [
  { id: 't1', text: '駅前商店街と港と城と神社と学校がある大きな町をまるごと歩きたい' },
  { id: 't2', text: '港と砂浜と灯台の岬と裏山がある小さな島をまるごと作って' },
  { id: 't3', text: '田んぼと神社と古い家が並ぶ小さな村をまるごと' },
  { id: 't4', text: '坂の上に教会があって、下に市場と港がある坂の町をまるごと' },
  { id: 't5', text: '駅と病院とオフィス街と公園がある都会の街全体' },
  { id: 't6', text: '温泉街と寺と森のある山あいの町をまるごと散歩' },
];
const main = import.meta.url === pathToFileURL(process.argv[1] || '').href;
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const modes = (process.env.MODES || 'free').split(',');
const presses = +(process.env.PRESSES || 0);
const out = path.resolve('output/town-2026-12-07', process.env.OUT || 'check');
if (main) fs.mkdirSync(out, { recursive: true });
const rows = [];
if (main) for (const [i, p] of TOWN_PROMPTS.entries()) {
  if (ids && !ids.has(p.id)) continue;
  for (const mode of modes) {
    let seed = measuringSeed(i), first = null;
    for (let v = 0; v <= presses; v++) {
      if (v) seed = editorSeed({ variation: true, previousSeed: seed });
      const t = Date.now();
      const r = generateDiorama({ text: p.text, mode, seed, ...(v ? { vary: v, firstLayout: first.layout, firstStage: first.stage } : {}) });
      const ms = Date.now() - t;
      if (!v) first = { layout: r.report.layout, stage: { objects: r.objects, plan: r.plan } };
      const T = r.plan?.town;
      const fails = r.report.checks.filter(c => !c.ok);
      const row = { id: p.id, mode, press: v, layout: r.report.layout, title: r.report.title, ms, timings: r.report.timings, objects: r.objects.length,
        parts: r.objects.reduce((s, o) => s + (o.diorama?.parts?.length || 0), 0), colliders: r.objects.reduce((s, o) => s + (o.diorama?.colliders?.length || 0), 0),
        size: T?.size, areas: T?.areas?.map(a => a.name), ways: T?.links?.map(l => l.way).join(''), enterables: T?.enterables,
        checks: `${r.report.checks.length - fails.length}/${r.report.checks.length}`, fails: fails.map(c => `${c.label}: ${c.detail}`), variant: r.plan?.variant };
      rows.push(row);
      console.log(`${p.id} ${mode} v${v} ${row.layout} 「${row.title}」 ${ms}ms size ${T?.size} areas ${T?.areas?.length} bld ${T?.enterables} parts ${row.parts} col ${row.colliders} checks ${row.checks}${fails.length ? ' FAIL ' + row.fails.join(' / ') : ''}`);
    }
  }
}
if (main) fs.writeFileSync(path.join(out, 'towns.json'), JSON.stringify(rows, null, 1));
