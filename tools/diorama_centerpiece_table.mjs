// Every centre piece (contents.js CENTERPIECES) on every map type, two seeds each: do the checks still pass without
// repair, and was it built in the type's own spot ('type'), added on clear floor ('added') or left out ('noRoom')?
//   node tools/diorama_centerpiece_table.mjs   (OUT=output/room-object-2026-11-15/centerpiece-table.json, KINDS=a,b)
import fs from 'node:fs';
import path from 'node:path';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { CENTERPIECES } from '../src/diorama/contents.js';
import { generateDiorama } from '../src/diorama/generate.js';

const THEME_BY_MODE = { fps: ['canyon_dam', 'medieval_castle'], free: ['canal_city', 'forest_village'], athletic: ['toy_factory', 'candy_land'] };
const kinds = process.env.KINDS ? process.env.KINDS.split(',') : CENTERPIECES;
const rows = [];
for (const [mode, types] of Object.entries(LAYOUTS)) for (const layout of Object.keys(types)) for (const kind of kinds) {
  const runs = [];
  for (const [i, themeId] of THEME_BY_MODE[mode].entries()) {
    const t0 = Date.now();
    const r = generateDiorama({ text: '', mode, layout, themeId, seed: 1000 + i * 77, contents: { centerpiece: kind } });
    const placed = r.report.contents?.placed?.find(p => p.what === 'centerpiece');
    runs.push({ themeId, clean: r.report.checks.every(c => c.ok) && !r.report.repairs.length, failed: r.report.checks.filter(c => !c.ok).map(c => c.id), how: placed?.how || 'none', ms: Date.now() - t0 });
  }
  const row = { mode, layout, kind, clean: runs.every(x => x.clean), how: [...new Set(runs.map(x => x.how))].join('/'), failed: [...new Set(runs.flatMap(x => x.failed))], ms: Math.max(...runs.map(x => x.ms)) };
  rows.push(row);
  console.log(mode.padEnd(8), layout.padEnd(10), kind.padEnd(12), row.clean ? 'clean' : 'FAIL ' + row.failed.join(','), row.how, row.ms + 'ms');
}
const file = path.resolve(process.env.OUT || 'output/room-object-2026-11-15/centerpiece-table.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, JSON.stringify(rows, null, 1));
const bad = rows.filter(r => !r.clean);
console.log(`${rows.length} rows, ${bad.length} not clean; not placed: ${rows.filter(r => /noRoom/.test(r.how)).length}`);
