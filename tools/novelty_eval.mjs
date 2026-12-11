// (2026-12-09, docs chapter 70, E) Before / after: the same sentence built 10 times in a row, as the editor does (a fresh
// seed each time: seeds.js measuringSeed, fixed so the run can be repeated).
//   before  generateDiorama alone (no archive: every build as it was)
//   after   generateNovel with the archive filling up build by build (core/stageMemory.js does this in the editor)
// The difference of the 10: the mean of (1 - stageSimilarity) over the 45 pairs, the cells used, the types used, and
// how alike each build is to the nearest one before it. Writes output/novelty-2026-12-09/eval.json and prints a table.
// Usage: node tools/novelty_eval.mjs [n=10] [sentence ...]
import fs from 'node:fs';
import path from 'node:path';
import { generateDiorama } from '../src/diorama/generate.js';
import { generateNovel } from '../src/diorama/novelBuild.js';
import { stageFingerprint, stageSimilarity, stageCell, nearestPast } from '../src/diorama/novelty.js';
import { measuringSeed } from '../src/diorama/seeds.js';
import { addPrint } from '../src/core/stageMemory.js';

export const EVAL_SENTENCES = ['湖のほとりの小さな村を散歩する', '学校の中を探索する', '溶岩の火山を登るアスレチック', '廃工場で撃ち合う'];

export function spread(prints) {
  let sum = 0, pairs = 0;
  for (let i = 0; i < prints.length; i++) for (let j = i + 1; j < prints.length; j++) { sum += 1 - stageSimilarity(prints[i], prints[j]); pairs++; }
  const nearest = prints.slice(1).map((p, i) => nearestPast(p, prints.slice(0, i + 1).map(fp => ({ fp }))).sim);
  return {
    difference: +(pairs ? sum / pairs : 0).toFixed(3),
    cells: new Set(prints.map(stageCell)).size,
    layouts: new Set(prints.map(p => p.layout)).size,
    nearestMean: +(nearest.reduce((a, b) => a + b, 0) / (nearest.length || 1)).toFixed(3),
    sameAsBefore: nearest.filter(s => s >= 0.7).length,
  };
}

export function runSentence(text, n = 10) {
  const before = [], after = [], rows = [];
  let archive = [];
  for (let i = 1; i <= n; i++) {
    const seed = measuringSeed(i);
    const t0 = Date.now();
    const a = generateDiorama({ text, seed });
    const ta = Date.now() - t0;
    before.push(stageFingerprint(a));
    const t1 = Date.now();
    const b = generateNovel({ text, seed }, archive);
    const tb = Date.now() - t1;
    after.push(b.fp);
    archive = addPrint(archive, { fp: b.fp, cell: b.cell });
    const nv = b.result.report.novelty;
    rows.push({ i, seed, beforeLayout: a.report.layout, afterLayout: b.result.report.layout, changed: !!nv.changed, tries: nv.tries || 0, near: nv.before != null ? +nv.before.toFixed(2) : null, nearAfter: nv.after != null ? +nv.after.toFixed(2) : null, made: b.made, msBefore: ta, msAfter: tb, checks: b.result.report.checks.every(c => c.ok) });
  }
  return { text, n, before: spread(before), after: spread(after), rows };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const n = Number(process.argv[2]) || 10;
  const sentences = process.argv.slice(3).length ? process.argv.slice(3) : EVAL_SENTENCES;
  const out = [];
  for (const text of sentences) {
    const r = runSentence(text, n);
    out.push(r);
    console.log(`${text}\n  前: 違い ${r.before.difference} 升目 ${r.before.cells} 型 ${r.before.layouts} 直前までで一番近い ${r.before.nearestMean} 似ている回 ${r.before.sameAsBefore}\n  後: 違い ${r.after.difference} 升目 ${r.after.cells} 型 ${r.after.layouts} 直前までで一番近い ${r.after.nearestMean} 似ている回 ${r.after.sameAsBefore}  変えた回 ${r.rows.filter(x => x.changed).length}  時間 前 ${r.rows.reduce((a, x) => a + x.msBefore, 0)}ms 後 ${r.rows.reduce((a, x) => a + x.msAfter, 0)}ms`);
  }
  const dir = path.join('output', 'novelty-2026-12-09');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'eval.json'), JSON.stringify(out, null, 1));
}
