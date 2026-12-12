// Tactical FPS maps (attack / defence): walls and corridors carved on a 4 m grid, like a level designer's
// block-out. Types:
//   bomb2   — attackers (west) and defenders (east), sites A and B, a contested mid, long/short lanes and chokes
//   bomb3   — three sites A / B / C, no mid; more lanes, longer rotations
//   control — mirror-symmetric, one raised hill in the centre with three approaches per side
// The grid is the intermediate representation (shown in the report); walls become tall blocks, rooms get cover.
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { stairs, building, lamp, crate, barrel, tree, shade, blockBuilding } from '../kit.js';
import { envOf } from './fps.js';
import { treasureChest } from '../kitParts.js';

export const TACTICAL_SIZE = { width: 72, depth: 52 };
const COLS = 18, ROWS = 13, G = 4;
export const TACTICAL_TYPES = {
  bomb2: { name: '爆破（2サイト）', words: ['爆破', '設置', 'サイト', '攻め', '守り', '攻防', 'VALORANT', 'ヴァロ', 'ヴァロラント', 'CS', 'カウンターストライク', '解除', 'スパイク', 'ボム', '爆弾', 'bomb', 'defusal', 'two sites', '2 sites', 'plant'] },
  bomb3: { name: '爆破（3サイト）', words: ['3サイト', '三サイト', 'Cサイト', 'サイトC', 'A・B・C', 'ABC', '3つのサイト', '三つのサイト', '三つある', '3か所', '三か所', 'three sites', '3 sites'] },
  control: { name: '陣取り（中央の丘）', words: ['陣取り', '占領', 'キングオブザヒル', 'コントロール', '丘', '中央を奪', '拠点を奪', 'ドミネーション', '取り合', '奪い合', '居座', 'king of the hill', 'control point', 'hill'] },
};

const cx = c => -TACTICAL_SIZE.width / 2 + G * c + G / 2;
const cz = r => -TACTICAL_SIZE.depth / 2 + G * r + G / 2;

function makeGrid() { return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => '#')); }
function rect(g, c0, r0, c1, r1, ch = '.') {
  for (let r = Math.max(1, Math.min(r0, r1)); r <= Math.min(ROWS - 2, Math.max(r0, r1)); r++)
    for (let c = Math.max(1, Math.min(c0, c1)); c <= Math.min(COLS - 2, Math.max(c0, c1)); c++) if (g[r][c] === '#' || ch !== '.') g[r][c] = ch;
}
// an L-shaped corridor: horizontal first (or vertical first), width 1 or 2 cells
function lane(g, a, b, { verticalFirst = false, width = 1 } = {}) {
  const [c0, r0] = a, [c1, r1] = b;
  const mid = verticalFirst ? [c0, r1] : [c1, r0];
  for (const [p, q] of [[a, mid], [mid, b]]) {
    const cMin = Math.min(p[0], q[0]), cMax = Math.max(p[0], q[0]), rMin = Math.min(p[1], q[1]), rMax = Math.max(p[1], q[1]);
    rect(g, cMin, rMin, cMax + (width > 1 && rMin === rMax ? 0 : width - 1), rMax + (width > 1 && cMin === cMax ? 0 : width - 1));
  }
}
const floorCh = ch => ch !== '#';

function siteCells(g, ch) { const out = []; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (g[r][c] === ch) out.push([c, r]); return out; }

// openings into a region: groups of outside floor cells touching it
function entrances(g, region) {
  const inside = new Set(region.map(([c, r]) => c + ',' + r));
  const outside = new Set();
  for (const [c, r] of region) for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nc = c + dc, nr = r + dr;
    if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS || inside.has(nc + ',' + nr) || !floorCh(g[nr][nc])) continue;
    outside.add(nc + ',' + nr);
  }
  // group adjacent outside cells
  const seen = new Set(); let groups = 0;
  for (const key of outside) {
    if (seen.has(key)) continue;
    groups++;
    const stack = [key];
    while (stack.length) { const k = stack.pop(); if (seen.has(k)) continue; seen.add(k); const [c, r] = k.split(',').map(Number); for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (c + dc) + ',' + (r + dr); if (outside.has(n) && !seen.has(n)) stack.push(n); } }
  }
  return groups;
}

// ---- layout generators ---------------------------------------------------------------------------------------
function layoutBomb2(lr) {
  const g = makeGrid();
  rect(g, 1, 5, 3, 7, 'a'); // attacker spawn
  rect(g, 14, 5, 16, 7, 'd'); // defender spawn
  const aw = lr.pick([3, 4]), ah = lr.pick([3, 3, 4]), ac = lr.pick([10, 11]);
  const bw = lr.pick([3, 4]), bh = lr.pick([3, 3, 4]), bc = lr.pick([10, 11]);
  rect(g, ac, 1, ac + aw - 1, ah, 'A');
  rect(g, bc, ROWS - 1 - bh, bc + bw - 1, ROWS - 2, 'B');
  // mid: corridor with a room in the middle
  rect(g, 4, 6, 6, 6);
  rect(g, 7, 5, lr.pick([9, 10]), 7, 'm');
  rect(g, 10, 6, 13, 6);
  // A lanes (B mirrors them about the middle row with its own choices):
  //   long  — along the outer edge, enters the site from the west on its outer row
  //   main  — one row inside, a separate corridor with a wall row between it and long
  //   short — from the mid room, enters the site from the inner side
  const lanes = { aLong: lr.chance(0.75), aShort: lr.chance(0.65), bLong: lr.chance(0.75), bShort: lr.chance(0.65) };
  if (!lanes.aShort && !lanes.aLong) lanes.aLong = true;
  if (!lanes.bShort && !lanes.bLong) lanes.bLong = true;
  const side = (top, siteC, siteW, siteH, long, short) => {
    const R = r => (top ? r : ROWS - 1 - r); // row in this half
    const inner = siteH; // the site's inner row (3 or 4)
    if (long) { rect(g, 1, R(4), 1, R(1)); rect(g, 1, R(1), siteC - 1, R(1)); }
    // main: from the spawn corner along row inner (a wall row stays between it and the long lane)
    const mainRow = Math.min(inner, 3);
    rect(g, 3, R(4), 3, R(mainRow)); rect(g, 3, R(mainRow), siteC - 1, R(mainRow));
    if (lr.chance(0.5)) rect(g, 5, R(mainRow), 6, R(mainRow - 1 < 2 ? 2 : mainRow - 1)); // a small alcove on main
    if (short) { rect(g, 8, R(4), 8, R(inner + 1)); rect(g, 8, R(inner + 1), siteC + 1, R(inner + 1)); }
    // defenders: from their spawn to the site's east side
    rect(g, 15, R(4), 15, R(2)); rect(g, siteC + siteW, R(2), 15, R(2));
  };
  side(true, ac, aw, ah, lanes.aLong, lanes.aShort);
  side(false, bc, bw, bh, lanes.bLong, lanes.bShort);
  if (lr.chance(0.5)) rect(g, 12, 4, 12, 8); // a defender link behind mid
  return { grid: g, sites: ['A', 'B'], lanes };
}

function layoutBomb3(lr) {
  const g = makeGrid();
  rect(g, 1, 5, 3, 7, 'a');
  rect(g, 14, 5, 16, 7, 'd');
  const ac = lr.pick([10, 11]), cc = lr.pick([10, 11]);
  rect(g, ac, 1, ac + 2, 3, 'A');
  rect(g, 10, 5, 12, 7, 'B');
  rect(g, cc, 9, cc + 2, 11, 'C');
  lane(g, [2, 4], [ac - 1, 2], { verticalFirst: true, width: 1 });
  lane(g, [4, 5], [9, 6]);
  lane(g, [4, 7], [9, 6]);
  if (lr.chance(0.6)) lane(g, [6, 4], [ac, 4]);
  lane(g, [2, 8], [cc - 1, 10], { verticalFirst: true, width: 1 });
  if (lr.chance(0.6)) lane(g, [6, 8], [cc, 8]);
  lane(g, [15, 4], [ac + 3, 2], { verticalFirst: true });
  lane(g, [13, 6], [13, 6]);
  lane(g, [15, 8], [cc + 3, 10], { verticalFirst: true });
  // B gets a second attacker entrance from above or below
  if (lr.chance(0.5)) lane(g, [7, 4], [11, 4]); else lane(g, [7, 8], [11, 8]);
  return { grid: g, sites: ['A', 'B', 'C'], lanes: {} };
}

function layoutControl(lr) {
  const g = makeGrid();
  const half = (c0, r0, c1, r1, ch) => { rect(g, c0, r0, c1, r1, ch); rect(g, COLS - 1 - c1, r0, COLS - 1 - c0, r1, ch === 'a' ? 'd' : ch); };
  const laneSym = (a, b, o) => { lane(g, a, b, o); lane(g, [COLS - 1 - a[0], a[1]], [COLS - 1 - b[0], b[1]], o); };
  half(1, 5, 2, 7, 'a');
  rect(g, 7, 4, 10, 8, 'H');
  const topRow = lr.pick([1, 2]), botRow = ROWS - 1 - lr.pick([1, 2]);
  laneSym([2, 4], [8, topRow], { verticalFirst: true, width: lr.pick([1, 2]) });
  laneSym([8, topRow], [8, 3], { verticalFirst: true });
  laneSym([3, 6], [6, 6], { width: lr.pick([1, 1, 2]) });
  laneSym([2, 8], [8, botRow], { verticalFirst: true, width: lr.pick([1, 2]) });
  laneSym([8, botRow], [8, 9], { verticalFirst: true });
  if (lr.chance(0.6)) { laneSym([4, 4], [4, 2], { verticalFirst: true }); }
  if (lr.chance(0.6)) { laneSym([5, 8], [5, 10], { verticalFirst: true }); }
  return { grid: g, sites: ['H'], lanes: {} };
}

// (2026-11-16, docs chapter 41) 宝を守る側と奪う側: one treasure room 'T' with four ways in (north, west, south, east);
// the attackers come by a north lane, a middle lane through a small room, and a south lane; the defenders spawn behind
// the room (its east door) and have side passages to the north and south lanes. The attackers win by carrying the
// treasure back to their own spawn (mechanics.js vault: every way in closed in turn, there is still a way out).
export const HEIST_TYPE = { name: '宝を守る側と奪う側（宝の部屋）' };
function layoutHeist(lr) {
  const g = makeGrid();
  rect(g, 1, 5, 3, 7, 'a');
  rect(g, 14, 5, 16, 7, 'd');
  rect(g, 10, 5, 12, 7, 'T');
  const top = lr.pick([1, 2]), bot = ROWS - 1 - top;
  // north and south lanes (each from the attackers' spawn round to a door of the treasure room)
  for (const [row, door, step] of [[top, 4, -1], [bot, 8, 1]]) {
    rect(g, 2, 5 + step * 1, 2, row); rect(g, 2, row, 11, row); rect(g, 11, row, 11, door);
    // the defenders' side passage onto the lane
    rect(g, 15, 5 + step * 1, 15, row); rect(g, 13, row, 15, row);
  }
  // the middle lane through a small room to the west door
  rect(g, 4, 6, 9, 6);
  rect(g, 6, 5, lr.pick([7, 8]), 7, 'm');
  // the east door from the defenders
  rect(g, 13, 6, 13, 6);
  return { grid: g, sites: ['T'], lanes: {}, doors: [[11, 4], [9, 6], [11, 8], [13, 6]] };
}

// Greedy split of the wall cells into rectangles of at most 3 x 2 cells (either orientation).
function wallBlocks(g, rng) {
  const used = new Set(), out = [];
  const wall = (c, r) => g[r]?.[c] === '#' && !used.has(c + ',' + r);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!wall(c, r)) continue;
    const maxW = rng.chance(0.5) ? 3 : 2, maxD = maxW === 3 ? 2 : 3;
    let w = 1;
    while (w < maxW && wall(c + w, r)) w++;
    let d = 1;
    while (d < maxD) { let ok = true; for (let a = 0; a < w; a++) if (!wall(c + a, r + d)) ok = false; if (!ok) break; d++; }
    for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) used.add((c + a) + ',' + (r + b));
    out.push({ c0: c, r0: r, c1: c + w - 1, r1: r + d - 1 });
  }
  return out;
}

const SITE_COLORS = { A: '#e5484d', B: '#3e7bfa', C: '#2fb36a', H: '#f5b82e', T: '#f2c94c' };

export function planTactical(stage, { rng: layoutRng, tactical = {} } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const type = tactical.type === 'heist' ? 'heist' : TACTICAL_TYPES[tactical.type] ? tactical.type : 'bomb2';
  const layout = type === 'heist' ? layoutHeist(lr) : type === 'bomb3' ? layoutBomb3(lr) : type === 'control' ? layoutControl(lr) : layoutBomb2(lr);
  const g = layout.grid;
  const wallH = lr.pick([4.2, 4.8]);
  // the wall cells become buildings: split them into blocks of up to 3 x 2 cells (12 x 8 m), each with one
  // colour, its own height and a roof in the world's style, so the corridors read as alleys between houses
  const blocks = wallBlocks(g, lr);
  const blockOf = new Map();
  for (const b of blocks) for (let r = b.r0; r <= b.r1; r++) for (let c = b.c0; c <= b.c1; c++) blockOf.set(c + ',' + r, b);
  for (const b of blocks) {
    b.color = lr.pick(theme.wall);
    // keep the blocks facing the overview camera (front-left) low, so the alleys stay visible
    const front = b.r1 >= ROWS - 3 || b.c0 <= 1;
    b.extra = front ? 0 : lr.pick([0, 0, 1.6, 2.8]);
  }
  // tile map: walls are tall blocks; floors at 0
  const map = new TileMap(TACTICAL_SIZE.width, TACTICAL_SIZE.depth);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const ch = g[r][c];
    // a building's cells stay floor (its own piece stands on them); the island's rim keeps the building's height
    const cell = ch === '#' ? { h: 0, s: 'path', bld: true, bldTop: wallH }
      : { h: 0, s: ch === 'a' ? 'team_a' : ch === 'd' ? 'team_b' : ch === 'm' ? 'plaza' : SITE_COLORS[ch] ? 'plaza' : 'path' };
    map.rect(cx(c) - G / 2, cz(r) - G / 2, cx(c) + G / 2, cz(r) + G / 2, cell);
  }
  const cellBox = b => ({ x0: cx(b.c0) - G / 2, x1: cx(b.c1) + G / 2, z0: cz(b.r0) - G / 2, z1: cz(b.r1) + G / 2 });
  stage.piece('地形と壁', 'terrain', k => { // (name kept: it seeds this piece's random stream)
    // These paths run between the blocks with windows and doors below.
    // Record the street that is actually built for the fidelity card.
    if (blocks.length) k.tags.add('street');
    emitTerrain(k, map, { ...theme, ground: theme.ground }, { baseY: -3 });
    emitSkirt(k, map, theme, rng, { baseY: -3 });
  }, { label: '地形と通り', env: envOf(theme, 'fps'),
    // the buildings used to be terrain blocks (up to their coping strip): keep the terrain's bounds as they were
    keepBounds: blocks.map(b => { const c = cellBox(b), top = wallH + 0.11; return { p: [(c.x0 + c.x1) / 2, (top - 3) / 2, (c.z0 + c.z1) / 2], s: [c.x1 - c.x0, top + 3, c.z1 - c.z0] }; }) });

  // wall faces: windows, doors, lamps and signs, drawn exactly as before (same random stream, same order) and handed
  // to the building whose face they are on
  const decor = stage.streamFor('壁の装飾');
  for (const b of blocks) b.faces = [];
  for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) {
    if (g[r][c] !== '#') continue;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = g[r + dr]?.[c + dc];
      if (!n || n === '#') continue;
      blockOf.get(c + ',' + r).faces.push({ fx: cx(c) + dc * (G / 2 + 0.03), fz: cz(r) + dr * (G / 2 + 0.03), ry: Math.atan2(dc, dr), roll: decor.next() });
    }
  }
  // each building is its own piece: body (flat top walkable like the block it replaces), its faces, upper storey, roof
  blocks.forEach((b, i) => stage.piece(`建物${i + 1}`, 'building', k => {
    const c = cellBox(b), w = c.x1 - c.x0, d = c.z1 - c.z0;
    k.at((c.x0 + c.x1) / 2, 0, (c.z0 + c.z1) / 2, 0, kk => blockBuilding(kk, theme, stage.rng, { w, d, h: wallH, color: b.color, extra: b.extra, dressing: false }));
    for (const f of b.faces) k.at(f.fx, 0, f.fz, f.ry, kk => {
      if (f.roll < 0.35) { kk.box([0, 2.6, 0], [1.4, 1.1, 0.06], theme.mood === 'night' ? theme.glow : '#3a4a5c', theme.mood === 'night' ? { m: 'glow' } : undefined); kk.box([0, 2.0, 0.06], [1.7, 0.12, 0.14], shade(theme.wallDark, 0.9)); }
      else if (f.roll < 0.5) { kk.box([0, 1.15, 0], [1.3, 2.3, 0.06], shade(theme.wood, 0.7)); kk.box([0, 2.45, 0.08], [1.7, 0.18, 0.2], theme.trim); }
      else if (f.roll < 0.62) kk.at(0, 2.8, 0.15, 0, k3 => lamp(k3, theme, 'wall'));
      else if (f.roll < 0.7) kk.box([0, 0.9, 0.04], [3.6, 0.22, 0.06], theme.trim);
    });
    if (b.extra > 0) {
      const glass = theme.mood === 'night' ? theme.glow : '#3f5a6e';
      const n = Math.max(1, Math.floor((w - 1) / 2.4));
      for (let j = 0; j < n; j++) for (const side of [1, -1]) k.box([c.x0 + (w / (n + 1)) * (j + 1), wallH + b.extra * 0.55 + 0.16, (c.z0 + c.z1) / 2 + side * (d / 2 - 0.22)], [0.8, Math.min(1.1, b.extra * 0.5), 0.06], glass, theme.mood === 'night' ? { m: 'glow' } : undefined);
    }
  }, { label: `建物${i + 1}`, snapCenter: 0.25 }));

  // sites: plant zone, sign, cover; control: a raised hill with stairs on four sides
  const anchors = {}, districts = [];
  for (const ch of layout.sites) {
    const cells = siteCells(g, ch);
    const mx = cells.reduce((s, [c]) => s + cx(c), 0) / cells.length, mz = cells.reduce((s, [, r]) => s + cz(r), 0) / cells.length;
    const color = SITE_COLORS[ch];
    stage.piece(ch === 'H' ? '中央の丘' : ch === 'T' ? '宝の部屋' : `${ch}サイト`, 'landmark', k => {
      if (ch === 'T') {
        // the treasure on a dais, four pillars, a gold ring on the floor
        k.floor([mx, 0.2, mz], [3.4, 0.4, 3.4], shade(theme.plaza, 0.85));
        k.cyl([mx, 0.43, mz], [2.6, 0.04, 2.6], color, { m: 'glow' });
        k.at(mx, 0.4, mz, 0, kk => treasureChest(kk, theme));
        for (const [dx, dz] of [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]]) k.solid([mx + dx, 2.2, mz + dz], [0.9, 4.4, 0.9], shade(theme.wall[0], 0.9));
        // a gold roof on the pillars and a beam of light over the rooftops: the treasure room reads from far off
        k.part('pyr', [mx, 5.2, mz], [8.6, 1.6, 8.6], color, { ry: Math.PI / 4 });
        k.cyl([mx, 11, mz], [0.45, 10, 0.45], color, { m: 'glow', shadow: false });
        k.marker('goal', [mx, 0.4, mz], '宝の部屋');
        anchors.vault = [mx, 0.4, mz];
      } else if (ch === 'H') {
        const hh = lr.pick([1.2, 1.8]);
        k.floor([mx, hh / 2, mz], [6, hh, 6], shade(theme.plaza, 0.95));
        k.box([mx, hh + 0.02, mz], [5, 0.04, 5], color, { m: 'glow' });
        for (let i = 0; i < 4; i++) k.at(mx, 0, mz, i * Math.PI / 2, kk => { kk.push(0, 0, 3 + hh / 0.3 * 0.4); stairs(kk, { width: 3, rise: hh, run: hh / 0.3 * 0.4, color: theme.path, nosing: color }); kk.pop(); });
        k.cyl([mx, hh + 3, mz], [0.2, 6, 0.2], theme.metal);
        k.box([mx + 0.9, hh + 5.4, mz], [1.6, 1.0, 0.06], color);
        anchors.hill = [mx, hh, mz];
      } else {
        for (const [x, z, w, d] of [[0, -2.6, 5.4, 0.2], [0, 2.6, 5.4, 0.2], [-2.6, 0, 0.2, 5.4], [2.6, 0, 0.2, 5.4]]) k.box([mx + x, 0.03, mz + z], [w, 0.04, d], color, { m: 'glow' });
        k.cyl([mx, 0.03, mz], [1.6, 0.05, 1.6], color, { m: 'glow' });
        // a tall sign with the site colour, readable from the lanes
        const signCell = cells[0];
        k.cyl([cx(signCell[0]) - 1.4, 2.2, cz(signCell[1]) - 1.4], [0.2, 4.4, 0.2], theme.metal);
        k.box([cx(signCell[0]) - 1.4, 4.3, cz(signCell[1]) - 1.4], [1.8, 1.2, 0.12], color, { m: 'glow' });
        // cover: crates and boxes in the site, kept off the plant zone centre
        const spots = lr.shuffle(cells.filter(([c, r]) => Math.hypot(cx(c) - mx, cz(r) - mz) > 2.5)).slice(0, lr.int(2, 4));
        for (const [c, r] of spots) k.at(cx(c) + lr.range(-0.8, 0.8), 0, cz(r) + lr.range(-0.8, 0.8), lr.pick([0, Math.PI / 2]), kk => {
          crate(kk, theme, rng, lr.pick([1.2, 1.6]));
          if (lr.chance(0.5)) kk.at(0.2, lr.pick([1.2, 1.6]), 0, 0.3, k3 => crate(k3, theme, rng, 1.0));
        });
        // a raised "heaven" platform in one corner of bigger sites
        if (cells.length >= 12 && lr.chance(0.6)) {
          const [c, r] = cells[cells.length - 1];
          k.floor([cx(c), 0.6, cz(r)], [3.6, 1.2, 3.6], shade(theme.plaza, 0.9));
          k.at(cx(c) - 1.8 - 1.6, 0, cz(r), -Math.PI / 2, kk => stairs(kk, { width: 2.4, rise: 1.2, run: 1.6, color: theme.path, nosing: color }));
        }
        k.marker(ch === 'A' ? 'goal' : 'checkpoint', [mx, 0, mz], `${ch}サイト`);
        anchors['site' + ch] = [mx, 0, mz];
      }
    }, { label: ch === 'H' ? '中央の丘（奪い合う場所）' : ch === 'T' ? '宝の部屋（守る側と奪う側）' : `${ch}サイト` });
    districts.push({ id: ch, name: ch === 'H' ? '中央の丘' : ch === 'T' ? '宝の部屋' : `${ch}サイト`, p: ch === 'H' ? anchors.hill : ch === 'T' ? [mx, 0, mz + 2.4] : [mx, 0, mz] });
  }

  // spawns
  const spawnOf = ch => { const cells = siteCells(g, ch); return [cells.reduce((s, [c]) => s + cx(c), 0) / cells.length, 0, cells.reduce((s, [, r]) => s + cz(r), 0) / cells.length]; };
  const att = spawnOf('a'), def = spawnOf('d');
  for (const [p, name, color, role] of [[att, type === 'control' ? '西チームの出撃地点' : '攻撃側の出撃地点', theme.teamA, 'spawn'], [def, type === 'control' ? '東チームの出撃地点' : '防衛側の出撃地点', theme.teamB, null]]) {
    stage.piece(name, 'base', k => {
      k.cyl([p[0], 0.03, p[2]], [5, 0.05, 5], color, { m: 'glow', seg: 32 });
      k.at(p[0] + (p[0] < 0 ? -1.8 : 1.8), 0, p[2] - 3.2, 0, kk => crate(kk, theme, rng, 1));
      k.at(p[0] + (p[0] < 0 ? -1.8 : 1.8), 0, p[2] + 3.2, 0, kk => barrel(kk, theme, rng));
      if (role) k.marker(role, [p[0] + (p[0] < 0 ? 1 : -1), 0, p[2]], name);
    }, { label: name });
  }
  // mid: a few covers
  const mid = siteCells(g, 'm');
  if (mid.length) stage.piece('ミッド', 'cover', k => {
    for (const [c, r] of lr.shuffle(mid).slice(0, Math.min(3, mid.length - 2))) k.at(cx(c) + lr.range(-0.6, 0.6), 0, cz(r) + lr.range(-0.6, 0.6), 0, kk => { kk.solid([0, 0.55, 0], [2.2, 1.1, 0.8], theme.wall[1]); kk.box([0, 1.12, 0], [2.3, 0.06, 0.9], theme.trim); });
    const [c0, r0] = mid[Math.floor(mid.length / 2)];
    k.at(cx(c0), 0, cz(r0) - 1.6, 0, kk => tree(kk, theme, rng, theme.tree === 'pine' ? 'pine' : 'shrub', 0.9));
    districts.push({ id: 'mid', name: 'ミッド', p: [cx(c0) + 1.4, 0, cz(r0) + 1.4] });
  }, { label: 'ミッド（中央の取り合い）' });
  // the outer frame: a couple of buildings and the team colours on the outer wall
  stage.piece('周りの建物', 'dressing', k => {
    for (const [x, s] of [[-30, -1], [30, 1]]) k.at(x, wallH, -21, 0, kk => building(kk, theme, rng, { w: 7, d: 5, floors: 1, accent: s < 0 ? theme.teamA : theme.teamB }));
  }, { label: '周りの建物' });

  const entranceCounts = Object.fromEntries(layout.sites.map(ch => [ch, entrances(g, siteCells(g, ch))]));
  const ascii = g.map(row => row.join('')).join('\n');
  const typeName = type === 'heist' ? HEIST_TYPE.name : TACTICAL_TYPES[type].name;
  const story = type === 'heist'
    ? `${typeName}：東の守る側が宝の部屋のすぐ裏から出撃し、西の奪う側が北の道・中央の小部屋・南の道から攻め込みます。宝の部屋の入口は${entranceCounts.T}か所。奪う側は宝を持って自分の出撃地点まで戻れば勝ち。守る側は脇道から北と南の道へ回り込めます。`
    : type === 'control'
    ? `${typeName}：西と東の出撃地点から、中央の丘を奪い合います。丘へは片側${3}方向から入れ、上・中・下の通路を回り込めます。左右対称なので、どちらのチームも不利になりません。`
    : `${typeName}：西の攻撃側が${layout.sites.map(s => s + 'サイト').join('・')}のどれかに設置を狙い、東の防衛側が守ります。` +
      `${layout.sites.map(s => `${s}サイトは入口${entranceCounts[s]}か所`).join('、')}。${type === 'bomb2' ? 'ミッドを取ると両サイトへの近道が使え、' : ''}防衛側は出撃地点から各サイトへ攻撃側より早く着けるので、先に守りを固められます。`;
  return {
    map, grid: ascii,
    anchors: { spawn: [att[0] + 1, 0, att[2]], goal: anchors.siteA || anchors.hill || (anchors.vault && [anchors.vault[0], 0.4, anchors.vault[2] + 2.4]), defender: def },
    minLevels: 1,
    districts: [{ id: 'att', name: '攻撃側の出撃地点', p: [att[0] + 1, 0, att[2]] }, { id: 'def', name: '防衛側の出撃地点', p: [def[0] - 1, 0, def[2]] }, ...districts],
    tactical: { type, typeName, sites: layout.sites, entrances: entranceCounts, wallH },
    ...(type === 'heist' ? { vault: { p: [anchors.vault[0], 0.4, anchors.vault[2] + 2.4], doors: layout.doors.map(([c, r]) => [cx(c), cz(r)]) } } : {}),
    story,
    customChecks: ({ path, at }) => tacticalChecks(type, layout, entranceCounts, anchors, att, def, path, at),
  };
}

function tacticalChecks(type, layout, entranceCounts, anchors, att, def, path, at) {
  const checks = [], metrics = {};
  if (type === 'heist') {
    const v = [anchors.vault[0], 0.4, anchors.vault[2] + 2.4];
    const la = path(at([att[0] + 1, 0, att[2]]), at(v)), ld = path(at([def[0] - 1, 0, def[2]]), at(v));
    metrics.vaultPath = { attack: Math.round(la), defend: Math.round(ld) };
    checks.push({ id: 'defender', ok: ld > 0 && la > 0 && ld < la * 0.75, label: '守る側が宝の部屋へ先に着ける（奪う側の4分の3より近い）', detail: `奪う側${Math.round(la)}m／守る側${Math.round(ld)}m` });
    return { checks, metrics };
  }
  if (type === 'control') {
    const hill = anchors.hill;
    const a = path(at([att[0] + 1, 0, att[2]]), at(hill));
    const dl = path(at([def[0] - 1, 0, def[2]]), at(hill));
    metrics.balance = a && dl ? +(Math.min(a, dl) / Math.max(a, dl)).toFixed(2) : 0;
    checks.push({ id: 'balance', ok: metrics.balance >= 0.85, label: '両チームから丘までの距離がつり合う', detail: `西${Math.round(a)}m・東${Math.round(dl)}m` });
    return { checks, metrics };
  }
  const rows = [];
  let minEntr = Infinity, defenderFaster = true;
  for (const s of layout.sites) {
    const site = anchors['site' + s];
    const la = path(at([att[0] + 1, 0, att[2]]), at(site)), ld = path(at([def[0] - 1, 0, def[2]]), at(site));
    rows.push(`${s}: 攻${Math.round(la)}m／防${Math.round(ld)}m／入口${entranceCounts[s]}`);
    minEntr = Math.min(minEntr, entranceCounts[s]);
    if (!(ld < la)) defenderFaster = false;
    metrics['site' + s] = { attack: Math.round(la), defend: Math.round(ld), entrances: entranceCounts[s] };
  }
  metrics.siteEntrances = minEntr;
  checks.push({ id: 'entrances', ok: minEntr >= 2, label: 'どのサイトにも入口が2か所以上ある', detail: rows.join(' / ') });
  checks.push({ id: 'defender', ok: defenderFaster, label: '防衛側が各サイトへ先に着ける', detail: rows.join(' / ') });
  return { checks, metrics };
}

