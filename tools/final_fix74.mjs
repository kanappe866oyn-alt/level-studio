// Offline chapter 74 cases. Uses exactly chapter 73's physics and acceptance rules.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { EXTRA_COURSE_SHAPES } from '../src/diorama/plans/courseShapesVariety.js';
import { VARIETY_SHAPES } from '../src/diorama/varietyShapes.js';
import { evaluate73 } from './variety_walk73.mjs';

export const garden74 = JSON.parse(fs.readFileSync(new URL('../tests/fixtures/floating-garden74.json', import.meta.url), 'utf8'));
export const types74 = [
  ...['free', 'fps'].flatMap(mode => Object.entries(LAYOUTS[mode]).filter(([, d]) => d.variety).map(([layout, d]) => ({ text: `${d.words[0]}${mode === 'fps' ? 'で撃ち合う' : 'を散策する'}`, mode, layout }))),
  ...Object.entries(EXTRA_COURSE_SHAPES).map(([layout, d]) => ({ text: `${d.words[0]}のアスレチックでいろんな仕掛けを進む`, mode: 'athletic', layout })),
];
export function cases74(seeds = 10) {
  const cases = [];
  for (const request of types74) for (let seed = 1; seed <= seeds; seed++) cases.push({ ...request, seed });
  for (const side of ['ai-count', 'ai-default', 'local-sky', 'auto']) for (let seed = 1; seed <= seeds; seed++) {
    const blueprint = structuredClone(garden74.blueprint);
    if (side === 'ai-default') blueprint.contents.scenery.forEach(s => { s.count = 0; });
    cases.push({ id: side, text: garden74.text, mode: 'athletic', seed, ...(side !== 'auto' ? { layout: 'sky' } : {}), ...(side.startsWith('ai') ? { blueprint } : {}) });
  }
  return cases;
}
export function problems74(row, request) {
  if (row.error) return [row.error];
  const errors = [];
  if (row.checks.length) errors.push('検査');
  if (row.sections.some(s => !s.ok)) errors.push('区間');
  if (row.mode === 'athletic' ? !row.connections?.ok : row.missed.length) errors.push('全地点・接続');
  if (row.flowMissing.length || row.flow && !row.flow.ok) errors.push('流れ');
  if (request.layout && row.layout !== request.layout) errors.push('型が変わった');
  if (!row.title || !row.layoutName || !row.story) errors.push('見出し・説明がない');
  const def = LAYOUTS[request.mode][request.layout];
  if (def?.variety) {
    if (row.layoutName !== def.name) errors.push('型の見出し');
    const actualShape=def.outdoor?row.assembly?.shape||def.shape:def.shape;
    if (!row.story.includes(VARIETY_SHAPES[actualShape].name)) errors.push('型の説明');
  }
  if (EXTRA_COURSE_SHAPES[request.layout] && !row.story.includes(EXTRA_COURSE_SHAPES[request.layout].name)) errors.push('コースの説明');
  if (request.id?.startsWith('ai')) {
    if (row.fidelity.items.some(i => i.status !== 'met')) errors.push('庭の反映');
    if (row.contents.placed.some(p => ['flower_field', 'tree'].includes(p.item) && !p.placed && p.how !== 'already')) errors.push('庭の置き場所');
  }
  return errors;
}

const self = fileURLToPath(import.meta.url);
if (process.argv[2] === 'worker74') {
  const request = JSON.parse(process.argv[3]);
  const row = await evaluate73(request);
  console.log(JSON.stringify({ ...row, problems: problems74(row, request) }));
} else if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const cases = cases74(Number(process.argv[3] || 10)).filter(request => !process.argv[4] || request.mode === process.argv[4]);
  const file = process.argv[2] || 'output/final-fix-2026-12-11/logs/walk74.jsonl';
  const fd = fs.openSync(file, 'wx');
  let failures = 0;
  for (const [i, request] of cases.entries()) {
    const row = await new Promise(resolve => {
      const child = spawn(process.execPath, [self, 'worker74', JSON.stringify(request)], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '', err = '';
      const timer = setTimeout(() => { child.kill(); resolve({ ...request, error: '120秒上限', problems: ['時間切れ'] }); }, 120000);
      child.stdout.on('data', b => { out += b; }); child.stderr.on('data', b => { err += b; });
      child.on('exit', code => { clearTimeout(timer); try { resolve(JSON.parse(out)); } catch { resolve({ ...request, error: `exit ${code}: ${err.slice(0, 500)}`, problems: ['実行失敗'] }); } });
    });
    fs.writeSync(fd, JSON.stringify(row) + '\n');
    if (row.problems.length) { failures++; console.log(JSON.stringify({ n: i + 1, ...request, problems: row.problems })); }
    else if ((i + 1) % 10 === 0) console.log(`${i + 1}/${cases.length}, failures ${failures}`);
  }
  fs.closeSync(fd); console.log(`finished ${cases.length}, failures ${failures}`); process.exitCode = failures ? 1 : 0;
}
