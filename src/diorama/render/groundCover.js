// (2026-11-30, docs chapter 57) Ground cover: grass tufts, a few flowers and clover, ferns and mushrooms in the jungle,
// dry tufts and small stones on sand and earth, scattered on the natural ground of a stage. Only drawing: no collider,
// not saved, not clickable. Kept off paved ground (it is not natural ground), off worn and damp ground (render/groundWear.js),
// away from anything standing on the ground (colliders with a margin), and clear round the start, the goal, the checkpoints
// and the other markers the checks use. Deterministic: the same stage always gets the same cover.
// Pure function (no three.js) so tests can check it in Node; components/GroundCover.jsx draws the points instanced.
import { groundKind, finish56 } from './geometry.js';

// (2026-12-01, docs chapter 58) kept here, not in components/GroundCover.jsx, so that file only exports its component
// (react-refresh/only-export-components)
const search = typeof location !== 'undefined' ? location.search : '';
export const COVER_ON = !finish56 && !/[?&]cover=0\b/.test(search);
// (ch.57) the cover shrinks away between FADE_NEAR and FADE_FAR metres from the camera (from the overview the tufts read
// as specks; a walker sees them round their feet)
export const FADE_NEAR = 18, FADE_FAR = 32;

export const COVER = {
  tuft: ['vegetation-lite/plant21', 'vegetation-lite/plant22', 'vegetation-lite/plant23', 'vegetation-lite/plant24'],
  flower: ['vegetation-lite/plant12', 'vegetation-lite/plant14'],
  clover: ['vegetation-lite/plant18'],
  fern: ['vegetation-lite/plant20'],
  mushroom: ['vegetation-lite/plant29'],
  pebble: ['pebble'],
};
// per ground kind: [kind, per square metre (before clumping), height range m]
const MIX = {
  grass: [['tuft', 0.42, [0.38, 0.7]], ['flower', 0.025, [0.35, 0.55]], ['clover', 0.03, [0.15, 0.22]]],
  ground: [['tuft', 0.08, [0.25, 0.45]], ['pebble', 0.04, [0.08, 0.22]]],
  earth: [['tuft', 0.05, [0.22, 0.4]], ['pebble', 0.07, [0.08, 0.2]]],
  sand: [['tuft', 0.018, [0.25, 0.4]], ['pebble', 0.03, [0.08, 0.18]]],
  snow: [],
};
const JUNGLE = [['fern', 0.035, [0.6, 0.9]], ['mushroom', 0.006, [0.15, 0.25]]];
export const MARKER_CLEAR = 3.5, COLLIDER_MARGIN = 0.6, MAX_POINTS = 2400;

const hash = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
// value noise for clumping (tufts grow in patches)
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz, 7), b = hash(ix + 1, iz, 7), c = hash(ix, iz + 1, 7), d = hash(ix + 1, iz + 1, 7);
  return (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
}
const toWorld = (o, lp) => { const a = o.rot?.[1] || 0, c = Math.cos(a), s = Math.sin(a); return [o.pos[0] + lp[0] * c + lp[2] * s, o.pos[1] + lp[1], o.pos[2] - lp[0] * s + lp[2] * c]; };
function rectOf(o, p, s, ry = 0) {
  const a = (o.rot?.[1] || 0) + ry, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
  const w = p ? toWorld(o, p) : o.pos, hx = (s[0] * c + s[2] * sn) / 2, hz = (s[0] * sn + s[2] * c) / 2;
  return [w[0] - hx, w[2] - hz, w[0] + hx, w[2] + hz, w[1] - s[1] / 2, w[1] + s[1] / 2];
}

// wear: the map from groundWear (optional). theme: { id } of the stage (jungle worlds get ferns)
export function coverPoints(objects, { wear = null, jungle = false, step = 0.9 } = {}) {
  const ground = [], blockers = [], markers = [];
  for (const o of objects || []) {
    if (!o?.pos) continue;
    if (o.role && o.role !== 'diorama') { markers.push(o.pos); continue; }
    const d = o.diorama; if (!d) continue;
    for (const p of d.parts || []) if ((p.tx === 'grass' || p.tx === 'ground') && p.g === 'box' && p.sw === undefined) ground.push({ r: rectOf(o, p.p, p.s, p.r?.[1] || 0), kind: groundKind(p.c, p.tx) });
    for (const c of d.colliders || []) blockers.push(rectOf(o, c.p, c.s, c.ry || 0));
    for (const m of d.models || []) blockers.push(rectOf(o, m.p, [1.2, m.h, 1.2]));
  }
  const out = [];
  const wearAt = (x, z) => {
    if (!wear) return [0, 0];
    const i = Math.floor((x - wear.box[0]) / wear.cell), j = Math.floor((z - wear.box[1]) / wear.cell);
    if (i < 0 || j < 0 || i >= wear.W || j >= wear.D) return [0, 0];
    const k = (j * wear.W + i) * 4; return [wear.data[k] / 255, wear.data[k + 1] / 255];
  };
  for (const g of ground) {
    const [x0, z0, x1, z1, , top] = g.r;
    const mix = [...(MIX[g.kind] || []), ...(jungle && g.kind !== 'snow' ? JUNGLE : [])];
    if (!mix.length) continue;
    for (let x = Math.ceil(x0 / step) * step; x < x1; x += step) for (let z = Math.ceil(z0 / step) * step; z < z1; z += step) {
      // one candidate per cell, jittered; the clump noise thins it out in places
      const px = x + (hash(x, z, 1) - 0.5) * step, pz = z + (hash(x, z, 2) - 0.5) * step;
      if (px < x0 + 0.2 || px > x1 - 0.2 || pz < z0 + 0.2 || pz > z1 - 0.2) continue;
      const clump = vnoise(px / 3.1, pz / 3.1) * 0.7 + vnoise(px / 9.0 + 4, pz / 9.0) * 0.5;
      const r = hash(px, pz, 3);
      let acc = 0, pick = null;
      for (const [kind, density, hr] of mix) {
        const dens = density * step * step * (kind === 'tuft' || kind === 'clover' ? Math.max(0, clump * 1.6 - 0.35) * 1.8 : 1);
        acc += dens;
        if (r < acc) { pick = [kind, hr]; break; }
      }
      if (!pick) continue;
      const [wn, dp] = wearAt(px, pz);
      if (wn > 0.12 || (dp > 0.35 && pick[0] !== 'pebble')) continue;
      if (markers.some(m => Math.hypot(m[0] - px, m[2] - pz) < MARKER_CLEAR)) continue;
      // anything standing on this ground (a collider reaching from below the top to above it), with a margin
      if (blockers.some(b => b[5] > top + 0.05 && b[4] < top + 2.2 && px > b[0] - COLLIDER_MARGIN && px < b[2] + COLLIDER_MARGIN && pz > b[1] - COLLIDER_MARGIN && pz < b[3] + COLLIDER_MARGIN)) continue;
      const list = COVER[pick[0]];
      const path = list[Math.floor(hash(px, pz, 4) * list.length) % list.length];
      out.push({ path, kind: pick[0], p: [+px.toFixed(3), +top.toFixed(3), +pz.toFixed(3)], ry: hash(px, pz, 5) * Math.PI * 2, h: pick[1][0] + (pick[1][1] - pick[1][0]) * hash(px, pz, 6), tint: (pick[0] === 'tuft' ? 1.08 : 0.9) + 0.25 * hash(px, pz, 8) });
      if (out.length >= MAX_POINTS) return out;
    }
  }
  return out;
}
