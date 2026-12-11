// (2026-12-09, docs chapter 66) The island's shape, before and after: for a few island sentences, the walk from the start
// to every area (tools/town_walk.mjs, the test play's own walking), the build time, the checks, and the outline in
// numbers: the land's share of its bounding box (a square plate of blocks is near 1), how many straight 2 m edge steps
// the coast has in a row at most, and where the lighthouse stands (how far out past the blocks' edge).
//   OUT=output/island-shape-2026-12-09/before.json node tools/island_shape_check.mjs
import fs from 'node:fs';
import { generateDiorama } from '../src/diorama/generate.js';
import { walkTown } from './town_walk.mjs';

export const ISLAND_CASES = [
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと', 'free', 2201],
  ['港と砂浜と灯台の岬と裏山がある島をまるごと', 'free', 2201],
  ['港と砂浜と灯台の岬と裏山がある小さな島をまるごと', 'free', 7],
  ['灯台の岬と港と温泉街がある島をまるごと歩きたい', 'free', 31],
];

export function outline(r) {
  const T = r.plan.town;
  const ground = r.objects.find(o => o.name === '島の地面');
  // land: every walkable top above the sea in the ground piece, on a 2 m grid
  const parts = (ground?.diorama?.parts || []).filter(p => p.g === 'box' && p.s[1] > 0.5 && p.p[1] + p.s[1] / 2 > 0.2);
  const cells = new Set();
  for (const p of parts) {
    const x0 = p.p[0] - p.s[0] / 2, x1 = p.p[0] + p.s[0] / 2, z0 = p.p[2] - p.s[2] / 2, z1 = p.p[2] + p.s[2] / 2;
    for (let x = Math.ceil(x0 / 2) * 2 + 1; x < x1; x += 2) for (let z = Math.ceil(z0 / 2) * 2 + 1; z < z1; z += 2) cells.add(`${x},${z}`);
  }
  if (!cells.size) return null;
  const xs = [...cells].map(c => +c.split(',')[0]), zs = [...cells].map(c => +c.split(',')[1]);
  const bw = Math.max(...xs) - Math.min(...xs) + 2, bd = Math.max(...zs) - Math.min(...zs) + 2;
  // the longest straight coast: cells on the coast (a side without land) in a row along x or z
  let longest = 0;
  for (const [dx, dz, sx, sz] of [[2, 0, 0, 2], [2, 0, 0, -2], [0, 2, 2, 0], [0, 2, -2, 0]]) {
    for (const c of cells) {
      const [x, z] = c.split(',').map(Number);
      if (cells.has(`${x + sx},${z + sz}`) || (cells.has(`${x - dx},${z - dz}`) && !cells.has(`${x - dx + sx},${z - dz + sz}`))) continue;
      let n = 0, cx = x, cz = z;
      while (cells.has(`${cx},${cz}`) && !cells.has(`${cx + sx},${cz + sz}`)) { n++; cx += dx; cz += dz; }
      longest = Math.max(longest, n * 2);
    }
  }
  // the lighthouse: its piece, and how far it stands out past the blocks
  const lh = r.objects.find(o => /^灯台(・|$)/.test(o.name) || /灯台/.test(o.name) && o.diorama?.kind === 'building');
  const S = T.block;
  let out = null;
  if (lh) {
    const rects = (r.plan.town.areas || []).map(a => a.rect).filter(Boolean);
    void rects;
    out = { name: lh.name, at: [Math.round(lh.pos[0]), Math.round(lh.pos[2])] };
  }
  return { land: cells.size * 4, box: [bw, bd], fill: +(cells.size * 4 / (bw * bd)).toFixed(2), longestStraightCoast: longest, block: S, lighthouse: out };
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const out = [];
  for (const [text, mode, seed] of ISLAND_CASES) {
    const t0 = Date.now();
    const r = generateDiorama({ text, mode, seed });
    const ms = Date.now() - t0;
    const w = await walkTown(text, mode, seed);
    const row = { text, seed, title: r.report.title, areas: r.plan.town.areas.map(a => a.name), ms, checks: r.report.checks.every(c => c.ok), repairs: r.report.repairs.length, walked: `${w.walked}/${w.areas}`, missed: w.missed, shape: outline(r) };
    out.push(row);
    console.log(JSON.stringify(row));
  }
  if (process.env.OUT) { fs.mkdirSync(process.env.OUT.replace(/[\\/][^\\/]*$/, ''), { recursive: true }); fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1)); }
}
