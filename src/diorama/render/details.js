// (2026-11-30, docs chapter 57) Small parts that read as plain boxes, drawn with more detail. A stage keeps its parts and
// colliders as they are; when it is drawn, each of these parts is replaced by a few draw-only parts in its own frame:
//   window glass  -> a frame round it (proud of the glass, so the glass sits back), glazing bars, a glass finish with a
//                    sky-coloured top and a sheen (lit windows at night stay lit, with a dark frame)
//   arch disc     -> the round stone disc over adobe / stone windows becomes a half ring (an arch over the window)
//   moss / ivy    -> a leaf card with an uneven outline that hangs down (alpha-tested leaves, both sides)
//   awning stripe -> cloth (a woven picture) with a short valance hanging from its front edge
//   door          -> a door picture (boards and panels) in a frame, with a knob on both sides
//   (ch.58) banner -> woven cloth; room carpet -> a woven rug with a border
// Old saved stages get the same. ?finish=ch56 or ?details=0 draws them as before. Shapes that a walker touches are
// colliders, which do not change; these parts have no colliders of their own.
import * as THREE from 'three';
import { furnitureRole, expandFurniture } from './furniture.js';
import { BUSH_LOOK, BIGTREE_LOOK, giantTree, giantBranches, crownClumps } from './foliage.js';

const search = typeof location !== 'undefined' ? location.search : '';
export const DETAIL_LOOK = { v: /[?&]finish=(old|ch55|ch56)\b/.test(search) || /[?&]details=0\b/.test(search) ? 0 : 1 };
// (2026-12-01, docs chapter 58) room floors that are carpets (contents.js ROOM_FLOORS of living rooms, bedrooms, studies,
// libraries, lounges and meeting rooms; freeBuilding.js's hall carpets): a woven rug with a border; ?rugs=0 as before
// (2026-12-04, docs chapter 61 stage 6) options for the user: hedges (long low leafy boxes) ?hedge=box as before; round
// one long lumpy clump over a lower box; clumps a row of lumpy clumps about 1 m apart over a lower box
export const HEDGE_LOOK = { v: (search.match(/[?&]hedge=(box|round|clumps)(&|$)/) || [])[1] || 'box' };
export const RUG_LOOK = { v: DETAIL_LOOK.v && !/[?&]rugs=0\b/.test(search) ? 1 : 0 };
export const RUG_COLOURS = new Set(['#b9a58a', '#a8728a', '#7a5236', '#8a3f3a', '#6f8f6a', '#6f7f99', '#8a3a3a', '#8a9aa6']);
export const GLASS = new Set(['#3f5a6e', '#3a4a5c', '#4f6f88', '#1c1a24', '#bfefff', '#ffe6a0', '#3a4a5a']);
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
const near = (a, b, e = 0.02) => Math.abs(a - b) < e;
function woodish(hex) {
  const [r, g, b] = rgb(hex), mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  return mx === r && mx - mn > 0.08 && mx < 0.6;
}

// which detail a part is (null: drawn as it is)
export function detailRole(part) {
  if (!DETAIL_LOOK.v || !part?.s) return null;
  const [sx, sy, sz] = part.s, r = part.r || [0, 0, 0];
  const level = near(r[0], 0) && near(r[2], 0);
  if (part.g === 'box' && level) {
    const thin = Math.min(sx, sz), wide = Math.max(sx, sz);
    const glassy = GLASS.has(part.c) || (part.m === 'glow' && thin <= 0.1 && wide >= 0.5 && wide <= 1.9 && sy >= 0.3 && sy <= 1.7);
    if (glassy && thin <= 0.1 && wide >= 0.5 && wide <= 2.2 && sy >= 0.3 && sy <= 1.8) return 'window';
    if (part.m === 'leaf' && thin <= 0.16 && sy >= 0.5 && wide >= 0.4) return 'ivy';
    if (thin <= 0.1 && wide >= 0.9 && wide <= 1.7 && sy >= 1.9 && sy <= 2.8 && (woodish(part.c) || part.c === '#3a3e44')) return 'door';
    // (ch.58) a hanging banner (kit.js banner: 0.9 m wide, 6 cm thick): woven cloth
    if (!part.tx && !part.m && near(thin, 0.06, 0.006) && near(wide, 0.9, 0.011) && sy >= 1.5 && sy <= 3.2) return 'banner';
    if (RUG_LOOK.v && !part.tx && !part.m && sy <= 0.05 && thin >= 1.2 && RUG_COLOURS.has(part.c)) return 'rug';
  }
  if (part.g === 'cyl' && near(Math.abs(r[0]), Math.PI / 2) && sy <= 0.16 && sx >= 0.6 && sx <= 1.0 && near(sx, sz)) return 'arch';
  if (part.g === 'box' && Math.abs(r[0]) > 0.1 && Math.abs(r[0]) < 0.8 && near(r[2], 0) && sy <= 0.1 && sz >= 0.8 && sx <= 1.2) return 'awning';
  return null;
}

const tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ'), tmpV = new THREE.Vector3();
// a part offset by `local` (in the original part's own axes) with size `s`, same rotation
function sub(part, local, s, extra) {
  tmpE.set(part.r?.[0] || 0, part.r?.[1] || 0, part.r?.[2] || 0, 'YXZ');
  tmpQ.setFromEuler(tmpE);
  tmpV.set(...local).applyQuaternion(tmpQ);
  const out = { g: 'box', p: [part.p[0] + tmpV.x, part.p[1] + tmpV.y, part.p[2] + tmpV.z], s, r: part.r ? [...part.r] : [0, 0, 0], c: part.c, _detail: true };
  if (part.tx) out.tx = part.tx;
  if (part.a !== undefined) out.a = part.a;
  return Object.assign(out, extra);
}

// (ch.59) a room light of planIndoor: a lit square 0.9-1.4 m, 8 cm thin, 3.0 m up (0.2 m under its 3.2 m walls)
export const isRoomLight = (p, floor = 0) => p?.g === 'box' && p.m === 'glow' && p.s && Math.abs(p.s[0] - p.s[2]) < 0.01 && p.s[0] >= 0.85 && p.s[0] <= 1.45 && p.s[1] <= 0.1 && Math.abs(p.p[1] - floor - 3.0) < 0.05;
export const ROOM_LIGHT_KEY = key => /\|roomglow\|/.test(key);
// the draw-only parts that stand for a detail part
export function expandDetail(part, role = detailRole(part), ctx = {}) {
  // (2026-12-01, docs chapter 59) furniture, leaf balls and the room lights of the indoor types
  if (!role && DETAIL_LOOK.v) {
    let fr = furnitureRole(part, ctx.floor ?? 0);
    if (fr === 'bed' || fr === 'sofa') fr = ctx.isBed ? (ctx.isBed(part) ? 'bed' : 'sofa') : fr;
    if (fr) return expandFurniture(part, fr);
    // (ch.61) a hedge: a long low leafy box drawn round on top (HEDGE_LOOK); its collider is the box as before
    if (HEDGE_LOOK.v !== 'box' && part.g === 'box' && part.m === 'leaf' && !part.r?.[0] && !part.r?.[2] && part.s[1] >= 0.5 && part.s[1] <= 2.8 && Math.max(part.s[0], part.s[2]) >= 1.2 && Math.min(part.s[0], part.s[2]) >= 0.3 && Math.min(part.s[0], part.s[2]) <= 1.4) {
      const [sx, sy, sz] = part.s, along = sx >= sz, L = along ? sx : sz, T = along ? sz : sx;
      const base = { ...part, p: [part.p[0], part.p[1] - sy * 0.2, part.p[2]], s: [sx, sy * 0.6, sz], _detail: true };
      if (HEDGE_LOOK.v === 'round') return [base, { ...part, g: 'blob', p: [part.p[0], part.p[1] + sy * 0.05, part.p[2]], s: along ? [L * 1.02, sy * 0.95, T * 1.15] : [T * 1.15, sy * 0.95, L * 1.02], _detail: true }];
      const n = Math.max(2, Math.round(L / 0.95)), out = [base];
      for (let i = 0; i < n; i++) {
        const t = -L / 2 + L * (i + 0.5) / n, j = Math.sin(i * 12.9898 + part.p[0] * 3.1) * 0.5 + 0.5, w = (L / n) * (1.25 + 0.2 * j);
        out.push({ ...part, g: 'blob', p: along ? [part.p[0] + t, part.p[1] + sy * (0.08 + 0.06 * j), part.p[2]] : [part.p[0], part.p[1] + sy * (0.08 + 0.06 * j), part.p[2] + t], s: along ? [w, sy * (0.85 + 0.1 * j), T * 1.2] : [T * 1.2, sy * (0.85 + 0.1 * j), w], _detail: true });
      }
      return out;
    }
    // a leaf ball is drawn as a lumpy clump (render/foliage.js); the bushes a model stands for are not drawn at all
    if (part.g === 'sphere' && part.m === 'leaf' && part.sw === undefined && BUSH_LOOK.v !== 'sphere') return [{ ...part, g: 'blob', _detail: true }];
    // the lit square under the top of an indoor type's walls: its own material key (ns 2), so it can be hidden while the
    // ceiling with its hanging lights shows (test play, GLB copy): material 'roomglow', lit the same as 'glow'
    if (isRoomLight(part, ctx.floor ?? 0)) return [{ ...part, m: 'roomglow', _detail: true }];
  }
  if (!role) return null;
  const [sx, sy, sz] = part.s;
  if (role === 'window') {
    // local axes: u across the window, n through it (the thin axis)
    const alongX = sx >= sz, w = alongX ? sx : sz, t = alongX ? sz : sx;
    const U = v => alongX ? [v[0], v[1], v[2]] : [v[2], v[1], v[0]];
    const S = (a, b, c) => alongX ? [a, b, c] : [c, b, a];
    const lit = part.m === 'glow';
    const frame = lit ? '#3b332c' : '#e9e4d8', fw = Math.min(0.08, w * 0.08), depth = t + 0.1;
    const out = [sub(part, [0, 0, 0], part.s, { m: lit ? 'glow' : 'winglass', c: part.c })];
    // (2026-12-01, docs chapter 58) the frame is one ring (geometry.js 'wframe'), the outline of the four boxes it was;
    // across the thin axis x it is turned a quarter round y (the ring is the same both ways)
    const ring = sub(part, [0, 0, 0], [w + fw * 2, sy + fw * 2, depth], { c: frame, m: undefined, tx: part.tx, g: 'wframe', fr: [w / (w + fw * 2), sy / (sy + fw * 2)] });
    if (!alongX) ring.r[1] += Math.PI / 2;
    out.push(ring);
    // glazing bars: a cross on a tall window, two uprights on a wide one
    const bar = 0.035, bd = t + 0.05;
    if (w > 1.3) for (const f of [-1 / 6, 1 / 6]) out.push(sub(part, U([f * w * 2, 0, 0]), S(bar, sy, bd), { c: frame, m: undefined, tx: part.tx }));
    else {
      out.push(sub(part, U([0, 0, 0]), S(bar, sy, bd), { c: frame, m: undefined, tx: part.tx }));
      out.push(sub(part, U([0, sy * 0.12, 0]), S(w, bar, bd), { c: frame, m: undefined, tx: part.tx }));
    }
    return out;
  }
  if (role === 'banner' || role === 'rug') return [{ ...part, tx: role === 'banner' ? 'cloth' : 'rug', _detail: true }];
  if (role === 'arch') {
    // the disc's axis is its local y (turned to face out by rx); the half ring stands in the window's plane
    return [{ ...part, g: 'halfring', r: [0, part.r?.[1] || 0, 0], s: [sx, sx, sy], _detail: true }];
  }
  if (role === 'ivy') {
    const alongX = sx >= sz, w = alongX ? sx : sz;
    // a little wider and hanging lower than the box, so the leaves spill over its outline
    const s = alongX ? [w * 1.25, sy * 1.2, 0] : [0, sy * 1.2, w * 1.25];
    return [{ g: 'card', p: [part.p[0], part.p[1] - sy * 0.08, part.p[2]], s, r: part.r ? [...part.r] : [0, 0, 0], c: part.c, m: 'ivy', ns: 1, _detail: true }];
  }
  if (role === 'awning') {
    const cloth = { ...part, s: [sx, 0.04, sz], tx: part.tx || 'cloth', _detail: true };
    // valance: a short strip hanging down from the front (local +z) edge
    const val = sub(part, [0, -0.14, sz / 2 - 0.02], [sx, 0.26, 0.025], { tx: part.tx || 'cloth' });
    val.r = [0, part.r?.[1] || 0, part.r?.[2] || 0];
    return [cloth, val];
  }
  if (role === 'door') {
    const alongX = sx >= sz, w = alongX ? sx : sz, t = alongX ? sz : sx;
    const U = v => alongX ? [v[0], v[1], v[2]] : [v[2], v[1], v[0]];
    const S = (a, b, c) => alongX ? [a, b, c] : [c, b, a];
    const frame = '#4a3a2c';
    const out = [{ ...part, tx: part.tx || 'door', _detail: true }];
    for (const s of [-1, 1]) out.push(sub(part, U([s * (w / 2 + 0.05), 0.05, 0]), S(0.1, sy + 0.1, t + 0.06), { c: frame, tx: part.tx }));
    // (2026-12-01, docs chapter 58) the knobs are short 8-sided round studs pointing out of the door (a full sphere was
    // 768 vertices each, 1.3 MB of a stage's GLB with 24 doors)
    const ry = part.r?.[1] || 0;
    for (const s of [-1, 1]) out.push({ ...sub(part, U([w * 0.34, -sy * 0.06, s * (t / 2 + 0.03)]), [0.09, 0.06, 0.09], { c: '#c8a24a', m: 'metal' }), g: 'cyl', seg: 8, r: alongX ? [Math.PI / 2, ry, 0] : [0, ry, Math.PI / 2] });
    return out;
  }
  return null;
}

// every part of a list with its details expanded (the rest as they are)
export function withDetails(parts) {
  if (!DETAIL_LOOK.v) return parts;
  let changed = false;
  const out = [];
  // (2026-12-01, docs chapter 59) beds are told from sofas by their mattress (a 1.6 m x 10 cm slab at 0.64 m on them)
  const mattress = parts.filter(q => q.g === 'box' && Math.abs(q.s?.[0] - 1.6) < 0.02 && Math.abs(q.s?.[1] - 0.1) < 0.02);
  const isBed = p => mattress.some(q => Math.hypot(q.p[0] - p.p[0], q.p[2] - p.p[2]) < 0.35 && Math.abs(q.p[1] - (p.p[1] + 0.34)) < 0.03);
  // the piece's floor: the lowest bottom of its parts (parts are kept relative to the piece's centre)
  let floor = Infinity;
  for (const p of parts) if (p.p && p.s) floor = Math.min(floor, p.p[1] - (p.g === 'torus' ? p.s[2] : p.s[1]) / 2);
  if (!Number.isFinite(floor)) floor = 0;
  // a room with nothing along its walls: its furniture piece holds only the light (no floor to measure from)
  if (parts.length && parts.every(p => isRoomLight(p, p.p[1] - 3.0))) floor = parts[0].p[1] - 3.0;
  // (ch.59) the rebuilt giant tree: its leaf balls become clusters of clumps
  const giant = BIGTREE_LOOK.v === 'rebuild' ? giantTree(parts) : null, clumpy = new Set(giant ? giant.crown.map(i => parts[i]) : []);
  for (const p of parts) {
    if (clumpy.has(p)) { out.push(...crownClumps(p)); changed = true; continue; }
    const e = expandDetail(p, undefined, { isBed, floor });
    if (e) { changed = true; out.push(...e); } else out.push(p);
  }
  // (ch.59) the rebuilt giant tree: branches from its trunk out to the leaf clumps
  if (giant) { out.push(...giantBranches(parts, giant)); changed = true; }
  return changed ? out : parts;
}
