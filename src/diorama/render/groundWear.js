// (2026-11-30, docs chapter 57) Where the ground of a stage is worn or damp, as a small map over the stage seen from
// above (0.5 m cells). The ground shader (render/geometry.js) reads it so that grass thins to soil along paths and at
// the foot of buildings, and the ground darkens at the water's edge. Only drawing: nothing here is saved or collides.
//   r: worn (paths, plazas, building feet), g: damp (water), b: ground present (natural floor top), a: unused
// Pure function of the stage objects (no three.js), so tests can check it in Node.
export const WEAR_CELL = 0.5;
const LIQ = new Set(['water', 'goo']);
const isGroundTop = p => (p.tx === 'grass' || p.tx === 'ground') && p.g === 'box';

// world-space axis-aligned rectangle of a part's footprint: [x0, z0, x1, z1, bottomY, topY]
function footprint(obj, p) {
  const a = obj.rot?.[1] || 0, ca = Math.cos(a), sa = Math.sin(a);
  const ry = (p.r?.[1] || 0) - (p.g === 'pyr' ? Math.PI / 4 : 0);
  const cr = Math.cos(ry), sr = Math.sin(ry);
  const hx = p.s[0] / 2, hz = (p.g === 'torus' ? p.s[0] : p.s[2]) / 2;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [dx, dz] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) {
    const lx = p.p[0] + dx * cr + dz * sr, lz = p.p[2] - dx * sr + dz * cr;
    const wx = obj.pos[0] + lx * ca + lz * sa, wz = obj.pos[2] - lx * sa + lz * ca;
    x0 = Math.min(x0, wx); x1 = Math.max(x1, wx); z0 = Math.min(z0, wz); z1 = Math.max(z1, wz);
  }
  const y = obj.pos[1] + p.p[1];
  return [x0, z0, x1, z1, y - p.s[1] / 2, y + p.s[1] / 2];
}

// isPaved(part): true for path / plaza tops (render/geometry.js passes its town-slab test)
export function groundWear(objects, { isPaved = () => false, maxCells = 320 } = {}) {
  const rows = [];
  for (const o of objects || []) {
    if (!o?.diorama?.parts || !o.pos) continue;
    for (const p of o.diorama.parts) {
      if (p.sw !== undefined || !p.s || !p.p) continue;
      rows.push({ p, f: footprint(o, p) });
    }
  }
  const ground = rows.filter(r => isGroundTop(r.p));
  if (!ground.length) return null;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const { f } of rows) { x0 = Math.min(x0, f[0]); z0 = Math.min(z0, f[1]); x1 = Math.max(x1, f[2]); z1 = Math.max(z1, f[3]); }
  const cell = Math.max(WEAR_CELL, Math.max(x1 - x0, z1 - z0) / maxCells);
  const W = Math.ceil((x1 - x0) / cell) + 1, D = Math.ceil((z1 - z0) / cell) + 1;
  const top = new Float32Array(W * D).fill(NaN);
  const worn = new Float32Array(W * D), damp = new Float32Array(W * D), has = new Uint8Array(W * D);
  const each = (f, fn) => {
    const i0 = Math.max(0, Math.floor((f[0] - x0) / cell)), i1 = Math.min(W - 1, Math.ceil((f[2] - x0) / cell) - 1);
    const j0 = Math.max(0, Math.floor((f[1] - z0) / cell)), j1 = Math.min(D - 1, Math.ceil((f[3] - z0) / cell) - 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) fn(j * W + i);
  };
  for (const { f } of ground) each(f, k => { has[k] = 1; top[k] = Number.isNaN(top[k]) ? f[5] : Math.max(top[k], f[5]); });
  // ground height near a cell (the cell itself or the nearest ground within 2 m), for "stands on the ground" tests
  const near = Math.ceil(2 / cell);
  const groundAt = k => {
    if (!Number.isNaN(top[k])) return top[k];
    const i = k % W, j = (k / W) | 0;
    for (let r = 1; r <= near; r++) for (let dj = -r; dj <= r; dj++) for (const di of [-r, r]) {
      const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < W && b < D && !Number.isNaN(top[b * W + a])) return top[b * W + a];
    }
    return NaN;
  };
  for (const { p, f } of rows) {
    if (isGroundTop(p)) continue;
    if (LIQ.has(p.m)) { each(f, k => { damp[k] = 1; }); continue; }
    if (p.m === 'foam' || p.m === 'cloud' || p.m === 'glow' || p.m === 'roomglow' || p.m === 'glass') continue;
    const area = (f[2] - f[0]) * (f[3] - f[1]);
    const paved = isPaved(p) && p.s[1] <= 0.45;
    const standing = p.g === 'box' && p.s[1] >= 1.5 && area >= 1.5 && p.tx !== 'wall' && p.m !== 'leaf';
    if (!paved && !standing) continue;
    // only where it meets the ground: a paved top level with it, a body whose foot is at it
    const mid = Math.min(W * D - 1, Math.max(0, Math.round(((f[1] + f[3]) / 2 - z0) / cell) * W + Math.round(((f[0] + f[2]) / 2 - x0) / cell)));
    const g = groundAt(mid);
    if (Number.isNaN(g)) continue;
    if (paved ? Math.abs(f[5] - g) > 0.45 : f[4] > g + 0.4 || f[5] < g + 1.2) continue;
    each(f, k => { worn[k] = 1; });
  }
  // soften: two box blurs (wear and damp reach about 2 m from their source)
  const blur = (src, r) => {
    const tmp = new Float32Array(W * D), out = new Float32Array(W * D);
    for (let j = 0; j < D; j++) { let s = 0; for (let i = -r; i < W + r; i++) { if (i + r < W) s += src[j * W + i + r] || 0; if (i - r - 1 >= 0) s -= src[j * W + i - r - 1]; if (i >= 0 && i < W) tmp[j * W + i] = s / (2 * r + 1); } }
    for (let i = 0; i < W; i++) { let s = 0; for (let j = -r; j < D + r; j++) { if (j + r < D) s += tmp[(j + r) * W + i]; if (j - r - 1 >= 0) s -= tmp[(j - r - 1) * W + i]; if (j >= 0 && j < D) out[j * W + i] = s / (2 * r + 1); } }
    return out;
  };
  const rw = Math.max(1, Math.round(1.3 / cell)), rd = Math.max(1, Math.round(1.3 / cell));
  const w2 = blur(blur(worn, rw), rw), d2 = blur(blur(damp, rd), rd);
  const data = new Uint8Array(W * D * 4);
  for (let k = 0; k < W * D; k++) {
    data[k * 4] = Math.round(255 * Math.min(1, w2[k] * 2.2));
    data[k * 4 + 1] = Math.round(255 * Math.min(1, d2[k] * 1.8));
    data[k * 4 + 2] = has[k] ? 255 : 0;
    data[k * 4 + 3] = 255;
  }
  return { data, W, D, box: [x0, z0, W * cell, D * cell], cell };
}
