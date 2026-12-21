// (2026-12-07, docs chapter 62, A) A whole town or island from one sentence. The order form (town.js: the AI's `town`
// field or the local reading) gives only the areas, how they join, how big and how high each is and the size of the
// place. Here the code:
//   1. completes the list (a place of its size always has some areas: TOWN_CORE / ISLAND_CORE; more drawn from the seed),
//   2. lays the areas on a grid of square blocks (one block each), joined areas side by side: from the first area out
//      along the links, low areas (港・砂浜・岬) towards the sea, high ones (裏山・城) away from it, the seed and the press
//      deciding among the free blocks,
//   3. raises each block to its height (low / level / high) and joins neighbours that are linked: a road where they are
//      level, a slope (low steps in the street) or stairs where one is higher, a bridge over a channel when asked,
//   4. fills every block with its area's buildings and things (plans/townAreas.js); the main buildings are walked into
//      (enterable.js), the small houses and stalls are only outsides,
//   5. checks: from the start every area, there and back; every room of every floor of every building one walks into.
// Modes: free (walk), fps (the town is mirrored left / right about the middle block, a base at each end, the middle
// plaza is fought for: fair by its shape), athletic (a raised course of platforms above the streets from the first area
// to the last, a checkpoint in every area it crosses).
import { TileMap } from '../terrain.js';
import { terrainPiece } from './fpsMore.js';
import { stairTo, stepBridge } from './assembledParts.js';
import { createRng, hashString } from '../rng.js';
import { AREA_KINDS, AREA_IDS, SCALE_LIMITS, SCALE_NAMES, TOWN_CORE, ISLAND_CORE, WILD_CORE, readTownLocal, townScaleWord } from '../town.js';
import { fillArea, AREA_LOOK } from './townAreas.js';
import { shade } from '../kit.js';

export const HEIGHTS = { low: 0.6, level: 2.4, high: 7.2 };
const WATER_H = 0;
const SW = 6; // street width
// the block side by the size of the place (m)
const BLOCK = { village: 64, town: 72, city: 80 };
const MARGIN = 28;
const COAST = new Set(['harbor', 'beach', 'cape']);
// (2026-12-09, docs chapter 66) an island's shape: the blocks' outer corners rounded (CORNER_R, inside the 4 m the
// corners' contents keep from the edge), a low sand shore round the land as wide as its area wants (none at the harbour's
// quay and the cape's rocks), the sea cut round ISLAND_SEA from the land, and the cape's lighthouse on a point of land
// (SPIT) out from its block's most outward free side
const CORNER_R = 12;
const ISLAND_SEA = 24;
const SHALLOW = 6;
const BAY = 20;
const SHORE_W = { harbor: 0, cape: 0, beach: 14 };
const SPIT = { len: 26, neck: 8, head: 20, lot: 12 };
const ISLAND_EXTRA = SPIT.len;

// ---- 1. the areas: the form's, then what a place of its size always has, then drawn ones ----
export function completeTown(form, { rng, mode = 'free' }) {
  const scale = form.scale || 'town';
  const lim = SCALE_LIMITS[scale];
  const areas = (form.areas || []).map(a => ({ ...a }));
  const has = k => areas.some(a => a.kind === k);
  const add = (kind, why) => { if (areas.length >= lim.areas || has(kind)) return; areas.push({ name: AREA_KINDS[kind].name, kind, size: 'medium', height: COAST.has(kind) ? 'low' : kind === 'hill' ? 'high' : 'level', added: why }); };
  // (the core of the place, then the seed's own picks up to its usual number of areas)
  const wild = form.island && form.wild;
  for (const k of wild ? WILD_CORE : form.island ? ISLAND_CORE : TOWN_CORE[scale]) add(k, 'core');
  const want = { village: rng.int(4, 5), town: rng.int(6, 8), city: rng.int(9, 12) }[scale];
  // (a deserted island, docs chapter 92: what grows or stands there without people)
  const pool = rng.shuffle(wild ? [] : form.island ? ['plaza', 'shops', 'shrine', 'forest', 'park', 'market', 'onsen', 'cape', 'fields'] : scale === 'village' ? ['forest', 'temple', 'market', 'hill', 'onsen', 'park'] : ['plaza', 'park', 'church', 'shrine', 'market', 'hospital', 'temple', 'factory', 'hill', 'onsen', 'offices', 'harbor']);
  for (const k of pool) if (areas.length < Math.min(want, lim.areas)) add(k, 'seed');
  // (an FPS town is mirrored: one half of the areas, the plaza in the middle)
  const links = (form.links || []).filter(l => areas.some(a => a.name === l.from) && areas.some(a => a.name === l.to)).map(l => ({ ...l }));
  return { scale, island: !!form.island, ...(wild ? { wild: true } : {}), areas: areas.slice(0, lim.areas), links, mode, placeName: form.placeName || null };
}

// (2026-12-09, docs chapter 66) the island's shape, on the map's cells (see CORNER_R and the lines by it). The cape's
// point is kept on the area (A.spit: its lot, the side its door faces) for plans/townAreas.js fillArea.
export function shapeIsland(map, all, { rng, fps = false }) {
  const at = new Map(all.map(A => [`${A.gx},${A.gy}`, A]));
  const cells = (x0, z0, x1, z1, f) => { for (let j = map.cj(z0 + 0.01); j <= map.cj(z1 - 0.01); j++) for (let i = map.ci(x0 + 0.01); i <= map.ci(x1 - 0.01); i++) f(i, j, map.cx(i), map.cz(j)); };
  // 1. the outer corners: where neither block beside the corner nor the one across it is there
  for (const A of all) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    if (at.has(`${A.gx + sx},${A.gy}`) || at.has(`${A.gx},${A.gy + sz}`) || at.has(`${A.gx + sx},${A.gy + sz}`)) continue;
    const kx = sx < 0 ? A.rect.x0 : A.rect.x1, kz = sz < 0 ? A.rect.z0 : A.rect.z1;
    cells(Math.min(kx, kx - sx * CORNER_R), Math.min(kz, kz - sz * CORNER_R), Math.max(kx, kx - sx * CORNER_R), Math.max(kz, kz - sz * CORNER_R), (i, j, x, z) => {
      const dx = Math.abs(x - kx), dz = Math.abs(z - kz);
      if (Math.hypot(CORNER_R - dx, CORNER_R - dz) > CORNER_R && dx < CORNER_R && dz < CORNER_R) map.set(i, j, null);
    });
  }
  // 2. the cape's point: from the middle of its free side that looks most away from the island's middle
  const mx = all.reduce((s, A) => s + A.cx, 0) / all.length, mz = all.reduce((s, A) => s + A.cz, 0) / all.length;
  for (const A of all) {
    if (A.kind !== 'cape' || A.mirror) continue;
    const sides = [['n', 0, -1], ['s', 0, 1], ['w', -1, 0], ['e', 1, 0]].filter(([, ux, uz]) => !at.has(`${A.gx + ux},${A.gy + uz}`));
    if (!sides.length) continue;
    const [side, ux, uz] = sides.reduce((b, q) => ((q[1] * (A.cx - mx) + q[2] * (A.cz - mz)) > (b[1] * (A.cx - mx) + b[2] * (A.cz - mz)) ? q : b));
    const ex = ux ? (ux > 0 ? A.rect.x1 : A.rect.x0) : A.cx, ez = uz ? (uz > 0 ? A.rect.z1 : A.rect.z0) : A.cz;
    const box = (a0, a1, w) => { const p0 = [ex + ux * a0, ez + uz * a0], p1 = [ex + ux * a1, ez + uz * a1]; return [Math.min(p0[0], p1[0]) - Math.abs(uz) * w / 2, Math.min(p0[1], p1[1]) - Math.abs(ux) * w / 2, Math.max(p0[0], p1[0]) + Math.abs(uz) * w / 2, Math.max(p0[1], p1[1]) + Math.abs(ux) * w / 2]; };
    const headFrom = SPIT.len - SPIT.head;
    cells(...box(0, headFrom + 2, SPIT.neck), (i, j) => map.set(i, j, { h: A.h, s: 'grass', blk: 'cape' }));
    cells(...box(headFrom, SPIT.len, SPIT.head), (i, j) => map.set(i, j, { h: A.h, s: 'grass', blk: 'cape' }));
    // the street on to the lighthouse's door
    const lotFrom = headFrom + (SPIT.head - SPIT.lot) / 2;
    cells(...box(0, lotFrom, SW), (i, j) => map.set(i, j, { h: A.h, s: 'path', blk: 'cape' }));
    const [lx0, lz0, lx1, lz1] = box(lotFrom, lotFrom + SPIT.lot, SPIT.lot);
    A.spit = { lot: { x0: lx0, z0: lz0, x1: lx1, z1: lz1 }, side: { n: 's', s: 'n', w: 'e', e: 'w' }[side], out: side, tip: [ex + ux * SPIT.len, ez + uz * SPIT.len] };
    A.gates[side] = 'spit';
  }
  // 3. how far each empty cell is from the land, and the area of the nearest land
  const { dist, kind } = distanceFrom(map, k => !!map.cells[k], k => map.cells[k]?.blk || null);
  // the sea's edge: ISLAND_SEA out from the land, but a bay between blocks is all sea (the empty cells farther out
  // are kept empty only where they are wider than 2 x BAY: no hole in the sea inside a bay)
  const far = k => !map.cells[k] && dist[k] >= ISLAND_SEA;
  const toSea = distanceFrom(map, k => !far(k)).dist;
  const core = distanceFrom(map, k => far(k) && toSea[k] > BAY).dist;
  const empty = k => far(k) && core[k] <= BAY;
  // 4. the shore (its width waves along the coast, the same both sides of an FPS island's middle line), the sea, nothing
  const ph = [rng.range(0, 6.28), rng.range(0, 6.28), rng.range(0, 6.28)];
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    if (map.get(i, j)) continue;
    const k = j * map.W + i, x = fps ? Math.abs(map.cx(i)) : map.cx(i), z = map.cz(j);
    const wave = 0.5 + 0.22 * Math.sin(x / 17 + ph[0]) + 0.18 * Math.sin(z / 23 + ph[1]) + 0.1 * Math.sin((x + z) / 9 + ph[2]);
    const w = (SHORE_W[kind[k]] ?? 8) * (0.55 + 0.9 * wave);
    // (the water off the sand is shallow, below: a walker who steps off the sand's unrailed edge walks back up)
    if (dist[k] < w) map.set(i, j, { h: 0.3, s: 'sand' });
    else if (!empty(k)) map.set(i, j, { h: WATER_H, s: 'water', depth: 1.6 });
  }
  // the water within SHALLOW of the sand is shallow (0.25 m)
  const r = Math.round(SHALLOW / 2);
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const c = map.get(i, j);
    if (c?.s !== 'water' || c.blk) continue;
    let near = false;
    for (let dj = -r; dj <= r && !near; dj++) for (let di = -r; di <= r && !near; di++) if (map.get(i + di, j + dj)?.s === 'sand') near = true;
    if (near) map.set(i, j, { ...c, depth: 0.25, shallow: true });
  }
}

// (2026-12-09, docs chapter 66) for every cell of the map, how far it is from the nearest cell `from` (k: j * W + i) and
// what `tag` that one has (two passes, 2 m and 2.83 m steps)
function distanceFrom(map, from, tag = () => null) {
  const n = map.W * map.D, dist = new Float32Array(n).fill(Infinity), kind = new Array(n).fill(null);
  for (let k = 0; k < n; k++) if (from(k)) { dist[k] = 0; kind[k] = tag(k); }
  const D2 = 2 * Math.SQRT2;
  const step = (i, j, nb) => { const k = j * map.W + i; for (const [di, dj, w] of nb) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= map.W || jj >= map.D) continue; const q = jj * map.W + ii; if (dist[q] + w < dist[k]) { dist[k] = dist[q] + w; kind[k] = kind[q]; } } };
  const fwd = [[-1, 0, 2], [0, -1, 2], [-1, -1, D2], [1, -1, D2]], back = [[1, 0, 2], [0, 1, 2], [1, 1, D2], [-1, 1, D2]];
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) step(i, j, fwd);
  for (let j = map.D - 1; j >= 0; j--) for (let i = map.W - 1; i >= 0; i--) step(i, j, back);
  return { dist, kind };
}

// ---- 2. the blocks ----
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function layoutBlocks(T, rng) {
  const n = T.areas.length;
  const byName = new Map(T.areas.map((a, i) => [a.name, i]));
  const adj = T.areas.map(() => new Set());
  for (const l of T.links) { const a = byName.get(l.from), b = byName.get(l.to); adj[a].add(b); adj[b].add(a); }
  // the start: the station, else the plaza, else the first area; the order out from it along the links
  const first = Math.max(0, T.areas.findIndex(a => a.kind === 'station') >= 0 ? T.areas.findIndex(a => a.kind === 'station') : T.areas.findIndex(a => a.kind === 'plaza') >= 0 ? T.areas.findIndex(a => a.kind === 'plaza') : 0);
  const at = new Map(), pos = new Array(n).fill(null);
  const key = (x, y) => `${x},${y}`;
  const put = (i, x, y) => { pos[i] = [x, y]; at.set(key(x, y), i); };
  put(first, 0, 0);
  const order = [first];
  const seen = new Set([first]);
  // (linked areas first, breadth first; areas no link names come after, next to any placed one)
  for (let q = 0; q < order.length; q++) for (const j of [...adj[order[q]]].sort((a, b) => a - b)) if (!seen.has(j)) { seen.add(j); order.push(j); }
  for (let i = 0; i < n; i++) if (!seen.has(i)) { seen.add(i); order.push(i); }
  const coastDir = T.island ? null : [0, 1]; // the sea is to the south (+z) of a town on the coast
  for (const i of order.slice(1)) {
    const A = T.areas[i];
    const anchors = [...adj[i]].filter(j => pos[j]);
    const from = anchors.length ? anchors : [...at.values()];
    const cands = new Map();
    for (const j of from) for (const [dx, dy] of N4) { const x = pos[j][0] + dx, y = pos[j][1] + dy; if (!at.has(key(x, y))) cands.set(key(x, y), [x, y]); }
    let best = null, bs = -Infinity;
    for (const [x, y] of cands.values()) {
      let s = rng.range(0, 2.2);
      // compact: next to many placed blocks, near the start
      s += N4.filter(([dx, dy]) => at.has(key(x + dx, y + dy))).length * 0.9 - 0.15 * Math.hypot(x, y);
      // next to the areas it links to
      s += [...adj[i]].filter(j => pos[j] && Math.abs(pos[j][0] - x) + Math.abs(pos[j][1] - y) === 1).length * 3;
      // the coast's areas towards the sea, the high ones away from it (an island: both to the outside)
      if (coastDir && COAST.has(A.kind)) s += 1.6 * (x * coastDir[0] + y * coastDir[1]);
      if (coastDir && A.height === 'high') s -= 1.2 * (x * coastDir[0] + y * coastDir[1]);
      if (!coastDir && (COAST.has(A.kind) || A.height === 'high')) s += 0.8 * Math.hypot(x, y);
      if (s > bs) { bs = s; best = [x, y]; }
    }
    put(i, best[0], best[1]);
  }
  // (2026-12-09, docs chapter 66) an island's cape on the sea: a cape block walled in on all four sides (no side for its
  // point) changes places with the outer area farthest out that is not the start (the links are laid after this)
  if (T.island) for (let i = 0; i < n; i++) {
    if (T.areas[i].kind !== 'cape' || N4.some(([dx, dy]) => !at.has(key(pos[i][0] + dx, pos[i][1] + dy)))) continue;
    let swap = -1, far = -Infinity;
    for (let j = 0; j < n; j++) {
      if (j === first || j === i || !N4.some(([dx, dy]) => !at.has(key(pos[j][0] + dx, pos[j][1] + dy)))) continue;
      const d = Math.hypot(...pos[j]);
      if (d > far) { far = d; swap = j; }
    }
    if (swap < 0) continue;
    const [pi, pj] = [pos[i], pos[swap]];
    put(i, ...pj); put(swap, ...pi);
  }
  // every link joins neighbouring blocks: a link whose ends are apart goes along the blocks between (each step a link)
  const links = [];
  const linkOf = (a, b) => links.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));
  const addLink = (a, b, by = 'auto') => { if (a !== b && !linkOf(a, b)) links.push({ a, b, by }); };
  for (const l of T.links) {
    const a = byName.get(l.from), b = byName.get(l.to);
    if (Math.abs(pos[a][0] - pos[b][0]) + Math.abs(pos[a][1] - pos[b][1]) === 1) { addLink(a, b, l.by); continue; }
    // (through the neighbours on the way: x first then y)
    let cur = a;
    for (let guard = 0; guard < 24 && cur !== b; guard++) {
      const [x, y] = pos[cur], [tx, ty] = pos[b];
      const step = x !== tx && at.has(key(x + Math.sign(tx - x), y)) ? [x + Math.sign(tx - x), y] : y !== ty && at.has(key(x, y + Math.sign(ty - y))) ? [x, y + Math.sign(ty - y)] : null;
      if (!step) break;
      const nxt = at.get(key(...step));
      addLink(cur, nxt, nxt === b ? l.by : 'auto');
      cur = nxt;
    }
  }
  // the blocks all joined: each area to the one it was placed next to (if no link joins it yet), then any parts left over
  const comp = () => { const c = new Array(n).fill(-1); let k = 0; for (let s = 0; s < n; s++) { if (c[s] >= 0) continue; const q = [s]; c[s] = k; while (q.length) { const i = q.shift(); for (const l of links) { const j = l.a === i ? l.b : l.b === i ? l.a : -1; if (j >= 0 && c[j] < 0) { c[j] = k; q.push(j); } } } k++; } return c; };
  for (let guard = 0; guard < n; guard++) {
    const c = comp();
    if (c.every(v => v === c[first])) break;
    // a neighbouring pair in two parts: the pair whose blocks are level first (a road), else any
    let pair = null;
    for (let i = 0; i < n && !pair; i++) for (const [dx, dy] of N4) { const j = at.get(key(pos[i][0] + dx, pos[i][1] + dy)); if (j !== undefined && c[i] !== c[j] && T.areas[i].height === T.areas[j].height) { pair = [i, j]; break; } }
    for (let i = 0; i < n && !pair; i++) for (const [dx, dy] of N4) { const j = at.get(key(pos[i][0] + dx, pos[i][1] + dy)); if (j !== undefined && c[i] !== c[j]) { pair = [i, j]; break; } }
    if (!pair) break;
    addLink(pair[0], pair[1], 'auto');
  }
  // (a few more ways between neighbours, so the town is not a tree: up to a third more)
  const extra = [];
  for (let i = 0; i < n; i++) for (const [dx, dy] of [[1, 0], [0, 1]]) { const j = at.get(key(pos[i][0] + dx, pos[i][1] + dy)); if (j !== undefined && !linkOf(i, j)) extra.push([i, j]); }
  for (const [i, j] of rng.shuffle(extra).slice(0, Math.ceil(n / 3))) addLink(i, j, 'auto');
  return { pos, links, first };
}

// ---- 2b. an FPS town's half: the plaza at (0, 0), its one west neighbour (-1, 0), every other block grown next to a
// placed one west of the middle line (x < 0), joined to it; a few more joins between neighbours make loops ----
export function fpsBlocks(T, rng, maxCols = Infinity) {
  const n = T.areas.length;
  const pos = [[0, 0]], at = new Map([['0,0', 0]]), links = [];
  const key = (x, y) => `${x},${y}`;
  for (let i = 1; i < n; i++) {
    const cands = [];
    if (i === 1) cands.push([-1, 0, 0]);
    else for (let j = 1; j < i; j++) for (const [dx, dy] of N4) { const x = pos[j][0] + dx, y = pos[j][1] + dy; if (x < 0 && !at.has(key(x, y))) cands.push([x, y, j]); }
    // (compact: near the middle row and the plaza first)
    // (2026-12-07) and no wider than the town's limit (maxCols blocks west of the plaza: about 500 m both halves)
    const cost = c => Math.abs(c[1]) * 2 + Math.abs(c[0]) + (-c[0] > maxCols ? 100 : 0);
    cands.sort((a, b) => cost(a) - cost(b));
    const best = cands.filter(c => cost(c) <= cost(cands[0]) + 1);
    const [x, y, j] = rng.pick(best);
    pos.push([x, y]); at.set(key(x, y), i);
    const A = T.areas[i], B = T.areas[j];
    const asked = T.links.find(l => (l.from === A.name && l.to === B.name) || (l.from === B.name && l.to === A.name));
    links.push({ a: j, b: i, by: asked?.by || 'auto' });
  }
  const extra = [];
  for (let i = 1; i < n; i++) for (const [dx, dy] of [[1, 0], [0, 1]]) { const j = at.get(key(pos[i][0] + dx, pos[i][1] + dy)); if (j !== undefined && j > 0 && !links.some(l => (l.a === i && l.b === j) || (l.a === j && l.b === i))) extra.push([i, j]); }
  for (const [i, j] of rng.shuffle(extra).slice(0, Math.ceil(n / 3))) links.push({ a: i, b: j, by: 'auto' });
  return { pos, links, first: 0 };
}

// ---- the plan ----
export function planTown(stage, opts = {}) {
  const { theme } = stage;
  const mode = opts.mode || 'free';
  const lr = opts.rng || stage.rng;
  const vary = opts.vary || 0;
  // the press changes the draw: another order of blocks, other buildings
  const rng = createRng(hashString(`town|${opts.text || ''}|${lr.int(0, 1e9)}|${vary}`));
  let form = opts.town?.areas?.length ? opts.town : readTownLocal(opts.text || '');
  // (2026-12-08, docs chapter 65) 「小さな島」「大きな町」: the size words decide the place's size, the AI's too
  const sized = townScaleWord(opts.text || '');
  if (sized && sized !== form.scale) form = { ...form, scale: sized, placeName: !form.island && sized === 'village' && /町|街/.test(opts.text || '') ? '町' : form.placeName };
  let T = completeTown({ ...form, whole: true }, { rng, mode });
  // an FPS town: one half of the areas (the plaza in the middle block), mirrored
  const fps = mode === 'fps';
  if (fps) {
    const keep = T.areas.filter(a => a.kind !== 'plaza').slice(0, Math.max(2, Math.min(5, Math.floor(T.areas.length / 2))));
    T = { ...T, areas: [{ name: '中央広場', kind: 'plaza', size: 'medium', height: 'level' }, ...keep.map(a => ({ ...a, height: a.height === 'high' ? 'high' : 'level' }))], links: [] };
  }
  const S = BLOCK[T.scale];
  // (FPS: the plaza on the middle line, the half's blocks grown west of it, the other half their mirror)
  const L = fps ? fpsBlocks(T, rng, Math.max(1, Math.floor((500 - 2 * MARGIN - S) / (2 * S)))) : layoutBlocks(T, rng);
  const pos = L.pos;
  // the areas with their blocks and heights
  const xs = pos.map(p => p[0]).concat(fps ? pos.map(p => -p[0]) : []), ys = pos.map(p => p[1]);
  const gx0 = Math.min(...xs), gx1 = Math.max(...xs), gy0 = Math.min(...ys), gy1 = Math.max(...ys);
  const totalW = (gx1 - gx0 + 1) * S + 2 * MARGIN, totalD = (gy1 - gy0 + 1) * S + 2 * MARGIN;
  const ox = -((gx0 + gx1 + 1) * S) / 2, oz = -((gy0 + gy1 + 1) * S) / 2;
  const areaOf = (i, mirror = false) => {
    const [x, y] = pos[i]; const gx = mirror ? -x : x;
    return { ...T.areas[i], index: i, mirror, gx, gy: y, rect: { x0: ox + gx * S, z0: oz + y * S, x1: ox + gx * S + S, z1: oz + y * S + S }, h: HEIGHTS[T.areas[i].height] || HEIGHTS.level };
  };
  const areas = T.areas.map((a, i) => areaOf(i));
  const mirrored = fps ? areas.slice(1).map(a => areaOf(a.index, true)) : [];
  const all = [...areas, ...mirrored];
  for (const A of all) { A.cx = (A.rect.x0 + A.rect.x1) / 2; A.cz = (A.rect.z0 + A.rect.z1) / 2; A.gates = {}; }
  // links between blocks (the half's links, mirrored too; the plaza's link to its west neighbour mirrored east)
  const links = [];
  for (const l of L.links) {
    links.push({ A: areas[l.a], B: areas[l.b], by: l.by });
    if (fps) { const ma = l.a === 0 ? areas[0] : mirrored[l.a - 1], mb = l.b === 0 ? areas[0] : mirrored[l.b - 1]; links.push({ A: ma, B: mb, by: l.by }); }
  }
  // ---- 3. the ground ----
  const island = T.island;
  const lakeAsked = !island && /湖|湖畔/.test(opts.text || '');
  // (2026-12-09, docs chapter 66) an island's ground is wider than its sea plate was: the cape's point and the sea round
  // it (the sea itself is then cut round, ISLAND_SEA from the land; the size the card tells is the old plate's)
  const map = new TileMap(totalW + (island ? 2 * ISLAND_EXTRA : lakeAsked ? S * 2 : 0), totalD + (island ? 2 * ISLAND_EXTRA : lakeAsked ? S * 2 : 0));
  const surf = A => AREA_LOOK[A.kind]?.ground || 'ground';
  for (const A of all) map.rect(A.rect.x0, A.rect.z0, A.rect.x1, A.rect.z1, { h: A.h, s: surf(A), blk: A.kind });
  if (island) shapeIsland(map, all, { rng, fps });
  // the margin: water round an island and off the coast's areas, else the land's edge (grass, a hill's slope higher)
  const nearestBlock = (x, z) => { let best = null, bd = Infinity; for (const A of all) { const dx = Math.max(A.rect.x0 - x, 0, x - A.rect.x1), dz = Math.max(A.rect.z0 - z, 0, z - A.rect.z1); const d = Math.hypot(dx, dz); if (d < bd) { bd = d; best = A; } } return [best, bd]; };
  if (!island) for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    if (map.get(i, j)) continue;
    const x = map.cx(i), z = map.cz(j);
    const [A, d] = nearestBlock(x, z);
    if (island || COAST.has(A.kind)) map.set(i, j, { h: WATER_H, s: 'water', depth: 1.6 });
    else if (d < MARGIN - 4) map.set(i, j, { h: A.kind === 'hill' || A.height === 'high' ? A.h + 1.2 : A.h, s: 'grass' });
  }
  // the inner corners between blocks no block covers (an L of blocks): water on an island, grass else (left as margin)
  // streets: a cross through every block (its middle), a plaza in the middle; an edge lane round it
  for (const A of all) {
    const { x0, z0, x1, z1 } = A.rect;
    map.rect(A.cx - SW / 2, z0, A.cx + SW / 2, z1, { h: A.h, s: 'path' });
    map.rect(x0, A.cz - SW / 2, x1, A.cz + SW / 2, { h: A.h, s: 'path' });
    map.rect(A.cx - 8, A.cz - 8, A.cx + 8, A.cz + 8, { h: A.h, s: 'plaza' });
  }
  // the ways between linked blocks: on the shared edge, at the middle of the streets
  const ways = [];
  for (const { A, B, by } of links) {
    const dx = B.gx - A.gx, dy = B.gy - A.gy;
    // the edge's middle point (where the two streets meet) and the way from A to B
    const ex = dx ? (dx > 0 ? A.rect.x1 : A.rect.x0) : A.cx, ez = dy ? (dy > 0 ? A.rect.z1 : A.rect.z0) : A.cz;
    const [lo, hi] = A.h <= B.h ? [A, B] : [B, A];
    const u = lo === A ? [dx, dy] : [-dx, -dy]; // from the low block towards the high one
    const dh = hi.h - lo.h;
    // Long slopes from several sides can overlap across a low area's centre.
    // A large rise uses compact stairs even when the AI calls the link a slope.
    const way = by === 'bridge' ? 'bridge' : dh < 0.05 ? 'road' : by === 'stairs' || dh > 3 ? 'stairs' : 'slope';
    ways.push({ A, B, lo, hi, ex, ez, u, dh, way, side: dx > 0 ? 'e' : dx < 0 ? 'w' : dy > 0 ? 's' : 'n' });
    A.gates[dx > 0 ? 'e' : dx < 0 ? 'w' : dy > 0 ? 's' : 'n'] = way;
    B.gates[dx > 0 ? 'w' : dx < 0 ? 'e' : dy > 0 ? 'n' : 's'] = way;
  }
  for (const w of ways) {
    if (w.way === 'slope') {
      // the low block's street rises in 0.3 m steps over the last stretch before the edge
      const steps = Math.ceil(w.dh / 0.3), len = steps * 2;
      for (let s = 0; s < steps; s++) {
        const t = len - s * 2; // metres from the edge
        const h = w.lo.h + w.dh * (s + 1) / (steps + 1);
        const cx = w.ex - w.u[0] * (t - 1), cz = w.ez - w.u[1] * (t - 1);
        // (2026-12-08, docs chapter 65) `curb`: the slope's two sides get a curb (terrain.js), it is walked from its foot
        if (w.u[0]) map.rect(cx - 1, cz - SW / 2, cx + 1, cz + SW / 2, { h, s: 'path', curb: 'z' }); else map.rect(cx - SW / 2, cz - 1, cx + SW / 2, cz + 1, { h, s: 'path', curb: 'x' });
      }
    }
    if (w.way === 'bridge') {
      // a channel 8 m wide along the shared edge (but the ends: the edge lanes stay), the bridge over it
      const along = w.u[0] ? 'z' : 'x';
      const half = S / 2 - 6;
      if (along === 'z') map.rect(w.ex - 4, w.ez - half, w.ex + 4, w.ez + half, { h: WATER_H, s: 'water', depth: 1.4 });
      else map.rect(w.ex - half, w.ez - 4, w.ex + half, w.ez + 4, { h: WATER_H, s: 'water', depth: 1.4 });
    }
  }
  // (no parapet where the stairs arrive on the high block and at the bridges' two banks: the way goes on there)
  const open = c => c && { ...c, noRail: true };
  for (const w of ways) {
    const across = w.u[0] ? [0, 1] : [1, 0], half = SW / 2;
    const strip = (cx, cz, deep) => map.rect(cx - across[0] * half - Math.abs(w.u[0]) * deep, cz - across[1] * half - Math.abs(w.u[1]) * deep, cx + across[0] * half + Math.abs(w.u[0]) * deep, cz + across[1] * half + Math.abs(w.u[1]) * deep, open);
    if (w.way === 'stairs') strip(w.ex + w.u[0] * 1, w.ez + w.u[1] * 1, 1);
    if (w.way === 'bridge') { strip(w.ex + w.u[0] * 5, w.ez + w.u[1] * 5, 1); strip(w.ex - w.u[0] * 5, w.ez - w.u[1] * 5, 1); }
  }
  // (2026-12-10, docs chapter 71) the land over deep water gets a parapet (terrain.js bedDrop: the drop is to the water's
  // bed). The harbour's piers start at the quay's edge (plans/townAreas.js ownThings 'piers': the first two sides with no
  // way, 14 m off the middle, 3.2 m wide): the quay stays open there, a low coping only.
  for (const A of all) {
    if (AREA_LOOK[A.kind]?.own !== 'piers') continue;
    const { x0, z0, x1, z1 } = A.rect;
    const sides = [['s', [A.cx + 14, z1], [0, 1]], ['n', [A.cx - 14, z0], [0, -1]], ['e', [x1, A.cz + 14], [1, 0]], ['w', [x0, A.cz - 14], [-1, 0]]].filter(([side]) => !A.gates[side]).slice(0, 2);
    for (const [, [px, pz], [ux, uz]] of sides) map.rect(px - (ux ? 2 : 2.6) + ux * -2, pz - (uz ? 2 : 2.6) + uz * -2, px + (ux ? 2 : 2.6) + ux * -2, pz + (uz ? 2 : 2.6) + uz * -2, open);
  }
  let lake = null;
  if (lakeAsked) {
    // Use an unoccupied outer side, so no street, house or inter-area link is removed.
    // FPS uses the north edge of its central block, retaining mirror symmetry.
    const sites=all.flatMap(A=>[[0,-1],[0,1],[-1,0],[1,0]].filter(([ux,uz])=>!all.some(B=>B.gx===A.gx+ux&&B.gy===A.gy+uz)).map(([ux,uz])=>({A,ux,uz})))
      .sort((a,b)=>(a.A.height==='high')-(b.A.height==='high')||a.A.index-b.A.index);
    const site=fps?sites.find(s=>s.A.index===0&&s.ux===0):sites[0];
    if(site){
      const {A,ux,uz}=site, width=S*.9, depth=S*.7;
      const edge=[A.cx+ux*S/2,A.cz+uz*S/2], center=[edge[0]+ux*(depth/2+4),edge[1]+uz*(depth/2+4)];
      const rx=ux?depth/2:width/2, rz=uz?depth/2:width/2;
      for(let j=0;j<map.D;j++)for(let i=0;i<map.W;i++){
        const x=map.cx(i),z=map.cz(j);
        if(all.some(B=>x>=B.rect.x0&&x<B.rect.x1&&z>=B.rect.z0&&z<B.rect.z1))continue;
        const d=((x-center[0])/rx)**2+((z-center[1])/rz)**2;
        if(d<=1)map.set(i,j,{h:A.h-.3,s:'water',depth:1.6});
        else if(d<=1.35)map.set(i,j,{h:A.h,s:'grass'});
        // A broad opening faces the town. Retained deep-water parapets must
        // not surround the whole lake and trap someone who jumped into it.
        const along=(x-edge[0])*ux+(z-edge[1])*uz, across=-(x-edge[0])*uz+(z-edge[1])*ux;
        const c=map.get(i,j);
        if(c&&Math.abs(across)<5&&along>=1&&along<=12)c.noRail=true;
      }
      lake={center,width,depth};
    }
  }
  terrainPiece(stage, map, lake ? '町の地面と湖' : island ? '島の地面' : '町の地面', { baseY: -4, checker: false, lite: true, bedDrop: true });
  // stairs and bridges as pieces
  stage.piece('エリアをつなぐ石段と橋', 'path', k => {
    for (const w of ways) {
      if (w.way === 'stairs') {
        stairTo(k, theme, w.ex, w.ez, w.u[0], w.u[1], w.lo.h, w.dh, SW - 1, { guard: true });
        // (2026-12-10, docs chapter 72) the opening in the high block's parapet is whole 2 m cells, wider than the 5 m
        // stairs: beside each side of the stairs a strip of the high edge was open over the whole drop (recheck 11
        // follow-up: island seed 19, the back hill's 6.6 m edge). A parapet closes it from the stairs' side to the cells' end.
        const across = w.u[0] ? [0, 1] : [1, 0];
        const cx = w.ex + w.u[0] * 1, cz = w.ez + w.u[1] * 1;
        const b = map.cellBounds(cx - across[0] * SW / 2 - Math.abs(w.u[0]), cz - across[1] * SW / 2 - Math.abs(w.u[1]), cx + across[0] * SW / 2 + Math.abs(w.u[0]), cz + across[1] * SW / 2 + Math.abs(w.u[1]));
        const mid = across[0] ? w.ex : w.ez, lo = across[0] ? b.x0 : b.z0, hi = across[0] ? b.x1 : b.z1;
        for (const [a0, a1] of [[lo, mid - (SW - 1) / 2], [mid + (SW - 1) / 2, hi]]) {
          if (a1 - a0 < 0.05) continue;
          const c = (a0 + a1) / 2, len = a1 - a0;
          const ex = across[0] ? c : w.ex + w.u[0] * 0.15, ez = across[0] ? w.ez + w.u[1] * 0.15 : c;
          const size = h => (across[0] ? [len, h, 0.3] : [0.3, h, len]);
          k.box([ex, w.hi.h + 0.275, ez], size(0.55), shade(theme.trim, 0.95));
          k.collider([ex, w.hi.h + 0.6, ez], size(1.2), false);
        }
      }
      if (w.way === 'bridge') {
        const ry = w.u[0] ? Math.PI / 2 : 0;
        const [a, b] = w.u[0] ? (w.lo.gx < w.hi.gx ? [w.lo.h, w.hi.h] : [w.hi.h, w.lo.h]) : (w.lo.gy < w.hi.gy ? [w.lo.h, w.hi.h] : [w.hi.h, w.lo.h]);
        k.at(w.ex, 0, w.ez, ry, kk => stepBridge(kk, theme, { len: 10, width: 4.4, h0: a, h1: b }));
      }
    }
  }, { label: 'エリアをつなぐ石段と橋' });
  // ---- 4. the areas' contents ----
  const enterables = [];
  const districts = [];
  const counts = {};
  const half = fps ? areas : all;
  let westFrom = 0, westEnterables = 0;
  half.forEach((A, i) => {
    // (FPS: the plaza first; what comes after it is the west half, mirrored below)
    if (fps && i === 1) { westFrom = stage.pieces.length; westEnterables = enterables.length; }
    const f = fillArea(stage, A, { rng: createRng(hashString(`area|${A.kind}|${A.index}|${rng.int(0, 1e9)}`)), theme, mode, S, SW, counts, text: opts.text || '' });
    enterables.push(...f.enterables);
    districts.push({ id: `area${A.index}`, name: A.name, p: f.point || [A.cx + 5, A.h, A.cz + 5] });
  });
  // the FPS's other half: every piece of the west half mirrored about x = 0 (the plaza's own pieces stay single)
  if (fps && half.length > 1) mirrorHalf(stage, westFrom, enterables, westEnterables, districts);
  // ---- the start, the goal and the mode's own things ----
  const startA = areas[L.first] || areas[0];
  const spawnFree = [startA.cx + 4.5, startA.h, startA.cz + 10];
  const goalA = areas.reduce((b, A) => (A.kind === 'castle' || A.kind === 'cape' || A.kind === 'hill' ? A : b), areas[areas.length - 1]);
  let anchors, extraChecks = () => [], extra = {};
  if (fps) {
    // the bases at the far west and east blocks; the objective in the middle of the plaza
    const west = areas.slice(1).reduce((b, A) => (A.gx < b.gx || (A.gx === b.gx && Math.abs(A.gy) < Math.abs(b.gy)) ? A : b), areas[1] || areas[0]);
    const spawnA = [west.rect.x0 + 7, west.h, west.cz] /* (on the street through the block, at its west end) */, spawnB = [-spawnA[0], spawnA[1], spawnA[2]];
    stage.piece('西の拠点', 'base', k => { k.cyl([spawnA[0], spawnA[1] + 0.03, spawnA[2]], [5, 0.05, 5], theme.teamA || '#3a7bd5', { m: 'glow', seg: 32 }); k.marker('spawn', spawnA, '西の拠点'); }, { label: '西の拠点' });
    stage.piece('東の拠点', 'goal', k => { k.cyl([spawnB[0], spawnB[1] + 0.03, spawnB[2]], [5, 0.05, 5], theme.teamB || '#d5533a', { m: 'glow', seg: 32 }); k.marker('goal', spawnB, '東の拠点'); }, { label: '東の拠点' });
    const P = areas[0];
    stage.piece('取り合う中央', 'objective', k => { k.cyl([P.cx, P.h + 0.03, P.cz + 11], [5.2, 0.05, 5.2], theme.glow || '#ffd54a', { m: 'glow', seg: 32 }); }, { label: '取り合う中央' });
    anchors = { spawn: spawnA, goal: spawnB };
    districts.push({ id: 'center', name: '中央広場', p: [0, P.h, P.cz + 11] });
    extraChecks = ({ at, path }) => {
      const a = at(spawnA), b = at(spawnB), c = at([0, P.h, P.cz + 11]);
      const da = path(a, c), db = path(b, c);
      const bal = da && db ? +(Math.min(da, db) / Math.max(da, db)).toFixed(2) : 0;
      return [{ id: 'balance', ok: bal >= 0.9, label: '両拠点から中央までの距離がつり合う', detail: `比 ${bal}（${Math.round(da)}m・${Math.round(db)}m）` }];
    };
    extra = { balance: true };
  } else if (mode === 'athletic') {
    const courseFrom = stage.pieces.length;
    const course = townCourse(stage, theme, rng, { areas, links: ways, startA, goalA, S });
    // (2026-12-07) where a jump may matter: round the course's own pieces (validate.js looks for jumps only there; a
    // 500 m town's every kerb and parapet looked for jumps took most of a minute)
    const jumpZone = [];
    for (const pc of stage.pieces.slice(courseFrom)) {
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const q of pc.parts) { const r = Math.max(q.s[0], q.s[2]) / 2 + 4; x0 = Math.min(x0, q.p[0] - r); x1 = Math.max(x1, q.p[0] + r); z0 = Math.min(z0, q.p[2] - r); z1 = Math.max(z1, q.p[2] + r); }
      if (x0 < x1) jumpZone.push([x0, z0, x1, z1]);
    }
    extra = { ...extra, jumpZone };
    anchors = { spawn: course.start, goal: course.goal };
    districts.length = 0;
    districts.push(...course.districts);
    extraChecks = ({ at, search }) => {
      const s0 = search(at(course.start));
      const miss = course.checkpoints.filter(p => !s0.reached(at(p.p)));
      return [{ id: 'checkpoints', ok: !miss.length, label: 'スタートから全部のチェックポイントを順に通ってゴールへ行ける', detail: miss.length ? `行けない：${miss.map(m => m.name).join('・')}` : `${course.checkpoints.length}か所・${course.platforms}足場` }];
    };
    extra = { ...extra, course: { sections: course.sections, platforms: course.platforms } };
  } else {
    stage.piece('スタート', 'entrance', k => k.marker('spawn', spawnFree, `${startA.name}`), { label: 'スタート' });
    anchors = { spawn: spawnFree, goal: [goalA.cx + 5, goalA.h, goalA.cz + 5] };
  }
  const floorGraphs = enterables.map(e => e.floorGraph).filter(Boolean);
  const names = T.areas.map(a => a.name);
  const story = `${lake?'湖のそばに広がる':island?'海に囲まれた':''}${T.placeName || SCALE_NAMES[T.scale]}です。${names.slice(0, 4).join('・')}を、道や石段でつなぎました。${enterables.length?'主な建物は中に入って歩けます。':''}`
    + (fps ? '左右が鏡写しの町で、両端の拠点から中央の広場を取り合います。' : mode === 'athletic' ? '通りの上の足場を跳んで、エリアごとのチェックポイントを通ってゴールへ。' : '');
  return {
    map,
    minLevels: 1,
    anchors,
    districts,
    floorGraph: floorGraphs[0] || null,
    floorGraphs,
    town: { scale: T.scale, island, areas: all.map(A => ({ name: A.name, kind: A.kind, height: A.height, gx: A.gx, gy: A.gy, added: A.added || null, mirror: A.mirror })), links: ways.map(w => ({ from: w.A.name, to: w.B.name, way: w.way })), size: [Math.round(totalW), Math.round(totalD)], enterables: enterables.length, block: S },
    variant: { town: all.map(A => `${A.kind}@${A.gx},${A.gy}`).join(' '), ways: ways.map(w => w.way[0]).join(''), buildings: enterables.map(e => `${e.kind}:${e.variant.cols}x${e.variant.rows}${e.variant.side}${e.variant.floors}`).join(' ') },
    story,
    ...extra,
    // (a town is too large for the sightline cover of the FPS fields: its buildings and streets are its cover)
    noAutoCover: true,
    customChecks: ctx => {
      const { at, search } = ctx;
      // every room of every floor of every building one walks into, from the start (one search)
      const s0 = search(at(anchors.spawn));
      const miss = [];
      let rooms = 0;
      for (const e of enterables) for (const d of e.districts) { rooms++; if (!s0.reached(at(d.p))) miss.push(d.name); }
      const checks = [{ id: 'allRooms', ok: !miss.length, label: '入れる建物は、全部の階の全部の部屋へ歩いて行ける', detail: miss.length ? `行けない部屋：${miss.slice(0, 8).join('・')}${miss.length > 8 ? `ほか${miss.length - 8}` : ''}` : `${enterables.length}棟・${rooms}部屋` }];
      checks.push(...extraChecks(ctx));
      return { checks, metrics: { townAreas: all.length, townBuildings: enterables.length, townRooms: rooms, townSize: Math.round(totalW) } };
    },
  };
}

// the west half's pieces copied about x = 0 for the east half (an FPS town); the buildings' rooms and the districts too
function mirrorHalf(stage, from, enterables, fromE, districts) {
  const mx = p => [-p[0], p[1], p[2]];
  const west = stage.pieces.slice(from);
  for (const piece of west) {
    const c = { ...piece, name: `${piece.name}（東）`, meta: { ...piece.meta, label: `${piece.meta?.label || piece.name}（東）` },
      parts: piece.parts.map(q => ({ ...q, p: mx(q.p), r: [q.r[0], -q.r[1], -q.r[2]] })),
      colliders: piece.colliders.map(q => ({ ...q, p: mx(q.p), ry: -q.ry, ...(q.push ? { push: [-q.push[0], q.push[1]] } : {}) })),
      hazards: piece.hazards.map(q => ({ ...q, p: mx(q.p), ry: -(q.ry || 0) })),
      markers: piece.markers.filter(m => m.role !== 'spawn' && m.role !== 'goal').map(m => ({ ...m, p: mx(m.p) })),
      models: (piece.models || []).map(m => ({ ...m, p: mx(m.p), ry: -m.ry })),
      anims: piece.anims.map(a => ({ ...a, ...(a.center ? { center: mx(a.center) } : {}), ...(a.dir ? { dir: [-a.dir[0], a.dir[1], a.dir[2]] } : {}), ry: -(a.ry || 0) })) };
    stage.pieces.push(c);
  }
  for (const e of enterables.slice(fromE)) {
    const fg = e.floorGraph && JSON.parse(JSON.stringify(e.floorGraph));
    if (fg?.rooms) for (const r of fg.rooms) for (const k of ['rect', 'rects']) if (r[k]) { const flip = q => ({ ...q, x0: -q.x1, x1: -q.x0 }); r[k] = Array.isArray(r[k]) ? r[k].map(flip) : flip(r[k]); }
    if (fg) { fg.mirrored = true; fg.name = `${fg.name}（東）`; }
    enterables.push({ ...e, name: e.name, floorGraph: fg, districts: e.districts.map(d => ({ ...d, id: `${d.id}e`, name: `${d.name}（東）`, p: mx(d.p) })) });
  }
  for (const d of [...districts]) if (d.id.startsWith('area') && d.id !== 'area0') districts.push({ ...d, id: `${d.id}e`, name: `${d.name}（東）`, p: mx(d.p) });
}

// ---- the athletic course: platforms above the streets, area to area ----
function townCourse(stage, theme, rng, { areas, links, startA, goalA, S }) {
  // the route: the areas from the start to the farthest one along the ways (breadth first), then its path
  const idx = new Map(areas.map((A, i) => [A, i]));
  const nb = new Map(areas.map(A => [A, []]));
  for (const w of links) { nb.get(w.A)?.push(w); nb.get(w.B)?.push(w); }
  const prev = new Map([[startA, null]]), q = [startA];
  while (q.length) { const A = q.shift(); for (const w of nb.get(A) || []) { const B = w.A === A ? w.B : w.A; if (!prev.has(B)) { prev.set(B, { A, w }); q.push(B); } } }
  let end = startA, far = 0;
  for (const A of prev.keys()) { let d = 0, c = A; while (prev.get(c)) { d++; c = prev.get(c).A; } if (d > far || (d === far && A === goalA)) { far = d; end = A; } }
  const route = [];
  for (let c = end; c; c = prev.get(c)?.A) route.unshift({ A: c, w: prev.get(c)?.w || null });
  const route2 = route.slice(0, 6);
  const DECK = 3.2;
  const pts = []; // [x, z, groundH] points along the streets
  route2.forEach(({ A }, i) => {
    // (along the middle of the streets: the buildings stand back from them)
    pts.push([A.cx, A.cz, A.h]);
    const nx = route2[i + 1];
    if (nx) { const B = nx.A; pts.push([B.gx !== A.gx ? (B.gx > A.gx ? A.rect.x1 : A.rect.x0) : A.cx, B.gy !== A.gy ? (B.gy > A.gy ? A.rect.z1 : A.rect.z0) : A.cz, Math.max(A.h, B.h)]); }
  });
  const checkpoints = [], districts = [];
  let platforms = 0;
  const sections = [];
  let start = null, goal = null;
  stage.piece('コースの足場', 'course', k => {
    // the start: stairs up to the first deck
    const [sx, sz, sh] = pts[0];
    // (from the side away from where the course sets off)
    const d0 = pts[1] ? Math.hypot(pts[1][0] - sx, pts[1][1] - sz) || 1 : 1;
    const u0 = pts[1] ? [Math.round((pts[1][0] - sx) / d0), Math.round((pts[1][1] - sz) / d0)] : [1, 0];
    start = [sx - u0[0] * 9, sh, sz - u0[1] * 9];
    k.marker('spawn', start, 'スタート');
    stairTo(k, theme, sx - u0[0] * 2, sz - u0[1] * 2, u0[0], u0[1], sh, DECK, 3);
    let y = sh + DECK;
    k.floor([sx, y - 0.2, sz], [4, 0.4, 4], theme.trim);
    for (let s = 0; s < pts.length - 1; s++) {
      const [ax, az] = pts[s], [bx, bz, bh] = pts[s + 1];
      const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / (len || 1), uz = (bz - az) / (len || 1);
      // the section's kind: hops over gaps, a deck with low hurdles, steps up and down
      const kind = ['hops', 'deck', 'steps'][(s + rng.int(0, 2)) % 3];
      sections.push(kind);
      const target = bh + DECK;
      // the platforms spread evenly between the two corner decks (2.2 m each side): gaps of at most 1.6 m
      const L0 = len - 4.4;
      let size = kind === 'deck' ? rng.range(5, 7) : 2.6;
      const gWant = kind === 'hops' ? rng.range(1.4, 2.0) : kind === 'steps' ? 1.1 : 0.6;
      let m = Math.max(1, Math.round((L0 - gWant) / (size + gWant)));
      let g = (L0 - m * size) / (m + 1);
      // (a rise between areas of other heights: at most 0.5 m a platform, 0.6 more on a step's high one: under a jump)
      const climb = Math.abs(target - y);
      if (climb > 0.3 && kind === 'deck') size = 2.6;
      while (climb / (m + 1) > (kind === 'steps' ? 0.45 : 0.5) && (L0 - (m + 1) * size) / (m + 2) >= 0.4) { m++; }
      g = (L0 - m * size) / (m + 1);
      // (2026-12-07) at most 1.6 m between two platforms' edges: the walker's jump reaches 2.7 m from where it can stand
      // (0.35 m in from each edge), and a gap of 2.2 m left the city's course broken past its first area
      while (g > 1.6) { m++; g = (L0 - m * size) / (m + 1); }
      while (g < 0.4 && m > 1) { m--; g = (L0 - m * size) / (m + 1); }
      if (g < 0.4) { g = 0.4; size = Math.max(1.2, (L0 - (m + 1) * g) / m); }
      for (let i = 0; i < m; i++) {
        const c = 2.2 + g * (i + 1) + size * (i + 0.5);
        // the height: towards the next point's deck; steps go up and down 0.6 m by turns
        const base = y + (target - y) * Math.min(1, c / len);
        const yy = kind === 'steps' ? base + (i % 2 ? 0.6 : 0) : base;
        const px = ax + ux * c, pz = az + uz * c;
        k.floor([px, yy - 0.2, pz], ux ? [size, 0.4, 2.8] : [2.8, 0.4, size], i % 2 ? theme.trim : shade(theme.trim, 0.85));
        // the deck's legs to the ground
        k.box([px, (yy - 0.4 + Math.min(bh, y - DECK)) / 2, pz], [0.4, Math.max(0.2, yy - 0.4 - Math.min(bh, y - DECK)), 0.4], theme.metal || '#777');
        if (kind === 'deck' && climb <= 0.3) k.solid([px, yy + 0.225, pz], ux ? [0.4, 0.45, 2.8] : [2.8, 0.45, 0.4], theme.wall[1]); // (a low hurdle: stepped over)
        platforms++;
      }
      y = target;
      const [cx, cz] = [bx, bz];
      k.floor([cx, y - 0.2, cz], [4.4, 0.4, 4.4], theme.trim);
      platforms++;
    }
    const [gx, gz] = pts[pts.length - 1];
    goal = [gx, y, gz];
    k.marker('goal', goal, 'ゴール');
  }, { label: 'コースの足場（通りの上）' });
  // a checkpoint in every area the course crosses (on its deck over the area's middle)
  route2.forEach(({ A }, i) => {
    if (!i || i === route2.length - 1) return;
    const p = [A.cx, A.h + DECK, A.cz];
    stage.piece(`休憩地点${i}`, 'checkpoint', k => k.marker('checkpoint', p, `${A.name}の休憩地点`), { label: `${A.name}の休憩地点` });
    checkpoints.push({ name: `${A.name}の休憩地点`, p });
    districts.push({ id: `cp${i}`, name: `${A.name}の休憩地点`, p });
  });
  void idx; void S;
  return { start, goal, checkpoints, districts, platforms, sections };
}
