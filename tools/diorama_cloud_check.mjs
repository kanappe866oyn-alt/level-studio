// Do clouds cover the island in the overview? The camera is placed exactly as the editor places it (the stage's
// overview request fitted with render/fitView.js, fov 50) for a wide and a narrower canvas. Points are sampled on
// the island's floor (the terrain's walkable tops, every 2 m) and down its outer rim; a point counts as covered when
// the line from the camera to it passes through a cloud (parts drawn with the 'cloud' material, as ellipsoids).
//   node tools/diorama_cloud_check.mjs [out.json]      (IDS=... to limit; ALL=1 for all 76, else one per type)
import fs from 'node:fs';
import { PerspectiveCamera, Vector3 } from 'three';
import { CATALOG, catalogRequest } from '../src/diorama/catalog.js';
import { generateDiorama } from '../src/diorama/generate.js';
import { fitView } from '../src/diorama/render/fitView.js';

const ASPECTS = [2.3, 1.6];

export function cloudCover(objects, report) {
  const clouds = [];
  for (const o of objects) for (const p of o.diorama?.parts || []) if (p.m === 'cloud') clouds.push({ c: [o.pos[0] + p.p[0], o.pos[1] + p.p[1], o.pos[2] + p.p[2]], r: p.s.map(v => v / 2), owner: o.name });
  // floor points and rim points from the terrain's walkable tops
  const tops = [];
  for (const o of objects) {
    if (o.diorama?.kind !== 'terrain') continue;
    for (const c of o.diorama.colliders || []) {
      if (!c.walk) continue;
      const y = o.pos[1] + c.p[1] + c.s[1] / 2, cx = o.pos[0] + c.p[0], cz = o.pos[2] + c.p[2];
      for (let x = cx - c.s[0] / 2 + 0.5; x < cx + c.s[0] / 2; x += 2) for (let z = cz - c.s[2] / 2 + 0.5; z < cz + c.s[2] / 2; z += 2) tops.push([x, y, z]);
    }
  }
  const key = (x, z) => `${Math.round(x / 2)},${Math.round(z / 2)}`;
  const have = new Set(tops.map(([x, , z]) => key(x, z)));
  const floor = tops, rim = [];
  for (const [x, y, z] of tops) {
    const edge = [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dz]) => !have.has(key(x + dx, z + dz)));
    if (edge) for (const d of [0.5, 1.5, 2.5, 3.2]) rim.push([x, y - d, z]);
  }
  const blocked = (from, to) => {
    for (const cl of clouds) {
      const o = [0, 1, 2].map(a => (from[a] - cl.c[a]) / cl.r[a]), d = [0, 1, 2].map(a => (to[a] - from[a]) / cl.r[a]);
      const A = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, B = 2 * (o[0] * d[0] + o[1] * d[1] + o[2] * d[2]), C = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - 1;
      const disc = B * B - 4 * A * C;
      if (disc < 0) continue;
      const t0 = (-B - Math.sqrt(disc)) / (2 * A), t1 = (-B + Math.sqrt(disc)) / (2 * A);
      if (t1 > 0 && t0 < 0.985) return cl;
    }
    return null;
  };
  const result = {};
  const who = {};
  for (const aspect of ASPECTS) {
    const cam = new PerspectiveCamera(50, aspect, 0.1, 2000);
    const view = fitView(report.camera, cam);
    const eye = view.position;
    const share = list => { let n = 0; for (const p of list) { const cl = blocked(eye, p); if (cl) { n++; who[cl.owner] = (who[cl.owner] || 0) + 1; } } return +(n / Math.max(1, list.length)).toFixed(3); };
    result[aspect] = { floor: share(floor), rim: share(rim) };
  }
  return { clouds: clouds.length, ...result, worst: Math.max(...ASPECTS.map(a => Math.max(result[a].floor, result[a].rim))), by: who };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const out = process.argv[2] || 'output/diorama-clouds.json';
  const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
  const seen = new Set(), rows = [];
  for (const e of CATALOG) {
    const t = `${e.mode}/${e.layout}`;
    if (ids ? !ids.has(e.id) : (!process.env.ALL && seen.has(t))) continue;
    seen.add(t);
    const g = generateDiorama(catalogRequest(e));
    const r = cloudCover(g.objects, g.report);
    rows.push({ id: e.id, type: t, ...r });
    console.log(t.padEnd(22), e.id.padEnd(40), `clouds ${String(r.clouds).padStart(3)}`, ASPECTS.map(a => `[${a}] floor ${(r[a].floor * 100).toFixed(1)}% rim ${(r[a].rim * 100).toFixed(1)}%`).join('  '), Object.keys(r.by).join(','));
  }
  fs.writeFileSync(out, JSON.stringify(rows, null, 1));
  console.log(`${rows.length} maps, ${rows.filter(r => r.worst > 0).length} with clouds over the island -> ${out}`);
}
