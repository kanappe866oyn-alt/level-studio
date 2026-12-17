// Sightline analysis for FPS maps: where you can be seen (and shot) from, the long sightlines, how long it
// takes each side to reach each place, and exposed spots with no cover nearby. Uses the same colliders as the
// walker and the checker; view blocking is tested on a 0.5 m grid of solid intervals (fast enough for ~600 spots).
import { buildNavigation } from './validate.js';
import { WALKING } from '../core/spatialGeometry.js';

const CELL = 0.5;
const EYE = 1.5;

function blockGrid(parts, bounds) {
  const nx = Math.ceil((bounds.maxX - bounds.minX) / CELL) + 1, nz = Math.ceil((bounds.maxZ - bounds.minZ) / CELL) + 1;
  const cells = new Array(nx * nz);
  for (const p of parts) {
    if (p.role !== 'wall' && p.role !== 'platform') continue;
    if (/_d\d+$/.test(p.id)) continue; // moving parts are not permanent cover (ids end in _d<n>)
    const c = Math.abs(Math.cos(p.rot?.[1] || 0)), s = Math.abs(Math.sin(p.rot?.[1] || 0));
    const hx = (p.size[0] * c + p.size[2] * s) / 2, hz = (p.size[0] * s + p.size[2] * c) / 2;
    const bottom = p.pos[1] - p.size[1] / 2, top = p.pos[1] + p.size[1] / 2;
    const a = -(p.rot?.[1] || 0), ca = Math.cos(a), sa = Math.sin(a);
    for (let ix = Math.max(0, Math.floor((p.pos[0] - hx - bounds.minX) / CELL)); ix <= Math.min(nx - 1, Math.floor((p.pos[0] + hx - bounds.minX) / CELL)); ix++)
      for (let iz = Math.max(0, Math.floor((p.pos[2] - hz - bounds.minZ) / CELL)); iz <= Math.min(nz - 1, Math.floor((p.pos[2] + hz - bounds.minZ) / CELL)); iz++) {
        // keep rotated boxes tight: test the cell centre in the box's own frame
        const x = bounds.minX + (ix + 0.5) * CELL - p.pos[0], z = bounds.minZ + (iz + 0.5) * CELL - p.pos[2];
        const lx = x * ca + z * sa, lz = -x * sa + z * ca;
        if (Math.abs(lx) > p.size[0] / 2 + CELL * 0.5 || Math.abs(lz) > p.size[2] / 2 + CELL * 0.5) continue;
        (cells[iz * nx + ix] ||= []).push(bottom, top);
      }
  }
  const blocked = (x, y, z) => {
    const ix = Math.floor((x - bounds.minX) / CELL), iz = Math.floor((z - bounds.minZ) / CELL);
    if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) return false;
    const list = cells[iz * nx + ix];
    if (!list) return false;
    for (let i = 0; i < list.length; i += 2) if (y > list[i] && y < list[i + 1]) return true;
    return false;
  };
  const planes = new Map();
  const plane = y => {
    if (planes.has(y)) return planes.get(y);
    const mask = new Uint8Array(nx * nz);
    cells.forEach((list, k) => { for (let i=0;i<list.length;i+=2) if (y>list[i]&&y<list[i+1]) { mask[k]=1;break; } });
    const out = { mask, nx, nz, x:bounds.minX, z:bounds.minZ };
    planes.set(y,out);return out;
  };
  return { blocked, plane };
}

export function canSee(grid, a, b) {
  const d = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const n = Math.max(2, Math.ceil(d / (CELL * 0.8)));
  // Most pairs on a lane have exactly the same eye height. Evaluate the
  // original solid intervals once for that height, then sample the same ray
  // points against a byte mask. Sloping rays retain the interval calculation.
  if (grid.plane && a[1] === b[1]) {
    const { mask,nx,nz,x,z } = grid.plane(a[1]);
    for (let i=1;i<n;i++) {
      const t=i/n, ix=Math.floor((a[0]+(b[0]-a[0])*t-x)/CELL), iz=Math.floor((a[2]+(b[2]-a[2])*t-z)/CELL);
      if (ix>=0&&iz>=0&&ix<nx&&iz<nz&&mask[iz*nx+ix]) return false;
    }
    return true;
  }
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (grid.blocked(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)) return false;
  }
  return true;
}

export function analyzeSightlines(objects, plan, { maxDist = 80, longLine = 30 } = {}) {
  const started = Date.now();
  // (2026-12-10, docs chapter 71) the sight lines keep every standing spot, the rims too (validate.js dropEdgeSpots): a
  // spot on a channel's edge is still one a player is seen from, and the automatic cover stays where it was
  const nav = buildNavigation(objects, { rims: false });
  const { nodes, search, pathTo } = nav;
  const at = p => nav.nearest(p[0], p[2], p[1]);
  const spawn = at(plan.anchors.spawn);
  const reach = search(spawn);
  // standing spots on a 2 m grid where the player can actually go
  const spots = [];
  nodes.forEach((n, i) => { if (reach.reached(i) && n.ix % 4 === 0 && n.iz % 4 === 0) spots.push({ i, x: n.x, h: n.h, z: n.z, seen: 0, vx: 0, vz: 0 }); });
  const grid = blockGrid(nav.world.parts, nav.bounds);
  const lines = [];
  // Quantise each standing spot once. The previous summary allocated the
  // same coordinate strings for every visible pair (often hundreds of thousands).
  // Numeric pair keys preserve both endpoint cells and their original order.
  const cellIds = new Map();
  const lineCells = spots.map(s => {
    const key = `${Math.round(s.x / 6)},${Math.round(s.z / 6)}`;
    if (!cellIds.has(key)) cellIds.set(key, cellIds.size);
    return cellIds.get(key);
  });
  const longCells = new Set();
  for (let a = 0; a < spots.length; a++) {
    const A = spots[a], ea = [A.x, A.h + EYE, A.z];
    for (let b = a + 1; b < spots.length; b++) {
      const B = spots[b];
      const d = Math.hypot(A.x - B.x, A.z - B.z);
      if (d < 3 || d > maxDist) continue;
      if (!canSee(grid, ea, [B.x, B.h + EYE, B.z])) continue;
      A.seen++; B.seen++;
      // which way the watchers are: used to put proposed cover on the right side
      A.vx += (B.x - A.x) / d; A.vz += (B.z - A.z) / d; B.vx += (A.x - B.x) / d; B.vz += (A.z - B.z) / d;
      if (d >= longLine) {
        lines.push({ a, b, len: d });
        longCells.add(lineCells[a] * cellIds.size + lineCells[b]);
      }
    }
  }
  const maxSeen = Math.max(1, ...spots.map(s => s.seen));
  for (const s of spots) s.e = s.seen / maxSeen;
  // the longest sightlines, spread out (not twenty copies of the same lane)
  lines.sort((p, q) => q.len - p.len);
  const shown = [];
  for (const l of lines) {
    if (shown.length >= 12) break;
    const A = spots[l.a], B = spots[l.b];
    if (shown.some(s => Math.min(Math.hypot(s.a[0] - A.x, s.a[2] - A.z) + Math.hypot(s.b[0] - B.x, s.b[2] - B.z), Math.hypot(s.a[0] - B.x, s.a[2] - B.z) + Math.hypot(s.b[0] - A.x, s.b[2] - A.z)) < 10)) continue;
    shown.push({ a:[A.x,A.h+1.2,A.z], b:[B.x,B.h+1.2,B.z], len: Math.round(l.len) });
  }
  // exposed spots with nothing to hide behind within 2.5 m (at crouch-to-chest height)
  const sorted = [...spots].sort((p, q) => q.e - p.e);
  const cutoff = sorted[Math.floor(sorted.length * 0.15)]?.e ?? 1;
  const coverNear = s => {
    for (let r = 1; r <= 2.5; r += 0.5) for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, x = s.x + Math.cos(a) * r, z = s.z + Math.sin(a) * r;
      if (grid.blocked(x, s.h + 0.9, z)) return true;
    }
    return false;
  };
  const gaps = [];
  for (const s of sorted) {
    if (s.e < cutoff || gaps.length >= 10) break;
    if (coverNear(s)) continue;
    if (gaps.some(g => Math.hypot(g.x - s.x, g.z - s.z) < 7)) continue;
    const vl = Math.hypot(s.vx, s.vz) || 1;
    gaps.push({ x: s.x, h: s.h, z: s.z, e: +s.e.toFixed(2), dir: [s.vx / vl, s.vz / vl] });
  }
  // time to get places (running at walking speed)
  const control = plan.tactical?.type === 'control';
  const teams = plan.tactical?.teams; // types with their own team names (west / east)
  const starts = [{ name: teams ? teams[0] : control ? '西チーム' : plan.tactical ? '攻撃側' : '青チーム', p: plan.anchors.spawn }];
  if (plan.anchors.defender) starts.push({ name: teams ? teams[1] : control ? '東チーム' : '防衛側', p: [plan.anchors.defender[0] - 1, plan.anchors.defender[1] || 0, plan.anchors.defender[2]] });
  else if (plan.mode === 'fps' && plan.anchors.goal) starts.push({ name: '黄チーム', p: plan.anchors.goal });
  const targets = (plan.districts || []).filter(d => !starts.some(s => Math.hypot(s.p[0] - d.p[0], s.p[2] - d.p[2]) < 4));
  const times = [];
  for (const st of starts) {
    const from = at(st.p);
    const sr = search(from);
    for (const t of targets) {
      const to = at(t.p);
      if (!sr.reached(to)) { times.push({ from: st.name, to: t.name, seconds: null }); continue; }
      const path = pathTo(sr.prev, to);
      let len = 0;
      for (let i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
      times.push({ from: st.name, to: t.name, seconds: +(len / WALKING.speed).toFixed(1) });
    }
  }
  const exposed = spots.filter(s => s.e >= 0.6).length;
  return {
    cells: spots.map(s => ({ x: s.x, h: s.h, z: s.z, e: +s.e.toFixed(3) })),
    lines: shown,
    gaps,
    times,
    summary: {
      spots: spots.length,
      exposedShare: Math.round(exposed / Math.max(1, spots.length) * 100),
      longest: shown[0]?.len || 0,
      longLines: longCells.size,
      gaps: gaps.length,
      ms: Date.now() - started,
    },
  };
}

// (2026-11-22, docs chapter 46, stage 2) the automatic walls of an assembled FPS field, by world group: three shapes
// each, every one with three small differences (v = 0..2), all inside the same 2.4 x 1.1 x 0.7 m wall
const sh = (c, f) => { const n = parseInt(String(c || '#888888').slice(1), 16); const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f))); return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join(''); };
const COVER_STYLES = {
  industrial: [
    // a concrete road barrier: a wide foot and a narrower top, a painted band
    (k, t, v) => { k.box([0, 0.25, 0], [2.4, 0.5, 0.7], '#a8a49c'); k.box([0, 0.8, 0], [2.4, 0.6, 0.4], '#b4b0a8'); k.box([0, 0.85, 0.21], [2.3, 0.14, 0.02], v === 1 ? '#e0b030' : t.accent?.[0] || '#c94'); if (v === 2) k.box([0.9, 1.15, 0], [0.4, 0.1, 0.3], '#8a8680'); },
    // sandbags in three rows
    (k, t, v) => { for (let y = 0; y < 3; y++) for (let i = 0; i < 3 + (y < 2 ? 1 : 0) - (v === 2 && y === 2 ? 1 : 0); i++) k.part('sphere', [-0.9 + i * 0.6 + (y % 2) * 0.3, 0.2 + y * 0.32, 0], [0.7, 0.36, 0.6], sh('#b8a27a', 1 - y * 0.05 - v * 0.03)); },
    // a stack of steel plates on a pallet
    (k, t, v) => { k.box([0, 0.08, 0], [2.4, 0.16, 0.7], sh(t.wood || '#7a5a3a', 1.1)); for (let y = 0; y < 4 - (v === 1 ? 1 : 0); y++) k.box([(y % 2) * 0.08 - 0.04, 0.3 + y * 0.22, 0], [2.3, 0.18, 0.62], sh(t.metal || '#8a8e94', 1 - y * 0.04)); if (v === 2) k.box([0, 1.05, 0], [0.5, 0.1, 0.7], t.accent?.[0] || '#c94'); },
  ],
  ruins: [
    // stacked blocks of the world's stone, the top row broken
    (k, t, v) => { const c = t.rock?.[0] || '#8a8478'; for (let i = 0; i < 3; i++) k.box([-0.8 + i * 0.8, 0.3, 0], [0.76, 0.6, 0.7], sh(c, 0.95 + i * 0.04)); for (let i = 0; i < 3 - (v === 0 ? 1 : 0); i++) k.box([-0.4 + i * 0.8 - (v === 2 ? 0.4 : 0), 0.85, 0], [0.76, 0.5, 0.66], sh(c, 1.05)); },
    // a broken wall with a fallen top stone
    (k, t, v) => { const c = t.rock?.[1] || t.rock?.[0] || '#8a8478'; k.box([0, 0.45, 0], [2.4, 0.9, 0.6], c); k.box([-0.6 + v * 0.4, 1.0, 0], [1.0, 0.2 + v * 0.05, 0.56], sh(c, 1.1)); k.box([1.0, 0.15, 0.5], [0.5, 0.3, 0.4], sh(c, 0.9), { ry: 0.4 }); },
    // a fallen column with its capital
    (k, t, v) => { const c = sh(t.rock?.[0] || '#9a948a', 1.15); k.cyl([0, 0.42, 0], [0.84, 2.2, 0.84], c, { rz: Math.PI / 2, seg: 10 }); k.box([1.0 + v * 0.05, 0.5, 0], [0.4, 1.0, 0.7], sh(c, 0.9)); if (v) k.box([-0.9, 0.95, 0], [0.6, 0.2, 0.5], sh(c, 0.85)); },
  ],
  nature: [
    // logs laid between two stakes
    (k, t, v) => { const w = t.wood || '#7a5a3a'; for (let y = 0; y < 3; y++) k.cyl([0, 0.2 + y * 0.36, 0], [0.36, 2.3 - (v === 1 && y === 2 ? 0.6 : 0), 0.36], sh(w, 0.85 + y * 0.06), { rz: Math.PI / 2, seg: 8 }); for (const x of [-1.05, 1.05]) k.cyl([x, 0.6, 0.25], [0.12, 1.2 + v * 0.1, 0.12], sh(w, 0.7), { seg: 6 }); },
    // a hedge
    (k, t, v) => { k.box([0, 0.5, 0], [2.4, 1.0, 0.7], sh(t.foliage?.[0] || '#4a7a3a', 0.85)); for (let i = 0; i < 3 + v; i++) k.part('sphere', [-0.9 + i * (1.8 / (2 + v)), 1.0, 0], [0.7, 0.4, 0.66], sh(t.foliage?.[0] || '#4a7a3a', 1.0)); },
    // a pile of the world's rocks
    (k, t, v) => { const c = t.rock?.[0] || '#8a8478'; k.part('rock', [-0.6, 0.45, 0], [1.3, 0.9, 0.7], c, { m: 'rock' }); k.part('rock', [0.6, 0.4, 0], [1.2, 0.8, 0.68], sh(c, 0.9), { m: 'rock', ry: 0.5 }); k.part('rock', [0.1 - v * 0.2, 0.95, 0], [0.9, 0.5, 0.6], sh(c, 1.1), { m: 'rock' }); },
  ],
  town: [
    // a plastered wall with a cap (the old wall's shape)
    (k, t, v) => { k.box([0, 0.55, 0], [2.4, 1.1, 0.7], t.wall?.[1] || t.wall?.[0] || '#ccc'); k.box([0, 1.12, 0], [2.5, 0.06, 0.8], t.trim); k.box([0, 0.6, 0.37], [2.2 - v * 0.6, 0.22, 0.04], t.trim); },
    // a planter box with shrubs
    (k, t, v) => { k.box([0, 0.4, 0], [2.4, 0.8, 0.7], sh(t.wall?.[0] || '#b8a890', 0.9)); for (let i = 0; i < 3; i++) k.part('sphere', [-0.8 + i * 0.8, 0.95, 0], [0.7, 0.45 + ((i + v) % 2) * 0.15, 0.6], sh(t.foliage?.[0] || '#4a7a3a', 0.9 + i * 0.05)); },
    // a wooden board fence between posts
    (k, t, v) => { const w = t.wood || '#7a5a3a'; for (const x of [-1.1, 1.1]) k.box([x, 0.6, 0], [0.16, 1.2, 0.16], sh(w, 0.75)); for (let y = 0; y < 4 - (v === 2 ? 1 : 0); y++) k.box([0, 0.2 + y * 0.27, 0], [2.3, 0.22, 0.08], sh(w, 1 - y * 0.04 + v * 0.03)); },
  ],
};

// Proposal: a low wall at each exposed spot, on the side the watchers are, checked so no route is cut.
// Every wall is its own editable piece; its reference point is where its wall's collider is (stored offset 0). Returns the pieces to add and what was placed; nothing is added if it would break a check.
export function proposeCover(objects, plan, sight, theme, { recheck, Kit, style = null, avoid = null, baseline = null }) {
  const placed = [];
  const stamp = Date.now().toString(36);
  const wall = (g, i) => {
    const k = new Kit(theme, null);
    const x = g.x + g.dir[0] * 1.4, z = g.z + g.dir[1] * 1.4, ry = Math.atan2(g.dir[0], g.dir[1]);
    k.at(x, g.h, z, ry, kk => {
      // (2026-11-22, docs chapter 46) an assembled field's walls take its world group's shapes (`style`); the same
      // collider, so the checks see the same wall. Without a style (every type), the wall as it always was.
      if (style && COVER_STYLES[style]) { kk.collider([0, 0.55, 0], [2.4, 1.1, 0.7], false); COVER_STYLES[style][i % COVER_STYLES[style].length](kk, theme, Math.floor(i / COVER_STYLES[style].length) % 3); return; }
      kk.solid([0, 0.55, 0], [2.4, 1.1, 0.7], theme.wall[1] || theme.wall[0]);
      kk.box([0, 1.12, 0], [2.5, 0.06, 0.8], theme.trim);
      kk.box([0, 0.6, 0.37], [2.2, 0.22, 0.04], theme.trim);
    });
    return k;
  };
  const build = list => {
    const kits = list.map(wall);
    // the walls' collider positions are the ones a single piece holding all of them stores (centre of the group plus
    // an offset kept to the millimetre), so splitting them into pieces does not move any wall by even a fraction
    let gmin = [Infinity, Infinity, Infinity], gmax = [-Infinity, -Infinity, -Infinity];
    for (const k of kits) for (const p of k.parts) for (let a = 0; a < 3; a++) { gmin[a] = Math.min(gmin[a], p.p[a] - 1.3); gmax[a] = Math.max(gmax[a], p.p[a] + 1.3); }
    const gc = gmin.map((v, a) => (v + gmax[a]) / 2);
    return kits.map((k, i) => buildOne(k, i, k.colliders[0].p.map((v, a) => gc[a] + +(v - gc[a]).toFixed(3))));
  };
  const buildOne = (k, i, c) => {
    let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const p of k.parts) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], p.p[a] - c[a] - 1.3); max[a] = Math.max(max[a], p.p[a] - c[a] + 1.3); }
    return {
      id: `dio_cover_${stamp}_${i}`, name: `遮蔽物の提案${i + 1}`, role: 'diorama', type: 'diorama', pos: [...c], rot: [0, 0, 0], size: max.map((v, a) => +(v - min[a]).toFixed(3)), color: null,
      diorama: { kind: 'cover', title: `射線を切る壁（提案${i + 1}）`, parts: k.parts.map(p => ({ ...p, p: p.p.map((v, a) => +(v - c[a]).toFixed(3)) })), colliders: k.colliders.map(cl => ({ ...cl, p: [0, 0, 0] })), anims: [], hazards: [] },
    };
  };
  // (ch.46) `avoid` (an assembled field's stair landings, catwalk and bridge ends): no wall is proposed within 3.5 m of
  // one (such a wall closed the way up and was only taken out again after a full re-check, one wall at a time)
  let list = avoid ? sight.gaps.filter(g => avoid.every(([ax, az]) => Math.hypot(g.x + g.dir[0] * 1.4 - ax, g.z + g.dir[1] * 1.4 - az) > 3.5)) : [...sight.gaps];
  const before = baseline || recheck(objects, plan);
  const okIds = new Set(before.checks.filter(c => c.ok).map(c => c.id));
  // drop proposals one at a time until every check that passed before still passes
  while (list.length) {
    const pieces = build(list);
    const after = recheck([...objects, ...pieces], plan);
    const broken = after.checks.filter(c => okIds.has(c.id) && !c.ok);
    if (!broken.length) { placed.push(...list); return { pieces, placed, checks: after.checks, analysis: after }; }
    list = list.slice(0, -1);
  }
  return { pieces: [], placed, checks: before.checks };
}
