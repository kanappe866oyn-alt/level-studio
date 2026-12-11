// (2026-12-01, docs chapter 59) A ceiling for the indoor types that walk through a building (plans/fpsMore.js planIndoor:
// the house / school / hospital / castle walk of the free mode and the FPS indoor type). Those stages have no ceiling so
// the rooms can be seen from above, and each room's light is a lit square 0.2 m under the top of the walls. Here, from
// the stage's parts alone (so old saved stages get it too), the building's outline, its open courtyards, the wall tops
// and the lights are found, and a ceiling is planned:
//   - CEIL_GAP above the wall tops (a walker's head at the top of a jump is 1.8 + 1.38 = 3.18 m, the walls 3.2 m), with
//     a band of wall drawn up to it from every wall (no gap to the sky), no ceiling over the courtyards;
//   - plaster with dark beams (houses, castles) or plaster with a grid of tiles (schools, hospitals, offices: pale walls),
//     painted panels with seams in the metal worlds;
//   - every room light hangs from it on a rod or chain from a ceiling rose (the lit square is hidden while it shows).
// It is drawn only while walking in test play (components/IndoorCeiling.jsx) and is written to a GLB as one node named
// 天井 (hide it there to see in from above). No collider. Pure data (no three.js) so tests can check it in Node.
const search = typeof location !== 'undefined' ? location.search : '';
// ?ceiling=0 (or a look before this chapter) leaves it out
export const CEILING_ON = !/[?&]ceiling=0\b/.test(search) && !/[?&]finish=(old|ch55|ch56|ch57|ch58)\b/.test(search);
export const CEIL_GAP = 0.25;            // ceiling underside above the wall tops (m)
export const HEAD_TOP = 1.8 + 1.38;      // a walker's head at the top of a jump (worldScale.js, FPSController.jsx)
export const EYE_TOP = 1.65 + 1.38;      // the camera at the top of a jump
const METAL_THEMES = new Set(['scifi_station', 'canyon_dam', 'toy_factory', 'candy_land']);

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const lum = h => { const [r, g, b] = rgb(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const sat = h => { const c = rgb(h), mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; };

// a part's world centre and its size along world x / z (pieces turn by quarter turns about y only)
function world(o, p) {
  const a = (o.rotation?.[1] || 0) + (p.r?.[1] || 0), oa = o.rotation?.[1] || 0, c = Math.cos(oa), s = Math.sin(oa);
  const x = o.pos[0] + p.p[0] * c + p.p[2] * s, z = o.pos[2] - p.p[0] * s + p.p[2] * c;
  const q = Math.abs(Math.sin(a)) > 0.7;
  return { x, y: o.pos[1] + p.p[1], z, sx: q ? p.s[2] : p.s[0], sy: p.s[1], sz: q ? p.s[0] : p.s[2] };
}

export function planCeiling(objects) {
  const lamps = [], walls = [], gardens = [], cells = [];
  let theme = null, floor = Infinity;
  for (const o of objects || []) {
    const d = o.diorama;
    if (!d?.parts) continue;
    theme = theme || d.env?.theme || null;
    const garden = /中庭$/.test(d.title || '');
    for (const p of d.parts) {
      if (!p.s || !p.p) continue;
      const r = p.r || [0, 0, 0];
      if (Math.abs(r[0]) > 0.01 || Math.abs(r[2]) > 0.01) continue;
      const w = world(o, p);
      // (2026-12-01, docs chapter 60) a yard cell of a plan built from a room graph says so itself: open exactly there
      if (p.ceil === 'hole') { cells.push(w); continue; }
      if (garden) { gardens.push(w); continue; }
      if (p.g === 'box' && p.m === 'glow' && Math.abs(p.s[0] - p.s[2]) < 0.01 && p.s[0] >= 0.85 && p.s[0] <= 1.45 && p.s[1] <= 0.1) lamps.push({ ...w, c: p.c });
      else if (p.g === 'box' && !p.m && p.s[1] >= 3.0 && p.s[1] <= 3.3 && Math.min(w.sx, w.sz) <= 0.5 && Math.max(w.sx, w.sz) >= 0.5) walls.push({ ...w, c: p.c, tx: p.tx });
      if (p.g === 'box' && p.s[1] <= 0.6 && Math.max(p.s[0], p.s[2]) > 20) floor = Math.min(floor, w.y + p.s[1] / 2);
    }
  }
  if (lamps.length < 6 || walls.length < 12) return null;
  // the wall tops: the most common top; the lights hang 0.2 m under it (planIndoor), which tells this type apart
  const tops = new Map();
  for (const w of walls) { const t = Math.round((w.y + w.sy / 2) * 20) / 20; tops.set(t, (tops.get(t) || 0) + 1); }
  const top = [...tops.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const lit = lamps.filter(l => Math.abs(l.y - (top - 0.2)) < 0.06);
  if (lit.length < 6) return null;
  const tall = walls.filter(w => Math.abs(w.y + w.sy / 2 - top) < 0.06);
  const x0 = Math.min(...tall.map(w => w.x - w.sx / 2)), x1 = Math.max(...tall.map(w => w.x + w.sx / 2));
  const z0 = Math.min(...tall.map(w => w.z - w.sz / 2)), z1 = Math.max(...tall.map(w => w.z + w.sz / 2));
  // courtyards: the box round each garden piece's parts, out to its 4 m cells (planters sit 1.2 m in from the corners)
  const holes = [];
  const byGarden = [];
  for (const g of gardens) {
    let h = byGarden.find(b => Math.abs(b.cx - g.x) < 6 && Math.abs(b.cz - g.z) < 6);
    if (!h) byGarden.push(h = { cx: g.x, cz: g.z, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
    h.x0 = Math.min(h.x0, g.x - g.sx / 2); h.x1 = Math.max(h.x1, g.x + g.sx / 2); h.z0 = Math.min(h.z0, g.z - g.sz / 2); h.z1 = Math.max(h.z1, g.z + g.sz / 2);
  }
  const snap = (v, lo) => lo + Math.round((v - lo) / 4) * 4;
  for (const h of byGarden) holes.push({ x0: snap(h.x0 - 0.7, x0), x1: snap(h.x1 + 0.7, x0), z0: snap(h.z0 - 0.7, z0), z1: snap(h.z1 + 0.7, z0) });
  for (const c of cells) holes.push({ x0: snap(c.x - c.sx / 2, x0), x1: snap(c.x + c.sx / 2, x0), z0: snap(c.z - c.sz / 2, z0), z1: snap(c.z + c.sz / 2, z0) });
  const wallC = [...walls.reduce((m, w) => m.set(w.c, (m.get(w.c) || 0) + 1), new Map()).entries()].sort((a, b) => b[1] - a[1])[0][0];
  const style = METAL_THEMES.has(theme) ? 'panels' : lum(wallC) > 0.8 && sat(wallC) < 0.16 ? 'tiles' : 'beams';
  const h = top + CEIL_GAP;
  return {
    h, top, x0, x1, z0, z1, holes, style, wall: wallC, floor: Number.isFinite(floor) ? floor : 0,
    bands: tall.map(w => ({ x: w.x, z: w.z, sx: w.sx, sz: w.sz, c: w.c, tx: w.tx })),
    lamps: lit.map(l => ({ x: l.x, z: l.z, w: l.sx, c: l.c, y: l.y })),
  };
}

// the ceiling's outline as rectangles: the building's box cut by the courtyards (split along their edges)
export function ceilingRects(plan) {
  const xs = [...new Set([plan.x0, plan.x1, ...plan.holes.flatMap(h => [h.x0, h.x1])])].filter(v => v >= plan.x0 && v <= plan.x1).sort((a, b) => a - b);
  const zs = [...new Set([plan.z0, plan.z1, ...plan.holes.flatMap(h => [h.z0, h.z1])])].filter(v => v >= plan.z0 && v <= plan.z1).sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < zs.length - 1; i++) {
    let run = null;
    for (let j = 0; j < xs.length - 1; j++) {
      const cx = (xs[j] + xs[j + 1]) / 2, cz = (zs[i] + zs[i + 1]) / 2;
      const open = plan.holes.some(h => cx > h.x0 && cx < h.x1 && cz > h.z0 && cz < h.z1);
      if (!open && run) run.x1 = xs[j + 1];
      else if (!open) out.push(run = { x0: xs[j], x1: xs[j + 1], z0: zs[i], z1: zs[i + 1] });
      else run = null;
    }
  }
  return out;
}

// the pendant of one room light: a rose at the ceiling, a rod or chain, a shade, the lit bulb / bowl. All above EYE_TOP;
// (2026-12-04, docs chapter 61 stage 6) 10 cm shorter than before: its lowest point 0.24 m under the ceiling (3.21 m), above
// a jump's head (3.18 m) too
export function pendantParts(plan, lamp) {
  const H = plan.h, out = [], metal = plan.style === 'panels' ? '#8a9098' : '#3a332c';
  out.push({ g: 'cyl', p: [lamp.x, H - 0.02, lamp.z], s: [0.22, 0.04, 0.22], c: metal, seg: 8 });
  const bottom = H - 0.24;
  if (plan.style === 'beams') {
    // a chain of links (alternating turns) down to a lantern with a lit bowl
    // (three flat links turned alternately a quarter: a chain from below)
    for (let i = 0; i < 2; i++) out.push({ g: 'box', p: [lamp.x, H - 0.07 - i * 0.07, lamp.z], s: [0.035, 0.075, 0.012], r: [0, i % 2 ? Math.PI / 2 : 0, 0], c: metal, bevel: 0 });
    out.push({ g: 'cone', p: [lamp.x, bottom + 0.1, lamp.z], s: [0.5, 0.12, 0.5], c: metal, seg: 10 });
    // a lit glass bowl under the shade (a tapered 12-sided disc, light on the vertices)
    out.push({ g: 'cyl', p: [lamp.x, bottom + 0.04, lamp.z], s: [0.36, 0.08, 0.36], c: lamp.c, m: 'glow', seg: 10, taper: 1.4 });
  } else {
    // two rods down to a long lit panel (schools, hospitals, offices) or a round panel (metal worlds)
    const w = Math.min(1.1, lamp.w * 1.1);
    for (const s of [-1, 1]) out.push({ g: 'cyl', p: [lamp.x + s * w * 0.35, H - 0.09, lamp.z], s: [0.02, 0.16, 0.02], c: metal, seg: 6 });
    out.push({ g: 'box', p: [lamp.x, bottom + 0.06, lamp.z], s: [w, 0.06, 0.26], c: metal });
    out.push({ g: 'box', p: [lamp.x, bottom + 0.025, lamp.z], s: [w - 0.06, 0.02, 0.2], c: lamp.c, m: 'glow' });
  }
  return out;
}

const shade = (h, k) => '#' + rgb(h).map(v => Math.round(Math.max(0, Math.min(1, v * k)) * 255).toString(16).padStart(2, '0')).join('');
// every part of the ceiling in world coordinates: the slab (rectangles), the wall bands up to it, beams / tile seams /
// panel seams under it, and the pendants. Finishes come from the usual families (tx).
export function ceilingParts(plan) {
  const H = plan.h, out = [];
  const plaster = plan.style === 'panels' ? shade(plan.wall, 1.05) : shade(plan.wall, plan.style === 'tiles' ? 1.04 : 1.12);
  for (const r of ceilingRects(plan)) {
    // the slab is plain plaster that lights itself a little ('cloud' material: it faces away from the sun, and the room
    // lights do not light it, so a lit material reads as a lit ceiling instead of a dark brown one)
    out.push({ g: 'box', p: [(r.x0 + r.x1) / 2, H + 0.06, (r.z0 + r.z1) / 2], s: [r.x1 - r.x0, 0.12, r.z1 - r.z0], c: plaster, m: 'cloud', bevel: 0 });
    if (plan.style === 'beams') {
      // dark beams across the short way of each strip, 2 m apart
      const alongZ = r.x1 - r.x0 > r.z1 - r.z0;
      const len = alongZ ? r.z1 - r.z0 : r.x1 - r.x0, from = alongZ ? r.x0 : r.z0, to = alongZ ? r.x1 : r.z1;
      for (let t = from + 1; t < to - 0.2; t += 2) out.push({ g: 'box', p: alongZ ? [t, H - 0.08, (r.z0 + r.z1) / 2] : [(r.x0 + r.x1) / 2, H - 0.08, t], s: alongZ ? [0.18, 0.16, len] : [len, 0.16, 0.18], c: '#5a3e2a', tx: 'wood', bevel: 0 });
    } else {
      // tile seams 1.2 m apart (pale ceilings) or 2 m panel seams (metal worlds), hairline-thin under the slab
      const step = plan.style === 'tiles' ? 1.2 : 2, seam = shade(plaster, 0.8);
      for (let x = r.x0 + step; x < r.x1 - 0.1; x += step) out.push({ g: 'box', p: [x, H - 0.005, (r.z0 + r.z1) / 2], s: [0.03, 0.01, r.z1 - r.z0], c: seam, m: 'cloud', bevel: 0 });
      for (let z = r.z0 + step; z < r.z1 - 0.1; z += step) out.push({ g: 'box', p: [(r.x0 + r.x1) / 2, H - 0.005, z], s: [r.x1 - r.x0, 0.01, 0.03], c: seam, m: 'cloud', bevel: 0 });
    }
  }
  // the walls go on up to the ceiling (a band the colour and finish of each wall)
  for (const b of plan.bands) out.push({ g: 'box', p: [b.x, plan.top + CEIL_GAP / 2, b.z], s: [b.sx, CEIL_GAP + 0.02, b.sz], c: b.c, ...(b.tx ? { tx: b.tx } : {}), bevel: 0 });
  for (const l of plan.lamps) out.push(...pendantParts(plan, l));
  return out;
}
