// (2026-12-04, docs chapter 61 stage 1) Buildings that are a corridor with rooms along it (school, hospital, inn,
// office: buildingRules.js layout 'spine'). On the same 16 x 11 grid of 4 m cells as floorGraph.js:
//   1. the room list: the kind's must rooms (always), the asked rooms (the order form's names and counts), then the
//      kind's other rooms by chance (seed + press)
//   2. the corridor: a straight line with rooms on one side (line1) or both (line2), an L, a T or a U (each arm a
//      straight corridor with rooms on both sides), its lengths from the rooms' total width
//   3. the entrance on the front (the side the start faces in from), in the middle or at an end; the rooms that open
//      into another (受付・待合室 into the entrance, 校長室 into 職員室) beside it; the rest along the corridor in order
//   4. doors: every room one door onto the corridor (the hall two), a room with `next` one more into that room (a dead
//      end only that one)
// Returns the same plan as floorGraph.js layoutGraph (rooms with 4 m cells, doors on cell edges, the outline), so
// plans/indoorGraph.js builds walls, windows, floors and furniture the same way. No coordinates come from the AI.
import { createRng, hashString } from './rng.js';
import { BUILDING_RULES } from './buildingRules.js';
import { GRID_COLS, GRID_ROWS } from './floorGraph.js';
import { HALL_KINDS } from './contents.js';

const rulesFor = (building,contents) => {
  const base=BUILDING_RULES[building],kind=contents?.hall;
  return base&&HALL_KINDS[kind]?{...base,hall:{...base.hall,kind,name:HALL_KINDS[kind]}}:base;
};

const key = (c, r) => `${c},${r}`;
// (2026-12-22, docs chapter 94) rooms asked by name that go to the corridor's ends like the kind's special rooms
const SPECIAL_NAMES = /音楽室|理科室|美術室|図書室|図書館|家庭科室|視聴覚室|コンピューター室|パソコン室|技術室/;
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// the rooms of one build (no places yet)
export function spineRooms({ building, contents = null, rng }) {
  const R = rulesFor(building,contents);
  const list = [];
  const push = (t, asked = false) => list.push({ name: t.name, kind: t.kind, w: t.w, next: t.next || null, dead: !!t.dead, special: !!t.special, asked, must: true });
  const askedRooms = (contents?.floorplan?.rooms?.length >= 2 ? contents.floorplan.rooms.slice(1).filter(x => x.kind !== 'corridor' && x.kind !== 'hall').map(x => ({ name: x.name, kind: x.kind, count: 1, dead: !!x.dead })) : [])
    .concat((contents?.rooms || []).filter(x => x.kind !== 'room' || x.count).map(x => ({ name: x.name, kind: x.kind, count: x.count || 1 })));
  const askedCount = t => askedRooms.filter(a => a.name === t.name || (!a.name && a.kind === t.kind)).reduce((s, a) => s + Math.max(1, Math.min(12, a.count)), 0);
  for (const t of R.must) {
    // (a number asked wins; a room named without a number still comes as many as the kind has: 「病室と待合室」)
    const n = askedCount(t) > 1 ? askedCount(t) : rng.int(...(t.n || [1, 1]));
    const named=askedRooms.find(a=>a.name===t.name);
    for (let i = 0; i < n; i++) push(named?{...t,kind:named.kind}:t, askedCount(t) > 0);
  }
  // asked rooms the kind does not know (「美術室」 asked in a school that drew no art room ...)
  for (const a of askedRooms) {
    if (R.must.some(t => t.name === a.name || (!a.name && t.kind === a.kind)) || a.name === R.entrance.name || a.name === R.hall.name) continue;
    const own = R.rooms.find(t => t.name === a.name);
    for (let i = 0; i < Math.max(1, Math.min(6, a.count)); i++) push(own ? {...own,kind:a.kind} : { name: a.name || '部屋', kind: a.kind, w: 2, dead: a.dead, special: SPECIAL_NAMES.test(a.name || '') }, true);
  }
  for (const t of R.rooms) {
    if (list.some(x => x.name === t.name)) continue;
    if (!rng.chance(t.p ?? 1)) continue;
    for (let i = 0; i < rng.int(...(t.n || [1, 1])); i++) list.push({ name: t.name, kind: t.kind, w: t.w, next: t.next || null, dead: !!t.dead, special: !!t.special, asked: false, must: false });
  }
  // the order along the corridor: the must rooms of one name together, the others shuffled in between
  const groups = [];
  for (const x of list) { const g = groups.find(gg => gg[0].name === x.name); if (g) g.push(x); else groups.push([x]); }
  const order = rng.shuffle(groups.filter(g => !g[0].next)).flat();
  // rooms that open into another stand next to it (inserted after it)
  for (const x of groups.filter(g => g[0].next).flat()) { const i = order.findIndex(o => o.name === x.next); if (i >= 0) order.splice(i + 1, 0, x); else order.unshift(x); }
  return order;
}

// one try of one shape. `sides`: which sides of the main arm take rooms (line1: the back only)
const GROUND = /職員室|校長室|保健室|受付|待合|帳場|ロビー|ナース|診察|玄関|事務室|食堂|台所|居間|大浴場/;
const rank = x => (x.role === 'stairs' ? 0 : x.next ? 1 : GROUND.test(x.name) ? 2 : x.role === 'hall' ? 3 : 4);
// `fixed` (2026-12-04, docs chapter 61 stage 3): the building is given from outside (a school seen from its grounds):
// { cells: Set of its 4 m cells, arms: its corridors, entrance: the entrance's cells (behind the front door) }; rooms
// that do not fit are left for the floors above, and every cell left over is given to a room (the walls are the facade)
function tryShape(R, rooms, shape, rng, entrancePos, wide, stairsN = 0, fixed = null) {
  const owner = new Map(); // cell -> index in out (corridor = 0)
  const inGrid = (c, r) => (fixed ? fixed.cells.has(key(c, r)) : c >= 0 && r >= 0 && c < GRID_COLS && r < GRID_ROWS);
  const free = (c, r) => inGrid(c, r) && !owner.has(key(c, r));
  const D = 2;
  const width = x => (x.kind === 'classroom' || x.kind === 'ward' || x.kind === 'bedroom' ? Math.max(x.w, wide) : x.w);
  const total = rooms.reduce((s, x) => s + width(x), 0) + R.hall.w + R.entrance.w;
  // the arms: [{ cells: [[c, r]...], normals: [[dc, dr]...] }]
  const arms = [];
  const hArm = (r, c0, c1, normals) => { const cells = []; for (let c = c0; c <= c1; c++) cells.push([c, r]); arms.push({ cells, normals, dir: [1, 0] }); };
  const vArm = (c, r0, r1, normals) => { const cells = []; for (let r = r0; r <= r1; r++) cells.push([c, r]); arms.push({ cells, normals, dir: [0, 1] }); };
  const fit = (n, max) => Math.max(4, Math.min(max, n));
  if (fixed) for (const a of fixed.arms) arms.push({ cells: a.cells.map(x => [...x]), normals: a.normals, dir: a.dir, depth: a.depth, special: !!a.special });
  else if (shape === 'line2' || shape === 'line1') {
    const two = shape === 'line2';
    const len = fit(Math.ceil(total / (two ? 2 : 1)) + rng.int(0, 2), GRID_COLS);
    const c0 = Math.floor((GRID_COLS - len) / 2);
    const r = two ? rng.int(3, 5) : rng.int(5, 7);
    hArm(r, c0, c0 + len - 1, two ? [[0, -1], [0, 1]] : [[0, -1]]);
  } else {
    // a back arm (row ra) and one or two arms down to the front; rooms on both sides of each
    // (the rooms shared out over the arms: each arm about its share, both sides)
    const legs = shape === 'U' ? 2 : 1;
    const ra = 2;
    const share = total / (legs + 1);
    const legLen = Math.max(3, Math.min(GRID_ROWS - 1 - D - ra - 1, Math.ceil(share / 2) + rng.int(0, 1)));
    const down = ra + legLen;
    const backLen = fit(Math.ceil(share / 2) + 2 * legs + rng.int(0, 1), GRID_COLS);
    const c0 = Math.floor((GRID_COLS - backLen) / 2), c1 = c0 + backLen - 1;
    hArm(ra, c0, c1, [[0, -1], [0, 1]]);
    const legCols = shape === 'U' ? [c0, c1] : shape === 'T' ? [Math.floor((c0 + c1) / 2)] : [rng.chance(0.5) ? c0 : c1];
    for (const c of legCols) vArm(c, ra + 1, down, [[-1, 0], [1, 0]]);
  }
  const corridor = { name: '廊下', kind: 'corridor', role: 'corridor', dead: false, cells: [] };
  const out = [corridor];
  for (const a of arms) for (const [c, r] of a.cells) if (!owner.has(key(c, r))) { owner.set(key(c, r), 0); corridor.cells.push([c, r]); }
  const take = (room, cells) => { const i = out.length; out.push({ ...room, cells }); for (const [c, r] of cells) owner.set(key(c, r), i); return i; };
  // a rectangle beside an arm: corridor cells i..i+w-1, depth d on side `n`
  const slot = (a, n, i, w, d) => {
    if (i < 0 || i + w > a.cells.length) return null;
    const cells = [];
    for (let j = 0; j < w; j++) for (let k = 1; k <= d; k++) { const [c, r] = a.cells[i + j]; const cc = c + n[0] * k, rr = r + n[1] * k; if (!free(cc, rr)) return null; cells.push([cc, rr]); }
    return cells;
  };
  // (2026-12-22, docs chapter 94) a room at the end of an arm, across the corridor's end (突き当たり): w cells across, d
  // deep along the arm's line, the cell next to the corridor's last cell first (its door is the corridor's end)
  const endSlot = (a, far, w, d) => {
    if (!a.cells.length || a.normals.length === 0) return null;
    const [ec, er] = far ? a.cells[a.cells.length - 1] : a.cells[0];
    const out = far ? a.dir : [-a.dir[0], -a.dir[1]], side = [Math.abs(a.dir[1]), Math.abs(a.dir[0])];
    const cells = [];
    for (let k = 1; k <= d; k++) for (let j = 0; j < w; j++) { const t = j - Math.floor((w - 1) / 2); const cc = ec + out[0] * k + side[0] * t, rr = er + out[1] * k + side[1] * t; if (!free(cc, rr)) return null; cells.push([cc, rr]); }
    // (the near cell straight on from the corridor first: the door goes there)
    const front = cells.findIndex(([cc, rr]) => cc === ec + out[0] && rr === er + out[1]);
    if (front > 0) cells.unshift(...cells.splice(front, 1));
    return cells;
  };
  // the entrance: on the front side (+row) of an arm, the frontmost place; in the middle or at an end (the knob)
  const ents = [];
  arms.forEach(a => { for (let i = 0; i < a.cells.length; i++) { const s = a.dir[0] ? slot(a, [0, 1], i, R.entrance.w, 1) : (i === a.cells.length - 1 ? (() => { const [c, r] = a.cells[i]; const cells = []; for (let j = 0; j < R.entrance.w; j++) { const cc = c - Math.floor((R.entrance.w - 1) / 2) + j; if (!free(cc, r + 1)) return null; cells.push([cc, r + 1]); } return cells; })() : null); if (s) ents.push({ a, i, cells: s, front: Math.max(...s.map(x => x[1])), mid: Math.abs(i + R.entrance.w / 2 - a.cells.length / 2) }); } });
  if (fixed) ents.splice(0, ents.length, { a: arms[0], i: 0, cells: fixed.entrance, front: 0, mid: 0 });
  if (!ents.length) return null;
  const frontMost = Math.max(...ents.map(e => e.front));
  const fronts = ents.filter(e => e.front === frontMost);
  const ent = entrancePos === 'middle' ? fronts.sort((p, q) => p.mid - q.mid)[0] : rng.pick([fronts[0], fronts[fronts.length - 1]]);
  const entI = take({ ...R.entrance, role: 'entrance', dead: false, asked: false }, ent.cells);
  // the rest: each room the first slot in reading order (arms in order, the sides in order, along the arm), a room with
  // `next` the slot touching that room; the hall like a room. A room that finds no slot is left out (must rooms make
  // the try fail).
  const sideOrder = rng.chance(0.5) ? 0 : 1;
  const queue = [{ ...R.hall, role: 'hall', must: !fixed }, ...rooms.map(x => ({ ...x, role: 'room', must: x.must && !fixed }))];
  // (the hall near the entrance when it opens into it, else somewhere along the corridor)
  if (!R.hall.next) { const h = queue.shift(); queue.splice(rng.int(0, Math.min(queue.length, 4)), 0, h); }
  // (2026-12-04, stage 2) the stairs of a building with upper floors: one cell along the corridor, two deep (a
  // switchback flight per storey), early in the row; a second one last (the far end), when the knob asks for two
  const stair = { name: '階段', kind: 'stairs', role: 'stairs', w: 1, dead: true, must: true };
  if (stairsN >= 1) queue.splice(fixed ? 0 : rng.int(1, Math.min(queue.length, 3)), 0, { ...stair });
  // (a given building: the stairs first, then the rooms that belong downstairs; the rest fill what is left, and what
  // does not fit goes up)
  if (fixed) queue.sort((p, q) => rank(p) - rank(q));
  if (stairsN >= 2) queue.push({ ...stair });
  const placed = [];
  const touches = (cells, idx) => cells.some(([c, r]) => N4.some(([dc, dr]) => owner.get(key(c + dc, r + dr)) === idx));
  for (const x of queue) {
    const w = width(x);
    let best = null;
    const partner = x.next ? out.findIndex(o => o.name === x.next) : -1;
    // (round the arms: each room starts at the next arm, so an L or a U has rooms on every arm)
    const start = arms.length > 1 && !x.next ? (x.role === 'stairs' && placed.some(i => out[i].role === 'stairs') ? arms.length - 1 : placed.length % arms.length) : 0;
    // (chapter 94) a special room (図書室・音楽室 …): the block behind (an arm marked special) or an arm's end first; the
    // other rooms keep to the ordinary arms while they have room
    const armOrder = arms.map((_, k) => arms[(start + k) % arms.length]).sort((p, q) => (x.special ? (q.special ? 1 : 0) - (p.special ? 1 : 0) : (p.special ? 1 : 0) - (q.special ? 1 : 0)));
    if (x.special && !best) for (const a of armOrder) {
      if (a.special) break;
      for (const far of rng.shuffle([true, false])) { const cells = endSlot(a, far, Math.min(w, 2), a.depth || D); if (cells) { best = cells; break; } }
      if (best) break;
    }
    for (let k = 0; k < arms.length && !best; k++) {
      const a = armOrder[k];
      const ns = a.normals.length === 2 && sideOrder ? [a.normals[1], a.normals[0]] : a.normals;
      for (const n of ns) {
        // (a second stairs from the far end of the corridor)
        const back = x.role === 'stairs' && placed.some(j => out[j].role === 'stairs');
        // (chapter 94: a special room from the arm's ends inwards)
        const fromEnds = x.special && !a.special;
        for (let ii = 0; ii + w <= a.cells.length; ii++) {
          const i = back ? a.cells.length - w - ii : fromEnds ? (ii % 2 ? a.cells.length - w - (ii >> 1) : ii >> 1) : ii;
          // (a room of width w on a short arm end may be narrower: try w, then w - 1 for the wide rooms)
          const cells = slot(a, n, i, w, x.role === 'stairs' ? 2 : a.depth || D);
          if (!cells) continue;
          if (partner >= 0 && !touches(cells, partner)) continue;
          best = cells; break;
        }
        if (best) break;
      }
    }
    // a room that opens into another (受付・待合室 into the entrance) and found no slot on the corridor beside it: any
    // free rectangle touching that room (w x 2, 2 x w, w x 1, 1 x w), one touching the corridor first
    if (!best && partner >= 0) {
      const cands = [];
      const [gc0, gc1, gr0, gr1] = fixed ? (() => { const cs = [...fixed.cells].map(k => k.split(',').map(Number)); return [Math.min(...cs.map(x => x[0])), Math.max(...cs.map(x => x[0])), Math.min(...cs.map(x => x[1])), Math.max(...cs.map(x => x[1]))]; })() : [0, GRID_COLS - 1, 0, GRID_ROWS - 1];
      for (const [W, H] of [[w, D], [D, w], [w, 1], [1, w]]) for (let c = gc0; c + W <= gc1 + 1; c++) for (let r = gr0; r + H <= gr1 + 1; r++) {
        const cells = [];
        for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) cells.push([c + i, r + j]);
        if (cells.every(([cc, rr]) => free(cc, rr)) && touches(cells, partner)) cands.push({ cells, s: (touches(cells, 0) ? 0 : 10) + (W * H < w * D ? 3 : 0) + rng.range(0, 1) });
      }
      if (cands.length) best = cands.sort((p, q) => p.s - q.s)[0].cells;
    }
    if (!best && x.next) { // no slot beside its partner: anywhere on the corridor
      for (const a of arms) { for (const n of a.normals) { for (let i = 0; i + w <= a.cells.length && !best; i++) best = slot(a, n, i, w, a.depth || D); if (best) break; } if (best) break; }
    }
    // (stairs: exactly one cell along the corridor and two deep, so the flights fit)
    if (!best && x.role === 'stairs') return null;
    if (!best && fixed) { fixed.left.push(x); continue; }
    if (!best && w > 1) for (const a of arms) { for (const n of a.normals) { for (let i = 0; i + w - 1 <= a.cells.length && !best; i++) best = slot(a, n, i, w - 1, a.depth || D); if (best) break; } if (best) break; }
    if (!best) { if (x.must) return null; continue; }
    placed.push(take({ name: x.name, kind: x.kind, role: x.role, dead: x.dead, asked: !!x.asked, next: x.next, special: !!x.special }, best));
  }
  if (fixed) { fillLeft(out, owner, fixed.cells, take); return { out, owner, entI, arms }; }
  // the corridor's ends with nothing beside them are cut back (not past the entrance or an arm's joint)
  const used = new Set();
  for (let i = 1; i < out.length; i++) for (const [c, r] of out[i].cells) for (const [dc, dr] of N4) if (owner.get(key(c + dc, r + dr)) === 0) used.add(key(c + dc, r + dr));
  for (const a of arms) {
    const ok = ([c, r]) => used.has(key(c, r)) || arms.some(b => b !== a && b.cells.some(([x, y]) => Math.abs(x - c) + Math.abs(y - r) <= 1));
    for (const end of [0, 1]) {
      const cells = end ? [...a.cells].reverse() : a.cells;
      for (const cell of cells) { if (ok(cell)) break; owner.delete(key(...cell)); corridor.cells = corridor.cells.filter(([x, y]) => x !== cell[0] || y !== cell[1]); }
    }
  }
  return { out, owner, entI, arms };
}

export function layoutSpine({ building, contents = null, rng, vary = 0, first = null, floors = 1, basement = 0, roof = false }) {
  const R = rulesFor(building,contents);
  const rooms = spineRooms({ building, contents, rng });
  // the knobs: the first build draws them; each press of 「別の配置で作る」 takes the first build's + the press number
  // (the corridor's shape goes round the kind's shapes, the entrance and the room width alternate)
  const shapes = [...new Set(R.knobs.shapes)];
  const fr = first?.rules ? String(first.rules) : '';
  const firstShape = /spine:(\w+)/.exec(fr)?.[1], firstEnt = /entrance:(\w+)/.exec(fr)?.[1], firstWide = Number(/wide:(\d)/.exec(fr)?.[1]);
  const press = vary && firstShape && shapes.includes(firstShape);
  const shape0 = press ? shapes[(shapes.indexOf(firstShape) + vary) % shapes.length] : rng.pick(R.knobs.shapes);
  const entrancePos = press && firstEnt ? R.knobs.entrance[(R.knobs.entrance.indexOf(firstEnt) + vary) % R.knobs.entrance.length] : rng.pick(R.knobs.entrance);
  const widths = [...new Set(R.knobs.width)];
  const wide = press && firstWide ? widths[(widths.indexOf(firstWide) + Math.floor(vary / 2)) % widths.length] : rng.pick(R.knobs.width);
  // the stairs: one, or two when the building has upper floors and the knob says so (a long corridor)
  // (2026-12-09, docs chapter 69) a basement asked for needs the stairs too, also in a building of one storey
  const stairsN = floors > 1 ? (rng.chance(0.35) ? 2 : 1) : basement || roof ? 1 : 0;
  let res = null, shape = shape0, attempt = 0, dropped = 0;
  let list = rooms;
  for (; attempt < 30 && !res; attempt++) {
    const tr = createRng(hashString(`spine|${rng.int(0, 1e9)}|${attempt}`));
    // (the knob's shape is kept while rooms are dropped to fit it; only then another shape)
    shape = attempt < 16 ? shape0 : tr.pick(R.knobs.shapes);
    res = tryShape(R, list, shape, tr, entrancePos, attempt < 8 ? wide : 2, attempt < 12 ? stairsN : Math.min(1, stairsN));
    // (every 4 failed tries, one optional room fewer, then one repeated must room fewer)
    if (!res && attempt % 3 === 2) {
      const opt = list.findLastIndex(x => !x.must);
      if (opt >= 0) { list = list.filter((_, i) => i !== opt); dropped++; } else {
        const many = list.findLastIndex((x, i) => !x.asked && list.filter(y => y.name === x.name).length > 1 && i >= 0);
        if (many >= 0) { list = list.filter((_, i) => i !== many); dropped++; }
      }
    }
  }
  if (!res) return null;
  return finishSpine({ R, res, building, floors, rng, contents, shape, attempt, basement, rules: [`spine:${shape}`, `entrance:${entrancePos}`, `wide:${wide}`, ...(dropped ? [`dropped:${dropped}`] : [])] });
}

// the doors, the names, the stairs and the floors above of a ground floor laid out (layoutSpine, layoutSpineIn)
function finishSpine({ R, res, building, floors, rng, contents, shape, attempt = 0, rules, extraUp = [], outDoor = null, basement = 0 }) {
  const { out, owner } = res;
  // the rooms' names unique (教室1, 教室2 ...)
  const count = new Map(), seen = new Map();
  for (const x of out) count.set(x.name, (count.get(x.name) || 0) + 1);
  for (const x of out) if (count.get(x.name) > 1) { const k = (seen.get(x.name) || 0) + 1; seen.set(x.name, k); x.name = `${x.name}${k}`; }
  // doors: on the edge between two cells of the two rooms, the middle one of the shared wall
  const at = new Map();
  out.forEach((x, i) => x.cells.forEach(([c, r]) => at.set(key(c, r), i)));
  const shared = (a, b) => {
    const e = [];
    for (const [c, r] of out[a].cells) for (const [dc, dr] of N4) if (at.get(key(c + dc, r + dr)) === b) e.push(dc === 1 ? { c, r, dir: 'e' } : dc === -1 ? { c: c - 1, r, dir: 'e' } : dr === 1 ? { c, r, dir: 's' } : { c, r: r - 1, dir: 's' });
    return e.sort((p, q) => p.c - q.c || p.r - q.r);
  };
  const doors = [], doorKeys = new Set();
  const add = d => { const k = `${d.c},${d.r},${d.dir}`; if (!doorKeys.has(k)) { doorKeys.add(k); doors.push(d); } };
  const stairDoor = x => { const [[c, r], [fc, fr]] = x.cells; const dc = c - fc, dr = r - fr; return dc === 1 ? { c, r, dir: 'e' } : dc === -1 ? { c: c - 1, r, dir: 'e' } : dr === 1 ? { c, r, dir: 's' } : { c, r: r - 1, dir: 's' }; };
  out.forEach((x, i) => {
    if (i === 0) return;
    if (x.role === 'stairs') { add(stairDoor(x)); return; }
    const partner = x.next ? out.findIndex(o => o.name.replace(/[0-9]+$/, '') === x.next) : -1;
    const toP = partner >= 0 ? shared(i, partner) : [];
    if (toP.length) add(toP[Math.floor(toP.length / 2)]);
    if (x.dead && toP.length) return;
    const toC = shared(i, 0);
    if (!toC.length) { if (!toP.length) { const any = out.findIndex((o, j) => j !== i && shared(i, j).length); if (any >= 0) add(shared(i, any)[0]); } return; }
    if (x.role === 'hall' && toC.length >= 2) { add(toC[0]); add(toC[toC.length - 1]); } else add(toC[Math.floor(toC.length / 2)]);
  });
  // the hall has two ways in (the editor's check closes one): one more door to a room beside it that is not a dead end
  {
    const h = out.findIndex(x => x.role === 'hall');
    const hallDoors = () => doors.filter(d => { const a = at.get(key(d.c, d.r)), b = d.dir === 'e' ? at.get(key(d.c + 1, d.r)) : at.get(key(d.c, d.r + 1)); return (a === h) !== (b === h); }).length;
    for (let j = 0; h >= 0 && hallDoors() < 2 && j < out.length; j++) { if (j === h || out[j].dead) continue; const e = shared(h, j); if (e.length && !doors.some(d => e.some(f => f.c === d.c && f.r === d.r && f.dir === d.dir))) add(e[Math.floor(e.length / 2)]); }
  }
  const cs = [...at.keys()].map(k => k.split(',').map(Number));
  const c0 = Math.min(...cs.map(x => x[0])), c1 = Math.max(...cs.map(x => x[0])), r0 = Math.min(...cs.map(x => x[1])), r1 = Math.max(...cs.map(x => x[1]));
  const mask = new Set(at.keys());
  // every room reached from the entrance (doors only)
  const adj = out.map(() => []);
  for (const d of doors) { const a = at.get(key(d.c, d.r)), b = d.dir === 'e' ? at.get(key(d.c + 1, d.r)) : at.get(key(d.c, d.r + 1)); if (a !== undefined && b !== undefined) { adj[a].push(b); adj[b].push(a); } }
  const seenR = new Set([res.entI]); const q = [res.entI];
  for (let h = 0; h < q.length; h++) for (const j of adj[q[h]]) if (!seenR.has(j)) { seenR.add(j); q.push(j); }
  const rooms2 = out.map(x => ({ name: x.name, kind: x.kind, role: x.role, dead: x.dead, asked: !!x.asked, cells: x.cells, floor: 0 }));
  void owner;
  // the stairs: near cell (on the corridor) and far cell, the same on every floor
  // (a stairs room's cells are [near, far] as its slot was taken: the near one beside the corridor it came from)
  const stairs = rooms2.filter(x => x.role === 'stairs').map(x => {
    const [near, far] = x.cells;
    return { name: x.name, near, far, dir: [far[0] - near[0], far[1] - near[1]] };
  });
  const upper = [];
  for (let f = 1; f < floors && stairs.length; f++) upper.push(upperFloor(R, rooms2, at, f, createRng(hashString(`upper|${f}|${rng.int(0, 1e9)}`)), shared, f === 1 ? extraUp : []));
  // (2026-12-09, docs chapter 69) the floors under the ground: the same corridor and stairs, the kind's cellar rooms
  const lower = basementFloors({ R, building, ground: rooms2, at, stairs, basement, rng });
  return {
    floors: 1 + upper.length, upper, stairs, ...(lower.length ? { lower, basement: lower.length } : {}),
    rooms: rooms2, doors, at, outline: { mask, garden: new Set(), c0, r0, cols: c1 - c0 + 1, rows: r1 - r0 + 1 }, shape, symmetric: false, hallSafe: true,
    missing: [], failed: rooms2.length - seenR.size, loops: 0, balance: 1, rules, ...(outDoor ? { outDoor } : {}), from: contents?.floorplan?.rooms?.length >= 2 ? 'ai' : 'local', building, attempt,
  };
}

// (2026-12-04, docs chapter 61 stage 2) an upper floor: the ground floor's corridor and stairs in the same cells, every
// other room's cells again (two side by side on the corridor joined now and then: a bigger room), named from the kind's
// upper list: its must rooms, one to three extras, the rest the fill room (教室・病室・客室・事務室). Each room one door
// onto the corridor (the middle of the shared wall), the stairs the same door as below.
// `hub` (stage 3): the ground floor room whose cells are the upper floor's corridor (the corridor of a spine building; the
// hall of a house, upstairs its landing)
function upperFloor(R, ground, at0, f, rng, shared0, extraUp = [], hub = 0) {
  const U = R.upper || { fill: { name: '部屋', kind: 'room', w: 2 }, extras: [] };
  // (a house's other corridors stay corridors upstairs, so every room up there is still joined)
  const corridorsUp = ground.filter((x, i) => i !== hub && x.role === 'corridor').map(x => ({ name: '廊下', kind: 'corridor', role: 'corridor', dead: false, asked: false, cells: [...x.cells], floor: f }));
  const slots = ground.map((x, i) => ({ i, x })).filter(({ x, i }) => i !== hub && x.role !== 'corridor' && x.role !== 'stairs' && x.role !== 'garden').map(({ i, x }) => ({ cells: [...x.cells], from: [i] }));
  // joins: two neighbouring slots both on the corridor, each 2 cells or less along it (a music room, a big ward ...)
  const onCorr = sl => sl.cells.some(([c, r]) => N4.some(([dc, dr]) => at0.get(key(c + dc, r + dr)) === hub));
  for (let k = 0; k < slots.length; k++) for (let j = k + 1; j < slots.length; j++) {
    const a = slots[k], b = slots[j];
    // (two narrow ones, one cell along the corridor each, are joined most times: a room 8 m wide)
    if (!a || !b || a.cells.length > 4 || b.cells.length > 4 || !onCorr(a) || !onCorr(b) || !rng.chance(a.cells.length <= 2 && b.cells.length <= 2 ? 0.85 : 0.22)) continue;
    const bs = new Set(b.cells.map(([c, r]) => key(c, r)));
    if (!a.cells.some(([c, r]) => N4.some(([dc, dr]) => bs.has(key(c + dc, r + dr))))) continue;
    a.cells.push(...b.cells); a.from.push(...b.from); slots[j] = null;
  }
  const list = slots.filter(Boolean);
  // (the rooms that did not fit downstairs first: 職員室 of a narrow school goes up)
  // (the named rooms take at most 2 in 5 of the slots: the fill room (教室・病室・客室) stays the most)
  const nSlots = slots.filter(Boolean).length;
  const capNames = Math.max(1, Math.min(Math.floor(nSlots * 0.4), nSlots - 3));
  const names = [...extraUp.filter(x => x.role !== 'hall' && x.kind !== (U.fill || {}).kind).map(x => ({ name: x.name, kind: x.kind, w: x.w })), ...(U.must || []), ...rng.shuffle(U.extras).slice(0, rng.int(1, Math.min(3, U.extras.length)))];
  names.splice(capNames);
  // (the big slots take the fill rooms and the extras that are wide; the small ones the small extras)
  // (2026-12-22, docs chapter 94) a school's named rooms upstairs (音楽室・理科室 …) at the far ends, the classrooms between
  const mid = (() => { const cs = ground[hub].cells; return [cs.reduce((t, x) => t + x[0], 0) / cs.length, cs.reduce((t, x) => t + x[1], 0) / cs.length]; })();
  const far = sl => Math.max(...sl.cells.map(([c, r]) => Math.hypot(c - mid[0], r - mid[1])));
  const order = U.endsFirst ? rng.shuffle(list).map(sl => [sl, far(sl) + rng.range(0, 1.5)]).sort((p, q) => q[1] - p[1]).map(p => p[0]) : rng.shuffle(list);
  const rooms = [{ ...ground[hub], ...(ground[hub].role !== 'corridor' ? { name: 'ホール', kind: 'corridor', role: 'corridor', dead: false } : {}), cells: [...ground[hub].cells], floor: f }];
  for (const x of ground) if (x.role === 'stairs') rooms.push({ ...x, cells: [...x.cells], floor: f });
  rooms.push(...corridorsUp);
  for (const sl of order) {
    const big = sl.cells.length >= 4;
    let t = names.findIndex(n => (n.w >= 2) === big);
    if (t < 0 && !big) t = names.findIndex(n => n.w === 1);
    const pick = t >= 0 ? names.splice(t, 1)[0] : big ? U.fill : (U.extras.find(e => e.w === 1) || U.fill);
    rooms.push({ name: pick.name, kind: pick.kind, role: 'room', dead: false, asked: false, cells: sl.cells, floor: f });
  }
  const count = new Map(), seen = new Map();
  for (const x of rooms) count.set(x.name, (count.get(x.name) || 0) + 1);
  for (const x of rooms) if (count.get(x.name) > 1 && x.role !== 'stairs') { const k = (seen.get(x.name) || 0) + 1; seen.set(x.name, k); x.name = `${x.name}${k}`; }
  const at = new Map();
  rooms.forEach((x, i) => x.cells.forEach(([c, r]) => at.set(key(c, r), i)));
  const shared = (a, b) => {
    const e = [];
    for (const [c, r] of rooms[a].cells) for (const [dc, dr] of N4) if (at.get(key(c + dc, r + dr)) === b) e.push(dc === 1 ? { c, r, dir: 'e' } : dc === -1 ? { c: c - 1, r, dir: 'e' } : dr === 1 ? { c, r, dir: 's' } : { c, r: r - 1, dir: 's' });
    return e.sort((p, q) => p.c - q.c || p.r - q.r);
  };
  void shared0;
  const doors = [], keys = new Set();
  const add = d => { const k2 = `${d.c},${d.r},${d.dir}`; if (!keys.has(k2)) { keys.add(k2); doors.push(d); } };
  // doors: the stairs as below; every room onto the landing or corridor, else (round by round) into a room beside it that
  // is joined already
  const joined = new Set([0]);
  rooms.forEach((x, i) => {
    if (x.role !== 'stairs') return;
    const [[c, r], [fc, fr]] = x.cells; const dc = c - fc, dr = r - fr; add(dc === 1 ? { c, r, dir: 'e' } : dc === -1 ? { c: c - 1, r, dir: 'e' } : dr === 1 ? { c, r, dir: 's' } : { c, r: r - 1, dir: 's' }); joined.add(i);
  });
  rooms.forEach((x, i) => { if (!joined.has(i)) { const e = shared(i, 0); if (e.length) { add(e[Math.floor(e.length / 2)]); joined.add(i); } } });
  for (let round = 0; round < rooms.length && joined.size < rooms.length; round++) rooms.forEach((x, i) => {
    if (joined.has(i)) return;
    const j = [...joined].find(jj => rooms[jj].role !== 'stairs' && shared(i, jj).length);
    if (j !== undefined) { add(shared(i, j)[0]); joined.add(i); }
  });
  return { rooms, doors, at, floor: f };
}

// (stage 3) every cell of a given building that no room took: a patch on the corridor of 2+ cells becomes a store room
// (準備室・倉庫), anything else joins the room beside it that is not the corridor or the stairs (the smallest one)
function fillLeft(out, owner, cells, take) {
  const N = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const left = [...cells].filter(k => !owner.has(k)).map(k => k.split(',').map(Number));
  const seen = new Set();
  for (const [c0, r0] of left) {
    if (seen.has(key(c0, r0))) continue;
    const comp = [], q = [[c0, r0]];
    seen.add(key(c0, r0));
    while (q.length) { const [c, r] = q.shift(); comp.push([c, r]); for (const [dc, dr] of N) { const k = key(c + dc, r + dr); if (cells.has(k) && !owner.has(k) && !seen.has(k)) { seen.add(k); q.push([c + dc, r + dr]); } } }
    const touch = new Map();
    for (const [c, r] of comp) for (const [dc, dr] of N) { const i = owner.get(key(c + dc, r + dr)); if (i !== undefined) touch.set(i, (touch.get(i) || 0) + 1); }
    const onCorridor = touch.has(0);
    const rooms = [...touch.keys()].filter(i => i > 0 && out[i].role !== 'stairs' && out[i].role !== 'entrance');
    if (onCorridor && (comp.length >= 2 || !rooms.length)) take({ name: comp.length >= 2 ? '準備室' : '倉庫', kind: 'storeroom', role: 'room', dead: false, asked: false }, comp);
    else if (rooms.length) { const i = rooms.sort((a, b) => out[a].cells.length - out[b].cells.length)[0]; for (const [c, r] of comp) { out[i].cells.push([c, r]); owner.set(key(c, r), i); } }
    else if (touch.size) { const i = [...touch.keys()][0]; for (const [c, r] of comp) { out[i].cells.push([c, r]); owner.set(key(c, r), i); } }
    else take({ name: '倉庫', kind: 'storeroom', role: 'room', dead: false, asked: false }, comp);
  }
}

// (stage 3) the inside of a building whose outline comes from its grounds: `cells` its 4 m cells, `arms` its corridors,
// `entrance` the cells behind its front door, `outDoor` that door's edge. The rooms, the stairs, the floors above and the
// doors as layoutSpine; the rooms that did not fit downstairs go first in the names upstairs.
export function layoutSpineIn({ building, contents = null, rng, floors = 1, cells, arms, entrance, outDoor, mustFirst = false, basement = 0 }) {
  const R = rulesFor(building,contents);
  // (2026-12-07, docs chapter 62) mustFirst: downstairs only the rooms every build of the kind has (a small station in a
  // town keeps its ticket office and waiting room by the gate); the others go upstairs
  const all = spineRooms({ building, contents, rng });
  const rooms = mustFirst && floors > 1 ? all.filter(x => x.asked || x.must) : all;
  const later = rooms === all ? [] : all.filter(x => !rooms.includes(x));
  const stairsN = floors > 1 ? (arms.length > 1 || arms[0].cells.length >= 9 ? (rng.chance(0.5) ? 2 : 1) : 1) : basement ? 1 : 0;
  let res = null, fixed = null, attempt = 0;
  for (; attempt < 8 && !res; attempt++) {
    fixed = { cells, arms, entrance, left: [] };
    res = tryShape(R, attempt < 4 ? rooms : rooms.filter(x => x.asked || x.must), 'given', createRng(hashString(`spinein|${rng.int(0, 1e9)}|${attempt}`)), 'middle', rng.pick(R.knobs.width), attempt < 4 ? stairsN : Math.min(1, stairsN), fixed);
  }
  if (!res) return null;
  return finishSpine({ R, res, building, floors, rng, contents, basement, rules: [`given:${arms.length}`, `stairs:${stairsN}`], extraUp: [...fixed.left, ...later], outDoor, shape: arms.length > 1 ? 'given' : 'line1' });
}

// (stage 2/3) the floors above a house laid out from its graph (floorGraph.js layoutGraph with a stairs room): the
// hall's cells are the landing upstairs, the other rooms' cells the rooms (bedrooms and the rest of the kind's upper
// list). Adds floors, upper and stairs to the plan, as layoutSpine gives them.
export function addUpperFloors(fp, building, floors, rng, basement = 0, keepStairs = false) {
  const R = BUILDING_RULES[building];
  const st = fp.rooms.find(x => x.role === 'stairs');
  if (!st || st.cells.length !== 2 || (floors < 2 && !basement && !keepStairs) || (floors >= 2 && !R?.upper && !basement && !keepStairs)) return { ...fp, floors: 1 };
  // (the landing upstairs is over the room the stairs open into: the cell before the stairs' near cell)
  const [near, far] = st.cells;
  const hub = fp.at.get(`${2 * near[0] - far[0]},${2 * near[1] - far[1]}`);
  if (hub === undefined || fp.rooms[hub].role === 'garden') return { ...fp, floors: 1 };
  const stairs = [{ name: st.name, near, far, dir: [far[0] - near[0], far[1] - near[1]] }];
  const upper = [];
  if (R?.upper) for (let f = 1; f < floors; f++) upper.push(upperFloor(R, fp.rooms, fp.at, f, createRng(hashString(`upper|${f}|${rng.int(0, 1e9)}`)), null, [], hub));
  // (2026-12-09, docs chapter 69) the floors under the ground
  const lower = basementFloors({ R, building, ground: fp.rooms, at: fp.at, stairs, basement, rng, hub });
  return { ...fp, floors: 1 + upper.length, upper, stairs, ...(lower.length ? { lower, basement: lower.length } : {}) };
}

// (2026-12-09, docs chapter 69) the rooms under a building (B1, B2), by its kind: a house's cellar and wine store, a
// castle's dungeon and treasury, a school's store rooms and boiler room. Laid out as an upper floor (upperFloor): the
// stairs in the same cells, the corridor or the hall's cells the passage, every other room's cells the cellar rooms.
// Floor numbers -1, -2.
const CELLARS = {
  house: { fill: { name: '地下倉庫', kind: 'storeroom', w: 2 }, extras: [{ name: 'ワイン蔵', kind: 'storeroom', w: 1 }, { name: 'ボイラー室', kind: 'machine_room', w: 1 }, { name: '書庫', kind: 'archive', w: 1 }] },
  castle: { fill: { name: '地下牢', kind: 'cell', w: 2 }, must: [{ name: '宝物庫', kind: 'storeroom', w: 1 }], extras: [{ name: '武器庫', kind: 'storeroom', w: 1 }, { name: '食料庫', kind: 'storeroom', w: 1 }] },
  tower: { fill: { name: '地下牢', kind: 'cell', w: 2 }, extras: [{ name: '貯蔵庫', kind: 'storeroom', w: 1 }, { name: '武器庫', kind: 'storeroom', w: 1 }] },
  school: { fill: { name: '地下倉庫', kind: 'storeroom', w: 2 }, extras: [{ name: 'ボイラー室', kind: 'machine_room', w: 1 }, { name: '電気室', kind: 'electric_room', w: 1 }, { name: '資料室', kind: 'archive', w: 1 }] },
  default: { fill: { name: '地下倉庫', kind: 'storeroom', w: 2 }, extras: [{ name: '機械室', kind: 'machine_room', w: 1 }, { name: '電気室', kind: 'electric_room', w: 1 }, { name: '資料室', kind: 'archive', w: 1 }] },
};
// A cellar is under part of the building only: the rooms nearest the (first) stairs along the corridor or hall, up to
// 4 to 6 by the kind, and the stretch of the corridor that reaches them; the rest of the ground stays earth.
const CELLAR_ROOMS = { house: 5, castle: 6, tower: 4, school: 6, hospital: 6, office: 6, inn: 6, default: 5 };
function cellarPart(ground, stairs, hub, building, rng) {
  const [near, far] = [stairs[0].near, stairs[0].far];
  const hubSet = new Set(ground[hub].cells.map(([c, r]) => key(c, r)));
  // the corridor (or hall) cells by steps from the one in front of the stairs
  const startK = key(2 * near[0] - far[0], 2 * near[1] - far[1]);
  const dist = new Map();
  if (hubSet.has(startK)) { dist.set(startK, 0); const q = [startK]; for (let h = 0; h < q.length; h++) { const [c, r] = q[h].split(',').map(Number); for (const [dc, dr] of N4) { const k2 = key(c + dc, r + dr); if (hubSet.has(k2) && !dist.has(k2)) { dist.set(k2, dist.get(q[h]) + 1); q.push(k2); } } } }
  const stairCells = new Set(stairs.flatMap(st => [st.near, st.far].map(([c, r]) => key(c, r))));
  const touch = x => Math.min(Infinity, ...x.cells.flatMap(([c, r]) => N4.map(([dc, dr]) => dist.get(key(c + dc, r + dr)) ?? Infinity)));
  const cands = ground.map((x, i) => ({ x, i, d: touch(x) })).filter(({ x, i, d }) => i !== hub && x.role !== 'stairs' && x.role !== 'corridor' && x.role !== 'garden' && Number.isFinite(d))
    .sort((a, b) => a.d - b.d || a.i - b.i);
  const n = CELLAR_ROOMS[building] || CELLAR_ROOMS.default;
  const keep = new Set(cands.slice(0, n + rng.int(-1, 0)).map(c => c.i));
  const reach = Math.max(0, ...cands.filter(c => keep.has(c.i)).map(c => c.d));
  return ground.map((x, i) => {
    if (i === hub) return { ...x, cells: x.cells.filter(([c, r]) => (dist.get(key(c, r)) ?? Infinity) <= reach) };
    if (x.role === 'stairs') return stairCells.has(key(...x.cells[0])) ? x : { ...x, role: 'garden', cells: [] };
    return keep.has(i) ? x : { ...x, role: 'garden', cells: [] };
  });
}
function basementFloors({ building, ground, at, stairs, basement, rng, hub = 0 }) {
  if (!basement || !stairs?.length) return [];
  const R = { upper: CELLARS[building] || CELLARS.default };
  const out = [];
  // (only the first stairs go down: a second one at the corridor's other end stays on the floors above)
  const part = cellarPart(ground, stairs.slice(0, 1), hub, building, rng);
  for (let b = 1; b <= basement; b++) {
    const fl = upperFloor(R, part, at, -b, createRng(hashString(`cellar|${b}|${rng.int(0, 1e9)}`)), null, [], hub);
    // (the passage under a house's hall is a passage, not a hall)
    if (fl.rooms[0].name === 'ホール') fl.rooms[0].name = '地下の通路';
    out.push(fl);
  }
  return out;
}
