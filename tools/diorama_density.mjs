// How full is each checked map? Over the floor a player can reach from the start (the walk check's 0.5 m nodes):
//   open      share of that floor with nothing standing within 2.5 m (no building, prop, tree, rail or stall)
//   patch     the largest connected open area (m²) and its middle, i.e. where an empty plaza or field is
//   built     share of the island footprint under buildings and the landmark (building / landmark pieces, and any
//             part at least 2.4 m tall on 6 m² or more, wherever it is grouped)
//   props     the other standing parts (at least 0.3 m tall) per 100 m² of reachable floor
// Looks only at what is generated (no rendering).
//   node tools/diorama_density.mjs [out.json]        (IDS=id1,id2 to limit, LAYOUT=canal to limit by type)
import fs from 'node:fs';
import { CATALOG, catalogRequest } from '../src/diorama/catalog.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { buildNavigation } from '../src/diorama/validate.js';

const NEAR = 2.5, CELL = 0.5;
const SKIP_KINDS = new Set(['terrain', 'backdrop', 'scenery', 'marker']);
const LIQUID = new Set(['water', 'goo', 'falls', 'foam', 'cloud', 'glow']);
const BUILT_KINDS = new Set(['building', 'landmark']);

export function measureDensity(objects, plan) {
  const nav = buildNavigation(objects, { athletic: plan.mode === 'athletic' });
  const spawn = nav.nearest(plan.anchors.spawn[0], plan.anchors.spawn[2], plan.anchors.spawn[1]);
  const reach = nav.search(spawn);
  const nodes = nav.nodes.filter((n, i) => reach.reached(i));
  // occupancy on a 0.5 m grid from every standing part of every non-terrain piece
  const occ = new Set(), built = new Set();
  let props = 0;
  const key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  for (const o of objects) {
    const d = o.diorama;
    if (!d?.parts || SKIP_KINDS.has(d.kind)) continue;
    const ry = o.rot?.[1] || 0, c = Math.cos(ry), s = Math.sin(ry);
    const isBuilt = BUILT_KINDS.has(d.kind);
    for (const p of d.parts) {
      if (LIQUID.has(p.m) || p.s[1] < 0.3) continue;
      const big = isBuilt || (p.s[1] >= 2.4 && p.s[0] * p.s[2] >= 6);
      if (!big) props++;
      const x = o.pos[0] + p.p[0] * c + p.p[2] * s, z = o.pos[2] - p.p[0] * s + p.p[2] * c;
      const a = (p.r?.[1] || 0) + ry, hx = (Math.abs(p.s[0] * Math.cos(a)) + Math.abs(p.s[2] * Math.sin(a))) / 2, hz = (Math.abs(p.s[0] * Math.sin(a)) + Math.abs(p.s[2] * Math.cos(a))) / 2;
      for (let u = x - hx; u <= x + hx + 1e-6; u += CELL) for (let v = z - hz; v <= z + hz + 1e-6; v += CELL) {
        occ.add(key(u, v));
        if (big) built.add(key(u, v));
      }
    }
  }
  const r = Math.ceil(NEAR / CELL);
  const nearSomething = n => {
    const ix = Math.floor(n.x / CELL), iz = Math.floor(n.z / CELL);
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dz * dz <= r * r && occ.has(`${ix + dx},${iz + dz}`)) return true;
    return false;
  };
  const open = nodes.filter(n => !nearSomething(n));
  // connected open patches (4-neighbours on the node grid, steps up to 0.35 m)
  const byCell = new Map();
  for (const n of open) { const k = `${n.ix},${n.iz}`; if (!byCell.has(k)) byCell.set(k, []); byCell.get(k).push(n); }
  const seen = new Set();
  let best = { area: 0, x: 0, z: 0 };
  for (const n of open) {
    if (seen.has(n)) continue;
    const stack = [n]; seen.add(n);
    let count = 0, sx = 0, sz = 0;
    while (stack.length) {
      const m = stack.pop(); count++; sx += m.x; sz += m.z;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const q of byCell.get(`${m.ix + dx},${m.iz + dz}`) || []) {
        if (!seen.has(q) && Math.abs(q.h - m.h) <= 0.35) { seen.add(q); stack.push(q); }
      }
    }
    const area = count * 0.25;
    if (area > best.area) best = { area, x: sx / count, z: sz / count };
  }
  const b = nav.bounds, footprint = (b.maxX - b.minX) * (b.maxZ - b.minZ);
  const floor = nodes.length * 0.25;
  return {
    open: +(open.length / Math.max(1, nodes.length)).toFixed(3),
    patch: Math.round(best.area), patchAt: [Math.round(best.x), Math.round(best.z)],
    built: +(built.size * CELL * CELL / footprint).toFixed(3),
    props: +(props / Math.max(1, floor) * 100).toFixed(1),
    floor: Math.round(floor),
  };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const out = process.argv[2] || 'output/diorama-density.json';
  const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
  const rows = [];
  for (const e of CATALOG) {
    if (ids && !ids.has(e.id)) continue;
    if (process.env.LAYOUT && e.layout !== process.env.LAYOUT) continue;
    const g = generateDiorama(catalogRequest(e));
    rows.push({ id: e.id, mode: e.mode, layout: e.layout, ...measureDensity(g.objects, g.plan) });
  }
  fs.writeFileSync(out, JSON.stringify(rows, null, 1));
  // per type: mean of each number, emptiest first
  const types = {};
  for (const r of rows) (types[`${r.mode}/${r.layout}`] ||= []).push(r);
  const mean = (list, k) => list.reduce((a, r) => a + r[k], 0) / list.length;
  const table = Object.entries(types).map(([t, list]) => ({ type: t, n: list.length, open: +mean(list, 'open').toFixed(2), patch: Math.round(mean(list, 'patch')), built: +mean(list, 'built').toFixed(2), props: +mean(list, 'props').toFixed(1) }));
  table.sort((a, b) => b.open - a.open);
  console.log('type'.padEnd(22), 'n'.padStart(3), 'open'.padStart(6), 'patch m²'.padStart(9), 'built'.padStart(6), 'props/100m²'.padStart(12));
  for (const t of table) console.log(t.type.padEnd(22), String(t.n).padStart(3), t.open.toFixed(2).padStart(6), String(t.patch).padStart(9), t.built.toFixed(2).padStart(6), t.props.toFixed(1).padStart(12));
  console.log(`${rows.length} maps -> ${out}`);
}
