// (2026-12-01, docs chapter 60, stage 2) Furniture by what a room is for, solved by code (no coordinates from the AI).
// Each room kind has groups: a centre piece and what stands round it (a dining table with chairs on both sides, a sofa
// facing a low table with armchairs at its ends, rows of pupils' desks facing the blackboard), groups that stand
// against a wall (a bed with its head to the wall and a side table each side, counters and a stove, the blackboard and
// the teacher's desk) and single pieces that belong on a wall (shelves, wardrobes, lockers). Placed big first, then
// smaller: the centre group, the wall groups, then wall pieces. Which variant, which way it turns and where it stands
// come from the seed. The doors' fronts stay clear, and after every piece the doors of the room must still reach each
// other on foot (0.35 m round every piece kept free, a person's width); a piece that would cut the way is not placed.
// Pure data: plans/indoorGraph.js draws the items (furnishItem) in a room piece.
import { furnish } from './plans/fpsMore.js';
import { shade } from './kit.js';
import { INDOOR_ROOMS } from './indoorCatalog.js';
import { drawFixture, fixtureFoot, FIXTURE_RECIPES } from './indoorFixtures.js';

const G = 0.25;          // the free-floor grid (m)
// kept free round furniture so a person passes: the walk check stands on a 0.5 m grid with a 0.35 m body (validate.js), so
// a way between pieces must be about 1.2 m wide to be sure it has a standing spot
const BODY = 0.6;
const WALL = 0.2;        // half a wall's thickness: the room's floor starts this far in from a cell edge

// footprints [w along the item's own x, d along its z, z offset of the footprint's middle]; `d` is the depth asked
export const FOOT = {
  ...Object.fromEntries([...Object.keys(INDOOR_ROOMS).map(id=>`indoor:${id}`),...Object.keys(FIXTURE_RECIPES)].map(id=>[id,()=>fixtureFoot(id)])),
  desk: d => [1.6, d], table: d => [1.8, d], table24: () => [2.4, 0.9], table32: () => [3.2, 1.2], lowtable: () => [1.2, 0.6],
  chair: () => [0.45, 0.45], stool: () => [0.45, 0.45], studentdesk: () => [0.7, 0.5], nightstand: () => [0.45, 0.4],
  shelf: d => [1.8, d * 0.7], bookshelf: d => [1.8, d * 0.7], wardrobe: d => [1.4, d * 0.8], drawers: d => [1.6, d * 0.75],
  locker: d => [1.4, d * 0.7], bed: d => [1.9, d], sofa: d => [1.9, d], armchair: () => [1.5, 0.9, 0.1], counter: d => [1.85, d + 0.05],
  stove: d => [1.2, d], board: () => [2.2, 0.25, -0.2], /* (chapter 94) -0.3 put its back on the wall's edge: float noise decided whether it fitted */ getabako: () => [1.8, 0.42], /* (chapter 94) the room marks drawn in plans/fpsMore.js had no footprint (counted 1 m x 1 m): */ readtable: () => [2.4, 0.9, 0.35], meeting: () => [2.1, 1.35, 0], medbed: d => [2.0, d + 0.1], labbench: d => [2.05, d + 0.05],
  pallet: () => [1.6, 1.2], pipes: d => [1.6, d * 0.8], panel: d => [1.5, d * 0.6], bench: () => [2.0, 0.4, 0.3],
  tank: d => [2.0, d], cabinet: d => [1.4, d * 0.75], crate: () => [1.0, 1.0], plinth: () => [0.7, 0.7], throne: () => [1.3, 1.1],
  tub: () => [1.9, 1.0], pillar: () => [0.7, 0.7], machine: () => [2.2, 1.6], pew: () => [2.2, 0.55], altar: () => [1.8, 0.9], showcase: d => [1.6, d * 0.7], rug: () => [0, 0], painting: () => [0, 0], runner: () => [0, 0],
};
const it = (k, x, z, ry = 0, d = 0.8, o = {}) => ({ k, x, z, ry, d, ...o });
const Q = Math.PI / 2;

// chairs along both long sides of a table `len` x `dep` (centre 0,0), every 0.8 m, facing it; ends too when asked
function chairsRound(len, dep, ends) {
  const out = [];
  const n = Math.max(1, Math.floor((len - 0.2) / 0.8));
  for (let i = 0; i < n; i++) { const x = -((n - 1) * 0.8) / 2 + i * 0.8; out.push(it('chair', x, -(dep / 2 + 0.38), 0), it('chair', x, dep / 2 + 0.38, Math.PI)); }
  if (ends) out.push(it('chair', -(len / 2 + 0.38), 0, Q), it('chair', len / 2 + 0.38, 0, -Q));
  return out;
}

// ---- the groups. Each returns items in the group's own frame: a centre group round (0, 0); a wall group with the
// wall along z = 0 behind it and the room towards +z. `W` x `D` is the room's free floor (for rows that fill it).
const CENTRE = {
  ...Object.fromEntries(Object.entries(INDOOR_ROOMS).map(([id])=>[id,[()=>[it(`indoor:${id}`,0,0)]]])),
  dining: [
    rng => { const big = rng.chance(0.5); const [l, d] = big ? [3.2, 1.2] : [2.4, 0.9]; return [it(big ? 'table32' : 'table24', 0, 0), ...chairsRound(l, d, rng.chance(0.6)), it('rug', 0, 0, 0, 0, { w: l + 1.8, dd: d + 1.8 })]; },
    () => [it('table', -1.3, 0, 0, 0.9), it('table', 1.3, 0, 0, 0.9), ...chairsRound(1.8, 0.9, false).map(c => ({ ...c, x: c.x - 1.3 })), ...chairsRound(1.8, 0.9, false).map(c => ({ ...c, x: c.x + 1.3 }))],
  ],
  meeting_room: [
    () => [it('table32', 0, 0), ...chairsRound(3.2, 1.2, true)],
    () => [it('table24', 0, -0.6), it('table24', 0, 0.6), ...chairsRound(2.4, 2.1, true)],
  ],
  lounge: [
    rng => [it('rug', 0, 0, 0, 0, { w: 3.4, dd: 2.6 }), it('lowtable', 0, 0.1), it('sofa', 0, -1.05, 0, 0.8), ...(rng.chance(0.7) ? [it('armchair', -1.55, 0.2, Q), it('armchair', 1.55, 0.2, -Q)] : [it('armchair', -1.55, 0.2, Q)])],
    () => [it('rug', 0, 0, 0, 0, { w: 2.6, dd: 3.4 }), it('lowtable', 0, 0), it('sofa', 0, -1.05, 0, 0.8), it('sofa', 0, 1.05, Math.PI, 0.8)],
  ],
  kitchen: [
    () => [it('counter', 0, 0, 0, 0.8), it('stool', -0.5, 0.75), it('stool', 0.5, 0.75)],
    () => [it('table', 0, 0, 0, 0.9), ...chairsRound(1.8, 0.9, false)],
  ],
  study: [
    () => [it('rug', 0, 0, 0, 0, { w: 2.4, dd: 2.0 }), it('armchair', 0, 0, 0)],
    () => [it('table', 0, 0, 0, 0.9), it('chair', -0.4, -0.83, 0), it('chair', 0.4, 0.83, Math.PI)],
  ],
  library: [
    (rng, W) => { const n = Math.max(1, Math.min(3, Math.floor((W - 1) / 2.2))); const out = []; for (let i = 0; i < n; i++) { const x = -((n - 1) * 2.2) / 2 + i * 2.2; out.push(it('bookshelf', x, -0.32, Math.PI, 0.8), it('bookshelf', x, 0.32, 0, 0.8)); } return out.map(o => ({ ...o, rx: true })); },
    () => [it('table24', 0, 0), ...chairsRound(2.4, 0.9, false)],
  ],
  office: [
    () => [it('desk', -0.82, -0.42, Math.PI, 0.8), it('desk', 0.82, -0.42, Math.PI, 0.8), it('desk', -0.82, 0.42, 0, 0.8), it('desk', 0.82, 0.42, 0, 0.8), it('chair', -0.82, -1.15, 0), it('chair', 0.82, -1.15, 0), it('chair', -0.82, 1.15, Math.PI), it('chair', 0.82, 1.15, Math.PI)],
    () => [it('desk', -0.82, 0, 0, 0.8), it('desk', 0.82, 0, 0, 0.8), it('chair', -0.82, 0.75, Math.PI), it('chair', 0.82, 0.75, Math.PI)],
  ],
  lab: [
    () => [it('labbench', 0, 0, 0, 0.9), it('stool', -0.6, 0.8), it('stool', 0.6, 0.8), it('stool', -0.6, -0.8), it('stool', 0.6, -0.8)],
  ],
  storeroom: [
    (rng, W) => { const n = Math.max(1, Math.min(3, Math.floor((W - 1) / 2.4))); return Array.from({ length: n }, (_, i) => it('shelf', -((n - 1) * 2.4) / 2 + i * 2.4, 0, rng.chance(0.5) ? 0 : Math.PI, 0.8)); },
    () => [it('pallet', -0.9, 0), it('pallet', 0.9, 0), it('crate', 0, 1.2)],
  ],
  archive: [
    (rng, W) => { const n = Math.max(1, Math.min(3, Math.floor((W - 1) / 2.2))); const out = []; for (let i = 0; i < n; i++) { const x = -((n - 1) * 2.2) / 2 + i * 2.2; out.push(it('shelf', x, -0.3, Math.PI, 0.8), it('shelf', x, 0.3, 0, 0.8)); } return out; },
  ],
  machine_room: [() => [it('machine', 0, 0)]],
  electric_room: [() => [it('panel', 0, -0.25, Math.PI, 0.8), it('panel', 0, 0.25, 0, 0.8)]],
  locker_room: [() => [it('bench', 0, -0.3, 0)], () => [it('locker', 0, -0.3, Math.PI, 0.8), it('locker', 0, 0.3, 0, 0.8)]],
  // (2026-12-22, docs chapter 94) a school's entrance: rows of shoe lockers back to back, a way between the rows
  shoe_entrance: [
    (rng, W) => { const n = Math.max(1, Math.min(3, Math.floor((W - 1.2) / 2.6))); const out = []; for (let i = 0; i < n; i++) { const x = -((n - 1) * 2.6) / 2 + i * 2.6; out.push(it('getabako', x, -0.22, Math.PI), it('getabako', x, 0.22, 0)); } return out; },
    () => [it('getabako', 0, -0.22, Math.PI), it('getabako', 0, 0.22, 0)],
  ],
  bath: [() => [it('tub', 0, 0)]],
  gallery: [
    (rng, W) => { const n = Math.max(2, Math.min(4, Math.floor(W / 2.2))); return [...Array.from({ length: n }, (_, i) => it('plinth', -((n - 1) * 2.2) / 2 + i * 2.2, -1.0)), it('bench', 0, 0.6, 0)]; },
    () => [it('plinth', -1.2, -1.2), it('plinth', 1.2, -1.2), it('plinth', -1.2, 1.2), it('plinth', 1.2, 1.2), it('bench', 0, -0.3, 0)],
  ],
  tank_room: [() => [it('bench', 0, -0.3, 0)], () => [it('tank', 0, 0, 0, 0.9)]],
  // (2026-12-07, docs chapter 62) a shop's shelves in rows, a workshop's machines
  shop_floor: [
    (rng, W) => { const n = Math.max(1, Math.min(3, Math.floor((W - 1) / 2.4))); const out = []; for (let i = 0; i < n; i++) { const x = -((n - 1) * 2.4) / 2 + i * 2.4; out.push(it('shelf', x, -0.3, Math.PI, 0.8), it('shelf', x, 0.3, 0, 0.8)); } return out; },
    () => [it('showcase', -1.0, 0, 0, 0.8), it('showcase', 1.0, 0, 0, 0.8)],
  ],
  workshop: [() => [it('machine', -1.3, 0), it('machine', 1.3, 0)], () => [it('machine', 0, 0), it('counter', 0, 1.6, 0, 0.8)]],
  ward: [() => [it('bench', 0, -0.3, 0)]],
  room: [
    () => [it('table', 0, 0, 0, 0.9), ...chairsRound(1.8, 0.9, false)],
    rng => [it('rug', 0, 0, 0, 0, { w: 3.0, dd: 2.4 }), it('lowtable', 0, 0.1), it('sofa', 0, -1.05, 0, 0.8), ...(rng.chance(0.5) ? [it('armchair', 1.55, 0.2, -Q)] : [])],
  ],
};
// groups against a wall (wall at z = 0, the room at +z)
const WALLG = {
  bedroom: [
    rng => { const out = [it('bed', 0, 1.0, -Q, 0.9), it('nightstand', -0.72, 0.25), it('nightstand', 0.72, 0.25)]; if (rng.chance(0.5)) out.push(it('rug', 0, 2.3, 0, 0, { w: 1.6, dd: 1.0 })); return out; },
    () => [it('bed', -0.6, 1.0, -Q, 0.9), it('bed', 0.6, 1.0, -Q, 0.9), it('nightstand', 0, 0.25)],
  ],
  ward: [
    (rng, W) => { const n = Math.max(1, Math.min(4, Math.floor(W / 1.6))); return Array.from({ length: n }, (_, i) => it('medbed', -((n - 1) * 1.6) / 2 + i * 1.6, 1.1, -Q, 0.9)); },
  ],
  classroom: [
    (rng, W, D) => {
      // the blackboard and the teacher's desk at the front wall, rows of pupils' desks facing them
      const out = [it('board', 0, 0.35, 0, 0.8), it('desk', 0, 1.6, Math.PI, 0.8)];
      const pairs = rng.chance(0.5), cols = Math.max(2, Math.floor((W - 1.2) / (pairs ? 1.9 : 1.1))) , rows = Math.max(1, Math.floor((D - 3.2) / 1.15));
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x0 = -((cols - 1) * (pairs ? 1.9 : 1.1)) / 2 + c * (pairs ? 1.9 : 1.1);
        for (const x of pairs ? [x0 - 0.36, x0 + 0.36] : [x0]) { out.push(it('studentdesk', x, 3.0 + r * 1.15, 0), it('chair', x, 3.45 + r * 1.15, Math.PI)); }
      }
      return out;
    },
  ],
  kitchen: [() => [it('counter', -1.0, 0.45, 0, 0.8), it('stove', 0.55, 0.45, 0, 0.8), it('counter', 2.1, 0.45, 0, 0.8)]],
  study: [() => [it('desk', 0, 0.45, 0, 0.8), it('chair', 0, 1.2, Math.PI)]],
  office: [() => [it('desk', -0.9, 0.45, 0, 0.8), it('desk', 0.9, 0.45, 0, 0.8), it('chair', -0.9, 1.2, Math.PI), it('chair', 0.9, 1.2, Math.PI)]],
  throne_room: [() => [it('throne', 0, 0.75), it('runner', 0, 4.0, 0, 0, { w: 1.6, dd: 6.0 }), it('pillar', -2.2, 1.2), it('pillar', 2.2, 1.2)]],
  lab: [() => [it('counter', -1.0, 0.45, 0, 0.8), it('counter', 1.0, 0.45, 0, 0.8)]],
  dining: [() => [it('drawers', 0, 0.35, 0, 0.8)]],
  meeting_room: [() => [it('board', 0, 0.35, 0, 0.8)]],
  tank_room: [() => [it('tank', 0, 0.45, 0, 0.9)]],
  // (2026-12-07, docs chapter 62) the altar at the front wall and pews in two rows with an aisle; a shrine's altar; a
  // shop's counter (the till); a workshop's benches
  chapel: [
    (rng, W, D) => { const out = [it('altar', 0, 0.75, 0)]; const rows = Math.max(1, Math.floor((D - 3.4) / 1.3)); for (let r = 0; r < rows; r++) for (const s of W >= 6.2 ? [-1, 1] : [0]) out.push(it('pew', s * 1.75, 2.8 + r * 1.3, Math.PI)); return out; },
  ],
  sanctum: [() => [it('altar', 0, 0.75, 0), it('plinth', -1.6, 0.6), it('plinth', 1.6, 0.6)], () => [it('altar', 0, 0.75, 0)]],
  shop_floor: [() => [it('counter', 0, 0.45, 0, 0.8), it('showcase', 2.0, 0.45, 0, 0.8)]],
  workshop: [() => [it('counter', -1.0, 0.45, 0, 0.8), it('counter', 1.0, 0.45, 0, 0.8)]],
};
// single pieces that belong on a wall, per kind (drawn in turn)
const WALLP = {
  ...Object.fromEntries(Object.entries(INDOOR_ROOMS).map(([id,r])=>[id,[r.mark,r.support]])),
  room: ['shelf', 'drawers', 'locker'], office: ['cabinet', 'shelf', 'locker'], meeting_room: ['shelf'], classroom: ['locker', 'shelf'],
  ward: ['locker', 'cabinet'], bedroom: ['wardrobe', 'drawers'], kitchen: ['shelf', 'counter'], study: ['bookshelf', 'bookshelf', 'drawers'],
  library: ['bookshelf', 'bookshelf', 'bookshelf'], lab: ['shelf', 'locker'], storeroom: ['shelf', 'crate', 'pallet'], machine_room: ['pipes', 'locker', 'pipes'],
  archive: ['shelf', 'drawers'], lounge: ['shelf', 'drawers'], locker_room: ['locker', 'locker', 'locker'], electric_room: ['panel', 'locker'],
  cell: ['bench', 'pallet'], tank_room: ['tank'], dining: ['drawers', 'shelf'], bath: ['bench', 'shelf'], gallery: ['painting', 'painting', 'painting'],
  throne_room: ['painting', 'drawers'], entrance: ['shelf', 'bench', 'locker'], shoe_entrance: ['getabako', 'getabako', 'bench'], gym: ['bench'],
  shop_floor: ['shelf', 'shelf', 'drawers'], chapel: ['painting', 'bench'], sanctum: ['drawers'], workshop: ['locker', 'pipes', 'shelf'],
};

// ---- the solver ----
// `room`: { cells: [[c, r]] (4 m cells), kind, role }, `doors`: [[x, z]] on its walls, `cellBox(c, r)` -> [x0, z0, x1, z1]
// `outside(c, r, dc, dr)` (2026-12-22, docs chapter 94): true when the edge of cell (c, r) towards (dc, dr) is an outer wall
// with a window; the blackboard and the pieces that stand on a wall keep off those walls (a board or a shelf across a
// window). Without it every wall counts as plain (the editor's one-room rebuild).
export function furnishRoom({ room, doors, cellBox, rng, kind, full = true, start = null, keepOut = [], mark = null, outside = null }) {
  const mine = new Set(room.cells.map(([c, r]) => `${c},${r}`));
  // the free floor on a G grid over the room's box (flat arrays: a house has hundreds of tries): the room's cells less a
  // wall's half at every edge that meets another room or the outside
  let X0 = Infinity, Z0 = Infinity, X1 = -Infinity, Z1 = -Infinity;
  for (const [c, r] of room.cells) { const [x0, z0, x1, z1] = cellBox(c, r); X0 = Math.min(X0, x0); Z0 = Math.min(Z0, z0); X1 = Math.max(X1, x1); Z1 = Math.max(Z1, z1); }
  const NW = Math.round((X1 - X0) / G), ND = Math.round((Z1 - Z0) / G);
  const freeA = new Uint8Array(NW * ND), walkA = new Uint8Array(NW * ND), usedA = new Uint8Array(NW * ND), keepA = new Uint8Array(NW * ND), blockA = new Uint8Array(NW * ND);
  const px = i => X0 + (i + 0.5) * G, pz = j => Z0 + (j + 0.5) * G;
  // the doors' fronts (2.2 m wide, 1.7 m into the room), the start and the asked keep-outs: kept clear
  const keep = [...doors.map(([x, z]) => [x, z, 1.7]), ...(start ? [[start[0], start[2], 1.2]] : []), ...keepOut];
  for (const [c, r] of room.cells) {
    const [x0, z0, x1, z1] = cellBox(c, r);
    const w = mine.has(`${c - 1},${r}`) ? 0 : WALL, e = mine.has(`${c + 1},${r}`) ? 0 : WALL, n = mine.has(`${c},${r - 1}`) ? 0 : WALL, so = mine.has(`${c},${r + 1}`) ? 0 : WALL;
    for (let i = Math.round((x0 - X0) / G); i < Math.round((x1 - X0) / G); i++) for (let j = Math.round((z0 - Z0) / G); j < Math.round((z1 - Z0) / G); j++) {
      const x = px(i), z = pz(j);
      if (x > x0 + w && x < x1 - e && z > z0 + n && z < z1 - so) {
        freeA[j * NW + i] = 1;
        // (a person's middle stays BODY from a wall too: the walk between the doors uses these)
        const m = BODY - 0.15;
        if (x > x0 + (w ? w + m : 0) && x < x1 - (e ? e + m : 0) && z > z0 + (n ? n + m : 0) && z < z1 - (so ? so + m : 0)) walkA[j * NW + i] = 1;
        if (keep.some(([kx, kz, rr]) => Math.abs(kx - x) < rr && Math.abs(kz - z) < rr && Math.hypot(kx - x, kz - z) < rr + 0.4)) keepA[j * NW + i] = 1;
      }
    }
  }
  const rect = (o, ry) => {
    const f = (FOOT[o.k] || (() => [1, 1]))(o.d);
    const [w, d, oz = 0] = o.w ? [o.w, o.dd] : f;
    const c = Math.cos(ry), sn = Math.sin(ry);
    const cx = o.x + oz * sn, cz = o.z + oz * c;
    const q = Math.abs(sn) > 0.7;
    return { cx, cz, hx: (q ? d : w) / 2, hz: (q ? w : d) / 2 };
  };
  // the grid cells under a box (with `pad` round it); out of the room's box counts as not free
  // (the cells whose middle lies under it)
  const span = (r, pad) => [Math.ceil((r.cx - r.hx - pad - X0) / G - 0.5), Math.floor((r.cx + r.hx + pad - X0) / G - 0.5), Math.ceil((r.cz - r.hz - pad - Z0) / G - 0.5), Math.floor((r.cz + r.hz + pad - Z0) / G - 0.5)];
  const flat = o => ['rug', 'runner', 'painting'].includes(o.k);
  // items of a group placed at (gx, gz) turned gry: world items
  const place = (items, gx, gz, gry) => items.map(o => { const c = Math.cos(gry), sn = Math.sin(gry); return { ...o, x: gx + o.x * c + o.z * sn, z: gz - o.x * sn + o.z * c, ry: o.ry + gry }; });
  const fits = items => items.every(o => {
    if (flat(o)) return true;
    const [i0, i1, j0, j1] = span(rect(o, o.ry), 0);
    if (i0 < 0 || j0 < 0 || i1 >= NW || j1 >= ND) return false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * NW + i; if (!freeA[k] || usedA[k] || keepA[k]) return false; }
    return true;
  });
  const markGrid = (arr, o, pad) => { const [i0, i1, j0, j1] = span(rect(o, o.ry), pad); for (let j = Math.max(0, j0); j <= Math.min(ND - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(NW - 1, i1); i++) arr[j * NW + i] = 1; };
  // the doors still reach each other: a walk over free cells not within BODY of a piece
  const doorCells = doors.map(([x, z]) => {
    let best = -1, bd = Infinity;
    const ic = Math.floor((x - X0) / G), jc = Math.floor((z - Z0) / G), R = Math.ceil(1.2 / G);
    for (let j = jc - R; j <= jc + R; j++) for (let i = ic - R; i <= ic + R; i++) { if (i < 0 || j < 0 || i >= NW || j >= ND || !walkA[j * NW + i]) continue; const d = Math.hypot(px(i) - x, pz(j) - z); if (d < bd) { bd = d; best = j * NW + i; } }
    return best;
  });
  const queue = new Int32Array(NW * ND);
  const doorsConnected = extra => {
    const blocked = blockA.slice();
    for (const o of extra) if (!flat(o)) markGrid(blocked, o, BODY);
    const starts = doorCells.map(k => (k >= 0 && !blocked[k] ? k : -1));
    if (starts.some(k => k < 0)) return false;
    const seen = new Uint8Array(NW * ND);
    let h = 0, t = 0;
    queue[t++] = starts[0]; seen[starts[0]] = 1;
    while (h < t) {
      const k = queue[h++], i = k % NW, j = (k - i) / NW;
      for (const [n, ok] of [[k + 1, i + 1 < NW], [k - 1, i > 0], [k + NW, j + 1 < ND], [k - NW, j > 0]]) if (ok && walkA[n] && !blocked[n] && !seen[n]) { seen[n] = 1; queue[t++] = n; }
    }
    return starts.every(k => seen[k]);
  };
  const placed = [];
  const commit = items => { for (const o of items) { if (!flat(o)) { markGrid(usedA, o, 0); markGrid(blockA, o, BODY); } placed.push(o); } };
  const inKeep = (x, z) => { const i = Math.floor((x - X0) / G), j = Math.floor((z - Z0) / G); return i >= 0 && j >= 0 && i < NW && j < ND && !!keepA[j * NW + i]; };
  // the room's main block (largest rectangle of its cells) for centre groups
  const cells = room.cells;
  let box = null;
  for (const [c0, r0] of cells) for (const [c1, r1] of cells) {
    if (c1 < c0 || r1 < r0) continue;
    let ok = true;
    for (let c = c0; c <= c1 && ok; c++) for (let r = r0; r <= r1 && ok; r++) if (!mine.has(`${c},${r}`)) ok = false;
    if (ok && (!box || (c1 - c0 + 1) * (r1 - r0 + 1) > (box.c1 - box.c0 + 1) * (box.r1 - box.r0 + 1))) box = { c0, r0, c1, r1 };
  }
  const [bx0, bz0] = cellBox(box.c0, box.r0), [, , bx1, bz1] = cellBox(box.c1, box.r1);
  const W = bx1 - bx0 - 2 * WALL, D = bz1 - bz0 - 2 * WALL;
  const groups = [];

  // 1. the wall group (a bed, the blackboard, the kitchen's counters): on a wall of the main block, far from the doors
  const wallGroups = WALLG[kind];
  // which wall is the "front" (the board) / the bed's: the side of the main block chosen from the seed among the sides
  // whose middle is far from the doors
  const sides = [
    { x: (bx0 + bx1) / 2, z: bz0 + WALL, ry: 0, len: W, depth: D },
    { x: (bx0 + bx1) / 2, z: bz1 - WALL, ry: Math.PI, len: W, depth: D },
    { x: bx0 + WALL, z: (bz0 + bz1) / 2, ry: Q, len: D, depth: W },
    { x: bx1 - WALL, z: (bz0 + bz1) / 2, ry: -Q, len: D, depth: W },
  ];
  const farFromDoors = s => Math.min(99, ...doors.map(([x, z]) => Math.hypot(x - s.x, z - s.z)));
  // (a classroom or a ward faces its long way: its rows need the depth)
  const deep = kind === 'classroom' || kind === 'ward';
  // (chapter 94) the walls of the main block that have windows (side i: its cells and the way out of them)
  const sideCells = [[box.c0, box.c1, box.r0, box.r0, 0, -1], [box.c0, box.c1, box.r1, box.r1, 0, 1], [box.c0, box.c0, box.r0, box.r1, -1, 0], [box.c1, box.c1, box.r0, box.r1, 1, 0]];
  const windowed = sideCells.map(([c0, c1, r0, r1, dc, dr]) => { if (!outside) return false; for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) if (outside(c, r, dc, dr)) return true; return false; });
  // a board's wall has no window; a classroom's pupils sit with the windows on their left (the board on the short wall
  // across from... the light from the left, as Japanese classrooms are built), so that side first
  const boardKind = kind === 'classroom' || kind === 'meeting_room';
  const facing = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  const leftLit = i => { const [fx, fz] = facing[i], l = [fz, -fx]; const j = facing.findIndex(([a, b]) => a === l[0] && b === l[1]); return windowed[j] ? 1 : 0; };
  const plainSides = boardKind && windowed.some(w => !w) ? sides.filter((_, i) => !windowed[i]) : sides;
  const sideOrder = rng.shuffle([...plainSides]).sort((a, b) => (deep ? (b.depth - a.depth) * 4 : 0) + (boardKind ? (leftLit(sides.indexOf(b)) - leftLit(sides.indexOf(a))) * 6 : 0) + farFromDoors(b) - farFromDoors(a) + (rng.range(-1.5, 1.5)));
  let wallDone = false;
  // (2026-12-22, docs chapter 94) a classroom: every wall without a window and every spot along it is tried, the pupils'
  // desks kept one by one (a desk in front of a door is left out, not its whole row), the spot with the most desks wins
  if (kind === 'classroom' && wallGroups) {
    let best = null;
    for (const s of sideOrder) {
      const items = wallGroups[0](rng, s.len, s.depth);
      const offs = [0, ...[0.5, 1, 1.5, 2].flatMap(v => [v, -v])].filter(v => Math.abs(v) < s.len / 2);
      for (const off of offs) {
        const gx = s.x + Math.cos(s.ry) * off, gz = s.z - Math.sin(s.ry) * off;
        const w = place(items, gx, gz, s.ry), base = w.slice(0, 2);
        if (!fits(base)) continue;
        let trial = [...base];
        for (let i = 2; i + 1 < w.length; i += 2) if (fits([w[i], w[i + 1]])) trial.push(w[i], w[i + 1]);
        while (trial.length > 2 && !doorsConnected(trial)) trial = trial.slice(0, -2);
        if (!doorsConnected(trial)) continue;
        // (windows on the pupils' left count as four more desks: the usual classroom when the seats are near enough)
        const score = trial.length + leftLit(sides.indexOf(s)) * 8;
        if (!best || score > best.score) best = { items: trial, side: sides.indexOf(s), score };
      }
      // (the first side, the best placed one, keeps the board when it seats a full class's worth)
      if (best && best.items.length >= 2 + 2 * 12 && leftLit(best.side)) break;
    }
    if (best) { commit(best.items); groups.push({ kind: 'wall', variant: 0, side: best.side, n: best.items.length }); wallDone = true; }
  }
  if (wallGroups && !wallDone) {
    const variants = rng.shuffle([...wallGroups.keys()]);
    for (const vi of variants) {
      for (const s of sideOrder) {
        const items = wallGroups[vi](rng, s.len, s.depth);
        // slide along the wall: the middle first, then 0.5 m steps either way
        const offs = [0, ...[0.5, 1, 1.5, 2, 3, 4].flatMap(v => [v, -v])].filter(v => Math.abs(v) < s.len / 2);
        for (const off of rng.chance(0.5) ? offs : [offs[0], ...offs.slice(1).reverse()]) {
          const gx = s.x + Math.cos(s.ry) * off, gz = s.z - Math.sin(s.ry) * off;
          const w = place(items, gx, gz, s.ry);
          // rows of pupils' desks may lose their last rows to keep the way: drop from the far end until it fits
          let trial = w;
          while (trial.length > 2 && !(fits(trial) && doorsConnected(trial))) trial = trial.slice(0, kind === 'classroom' ? trial.length - 2 : trial.length - 1);
          if (trial.length >= Math.min(2, w.length) && fits(trial) && doorsConnected(trial)) { commit(trial); groups.push({ kind: 'wall', variant: vi, side: sides.indexOf(s), n: trial.length }); wallDone = true; break; }
        }
        if (wallDone) break;
      }
      if (wallDone) break;
    }
  }
  // 2. the centre group: in the middle of the main block or nudged towards its far side, turned either way
  // (a kind with a wall group and no centre group of its own, a bedroom, keeps its middle free)
  const centres = CENTRE[kind] || (WALLG[kind] ? null : CENTRE.room);
  if (centres && !(kind === 'classroom' && wallDone) && W >= 3 && D >= 3) {
    const variants = rng.shuffle([...centres.keys()]);
    let done = false;
    for (const vi of variants) {
      for (const gry of rng.shuffle([0, Q])) {
        const items = centres[vi](rng, gry ? D : W, gry ? W : D);
        const cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
        // (the group's own extent: spots where it cannot fit in the main block are not tried)
        const ext = place(items, 0, 0, gry).filter(o => !flat(o)).map(o => rect(o, o.ry));
        const ex = Math.max(0, ...ext.map(r => Math.abs(r.cx) + r.hx)), ez = Math.max(0, ...ext.map(r => Math.abs(r.cz) + r.hz));
        const rx = (bx1 - bx0) / 2 - WALL - ex, rz = (bz1 - bz0) / 2 - WALL - ez;
        if (rx < 0 || rz < 0) continue;
        const spots = [];
        for (let dx = -Math.min(4, rx); dx <= Math.min(4, rx) + 1e-6; dx += 0.5) for (let dz = -Math.min(4, rz); dz <= Math.min(4, rz) + 1e-6; dz += 0.5) spots.push([cx + dx, cz + dz, Math.hypot(dx, dz) + rng.range(0, 1.2)]);
        spots.sort((a, b) => a[2] - b[2]);
        for (const [x, z] of spots) {
          const w = place(items, x, z, gry);
          if (fits(w) && doorsConnected(w)) { commit(w); groups.push({ kind: 'centre', variant: vi, turn: gry ? 1 : 0, n: w.length }); done = true; break; }
        }
        if (done) break;
      }
      if (done) break;
    }
  }
  // 3. single wall pieces: on the wall edges of every cell (not the doors' fronts), about one per cell, in turn
  // (the kind's own piece first: the one no other kind has, contents.js ROOM_KINDS mark)
  const pieces = [...(mark && !(WALLP[kind] || []).includes(mark) ? [mark] : []), ...(WALLP[kind] || WALLP.room)];
  const slots = [];
  for (const [c, r] of room.cells) {
    const [x0, z0, x1, z1] = cellBox(c, r);
    // (chapter 94: not in front of a window)
    const win = (dc, dr) => !!outside && outside(c, r, dc, dr);
    if (!mine.has(`${c},${r - 1}`) && !win(0, -1)) slots.push({ x: (x0 + x1) / 2, z: z0 + WALL, ry: 0 });
    if (!mine.has(`${c},${r + 1}`) && !win(0, 1)) slots.push({ x: (x0 + x1) / 2, z: z1 - WALL, ry: Math.PI });
    if (!mine.has(`${c - 1},${r}`) && !win(-1, 0)) slots.push({ x: x0 + WALL, z: (z0 + z1) / 2, ry: Q });
    if (!mine.has(`${c + 1},${r}`) && !win(1, 0)) slots.push({ x: x1 - WALL, z: (z0 + z1) / 2, ry: -Q });
  }
  const want = full ? Math.max(1, Math.round(room.cells.length * 1.1)) : Math.max(1, Math.round(room.cells.length * 0.6));
  let n = 0;
  for (const s of rng.shuffle(slots)) {
    if (n >= want) break;
    const k = pieces[n % pieces.length];
    const d = 0.8, f = (FOOT[k] || (() => [1, 1]))(d);
    // (the piece's back 3 cm off the wall: its footprint may sit off its own middle, a bench's seat forward of it);
    // a few spots along the 4 m of wall, the first that fits
    for (const off of rng.shuffle([0, -0.6, 0.6, -1.1, 1.1])) {
      const o = place([it(k, off, f[1] / 2 - (f[2] || 0) + 0.03, 0, d)], s.x, s.z, s.ry);
      if (k === 'painting') { if (!inKeep(o[0].x, o[0].z)) { placed.push({ ...o[0], wallAt: [s.x, s.z] }); n++; break; } continue; }
      if (fits(o) && doorsConnected(o)) { commit(o); n++; break; }
    }
  }
  return { items: placed, groups };
}

// draw one item (in a kit frame turned to the item): the type's own pieces (plans/fpsMore.js furnish) and the new ones
export function furnishItem(kk, o, theme, rng) {
  if(drawFixture(kk,o.k,theme)) return;
  const wood = theme.wood;
  switch (o.k) {
    // (2026-12-07, docs chapter 62) a pew, an altar with its cloth and candles, a glass shop case
    case 'pew': kk.solid([0, 0.23, 0], [2.2, 0.46, 0.45], shade(wood, 0.85)); kk.box([0, 0.75, -0.24], [2.2, 0.6, 0.07], shade(wood, 0.8)); return;
    case 'altar': kk.solid([0, 0.5, 0], [1.8, 1.0, 0.9], '#ece6d8'); kk.box([0, 1.02, 0], [1.9, 0.04, 0.95], theme.accent[0]); for (const s of [-1, 1]) kk.cyl([s * 0.6, 1.2, 0], [0.06, 0.32, 0.06], '#f4ecd2', { seg: 8 }); return;
    case 'showcase': kk.solid([0, 0.45, 0], [1.6, 0.9, (o.d || 0.8) * 0.7], shade(wood, 0.9)); kk.box([0, 1.0, 0], [1.5, 0.2, (o.d || 0.8) * 0.6], '#cfe3ea', { m: 'glass' }); return;
    // (chapter 94) a shoe locker (下駄箱): a tall cabinet of small open boxes, a pair of shoes in some
    case 'getabako': {
      kk.solid([0, 0.9, 0], [1.8, 1.8, 0.42], shade(wood, 0.95));
      for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) {
        const x = -0.75 + c * 0.3, y = 0.22 + r * 0.33;
        kk.box([x, y, 0.2], [0.26, 0.27, 0.03], shade(wood, 0.7));
        if ((r * 7 + c * 3) % 4 === 0) kk.box([x, y - 0.08, 0.17], [0.2, 0.08, 0.06], ['#f4f4f0', '#2f3a58', '#c84a3a'][(r + c) % 3]);
      }
      return;
    }
    case 'chair': kk.solid([0, 0.24, 0], [0.45, 0.48, 0.45], shade(wood, 0.9)); kk.box([0, 0.78, -0.2], [0.45, 0.56, 0.06], shade(wood, 0.85)); return;
    case 'stool': kk.solid([0, 0.24, 0], [0.45, 0.48, 0.45], shade(wood, 0.95)); return;
    case 'studentdesk': kk.solid([0, 0.36, 0], [0.7, 0.72, 0.5], shade(wood, 1.05)); kk.box([0, 0.73, 0], [0.72, 0.03, 0.52], '#d8cdb4'); return;
    case 'nightstand': kk.solid([0, 0.28, 0], [0.45, 0.56, 0.4], shade(wood, 0.8)); kk.cyl([0, 0.72, 0], [0.22, 0.32, 0.22], theme.mood === 'night' ? theme.glow : '#f1e3b8', theme.mood === 'night' ? { m: 'glow', seg: 10 } : { seg: 10 }); return;
    case 'table24': kk.solid([0, 0.38, 0], [2.4, 0.76, 0.9], wood); return;
    case 'table32': kk.solid([0, 0.38, 0], [3.2, 0.76, 1.2], wood); kk.box([0, 0.78, 0], [2.6, 0.02, 0.4], theme.accent[0]); return;
    case 'lowtable': kk.solid([0, 0.22, 0], [1.2, 0.44, 0.6], shade(wood, 0.85)); return;
    case 'rug': kk.box([0, 0.02, 0], [o.w, 0.02, o.dd], theme.accent[1] || theme.accent[0]).pat = 0; return;
    case 'runner': kk.box([0, 0.02, 0], [o.w, 0.02, o.dd], '#8a2a32').pat = 0; return;
    case 'painting': kk.box([0, 1.6, -0.03], [1.2, 0.85, 0.05], shade(wood, 0.6)); kk.box([0, 1.6, 0], [1.0, 0.68, 0.03], ['#6f8fb0', '#b0805a', '#7a9a5e'][Math.floor(Math.abs(o.x * 7 + o.z * 3)) % 3]); return;
    case 'plinth': kk.solid([0, 0.5, 0], [0.7, 1.0, 0.7], '#e8e4dc'); kk.part('sphere', [0, 1.28, 0], [0.45, 0.55, 0.45], theme.accent[0]); return;
    case 'throne': kk.solid([0, 0.5, 0.1], [1.3, 1.0, 0.9], '#8a2a32'); kk.box([0, 1.5, -0.4], [1.3, 2.0, 0.2], '#c9a24a'); kk.box([0, 0.08, 0.6], [1.8, 0.16, 0.6], '#c9a24a'); return;
    case 'pillar': kk.solid([0, 1.45, 0], [0.7, 2.9, 0.7], shade(theme.wall[0], 0.9)); return;
    case 'tub': kk.solid([0, 0.3, 0], [1.9, 0.6, 1.0], '#eef2f2'); kk.box([0, 0.55, 0], [1.6, 0.06, 0.7], '#8fc4d8', { m: 'water', shadow: false }); return;
    case 'machine': kk.solid([0, 0.9, 0], [2.2, 1.8, 1.6], '#6d7468'); kk.cyl([0.5, 2.2, 0], [0.3, 0.8, 0.3], '#b07a3a', { seg: 10 }); kk.box([-0.6, 1.2, 0.81], [0.6, 0.5, 0.03], '#3a4a58'); return;
    default: furnish(kk, o.k, theme, rng, o.d || 0.8);
  }
}
