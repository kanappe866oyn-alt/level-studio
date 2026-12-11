// (2026-12-07, docs chapter 62, B) A building one walks into, of any kind, standing anywhere on the ground: its outline on
// 4 m cells, its front door on any side, its inside laid out by the kind's rules (buildingRules.js: a corridor with rooms
// along it, or rooms grown round the hall; floors above with stairs), its walls the inside's outer walls (windows, the
// facade colour), and a roof and front of its kind. Used by the town's areas (plans/townAreas.js); the school and the
// house of chapter 61 (plans/freeBuilding.js) are the same idea for one building in its grounds.
//   What every build of a kind has (must) comes from buildingRules.js / floorGraph.js BUILDINGS; what may change (knobs)
//   is drawn here from the seed: the size in cells, where the door is, the storeys, the colours, the roof's form and its
//   details (awning, sign, chimney, tower).
import { planIndoorGraph } from './plans/indoorGraph.js';
import { layoutSpineIn, addUpperFloors } from './spineLayout.js';
import { roomGraph, rewriteGraph, layoutGraph, BUILDINGS } from './floorGraph.js';
import { BUILDING_RULES, spineKind } from './buildingRules.js';
import { FLOOR_H, SLAB } from './floors.js';
import { createRng, hashString } from './rng.js';
import { shade, lamp } from './kit.js';

const G = 4;
// the kinds' looks and sizes. cols / rows: the size in 4 m cells (cols along the front); roof: the roof's forms to draw
// from; walls / roofs: colours to draw from; extras: what the front may have
export const KIND_LOOK = {
  shop: { cols: [3, 3], rows: [2, 3], roofs: ['gable', 'flat'], walls: ['#e8dcc4', '#d9c2a0', '#c9d4d8', '#e4cfc0', '#d4dcc0'], roofCols: ['#7a3a2e', '#3e4a5a', '#5a4a3a', '#4a5e4a'], awning: 0.8, sign: 1 },
  bakery: { cols: [3, 3], rows: [2, 3], roofs: ['gable'], walls: ['#f0e0c0', '#e8d0b0', '#f4e8d4'], roofCols: ['#8a4a2e', '#6a3a28'], awning: 0.9, sign: 1, chimney: 1 },
  cafe: { cols: [3, 3], rows: [2, 3], roofs: ['gable', 'flat'], walls: ['#e6e0d4', '#c8b8a0', '#a8b8a4', '#d8c8c8'], roofCols: ['#2e3a40', '#5a3a2a', '#3a5048'], awning: 0.95, sign: 1 },
  diner: { cols: [3, 4], rows: [2, 3], roofs: ['gable', 'flat'], walls: ['#e8e0d0', '#d8ccb0', '#c0c8cc'], roofCols: ['#3e3a3a', '#6a3a2e'], awning: 0.6, sign: 1 },
  house: { cols: [3, 4], rows: [3, 4], roofs: ['gable', 'hip'], walls: ['#efe6d6', '#d9c7a8', '#c8b49a', '#e2d6c6', '#b8c4c8'], roofCols: ['#6a3a2e', '#3e4a5a', '#4a4038', '#7a5a3a'] },
  home: { cols: [3, 3], rows: [3, 3], roofs: ['gable', 'hip'], walls: ['#efe6d6', '#d9c7a8', '#c8b49a', '#e2d6c6', '#b8c4c8'], roofCols: ['#6a3a2e', '#3e4a5a', '#4a4038', '#7a5a3a'] },
  inn: { cols: [4, 6], rows: [3, 4], roofs: ['hip', 'gable'], walls: ['#e8dcc8', '#d4c4a8'], roofCols: ['#3a3a40', '#4a4038'], sign: 1 },
  school: { cols: [6, 8], rows: [3, 4], roofs: ['flat'], walls: ['#efe6d2', '#e6e2da', '#e8d8c0'], roofCols: ['#7a7a74'], clock: 1 },
  hospital: { cols: [5, 7], rows: [3, 4], roofs: ['flat'], walls: ['#eef2ef', '#e8ecf0'], roofCols: ['#8a8e90'], sign: 1, cross: 1 },
  office: { cols: [4, 6], rows: [3, 4], roofs: ['flat'], walls: ['#c8d0d8', '#d8d8d4', '#b8c0c8', '#d4ccc0'], roofCols: ['#6a6e74'], sign: 1 },
  station: { cols: [5, 7], rows: [3, 4], roofs: ['gable', 'flat'], walls: ['#e8e0d0', '#d8d0c0', '#c8ccd0'], roofCols: ['#3e4a5a', '#5a3a2e', '#4a5a4a'], sign: 1, clock: 1, canopy: 1 },
  church: { cols: [3, 4], rows: [4, 5], roofs: ['steeple'], walls: ['#ece6da', '#d8d0c0', '#c8b8a0'], roofCols: ['#4a4a52', '#5a3a2e', '#3e5a6a'] },
  shrine: { cols: [3, 4], rows: [3, 4], roofs: ['shrine'], walls: ['#c8402e', '#b83a2a', '#d0c8b8'], roofCols: ['#3a3a36', '#4a3e30', '#5a6a5a'] },
  temple: { cols: [4, 5], rows: [3, 4], roofs: ['temple'], walls: ['#c8b89a', '#d8ccb4', '#a8946e'], roofCols: ['#3a3a3a', '#4a4440'] },
  castle: { cols: [4, 5], rows: [4, 5], roofs: ['castle'], walls: ['#f0ece4', '#e8e4dc'], roofCols: ['#3a4048', '#4a5a5a', '#2e3a36'] },
  factory: { cols: [5, 7], rows: [4, 5], roofs: ['saw', 'flat'], walls: ['#a8a49a', '#b8a890', '#8e9498', '#a89078'], roofCols: ['#5a5e62', '#6a5a4a'], chimney: 1 },
  warehouse: { cols: [4, 6], rows: [3, 4], roofs: ['gable', 'flat'], walls: ['#9aa4a8', '#a89a84', '#b8b0a0', '#8a9a8a'], roofCols: ['#6a6e72', '#7a5a4a'] },
  lighthouse: { cols: [3, 3], rows: [3, 3], roofs: ['lantern'], walls: ['#f4f0ea', '#f0e8e0'], roofCols: ['#c83a2e', '#2e3a4a'] },
  tower: { cols: [3, 3], rows: [3, 3], roofs: ['tower'], walls: ['#c8bca8', '#b8a890', '#d8d0c4'], roofCols: ['#3e4a5a', '#5a3a2e'] },
  spacebase: { cols: [5, 6], rows: [4, 4], roofs: ['dome'], walls: ['#d8dee4', '#c8d0d8'], roofCols: ['#8a96a0'] },
  facility: { cols: [4, 6], rows: [3, 4], roofs: ['flat'], walls: ['#b8c0c4', '#c8c4b8'], roofCols: ['#6a6e72'] },
  library: { cols: [4, 5], rows: [3, 4], roofs: ['flat', 'hip'], walls: ['#d8ccb4', '#c8b8a0'], roofCols: ['#4a5a5a', '#5a4a3a'], sign: 1 },
  museum: { cols: [4, 6], rows: [3, 4], roofs: ['flat'], walls: ['#ece8e0', '#e0d8c8'], roofCols: ['#7a7a74'], sign: 1 },
  aquarium: { cols: [5, 6], rows: [4, 4], roofs: ['flat'], walls: ['#c8dce8', '#d8e8f0'], roofCols: ['#3a6a8a'], sign: 1 },
};
export const ENTERABLE_KINDS = Object.keys(KIND_LOOK);

// the cell size a kind would like (cols along its front, rows deep), drawn from its knobs; the area may give less
export function kindSize(kind, rng) {
  const L = KIND_LOOK[kind] || KIND_LOOK.house;
  return [rng.int(L.cols[0], L.cols[1]), rng.int(L.rows[0], L.rows[1])];
}

// A building at x0, z0 (its north-west corner), cols x rows cells, its front door on `side` ('s' faces +z, 'n', 'e', 'w').
// `prefix`: the piece names' prefix (a town has many buildings). Returns its rooms (floorGraph), names, the walk check
// and where its door is.
export function enterableBuilding(stage, { kind, x0, z0, cols, rows, side = 's', rng, prefix = '', floors = 0, text = '', label = null, look = {}, y = 0 }) {
  // (y: the ground it stands on; everything is drawn and checked y up)
  const lift = fn => (y ? k => k.at(0, y, 0, 0, fn) : fn);
  const up = p => (p ? [p[0], p[1] + y, p[2]] : p);
  const { theme } = stage;
  const L = KIND_LOOK[kind] || KIND_LOOK.house;
  const lr = createRng(hashString(`enter|${kind}|${rng.int(0, 1e9)}`));
  const R = BUILDING_RULES[kind];
  const want = floors || (R?.floors ? lr.int(R.floors[0], R.floors[1]) : 1);
  const cells = new Set();
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) cells.add(`${c},${r}`);
  // the door's cell along the side (not a corner cell when the side is long enough)
  const along = side === 's' || side === 'n' ? cols : rows;
  const di = along >= 3 ? lr.int(1, along - 2) : lr.int(0, along - 1);
  const outDoor = side === 's' ? { c: di, r: rows - 1, dir: 's' } : side === 'n' ? { c: di, r: -1, dir: 's' } : side === 'e' ? { c: cols - 1, r: di, dir: 'e' } : { c: -1, r: di, dir: 'e' };
  const doorCell = side === 's' ? [di, rows - 1] : side === 'n' ? [di, 0] : side === 'e' ? [cols - 1, di] : [0, di];
  const ir = createRng(hashString(`inside|${kind}|${lr.int(0, 1e9)}`));
  let fp = null;
  // a corridor building (school, hospital, inn, office, station) deep enough for a corridor and a row of rooms: the
  // corridor along the side away from the door, the rooms between it and the front, the entrance in the door's line
  const deep = side === 's' || side === 'n' ? rows : cols;
  if (spineKind(kind) && deep >= 3 && along >= 3) {
    let arms, entrance;
    if (side === 's') { arms = [{ cells: Array.from({ length: cols }, (_, i) => [i, 0]), normals: [[0, 1]], dir: [1, 0], depth: Math.min(2, rows - 1) }]; entrance = Array.from({ length: rows - 1 }, (_, i) => [di, 1 + i]); }
    else if (side === 'n') { arms = [{ cells: Array.from({ length: cols }, (_, i) => [i, rows - 1]), normals: [[0, -1]], dir: [1, 0], depth: Math.min(2, rows - 1) }]; entrance = Array.from({ length: rows - 1 }, (_, i) => [di, rows - 2 - i]); }
    else if (side === 'e') { arms = [{ cells: Array.from({ length: rows }, (_, i) => [0, i]), normals: [[1, 0]], dir: [0, 1], depth: Math.min(2, cols - 1) }]; entrance = Array.from({ length: cols - 1 }, (_, i) => [1 + i, di]); }
    else { arms = [{ cells: Array.from({ length: rows }, (_, i) => [cols - 1, i]), normals: [[-1, 0]], dir: [0, 1], depth: Math.min(2, cols - 1) }]; entrance = Array.from({ length: cols - 1 }, (_, i) => [cols - 2 - i, di]); }
    // (laid out again, up to 4 times, until the kind's must-have rooms are all there)
    const must = R?.mustRooms || (R?.must || []).map(x => x.name);
    let bestScore = -1;
    for (let t = 0; t < 4 && bestScore < must.length; t++) {
      const tr = t ? createRng(hashString(`spine|${kind}|${t}|${ir.int(0, 1e9)}`)) : ir;
      const f = layoutSpineIn({ building: kind, contents: null, rng: tr, floors: want, cells, arms, entrance, outDoor, mustFirst: t >= 2 });
      if (!f) continue;
      const names = (f.rooms || []).map(m => m.name);
      // (only a room on the ground floor counts: 「2階の待合室」 is not the station's waiting room by the gate)
      const score = must.filter(nm => names.some(x => x === nm || x.startsWith(nm))).length;
      if (score > bestScore) { bestScore = score; fp = f; }
    }
  }
  if (!fp) {
    // (2026-12-07) laid out again (up to 4 times) until the kind's must-have rooms (floorGraph.js BUILDINGS must) are all
    // there and a tall kind has its floors: a small plot otherwise drops the café's kitchen or the lighthouse's stairs
    const given = { mask: cells, c0: 0, r0: 0, cols, rows, door: doorCell };
    const bk = BUILDINGS[kind] ? kind : 'house';
    const must = [BUILDINGS[bk].hall?.[0], ...(BUILDINGS[bk].rooms || []).filter(x => x.must).map(x => x.name)].filter(Boolean);
    const minF = Math.min(want, R?.floors?.[0] || 1);
    let bestFp = null, bestScore = -1;
    for (let t = 0; t < 4 && bestScore < must.length + 1 + (R?.mustLinks?.length || 0); t++) {
      const tr = t ? createRng(hashString(`lay|${kind}|${t}|${ir.int(0, 1e9)}`)) : ir;
      const g = rewriteGraph(roomGraph({ contents: null, text, free: true, rng: tr, stairs: want > 1, building: bk }), tr);
      const laid = layoutGraph(g, tr, { given });
      const f = laid && want > 1 ? addUpperFloors(laid, bk, want, tr) : laid;
      if (!f) continue;
      const names = f.rooms.map(m => m.name);
      // (a room upstairs is named 「2階の寝室」; a pair the rules join, 本殿 and 拝殿, must share a door, and the inner one
      // must not open on the entrance too)
      const idx = nm => f.rooms.findIndex(m => m.name === nm);
      const pairs = new Set((f.doors || []).map(d => [f.at.get(`${d.c},${d.r}`), d.dir === 'e' ? f.at.get(`${d.c + 1},${d.r}`) : f.at.get(`${d.c},${d.r + 1}`)].sort((a, b) => a - b).join('|')));
      const joined = (a, b) => a >= 0 && b >= 0 && pairs.has([a, b].sort((x, y) => x - y).join('|'));
      const links = (R?.mustLinks || []).filter(([a, b]) => joined(idx(a), idx(b)) && !joined(idx(a), 0)).length;
      const score = must.filter(nm => names.some(x => x === nm || x.endsWith(`の${nm}`))).length + ((f.floors || 1) >= minF ? 1 : 0) + links;
      if (score > bestScore) { bestScore = score; bestFp = f; }
    }
    fp = bestFp;
    if (fp) fp.outDoor = outDoor;
  }
  if (!fp) return null;
  const nF = fp.floors || 1;
  const H = nF * FLOOR_H - SLAB;
  const wall = look.wall || lr.pick(L.walls);
  const roofCol = look.roof || lr.pick(L.roofCols);
  const roof = lr.pick(L.roofs);
  const W = cols * G, D = rows * G, cx = x0 + W / 2, cz = z0 + D / 2;
  // the front door in the world, and the way out (unit vector)
  const out = side === 's' ? [0, 1] : side === 'n' ? [0, -1] : side === 'e' ? [1, 0] : [-1, 0];
  const door = side === 's' ? [x0 + (di + 0.5) * G, z0 + D] : side === 'n' ? [x0 + (di + 0.5) * G, z0] : side === 'e' ? [x0 + W, z0 + (di + 0.5) * G] : [x0, z0 + (di + 0.5) * G];
  const start = [door[0] + out[0] * 2.5, 0, door[1] + out[1] * 2.5];
  const name = label || BUILDINGS[kind]?.name || '建物';
  // the inside (its pieces carry the building's name first: a town has many 「売り場」)
  const sub = { ...stage, piece: (n, kk, fn, meta = {}) => stage.piece(`${prefix}${n}`, kk, lift(fn), { ...meta, label: `${prefix}${meta.label || n}`, building: prefix.replace(/・$/, '') }) };
  const inner = planIndoorGraph(sub, { rng: ir, contents: null, free: true, text, inside: { fp, origin: [x0, z0], start, outerWall: wall, building: BUILDINGS[kind] ? kind : 'house' } });
  // the front and the roof
  const rq = Math.atan2(out[0], out[1]); // turns local +z to the way out
  stage.piece(`${prefix}屋根`, 'landmark', lift(k => roofOf(k, theme, lr, { kind, roof, x0, z0, W, D, H, cx, cz, wall, roofCol, side })), { label: `${prefix}屋根`, roof: true, building: prefix.replace(/・$/, '') });
  stage.piece(`${prefix}入口`, 'landmark', lift(k => {
    k.at(door[0], 0, door[1], rq, kk => frontOf(kk, theme, lr, { kind, L, wall, roofCol, H, along: along * G }));
    // (2.6 m out of the door, either side: lamps; the way in kept clear)
    if (lr.chance(0.6)) for (const s of [-1, 1]) k.at(door[0] + out[1] * s * 2.6 + out[0] * 1.2, 0, door[1] - out[0] * s * 2.6 + out[1] * 1.2, 0, kk => lamp(kk, theme));
    k.tags?.add('building_entry');
    if(kind==='castle')k.tags?.add('keep');
  }), { label: `${prefix}入口`, building: prefix.replace(/・$/, '') });
  return {
    kind, name, rect: { x0, z0, x1: x0 + W, z1: z0 + D }, door, out, start: up(start), floors: nF, H, y,
    floorGraph: inner.floorGraph ? { ...inner.floorGraph, kind, name: prefix.replace(/・$/, ''), ...(y ? { baseY: y } : {}) } : null,
    districts: inner.districts.map(d => ({ ...d, id: `${prefix}${d.id}`, name: `${prefix}${d.name}`, p: up(d.p) })),
    hall: up(inner.hall),
    checkRooms: inner.checkRooms && (y ? ({ at: atNode, search }) => inner.checkRooms({ at: p => atNode(up(p)), search }) : inner.checkRooms),
    variant: { kind, cols, rows, side, door: di, floors: nF, roof, wall, rules: inner.variant?.rules || '' },
  };
}

// ---- the roof of each kind (on top of the walls, H up) ----
function roofOf(k, theme, rng, { kind, roof, x0, z0, W, D, H, cx, cz, wall, roofCol, side }) {
  const top = H + SLAB;
  k.box([cx, H + SLAB / 2, cz], [W + 0.4, SLAB, D + 0.4], shade(wall, 0.85));
  const ridgeX = W >= D; // the ridge runs along the longer side
  const gable = (h, over = 1, col = roofCol, y = top) => k.part('gable', [cx, y + h / 2, cz], ridgeX ? [W + over, h, D + over] : [D + over, h, W + over], col, ridgeX ? {} : { ry: Math.PI / 2 });
  switch (roof) {
    case 'flat':
      for (const [p, s] of [[[cx, top + 0.3, z0 - 0.1], [W + 0.4, 0.6, 0.15]], [[cx, top + 0.3, z0 + D + 0.1], [W + 0.4, 0.6, 0.15]], [[x0 - 0.1, top + 0.3, cz], [0.15, 0.6, D + 0.4]], [[x0 + W + 0.1, top + 0.3, cz], [0.15, 0.6, D + 0.4]]]) k.box(p, s, shade(wall, 0.9));
      // a box on the roof (stairs house or the plant), somewhere
      k.box([x0 + rng.range(2, W - 2), top + 1.2, z0 + rng.range(2, D - 2)], [rng.range(2, 3.4), 2.4, rng.range(2, 3.4)], shade(wall, 0.92));
      break;
    case 'hip': k.part('pyr', [cx, top + 1.6, cz], [W + 1, 3.2, D + 1], roofCol); break;
    case 'saw': {
      // a works' saw-tooth roof: ridges across the hall, glass on their steep side
      const n = Math.max(2, Math.round((ridgeX ? W : D) / 6));
      for (let i = 0; i < n; i++) {
        const t = -0.5 + (i + 0.5) / n, len = (ridgeX ? W : D) / n;
        const p = ridgeX ? [cx + t * W, top + 1.2, cz] : [cx, top + 1.2, cz + t * D];
        k.part('gable', p, ridgeX ? [D + 0.4, 2.4, len] : [W + 0.4, 2.4, len], roofCol, ridgeX ? { ry: Math.PI / 2 } : {});
      }
      break;
    }
    case 'steeple': {
      gable(5, 1.2);
      // the bell tower over the front, a spire and a cross
      const [tx, tz] = side === 's' ? [cx, z0 + D - 2.5] : side === 'n' ? [cx, z0 + 2.5] : side === 'e' ? [x0 + W - 2.5, cz] : [x0 + 2.5, cz];
      k.box([tx, top + 3, tz], [4, 6, 4], wall);
      for (const [ox, oz] of [[0, 2.02], [0, -2.02], [2.02, 0], [-2.02, 0]]) k.box([tx + ox, top + 4, tz + oz], oz ? [1.2, 2, 0.06] : [0.06, 2, 1.2], '#3a3230');
      k.part('cone', [tx, top + 6 + 3.5, tz], [4.4, 7, 4.4], roofCol, { seg: 4, ry: Math.PI / 4 });
      k.box([tx, top + 14, tz], [0.18, 1.6, 0.18], '#c9a24a'); k.box([tx, top + 14.3, tz], [0.9, 0.18, 0.18], '#c9a24a');
      break;
    }
    case 'shrine': case 'temple': {
      // a deep, wide roof with a ridge: two gables, the lower one broad (the eaves)
      const big = roof === 'temple';
      gable(big ? 3.4 : 2.6, big ? 4 : 3, roofCol);
      gable(big ? 2.2 : 1.6, big ? 0.6 : 0.4, shade(roofCol, 0.85), top + (big ? 2.4 : 1.8));
      k.box([cx, top + (big ? 4.2 : 3.2), cz], ridgeX ? [W + 1.2, 0.35, 0.5] : [0.5, 0.35, D + 1.2], shade(roofCol, 0.7));
      break;
    }
    case 'castle': {
      // the keep's tiers: each smaller and higher, with white walls between, a golden ridge ornament
      let w = W + 1.6, d = D + 1.6, y = top;
      for (let t = 0; t < 3; t++) {
        k.part('pyr', [cx, y + 1, cz], [w, 2, d], roofCol);
        w *= 0.66; d *= 0.66;
        if (t < 2) { k.box([cx, y + 2 + 1.5, cz], [w - 1, 3, d - 1], wall); y += 3.5; }
      }
      for (const s of [-1, 1]) k.part('cone', [cx + s * (ridgeX ? w / 2 : 0), y + 2.4, cz + s * (ridgeX ? 0 : d / 2)], [0.6, 1.2, 0.6], '#c9a24a', { seg: 6 });
      break;
    }
    case 'lantern': case 'tower': {
      const r = Math.min(W, D) / 2;
      if (roof === 'lantern') {
        k.cyl([cx, top + 1.2, cz], [r * 1.2, 0.3, r * 1.2], '#3a3a3a', { seg: 16 });
        k.cyl([cx, top + 2.4, cz], [r * 0.9, 2.2, r * 0.9], theme.mood === 'night' ? '#fff3c0' : '#cfe6ee', { seg: 12, m: theme.mood === 'night' ? 'glow' : 'glass' });
        k.part('cone', [cx, top + 4.4, cz], [r * 1.1, 1.8, r * 1.1], roofCol, { seg: 12 });
        // the white and red bands down the walls (on the outside)
        for (let y = 2; y < H; y += 7.5) for (const [p, s] of [[[cx, y, z0 - 0.05], [W, 1.6, 0.06]], [[cx, y, z0 + D + 0.05], [W, 1.6, 0.06]], [[x0 - 0.05, y, cz], [0.06, 1.6, D]], [[x0 + W + 0.05, y, cz], [0.06, 1.6, D]]]) k.box(p, s, roofCol);
      } else {
        for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box([cx + ox * (W / 2 - 0.5), top + 0.7, cz + oz * (D / 2 - 0.5)], [1, 1.4, 1], shade(wall, 0.9));
        k.part('cone', [cx, top + 3.6, cz], [W * 0.9, 6, D * 0.9], roofCol, { seg: 8 });
      }
      break;
    }
    case 'dome':
      k.part('dome', [cx, top, cz], [Math.min(W, D) * 0.8, Math.min(W, D) * 0.3, Math.min(W, D) * 0.8], roofCol, { m: 'glass' });
      for (const s of [-1, 1]) k.cyl([cx + s * W * 0.35, top + 2, cz], [0.2, 4, 0.2], '#c8d0d8');
      break;
    default: gable(Math.min(4.4, Math.max(2.4, Math.min(W, D) * 0.35)));
  }
  // a chimney (a bakery's oven, a works' stack), on one side of the ridge
  if (KIND_LOOK[kind]?.chimney) {
    const big = kind === 'factory';
    k.cyl([x0 + W * 0.8, top + (big ? 6 : 2.2), z0 + D * 0.3], big ? [1.4, 12, 1.4] : [0.8, 4.4, 0.8], big ? '#8a6a5a' : '#8a5a4a', { seg: 12 });
  }
}

// ---- the front: the door's frame, a canopy, a sign, an awning (local frame: the wall at z = 0, outside towards +z) ----
function frontOf(k, theme, rng, { kind, L, wall, roofCol, H, along }) {
  const frame = shade(wall, 0.75);
  k.box([0, 2.9, 0.2], [3.0, 0.35, 0.3], frame);
  for (const s of [-1, 1]) k.box([s * 1.4, 1.45, 0.2], [0.25, 2.9, 0.3], frame);
  // the doors themselves stand open: two leaves turned out, flat against the wall
  for (const s of [-1, 1]) k.box([s * 1.75, 1.3, 0.3], [0.6, 2.4, 0.08], shade(theme.wood || '#7a5a3a', 0.9));
  if (L.awning && rng.chance(L.awning)) {
    const col = rng.pick(['#c8382a', '#2e6a8a', '#3a7a4a', '#c89a2a', '#7a3a6a', '#e0d8c8']);
    const w = Math.min(along - 1, rng.pick([4, 5, 6]));
    k.box([0, 3.3, 1.0], [w, 0.08, 2.0], col, { rx: -0.25 });
    for (let x = -w / 2 + 0.5; x < w / 2; x += 1) k.box([x, 2.95, 1.98], [0.5, 0.3, 0.04], shade(col, x % 2 ? 1 : 0.8));
  }
  if (L.canopy) {
    k.box([0, 3.8, 2.2], [8, 0.25, 4.4], shade(roofCol, 1.1));
    for (const s of [-1, 1]) k.cyl([s * 3.6, 1.9, 4.1], [0.2, 3.8, 0.2], theme.metal);
  }
  if (L.sign) {
    const col = kind === 'hospital' ? '#ffffff' : rng.pick(['#2e3a4a', '#6a2e2a', '#f0e8d8', '#2e4a3a', '#c8a050']);
    k.box([0, Math.min(H - 0.6, 4.3), 0.12], [Math.min(along - 1, rng.pick([3, 4, 5])), 0.8, 0.12], col);
    if (L.cross) { k.box([0, Math.min(H - 0.6, 4.3), 0.2], [0.5, 0.16, 0.04], '#c8382a'); k.box([0, Math.min(H - 0.6, 4.3), 0.2], [0.16, 0.5, 0.04], '#c8382a'); }
  }
  if (L.clock) { k.cyl([0, Math.min(H - 1, 6), 0.1], [1.6, 0.12, 1.6], '#f8f2e2', { rx: Math.PI / 2 }); k.box([0, Math.min(H - 1, 6) + 0.25, 0.18], [0.08, 0.6, 0.04], '#2a2a2a'); }
  if (kind === 'shrine') {
    // the offering box and the bell rope
    k.solid([0, 0.45, 2.0], [1.2, 0.9, 0.6], '#6a4a2e'); // (2 m out: the way in round it stays open)
    k.cyl([0, 2.4, 0.5], [0.06, 1.6, 0.06], '#d8c8a0'); k.part('sphere', [0, 3.3, 0.5], [0.4, 0.4, 0.4], '#c9a24a');
  }
}
