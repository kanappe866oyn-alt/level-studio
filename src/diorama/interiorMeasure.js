// The variety yardstick of indoor stages and building + grounds stages (2026-12-01, docs chapter 60). Read from the
// built stage only (its pieces and their colliders, the way the walk meets them); nothing here changes a stage.
//   planSignature   a top view on 1 m cells: class 1 = walls and buildings (colliders 2.2 m tall or more of the
//                   building / landmark / entrance pieces), class 2 = the other big things one walks round (colliders
//                   of 1 m² or more in the other pieces: hedges, a fountain, play equipment, cover, beds of flowers),
//                   furniture left out (it is measured on its own)
//   planSimilarity  how alike two plans are: the share of their cells that have a cell of the same class within 1 m
//                   in the other plan, the larger of as built and mirrored left-right (a mirrored plan is the same plan)
//   SAME_PLAN       two plans this alike (or more) are the same floor plan / the same layout of the grounds
//   furnitureStats  each piece of furniture (a collider lower than 2.2 m in a furniture piece or inside a room):
//                   against a wall (within 0.5 m of one), or out in the room; a group = pieces 1 m or less apart of
//                   which one at least stands out in the room (a table with its chairs, a bed with its side tables)
// Used by tools/diorama_interior_eval.mjs and the tests.
export const SAME_PLAN = 0.8;
const WALL_H = 2.2;

const isDio = o => o.role === 'diorama' && o.diorama && o.diorama.kind !== 'terrain';
const BUILDING_KINDS = new Set(['building', 'landmark', 'entrance']);
const FURNITURE_PIECE = /家具|遮蔽物|隠れ場所|教室|客間|食堂|寝室|書斎/;

// a collider's footprint corners in the world (it turns about its own middle by ry)
function corners(o, c) {
  const cx = o.pos[0] + c.p[0], cz = o.pos[2] + c.p[2], hx = c.s[0] / 2, hz = c.s[2] / 2, r = c.ry || 0;
  const cs = Math.cos(r), sn = Math.sin(r);
  return { cx, cz, hx, hz, cs, sn, y0: o.pos[1] + c.p[1] - c.s[1] / 2, y1: o.pos[1] + c.p[1] + c.s[1] / 2 };
}
// the cells (of `cell` metres) a footprint covers
function cellsOf(f, cell, add) {
  const R = Math.hypot(f.hx, f.hz);
  for (let x = Math.floor((f.cx - R) / cell); x <= Math.floor((f.cx + R) / cell); x++) for (let z = Math.floor((f.cz - R) / cell); z <= Math.floor((f.cz + R) / cell); z++) {
    const px = (x + 0.5) * cell - f.cx, pz = (z + 0.5) * cell - f.cz;
    // the cell's middle in the box's own axes (ry turns the box: x' = x cos + z sin ...), with half a cell to spare
    const u = px * f.cs - pz * f.sn, v = px * f.sn + pz * f.cs;
    if (Math.abs(u) <= f.hx + cell / 2 - 0.01 && Math.abs(v) <= f.hz + cell / 2 - 0.01) add(x, z);
  }
}

function classify(o) {
  const out = { wall: [], big: [], furniture: [] };
  const name = o.name || '';
  const furniturePiece = FURNITURE_PIECE.test(name) || (o.diorama.tags || []).includes('indoor');
  for (const c of o.diorama.colliders || []) {
    const f = corners(o, c);
    const tall = c.s[1] >= WALL_H;
    const area = c.s[0] * c.s[2];
    if (tall && BUILDING_KINDS.has(o.diorama.kind) && !(furniturePiece && Math.min(c.s[0], c.s[2]) > 0.8 && area < 6)) out.wall.push(f);
    else if (furniturePiece && f.y0 < 1.5 && c.s[1] < 3) out.furniture.push(f);
    else if (area >= 1 && f.y1 > 0.4) out.big.push(f);
  }
  return out;
}

export function planSignature({ objects }) {
  const wall = new Set(), big = new Set();
  for (const o of objects.filter(isDio)) {
    const c = classify(o);
    for (const f of c.wall) cellsOf(f, 1, (x, z) => wall.add(`${x},${z}`));
    for (const f of c.big) cellsOf(f, 1, (x, z) => big.add(`${x},${z}`));
  }
  for (const k of wall) big.delete(k);
  return { wall, big };
}

const mirror = set => new Set([...set].map(k => { const [x, z] = k.split(',').map(Number); return `${-x - 1},${z}`; }));
// cells of `a` with a cell of `b` within 1 cell
function near(a, b) {
  let n = 0;
  for (const k of a) {
    const [x, z] = k.split(',').map(Number);
    let hit = false;
    for (let dx = -1; dx <= 1 && !hit; dx++) for (let dz = -1; dz <= 1 && !hit; dz++) if (b.has(`${x + dx},${z + dz}`)) hit = true;
    if (hit) n++;
  }
  return n;
}
function simOf(a, b) {
  const total = a.wall.size + b.wall.size + a.big.size + b.big.size;
  if (!total) return 1;
  return (near(a.wall, b.wall) + near(b.wall, a.wall) + near(a.big, b.big) + near(b.big, a.big)) / total;
}
export function planSimilarity(a, b) {
  return Math.max(simOf(a, b), simOf(a, { wall: mirror(b.wall), big: mirror(b.big) }));
}
// The rough layout (for building + grounds: "the same composition moved a little"): the plan on 4 m cells, compared
// with 4 m to spare, so a building or a yard moved by a few metres is still the same layout
const COARSE = 4;
export function coarseSignature(sig) {
  const down = set => new Set([...set].map(k => { const [x, z] = k.split(',').map(Number); return `${Math.floor(x / COARSE)},${Math.floor(z / COARSE)}`; }));
  const wall = down(sig.wall), big = down(sig.big);
  for (const k of wall) big.delete(k);
  return { wall, big };
}
const mirrorCoarse = set => new Set([...set].map(k => { const [x, z] = k.split(',').map(Number); return `${-x - 1},${z}`; }));
export function layoutSimilarity(a, b) {
  const A = coarseSignature(a), B = coarseSignature(b);
  return Math.max(simOf(A, B), simOf(A, { wall: mirrorCoarse(B.wall), big: mirrorCoarse(B.big) }));
}
// how left-right symmetric a plan is by itself (1 = a mirror image of itself)
export function planSymmetry(a) {
  return simOf(a, { wall: mirror(a.wall), big: mirror(a.big) });
}

export function furnitureStats({ objects }) {
  const wallCells = new Set();
  const furn = [];
  for (const o of objects.filter(isDio)) {
    const c = classify(o);
    for (const f of c.wall) cellsOf(f, 0.5, (x, z) => wallCells.add(`${x},${z}`));
    furn.push(...c.furniture);
  }
  // against a wall: a wall cell next to (or under) one of the piece's own cells
  const atWall = f => { let hit = false; cellsOf(f, 0.5, (x, z) => { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (wallCells.has(`${x + dx},${z + dz}`)) hit = true; }); return hit; };
  const items = furn.map(f => ({ f, wall: atWall(f), r: Math.hypot(f.hx, f.hz) }));
  // groups: pieces whose boxes (as circles round them, a little smaller) are 1 m or less apart
  const parent = items.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const gap = (a, b) => Math.hypot(a.f.cx - b.f.cx, a.f.cz - b.f.cz) - 0.8 * (a.r + b.r);
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) if (gap(items[i], items[j]) <= 1) parent[find(i)] = find(j);
  const groups = new Map();
  items.forEach((it, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(it); });
  const real = [...groups.values()].filter(g => g.length >= 2 && g.some(it => !it.wall));
  const wall = items.filter(it => it.wall).length;
  return { pieces: items.length, wall, middle: items.length - wall, groups: real.length, wallShare: items.length ? +(wall / items.length).toFixed(2) : 0 };
}
