// (2026-12-01, docs chapter 59) Round bushes and the giant tree, drawn closer to the textured MegaKit trees.
// A stage builds bushes and the crowns of its shape-made trees as leaf spheres ({ g: 'sphere', m: 'leaf' }), and the
// giant tree landmark (kit.js 'giant_tree') as a 3.2 x 12 m tapered trunk, four root logs and seven 6.5 m leaf spheres.
// Options shown to the user (address switches for the comparison pictures):
//   ?bush=blob  every leaf sphere is drawn as a lumpy clump of leaf balls (geometry.js 'blob', same box)
//   ?bush=mega  a bush on the ground is drawn as the MegaKit Bush_Common model (CC0; a light copy with its red leaves
//               turned green, public/vegetation-lite/bush16) filling its box, tinted a little toward the ball's colour;
//               crowns of shape-made trees become lumpy clumps
//   ?bigtree=mega     the giant tree is drawn as a broad MegaKit tree (vegetation-lite/twisted1), its trunk as thick
//                     as the shape-made one (a little more), its lowest leaves above a walker
//   ?bigtree=rebuild  the giant tree keeps its trunk and roots; its crown becomes lumpy clumps on branches
// Drawing only: the parts, colliders and places stay as they are (collider-free leaves are walk-through anyway).
// Pure data (no three.js): render/details.js and components/DioramaObject.jsx call these.
// (2026-12-01, the user's reference: a broad old tree, short thick trunk, branches spreading from low, a wide dome)
// MegaKit TwistedTree_1 (CC0, the same archive as the other trees; its red leaves turned green, public/vegetation-lite/
// twisted1). Measured round the spot it stands on (tests/dioramaIndoor59.test.mjs reads the GLB): lowest leaves at 0.158
// of its height, bark below them (above the root flare) at most 0.112 of its height from the axis, crown radius 0.59.
// (no import of vegetation.js: geometry.js -> details.js -> here would load it before geometry.js is ready)
export const GIANT_MODEL = 'vegetation-lite/twisted1';
export const GIANT_FIT = { leaf: 0.158, bark: 0.1118 };
// (the user, 2026-12-01: a big old tree, thicker, its leafy branches spreading wide) 17 m tall and stretched 1.35 times
// across: a trunk about 5.1 m across (its collider, unchanged, is 2.6 m: a walker stops 1.2 m inside the bark), a crown
// about 27 m wide, the lowest leaves 2.7 m up
export const GIANT_H = 17, GIANT_SXZ = 1.35, GIANT_TRUNK = 2 * GIANT_FIT.bark * GIANT_H * GIANT_SXZ, GIANT_SPREAD = 1;
const LEAF_CLEAR = 2.05;

const search = typeof location !== 'undefined' ? location.search : '';
const old = /[?&]finish=(old|ch55|ch56|ch57|ch58)\b/.test(search);
export const BUSH_LOOK = { v: old ? 'sphere' : (search.match(/[?&]bush=(sphere|blob|mega)(&|$)/) || [])[1] || 'mega' };
// (2026-12-04, docs chapter 61 stage 6) options for the user: the desert's bushes from the overview (black dots):
// ?desertbush=a as before; b sun-dried, much lighter and yellower; c as b and 1.6 times as big. RENDER_ENV.theme is the stage's
// world (App.jsx sets it from the stage's env)
export const RENDER_ENV = { theme: null };
// (the user chose c, 2026-12-04)
export const DESERT_BUSH = { v: old ? 'a' : (search.match(/[?&]desertbush=(a|b|c)(&|$)/) || [])[1] || 'c' };
export const BIGTREE_LOOK = { v: old ? 'shapes' : (search.match(/[?&]bigtree=(shapes|mega|rebuild)(&|$)/) || [])[1] || 'mega' };
export const BUSH_MODEL = 'vegetation-lite/bush16';
// Bush_Common's box (model_dimensions.json /plant/16.glb): 1.91 x 1.58 x 1.97 m
const BUSH_SIZE = [1.915, 1.582, 1.965];

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const woodish = h => { if (!/^#[0-9a-f]{6}$/i.test(h || '')) return false; const [r, g, b] = rgb(h), mx = Math.max(r, g, b), mn = Math.min(r, g, b); return mx === r && mx - mn > 0.08 && mx < 0.75; };
// a green leaf colour (hue 60-170, some colour, not near white)
export function greenLeaf(h) {
  if (!/^#[0-9a-f]{6}$/i.test(h || '')) return false;
  const [r, g, b] = rgb(h), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.08 || mx > 0.92 && mn > 0.8) return false;
  let hue = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  if (hue < 0) hue += 360;
  return hue >= 60 && hue <= 170;
}
const leafBall = p => p?.g === 'sphere' && p.m === 'leaf' && p.sw === undefined && p.a === undefined;

// the leaf spheres of a list that crown a trunk (a brown upright cylinder under them in the same list)
export function crownSet(parts) {
  const trunks = parts.filter(p => (p.g === 'cyl' || p.g === 'box') && woodish(p.c) && p.s && p.s[1] > Math.max(p.s[0], p.s[2]) * 1.4 && Math.abs(p.r?.[0] || 0) < 0.05 && Math.abs(p.r?.[2] || 0) < 0.05);
  const out = new Set();
  parts.forEach((p, i) => {
    if (!leafBall(p)) return;
    const r = Math.max(p.s[0], p.s[2]) / 2;
    if (trunks.some(t => Math.hypot(t.p[0] - p.p[0], t.p[2] - p.p[2]) < r + 0.6 && t.p[1] + t.s[1] / 2 > p.p[1] - p.s[1] / 2 - 1.2 && t.p[1] < p.p[1])) out.add(i);
  });
  return out;
}
// a leaf sphere that is a bush (not a crown, not huge)
export const isBush = (p, crowns, i) => leafBall(p) && !crowns.has(i) && Math.max(p.s[0], p.s[2]) <= 3.2 && p.s[1] <= 2.4 && p.s[1] >= 0.25;

// the giant tree's parts in a list: { trunk, roots[], crown[], plaque } (indices) or null
export function giantTree(parts) {
  const ti = parts.findIndex(p => p.g === 'cyl' && Math.abs(p.s[0] - 3.2) < 0.01 && Math.abs(p.s[1] - 12) < 0.01 && (p.taper ?? 1) < 0.9 && woodish(p.c));
  if (ti < 0) return null;
  const t = parts[ti], base = t.p[1] - t.s[1] / 2;
  const roots = [], crown = [];
  let plaque = -1;
  parts.forEach((p, i) => {
    if (i === ti) return;
    const d = Math.hypot(p.p[0] - t.p[0], p.p[2] - t.p[2]);
    if (p.g === 'cyl' && woodish(p.c) && d < 3 && p.p[1] < base + 1.5 && Math.abs(p.r?.[0] || 0) > 0.2) roots.push(i);
    else if (leafBall(p) && p.s[0] >= 5 && p.p[1] > base + 10 && d < 6) crown.push(i);
    else if (p.g === 'box' && p.m === 'glow' && d < 2.2 && Math.abs(p.p[1] - (base + 6)) < 0.5) plaque = i;
  });
  return crown.length >= 4 ? { trunk: ti, roots, crown, plaque, base, at: [t.p[0], base, t.p[2]], ry: t.r?.[1] || 0 } : null;
}

// draw-only parts added for the rebuilt giant tree: branches from the trunk's top out to each clump (wood, tapered)
export function giantBranches(parts, g) {
  const t = parts[g.trunk], top = t.p[1] + t.s[1] / 2 - 0.6, out = [];
  for (const i of g.crown) {
    const c = parts[i], dx = c.p[0] - t.p[0], dz = c.p[2] - t.p[2], dy = c.p[1] - 1.2 - top, len = Math.hypot(dx, dy, dz);
    if (Math.hypot(dx, dz) < 0.5) continue;
    // a cylinder from the trunk top towards the clump's underside: turned about y to face it, tilted from upright
    const ry = Math.atan2(dx, dz), tilt = Math.atan2(Math.hypot(dx, dz), dy);
    out.push({ g: 'cyl', p: [t.p[0] + dx / 2, top + dy / 2, t.p[2] + dz / 2], s: [0.7, len, 0.7], r: [tilt, ry, 0], c: t.c, seg: 8, taper: 0.6, _detail: true });
  }
  return out;
}

// models a piece draws in place of some of its parts: { hide: Set of part indices, models: [{ path, p, h, ry, sxz, fit }] }
export function foliageSwaps(parts) {
  const hide = new Set(), models = [];
  if (!parts?.length) return { hide, models };
  if (BIGTREE_LOOK.v === 'mega') {
    const g = giantTree(parts);
    if (g) {
      // (the user, 2026-12-01: thicker and bigger, like a broad old tree) GIANT_H tall, GIANT_SXZ across
      const path = GIANT_MODEL, fit = GIANT_FIT, h = GIANT_H, sxz = GIANT_SXZ;
      if (fit.leaf * h >= LEAF_CLEAR) {
        for (const i of [g.trunk, ...g.roots, ...g.crown, g.plaque]) if (i >= 0) hide.add(i);
        models.push({ path, p: g.at, h, ry: g.ry + 0.6, sxz, fit: true, tint: [0.98, 1.0, 0.95], giant: true, leafSpread: GIANT_SPREAD });
      }
    }
  }
  if (BUSH_LOOK.v === 'mega') {
    const crowns = crownSet(parts);
    parts.forEach((p, i) => {
      // only green bushes (snow-covered white ones, flower-coloured beds and the toy and candy worlds' balls stay clumps)
      if (!isBush(p, crowns, i) || hide.has(i) || !greenLeaf(p.c) || p.tx === 'toy' || p.tx === 'candy') return;
      // the model fills the sphere's box: its height from the sphere's bottom up (a sphere half sunk in the ground
      // stands as a lower bush), stretched across to the sphere's width
      const h = p.s[1] * 1.05, k = h / BUSH_SIZE[1], sxz = Math.max(p.s[0] / BUSH_SIZE[0], p.s[2] / BUSH_SIZE[2]) / k;
      hide.add(i);
      // the ball's colour against the model's own green (62, 104, 32 on average), each channel kept within 0.75-1.3
      let tint = rgb(p.c).map((v, k) => Math.max(0.75, Math.min(1.3, (v / [0.243, 0.408, 0.125][k]) / (rgb(p.c).reduce((a, b, kk) => a + b / [0.243, 0.408, 0.125][kk], 0) / 3))));
      const dry = DESERT_BUSH.v !== 'a' && /desert|oasis/.test(RENDER_ENV.theme || '');
      if (dry) tint = [tint[0] * 2.1, tint[1] * 1.6, tint[2] * 1.1];
      const big = dry && DESERT_BUSH.v === 'c' ? 1.6 : 1;
      models.push({ path: BUSH_MODEL, p: [p.p[0], p.p[1] - p.s[1] / 2, p.p[2]], h: h * big, ry: (p.p[0] * 1.7 + p.p[2] * 2.3) % (Math.PI * 2), sxz: Math.max(0.6, Math.min(1.6, sxz)), fit: false, tint, bush: true });
    });
  }
  return { hide, models };
}

// (rebuild) one big leaf ball of the giant tree as a cluster of four lumpy clumps inside its box (leaf clumps like the
// MegaKit trees' crowns, not one round mass)
export function crownClumps(p) {
  const out = [], [sx, sy, sz] = p.s;
  const at = [[0, 0.12, 0, 0.62], [0.24, -0.1, 0.1, 0.55], [-0.2, -0.06, 0.2, 0.52], [0.05, -0.12, -0.25, 0.55]];
  for (const [ox, oy, oz, k] of at) out.push({ ...p, g: 'blob', p: [p.p[0] + ox * sx, p.p[1] + oy * sy, p.p[2] + oz * sz], s: [sx * k, sy * k * 1.1, sz * k], _detail: true });
  return out;
}
