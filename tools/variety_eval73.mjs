// Chapter 73: identical, offline before/after measurements; never calls AI.
import fs from 'node:fs';
import path from 'node:path';
import { generateDiorama } from '../src/diorama/generate.js';
import { generateNovel } from '../src/diorama/novelBuild.js';
import { stageFingerprint, stageSimilarity, stageCell } from '../src/diorama/novelty.js';
import { measuringSeed } from '../src/diorama/seeds.js';
import { addPrint } from '../src/core/stageMemory.js';
import { THEMES } from '../src/diorama/themes.js';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { SHAPES } from '../src/diorama/skeleton.js';
import { MODULES, COURSE_SHAPES } from '../src/diorama/plans/course.js';
import { SECTION_KINDS } from '../src/diorama/plans/assembledCourse.js';

export const VARIETY_CASES = [
  ['湖のほとりの小さな村を散歩する', 'free'], ['不思議な世界を散策する', 'free'],
  ['廃工場で撃ち合う', 'fps'], ['変化に富んだ対戦マップ', 'fps'],
  ['周回コースのアスレチック', 'athletic'], ['いろんな仕掛けを進むアスレチック', 'athletic'],
];
export function spread73(prints) {
  let sum = 0, pairs = 0;
  for (let i = 0; i < prints.length; i++) for (let j = 0; j < i; j++) { sum += 1 - stageSimilarity(prints[i], prints[j]); pairs++; }
  return { difference: sum / Math.max(1, pairs), cells: new Set(prints.map(stageCell)).size,
    layouts: new Set(prints.map(p => p.layout)).size,
    similar: prints.slice(1).filter((p, i) => prints.slice(0, i + 1).some(q => stageSimilarity(p, q) >= 0.7)).length };
}
export function inventory73() {
  return { themes: Object.keys(THEMES), modes: Object.fromEntries(Object.entries(LAYOUTS).map(([m, ls]) => [m, {
    themes: Object.keys(THEMES).length, layouts: Object.keys(ls), skeletons: SHAPES.filter(s => s !== 'auto'),
  }])), modules: Object.keys(MODULES), courseShapes: Object.keys(COURSE_SHAPES), sections: SECTION_KINDS };
}
if (process.argv[1]?.endsWith('variety_eval73.mjs')) {
  const phase = process.argv[2];
  if (!['before', 'after'].includes(phase)) throw new Error('Specify before or after');
  const label = process.argv[3] || phase;
  if (!/^(before|after)[a-z0-9-]*$/.test(label)) throw new Error('Invalid output label');
  const dir = path.resolve('output/variety-2026-12-10');
  fs.mkdirSync(path.join(dir, 'logs'), { recursive: true });
  const save = (name, obj) => fs.writeFileSync(path.join(dir, name), JSON.stringify(obj, null, 1), { flag: 'wx' });
  save(`logs/${label}-inventory.json`, inventory73());
  const results = [];
  for (const [index, [text, mode]] of VARIETY_CASES.entries()) {
    if(process.argv[4]&&!process.argv[4].split(',').includes(String(index)))continue;
    let archive = [];
    const raw = [], novel = [], rows = [];
    for (let i = 1; i <= 20; i++) {
      const seed = measuringSeed(i), request = { text, mode, seed };
      const t = performance.now(), a = generateDiorama(request), ms = performance.now() - t;
      raw.push(stageFingerprint(a));
      const tn = performance.now(), b = generateNovel(request, archive), novelMs = performance.now() - tn;
      novel.push(b.fp); archive = addPrint(archive, { fp: b.fp, cell: b.cell });
      rows.push({ seed, ms, novelMs, layout: a.report.layout, skeleton: a.report.assembly?.shape || a.report.skeleton?.shape,
        modules: a.report.course?.modules || a.report.assembly?.sections || [], checks: a.report.checks.filter(c => !c.ok),
        changed: b.result.report.novelty?.changed || false });
      if (i === 1) save(`${label}-stage-${index}.json`, a);
    }
    const r = { text, mode, raw: spread73(raw), novel: spread73(novel), rows,
      sequences: new Set(rows.map(r => JSON.stringify(r.modules))).size };
    results.push(r); save(`logs/${label}-measure-${index}.json`, r);
    console.log(JSON.stringify({ phase, text, raw: r.raw, novel: r.novel, sequences: r.sequences,
      ms: rows.reduce((s, r) => s + r.ms, 0) / 20, novelMs: rows.reduce((s, r) => s + r.novelMs, 0) / 20 }));
  }
  save(`logs/${label}-measure.json`, results);
}
