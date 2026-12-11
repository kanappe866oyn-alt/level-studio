// Snapshot of every checked map for before/after comparisons: check results, repairs, redesigns and metrics for
// all catalog entries, and for FPS maps the full sightline analysis (exposure of every standing spot, the long
// lines, arrival times, exposed spots). Compare two snapshots with COMPARE=old.json.
//   node tools/diorama_baseline.mjs out.json            write a snapshot
//   COMPARE=old.json node tools/diorama_baseline.mjs new.json    write and list every difference
import fs from 'node:fs';
import { CATALOG, catalogRequest } from '../src/diorama/catalog.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { analyzeSightlines } from '../src/diorama/sightlines.js';
import { createHash } from 'node:crypto';

// every piece's shapes, colliders, animations, hazards and models (labels such as tags left out): a change to the
// built geometry shows up here even when no check or metric moves
const geometryOf = objects => createHash('sha1').update(JSON.stringify(objects.map(o => [o.id, o.name, o.role, o.pos, o.size, o.diorama && { kind: o.diorama.kind, parts: o.diorama.parts, colliders: o.diorama.colliders, anims: o.diorama.anims, hazards: o.diorama.hazards, models: o.diorama.models, env: o.diorama.env }]))).digest('hex').slice(0, 16);

const file = process.argv[2] || 'output/diorama-baseline.json';
const snap = {};
for (const e of CATALOG) {
  const r = generateDiorama(catalogRequest(e));
  const row = {
    checks: r.report.checks.map(c => `${c.ok ? '✓' : '✗'}${c.id}:${c.detail}`),
    repairs: r.report.repairs.length, redesigns: r.report.redesigns,
    metrics: r.report.metrics,
    geometry: geometryOf(r.objects),
    report: { mode: r.report.mode, layout: r.report.layout, theme: r.report.themeId, mood: r.report.mood || null, story: r.report.story },
  };
  if (r.report.mode === 'fps') {
    // the sightlines of the generated stage without the automatic cover, and with it
    const plan = { ...r.plan, mode: 'fps', tactical: r.report.tactical };
    const plain = generateDiorama({ ...catalogRequest(e), autoCover: false });
    const s0 = analyzeSightlines(plain.objects, { ...plain.plan, mode: 'fps', tactical: plain.report.tactical });
    const s1 = analyzeSightlines(r.objects, plan);
    const pack = s => ({ summary: { ...s.summary, ms: undefined }, cells: s.cells.map(c => `${c.x},${c.h},${c.z}:${c.e}`).join('|'), lines: s.lines.map(l => JSON.stringify(l)), gaps: s.gaps.map(g => JSON.stringify(g)), times: s.times });
    row.sightPlain = pack(s0);
    row.sight = pack(s1);
    row.autoCover = r.report.autoCover;
  }
  snap[e.id] = row;
}
fs.writeFileSync(file, JSON.stringify(snap, null, 1));
const clean = Object.values(snap).filter(r => r.checks.every(c => c.startsWith('✓')) && !r.repairs && !r.redesigns).length;
console.log(`${Object.keys(snap).length} maps, ${clean} pass without repair or redesign -> ${file}`);
if (process.env.COMPARE) {
  const old = JSON.parse(fs.readFileSync(process.env.COMPARE, 'utf8'));
  let diffs = 0;
  const cmp = (id, key, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) { diffs++; console.log(`DIFF ${id} ${key}`); } };
  for (const [id, row] of Object.entries(snap)) {
    const o = old[id];
    if (!o) { console.log(`NEW ${id}`); continue; }
    for (const k of ['checks', 'repairs', 'redesigns', 'metrics', 'autoCover', 'geometry', 'report']) cmp(id, k, o[k], row[k]);
    for (const k of ['sightPlain', 'sight']) if (row[k] || o[k]) for (const part of ['summary', 'cells', 'lines', 'gaps', 'times']) cmp(id, `${k}.${part}`, o[k]?.[part], row[k]?.[part]);
  }
  console.log(diffs ? `${diffs} differences` : 'no differences');
}
