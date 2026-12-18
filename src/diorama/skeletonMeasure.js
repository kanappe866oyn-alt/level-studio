// The originality yardstick (2026-11-18, docs chapter 44): what skeleton a built stage has, how alike two skeletons
// are, and whether the layout a request asked for (「L字」「中庭を囲む」「三つの島」「谷底から崖の上へ」...) was kept.
// Everything is read from the built stage itself, the way the checker walks it (validate.js buildNavigation): the
// floor a player can reach from the start, on 2 m cells, with its height; buildings and bridges are read from the
// pieces. Nothing here changes a stage. Used by tools/diorama_skeleton_eval.mjs and the tests.
import { buildNavigation } from './validate.js';
import { underwaterFloor } from '../core/underwaterNavigation.js';

const CELL = 2;
export const SIG = 12; // the signature is a 12 x 12 picture of the skeleton
export const SAME_SKELETON = 0.6; // two signatures this alike (or more) are the same skeleton (calibrated in ch.44: same type 0.83 median, other types 0.27)

const isDio = o => o.role === 'diorama' && o.diorama;
// the cells a piece's box covers (its footprint, axis-aligned)
function footprint(o, add) {
  const x0 = o.pos[0] - o.size[0] / 2, x1 = o.pos[0] + o.size[0] / 2, z0 = o.pos[2] - o.size[2] / 2, z1 = o.pos[2] + o.size[2] / 2;
  for (let x = Math.floor(x0 / CELL); x <= Math.floor((x1 - 0.01) / CELL); x++) for (let z = Math.floor(z0 / CELL); z <= Math.floor((z1 - 0.01) / CELL); z++) add(x, z);
}

// The floor of the built stage: reached cells with their height, building and bridge cells, the start's height.
// `fine`: the reached standing spots on the checker's own 0.5 m grid ("x,z" in metres -> [lowest, highest] floor).
// (2026-12-10, docs chapter 71) `nav`: the walk net the stage's check already built for these objects (generate.js
// keeps it, not enumerable), else built here
export function stageFloor({ objects, plan, nav: built = null }) {
  if(plan.underwater)return underwaterFloor(objects,plan);
  const athletic = plan.mode === 'athletic';
  const nav = built || buildNavigation(objects, { athletic });
  const s = plan.anchors.spawn;
  let from = nav.nodeAt(s[0], s[2], s[1], 0.6);
  if (from < 0) from = nav.nearest ? nav.nearest(s[0], s[2], s[1]) : -1;
  const reached = nav.search(from, { athletic });
  const walk = new Map(); // "x,z" -> heights of reached nodes in the cell
  const fine = new Map();
  nav.nodes.forEach((n, i) => {
    if (!reached.reached(i)) return;
    const k = `${Math.floor(n.x / CELL)},${Math.floor(n.z / CELL)}`;
    if (!walk.has(k)) walk.set(k, []);
    walk.get(k).push(n.h);
    const f = `${n.x},${n.z}`;
    const v = fine.get(f);
    fine.set(f, v ? [Math.min(v[0], n.h), Math.max(v[1], n.h)] : [n.h, n.h]);
  });
  // a cell's height: the lowest reached floor in it (a roof walked over a street does not hide the street)
  const cells = new Map([...walk].filter(([, hs]) => hs.length >= 3).map(([k, hs]) => [k, Math.min(...hs)]));
  const buildings = new Set(), bridges = new Set();
  for (const o of objects.filter(isDio)) {
    const kind = o.diorama.kind;
    if (kind === 'building' || kind === 'landmark') footprint(o, (x, z) => buildings.add(`${x},${z}`));
    // a row of jump stones is a course's crossing between islands, as a bridge is a town's (only assembled courses have one)
    if (kind === 'bridge') footprint(o, (x, z) => bridges.add(`${x},${z}`));
    if (o.name === '跳び石') for (const c of o.diorama.colliders || []) footprint({ pos: [o.pos[0] + c.p[0], 0, o.pos[2] + c.p[2]], size: c.s }, (x, z) => bridges.add(`${x},${z}`));
  }
  return { cells, fine, buildings, bridges, h0: s[1], anchors: plan.anchors, districts: plan.districts || [] };
}

function boxOf(keys) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const k of keys) { const [x, z] = k.split(',').map(Number); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return { x0, x1, z0, z1, w: x1 - x0 + 1, d: z1 - z0 + 1 };
}
// height class of a floor relative to the start: 1 low, 2 level, 3 raised, 4 high
const hClass = dh => (dh < -2.5 ? 1 : dh <= 2.5 ? 2 : dh <= 7 ? 3 : 4);

// The skeleton signature: a 12 x 12 picture of the floor's box (padded to a square, so a long stage stays long). Each
// block says how much of it is walked (none / part / most: where buildings, walls and water cut the floor), at what
// height (low / level / raised / high, from the start), whether floors are stacked there, or that a building stands
// on it.
export function skeletonSignature(floor) {
  const keys = [...floor.cells.keys()];
  if (!keys.length) return { grid: new Array(SIG * SIG).fill(0), box: null };
  const b = boxOf(keys);
  const side = Math.max(b.w, b.d) * CELL;
  const ox = (b.x0 - (Math.max(b.w, b.d) - b.w) / 2) * CELL, oz = (b.z0 - (Math.max(b.w, b.d) - b.d) / 2) * CELL;
  const blk = side / SIG;
  const acc = Array.from({ length: SIG * SIG }, () => ({ n: 0, hs: [], stacked: 0 }));
  for (const [k, [lo, hi]] of floor.fine) {
    const [x, z] = k.split(',').map(Number);
    const gx = Math.min(SIG - 1, Math.floor((x - ox) / blk)), gz = Math.min(SIG - 1, Math.floor((z - oz) / blk));
    if (gx < 0 || gz < 0) continue;
    const a = acc[gz * SIG + gx];
    a.n++; a.hs.push(lo); if (hi - lo > 2.5) a.stacked++;
  }
  const spots = (blk / 0.5) ** 2;
  const grid = acc.map((a, i) => {
    const frac = a.n / spots;
    if (frac < 0.15) {
      // a building standing on most of the block
      const gx = i % SIG, gz = Math.floor(i / SIG);
      let bld = 0, t = 0;
      for (let x = Math.floor((ox + gx * blk) / CELL); x < Math.ceil((ox + (gx + 1) * blk) / CELL); x++) for (let z = Math.floor((oz + gz * blk) / CELL); z < Math.ceil((oz + (gz + 1) * blk) / CELL); z++) { t++; if (floor.buildings.has(`${x},${z}`)) bld++; }
      return t && bld / t >= 0.4 ? 5 : 0;
    }
    a.hs.sort((p, q) => p - q);
    const h = a.hs[Math.floor(a.hs.length / 2)];
    return hClass(h - floor.h0) * 10 + (frac >= 0.6 ? 2 : 1) + (a.stacked / a.n > 0.2 ? 100 : 0);
  });
  return { grid, box: b };
}

// the 8 turns and mirrors of a square grid
function variants(grid) {
  const at = (g, x, z) => g[z * SIG + x];
  const out = [];
  for (let m = 0; m < 8; m++) {
    const g = [];
    for (let z = 0; z < SIG; z++) for (let x = 0; x < SIG; x++) {
      let u = x, v = z;
      if (m & 1) u = SIG - 1 - u;
      if (m & 2) v = SIG - 1 - v;
      if (m & 4) [u, v] = [v, u];
      g.push(at(grid, u, v));
    }
    out.push(g);
  }
  return out;
}
// how alike two skeletons are (0..1): the share of cells that agree among the cells either one uses, at the best of
// the 8 turns and mirrors (a stage seen from the other side is the same skeleton)
export function skeletonSimilarity(a, b) {
  let best = 0;
  for (const g of variants(b.grid)) {
    let same = 0, used = 0;
    for (let i = 0; i < g.length; i++) {
      if (!a.grid[i] && !g[i]) continue;
      used++;
      if (a.grid[i] === g[i]) same++;
    }
    best = Math.max(best, used ? same / used : 1);
  }
  return best;
}

// ---- the layout words, judged on the floor ----
function occupancy(floor, b, fx0, fz0, fx1, fz1, set = 'walk') {
  const x0 = b.x0 + Math.floor(b.w * fx0), x1 = b.x0 + Math.ceil(b.w * fx1) - 1, z0 = b.z0 + Math.floor(b.d * fz0), z1 = b.z0 + Math.ceil(b.d * fz1) - 1;
  let n = 0, t = 0;
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
    t++;
    const k = `${x},${z}`;
    if (set === 'walk' ? floor.cells.has(k) : floor.cells.has(k) || floor.buildings.has(k)) n++;
  }
  return t ? n / t : 0;
}
const thirds = (floor, b, set) => [0, 1, 2].map(r => [0, 1, 2].map(c => occupancy(floor, b, c / 3, r / 3, (c + 1) / 3, (r + 1) / 3, set)));
// pieces of floor apart from each other when the bridges are taken away (at least 8 cells = 32 m² each)
function landPieces(floor) {
  const left = new Set([...floor.cells.keys()].filter(k => !floor.bridges.has(k)));
  const sizes = [];
  while (left.size) {
    const [start] = left;
    left.delete(start);
    const queue = [start];
    for (let q = 0; q < queue.length; q++) {
      const [x, z] = queue[q].split(',').map(Number);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${x + dx},${z + dz}`;
        if (left.has(k)) { left.delete(k); queue.push(k); }
      }
    }
    sizes.push(queue.length);
  }
  return sizes.filter(s => s >= 8).sort((a, b) => b - a);
}

export function layoutFacts(floor, objects = []) {
  const keys = [...floor.cells.keys()];
  const b = boxOf(keys);
  const side = Math.max(b.w, b.d);
  const walk3 = thirds(floor, b, 'walk'), ground3 = thirds(floor, b, 'ground');
  const pts = keys.map(k => k.split(',').map(Number));
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, mz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  let sxx = 0, szz = 0, sxz = 0;
  for (const [x, z] of pts) { sxx += (x - mx) ** 2; szz += (z - mz) ** 2; sxz += (x - mx) * (z - mz); }
  const tr = (sxx + szz) / pts.length, det = (sxx * szz - sxz * sxz) / pts.length ** 2;
  const l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)), l2 = tr / 2 - Math.sqrt(Math.max(0, tr * tr / 4 - det));
  const heights = [...floor.cells.values()].map(h => h - floor.h0);
  const bands = new Map();
  for (const h of heights) { const k = Math.round(h / 1.5); bands.set(k, (bands.get(k) || 0) + 1); }
  const quads = [[0, 0, 0.5, 0.5], [0.5, 0, 1, 0.5], [0, 0.5, 0.5, 1], [0.5, 0.5, 1, 1]].map(([a, c, d, e]) => occupancy(floor, b, a, c, d, e, 'ground'));
  // the open court: from the middle, rays in 8 directions that meet a building before the floor ends
  const cx = b.x0 + b.w / 2, cz = b.z0 + b.d / 2;
  let walled = 0;
  for (let a = 0; a < 8; a++) {
    const ux = Math.cos(a * Math.PI / 4), uz = Math.sin(a * Math.PI / 4);
    for (let t = 1; t < side * 0.6; t += 0.5) {
      const k = `${Math.floor(cx + ux * t)},${Math.floor(cz + uz * t)}`;
      if (floor.buildings.has(k)) { walled++; break; }
      if (!floor.cells.has(k) && t > 3) break;
    }
  }
  const lm = floor.anchors.landmarkTop || floor.anchors.goal;
  const centreOff = lm ? Math.hypot(lm[0] / CELL - cx, lm[2] / CELL - cz) / side : 1;
  const tagAt = tag => {
    const os = objects.filter(o => isDio(o) && (o.diorama.tags || []).includes(tag));
    if (!os.length) return null;
    return [os.reduce((s, o) => s + o.pos[0], 0) / os.length / CELL, os.reduce((s, o) => s + o.pos[2], 0) / os.length / CELL];
  };
  return {
    box: b, side, walk3, ground3, quads, walled,
    aspect: Math.sqrt(l1 / Math.max(1e-6, l2)),
    pieces: landPieces(floor),
    up: Math.max(...heights), upCells: heights.filter(h => h >= 6).length,
    down: floor.anchors.goal ? -(floor.anchors.goal[1] - floor.h0) : -Math.min(...heights),
    levels: [...bands.values()].filter(n => n >= 10).length,
    centreOff, tagAt, areas: floor.districts.length,
  };
}

// one judge per layout word; each returns { ok, detail }
const r2 = v => Math.round(v * 100) / 100;
export function judgeLayout(spec, floor, objects = []) {
  const f = layoutFacts(floor, objects);
  const out = {};
  const ring8 = g => [g[0][0], g[0][1], g[0][2], g[1][2], g[2][2], g[2][1], g[2][0], g[1][0]];
  if (spec.shape === 'L') {
    const empty = f.quads.filter(q => q < 0.12).length, full = f.quads.filter(q => q > 0.3).length;
    out.shape = { ok: empty === 1 && full === 3, detail: `四隅の床 ${f.quads.map(r2).join('/')}` };
  }
  if (spec.shape === 'U') {
    const g = f.ground3, mids = [g[0][1], g[1][2], g[2][1], g[1][0]];
    const open = mids.filter(v => v < 0.25).length;
    const rest = ring8(g).filter(v => v > 0.3).length;
    out.shape = { ok: g[1][1] < 0.25 && open === 1 && rest >= 6, detail: `真ん中 ${r2(g[1][1])}・開いた辺 ${open}・まわり ${rest}/8` };
  }
  if (spec.enclose) out.enclose = { ok: f.walk3[1][1] > 0.5 && f.walled >= 6, detail: `中央の床 ${r2(f.walk3[1][1])}・建物に当たる向き ${f.walled}/8` };
  if (spec.islands) out.islands = { ok: f.pieces.length >= spec.islands && f.pieces.length <= spec.islands + 1, detail: `橋を除いた陸 ${f.pieces.length}つ` };
  if (spec.split) out.split = { ok: f.pieces.length >= 2 && f.pieces[1] >= 0.25 * f.pieces.reduce((s, v) => s + v, 0) && f.pieces.length <= 3, detail: `橋を除いた陸 ${f.pieces.join('/')}` };
  if (spec.rise) out.rise = { ok: f.up >= 6 && f.upCells >= 6, detail: `スタートから最高 +${r2(f.up)}m（6m以上の床 ${f.upCells}マス）` };
  if (spec.fall) out.fall = { ok: f.down >= 6, detail: `スタートからゴールまで ${r2(-f.down)}m` };
  if (spec.long) out.long = { ok: f.aspect >= 2, detail: `長さと幅の比 ${r2(f.aspect)}` };
  if (spec.cross) {
    const g = f.walk3, arms = [g[0][1], g[1][2], g[2][1], g[1][0]].filter(v => v > 0.4).length, corners = [g[0][0], g[0][2], g[2][0], g[2][2]].filter(v => v < 0.3).length;
    out.cross = { ok: g[1][1] > 0.4 && arms === 4 && corners >= 3, detail: `中央 ${r2(g[1][1])}・腕 ${arms}/4・閉じた角 ${corners}/4` };
  }
  if (spec.ring) {
    const g = f.walk3, around = ring8(g).filter(v => v > 0.25).length;
    out.ring = { ok: g[1][1] < 0.2 && around >= 7, detail: `真ん中の床 ${r2(g[1][1])}・まわり ${around}/8` };
  }
  if (spec.center) out.center = { ok: f.centreOff <= 0.18, detail: `主役（ゴール）と中心の距離 ${r2(f.centreOff)}（一辺に対して）` };
  if (spec.levels) out.levels = { ok: f.levels >= spec.levels, detail: `床の高さ ${f.levels}段` };
  if (spec.areas) out.areas = { ok: f.areas >= spec.areas && f.areas <= spec.areas + 1, detail: `エリア ${f.areas}` };
  if (spec.sides) {
    const [a, b] = spec.sides.map(f.tagAt);
    const d = a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) / f.side : 0;
    out.sides = { ok: d >= 0.4, detail: a && b ? `二つの場所の離れ ${r2(d)}` : `${!a ? spec.sides[0] : spec.sides[1]} がない` };
  }
  const items = Object.values(out);
  return { ok: items.length > 0 && items.every(i => i.ok), items: out };
}
