// The areas of a joined world (2026-11-18, docs chapter 43): each stage of a joined world (objects whose ids start with
// j<i>_, join.js) keeps its own sky and light (the env of its terrain piece). The renderer uses these to colour a sky
// dome by direction (each island under its own sky) and, in test play, to change the light to the area the player is in.
// A scene of one stage has no areas, and its sky and light stay as they were.
export function joinedAreas(objects = []) {
  const byStage = new Map();
  for (const o of objects) {
    if (o.role !== 'diorama' || o.diorama?.kind !== 'terrain') continue;
    const m = String(o.id || '').match(/^j(\d+)_/);
    if (!m) continue;
    const i = Number(m[1]);
    const a = byStage.get(i) || { index: i, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, env: null };
    a.x0 = Math.min(a.x0, o.pos[0] - o.size[0] / 2); a.x1 = Math.max(a.x1, o.pos[0] + o.size[0] / 2);
    a.z0 = Math.min(a.z0, o.pos[2] - o.size[2] / 2); a.z1 = Math.max(a.z1, o.pos[2] + o.size[2] / 2);
    if (!a.env && o.diorama.env) a.env = o.diorama.env;
    byStage.set(i, a);
  }
  const areas = [...byStage.values()].filter(a => a.env).sort((a, b) => a.index - b.index).map(a => ({ ...a, cx: (a.x0 + a.x1) / 2, cz: (a.z0 + a.z1) / 2 }));
  return areas.length >= 2 ? areas : [];
}

// the area a point stands in (inside its footprint), else the nearest by distance to its footprint
export function areaAt(areas, x, z) {
  let best = null, bestD = Infinity;
  for (const a of areas) {
    const dx = Math.max(a.x0 - x, 0, x - a.x1), dz = Math.max(a.z0 - z, 0, z - a.z1), d = Math.hypot(dx, dz);
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

const hex = c => { const n = parseInt(String(c || '#888888').slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
// the sky's colour seen from `center` toward the horizontal direction (dx, dz): each area weighs by how nearly it lies
// that way (a narrow cone, so the sky changes between the islands, not everywhere at once)
export function skyColorToward(areas, center, dx, dz) {
  let sum = [0, 0, 0], wsum = 0;
  const dl = Math.hypot(dx, dz) || 1;
  for (const a of areas) {
    const ax = a.cx - center[0], az = a.cz - center[1], al = Math.hypot(ax, az);
    const cos = al < 1 ? 0.5 : (ax * dx + az * dz) / (al * dl);
    const w = Math.pow(Math.max(0.02, (cos + 1) / 2), 14);
    const c = hex(a.env.sky?.bg);
    sum = sum.map((v, k) => v + c[k] * w); wsum += w;
  }
  return toHex(sum.map(v => v / wsum));
}
export function areasCenter(areas) {
  const x0 = Math.min(...areas.map(a => a.x0)), x1 = Math.max(...areas.map(a => a.x1)), z0 = Math.min(...areas.map(a => a.z0)), z1 = Math.max(...areas.map(a => a.z1));
  return [(x0 + x1) / 2, (z0 + z1) / 2];
}
