// Every map type in every stage-2 world (2026-11-16): does it build on the first try without repairs, and how long
// does it take? One row per mode x type x world (seed fixed), written to OUT (default output/stage2-2026-11-16/table.json).
//   node tools/diorama_world_table.mjs   WORLDS=haunted,undersea to limit
import fs from 'node:fs';
import path from 'node:path';
import { LAYOUTS } from '../src/diorama/layouts.js';
import { THEMES } from '../src/diorama/themes.js';
import { generateDiorama } from '../src/diorama/generate.js';

const worlds = process.env.WORLDS ? process.env.WORLDS.split(',') : Object.keys(THEMES).filter(id => THEMES[id].askOnly);
const rows = [];
for (const world of worlds) for (const [mode, types] of Object.entries(LAYOUTS)) for (const layout of Object.keys(types)) {
  const r = generateDiorama({ text: '', mode, layout, themeId: world, seed: 7 });
  const row = { world, mode, layout, clean: r.report.checks.every(c => c.ok) && !r.report.repairs.length, redesigns: r.report.redesigns, failed: r.report.checks.filter(c => !c.ok).map(c => c.id), ms: r.report.ms, ambient: (r.report.ambient || []).map(a => `${a.item} ${a.placed}/${a.asked}`).join(' ') };
  rows.push(row);
  if (!row.clean || row.redesigns) console.log('!!', world, mode, layout, row.failed.join(','), 'redesigns', row.redesigns);
}
const out = path.resolve(process.env.OUT || 'output/stage2-2026-11-16/table.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(rows, null, 1));
console.log(`${rows.length} rows, clean ${rows.filter(r => r.clean).length}, first try ${rows.filter(r => r.clean && !r.redesigns).length}, max ${Math.max(...rows.map(r => r.ms))} ms`);
