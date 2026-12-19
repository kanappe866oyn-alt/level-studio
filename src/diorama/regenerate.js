// (2026-12-07, docs chapter 63) Rebuilding or adding to one chosen place of a built stage from one sentence.
// The sentence is read into words (editWords.js: what to do, to what, into what); this file finds the place (a piece,
// a building, a room, or an area round the chosen spot), builds the change with the same kit as the generator, and
// decides every position, size and joint itself. The result is checked like a fresh stage (the walk from the start,
// the mode's own checks, and nothing new standing in something else); a change that breaks a check is not made and the
// reason is given. Everything else stays as it was. Plain data in, plain data out (the editor keeps undo and saving).
import { createStage, stageToObjects } from './stage.js';
import { createRng, hashString } from './rng.js';
import { analyzeStage } from './validate.js';
import { createSpatialWorld } from '../core/spatialGeometry.js';
import { ROOM_KINDS, ROOM_FLOORS } from './contents.js';
import { furnishRoom, furnishItem } from './furnishRooms.js';
import { ADDABLE, freeSpot } from './editing.js';
import { building, tree, planter, bench, lamp, marketStall, stairs, shade, mix, roofOn } from './kit.js';
import { tieredFountain, slide, swing } from './kitParts.js';
import { THEMES, resolveTheme } from './themes.js';
import { BUILDINGS } from './floorGraph.js';
import { BUILDING_KINDS, ROOM_WORDS, AREA_KINDS, EDIT_HELP, INDOOR_KIND_OF } from './editWords.js';
import { generateDiorama } from './generate.js';
import { effectivePlan } from './planPatch.js';
export { effectivePlan };

const r3 = v => Math.round(v * 1000) / 1000;
const isDio = o => o?.role === 'diorama' && o.diorama;
const GROUND = new Set(['terrain', 'backdrop', 'scenery']);
const isGround = o => GROUND.has(o.diorama?.kind);
const hasTag = (o, list) => (o.diorama?.tags || []).some(t => list.includes(t));
const label = o => o.diorama?.title || o.name;
const rotXZ = (x, z, a) => { const c = Math.cos(a), s = Math.sin(a); return [x * c + z * s, -x * s + z * c]; };
const quarter = a => Math.abs(Math.sin(a)) > 0.7;

// ---------------------------------------------------------------------------------------------
// the plan's changes stored with the stage (on its terrain piece, so undo and saving carry them): the places the
// checks walk to, and a building's floor plan after it was rebuilt
// ---------------------------------------------------------------------------------------------
function withPatch(objects, patch) {
  const i = objects.findIndex(o => isDio(o) && o.diorama.kind === 'terrain');
  if (i < 0) return objects;
  const out = [...objects];
  out[i] = { ...out[i], diorama: { ...out[i].diorama, planPatch: { ...(out[i].diorama.planPatch || {}), ...patch } } };
  return out;
}

// ---------------------------------------------------------------------------------------------
// geometry of pieces
// ---------------------------------------------------------------------------------------------
export function boxOf(o) {
  return { x0: o.pos[0] - o.size[0] / 2, x1: o.pos[0] + o.size[0] / 2, y0: o.pos[1] - o.size[1] / 2, y1: o.pos[1] + o.size[1] / 2, z0: o.pos[2] - o.size[2] / 2, z1: o.pos[2] + o.size[2] / 2 };
}
const unionBox = list => list.reduce((b, o) => { const a = boxOf(o); return b ? { x0: Math.min(b.x0, a.x0), x1: Math.max(b.x1, a.x1), y0: Math.min(b.y0, a.y0), y1: Math.max(b.y1, a.y1), z0: Math.min(b.z0, a.z0), z1: Math.max(b.z1, a.z1) } : a; }, null);
const insideShare = (a, b) => { const w = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)), d = Math.max(0, Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0)); return (w * d) / Math.max(0.01, (a.x1 - a.x0) * (a.z1 - a.z0)); };
const overlapXZ = (a, b, m = 0) => a.x0 - m < b.x1 && b.x0 - m < a.x1 && a.z0 - m < b.z1 && b.z0 - m < a.z1;

// a piece's local contents turned by `a` about its own centre (and turned objects baked to rot 0)
function turnLocal(d, a) {
  const rv = p => { const [x, z] = rotXZ(p[0], p[2], a); return [r3(x), p[1], r3(z)]; };
  return {
    ...d,
    parts: (d.parts || []).map(p => ({ ...p, p: rv(p.p), r: [p.r[0], r3((p.r[1] || 0) + a), p.r[2]] })),
    colliders: (d.colliders || []).map(c => ({ ...c, p: rv(c.p), ry: r3((c.ry || 0) + a), ...(c.push ? { push: rotXZ(c.push[0], c.push[1], a).map(r3) } : {}), ...(c.swimPush ? {swimPush:rv(c.swimPush)} : {}) })),
    anims: (d.anims || []).map(n => ({ ...n, ...(n.center ? { center: rv(n.center) } : {}), ...(n.dir ? { dir: rv(n.dir) } : {}), ry: (n.ry || 0) + a })),
    hazards: (d.hazards || []).map(h => ({ ...h, p: rv(h.p), ry: (h.ry || 0) + a })),
    ...(d.models ? { models: d.models.map(m => ({ ...m, p: rv(m.p), ry: r3((m.ry || 0) + a) })) } : {}),
  };
}
function bake(o) {
  const a = o.rot?.[1] || 0;
  if (!isDio(o) || Math.abs(a) < 1e-6) return o;
  return rebound({ ...o, rot: [0, 0, 0], diorama: turnLocal(o.diorama, a) });
}
// the piece's box from its contents again, with its centre moved to the box's middle (offsets shifted to match)
export function rebound(o) {
  const g = o.diorama;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const add = (p, s, ry = 0) => {
    const c = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry));
    const h = [(s[0] * c + s[2] * sn) / 2, s[1] / 2, (s[0] * sn + s[2] * c) / 2];
    for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i] - h[i]); max[i] = Math.max(max[i], p[i] + h[i]); }
  };
  for (const p of g.parts || []) { const big = p.g === 'torus' || p.r?.[0] || p.r?.[2] ? Math.max(...p.s) : null; add(p.p, big ? [big, big, big] : p.s, big ? 0 : p.r?.[1] || 0); }
  for (const c of g.colliders || []) add(c.p, c.s, c.ry || 0);
  if (!Number.isFinite(min[0])) return null;
  const mid = [0, 1, 2].map(i => r3((min[i] + max[i]) / 2));
  const sh = p => [r3(p[0] - mid[0]), r3(p[1] - mid[1]), r3(p[2] - mid[2])];
  return {
    ...o,
    pos: [0, 1, 2].map(i => r3(o.pos[i] + mid[i])),
    size: [0, 1, 2].map(i => r3(Math.max(0.2, max[i] - min[i]))),
    diorama: {
      ...g,
      parts: (g.parts || []).map(p => ({ ...p, p: sh(p.p) })),
      colliders: (g.colliders || []).map(c => ({ ...c, p: sh(c.p) })),
      anims: (g.anims || []).map(n => (n.center ? { ...n, center: sh(n.center) } : n)),
      hazards: (g.hazards || []).map(h => ({ ...h, p: sh(h.p) })),
      ...(g.models ? { models: g.models.map(m => ({ ...m, p: sh(m.p) })) } : {}),
    },
  };
}
// a group of pieces turned by quarter turns `q` about `pivot` (x, z)
function turnGroup(list, q, pivot) {
  const a = q * Math.PI / 2;
  return list.map(o => {
    const [x, z] = rotXZ(o.pos[0] - pivot[0], o.pos[2] - pivot[1], a);
    return { ...o, pos: [r3(pivot[0] + x), o.pos[1], r3(pivot[1] + z)], size: q % 2 ? [o.size[2], o.size[1], o.size[0]] : o.size, diorama: turnLocal(o.diorama, a) };
  });
}
const moveBy = (o, d) => ({ ...o, pos: [r3(o.pos[0] + d[0]), r3(o.pos[1] + d[1]), r3(o.pos[2] + d[2])] });
// world boxes of a piece's solid colliders
function solidBoxes(o) {
  return (o.diorama?.colliders || []).filter(c => !c.walk && !c.hazard).map(c => {
    const ry = (c.ry || 0) + (o.rot?.[1] || 0);
    const cs = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry));
    const [lx, lz] = rotXZ(c.p[0], c.p[2], o.rot?.[1] || 0);
    const hx = (c.s[0] * cs + c.s[2] * sn) / 2, hz = (c.s[0] * sn + c.s[2] * cs) / 2;
    const x = o.pos[0] + lx, y = o.pos[1] + c.p[1], z = o.pos[2] + lz;
    return { x0: x - hx, x1: x + hx, y0: y - c.s[1] / 2, y1: y + c.s[1] / 2, z0: z - hz, z1: z + hz };
  });
}
// the pieces whose solid colliders cross the solid colliders of `mine` by more than a few centimetres
function crossings(mine, others) {
  const hit = new Set();
  const m = 0.06;
  for (const a of mine) {
    const A = solidBoxes(a);
    if (!A.length) continue;
    const ab = boxOf(a);
    for (const b of others) {
      if (!isDio(b) || hit.has(b.id) || !overlapXZ(ab, boxOf(b))) continue;
      const B = solidBoxes(b);
      if (A.some(p => B.some(q => p.x0 + m < q.x1 && q.x0 + m < p.x1 && p.z0 + m < q.z1 && q.z0 + m < p.z1 && p.y0 + m < q.y1 && q.y0 + m < p.y1))) hit.add(b.id);
    }
  }
  return hit;
}

// Build pieces with the kit straight in stage coordinates (a fresh random stream from `key`).
function buildPieces(theme, key, list) {
  const seed = hashString(key);
  const stage = createStage(theme, createRng(seed), { seed });
  for (const { name, kind = 'added', title, build, meta = {} } of list) stage.piece(name, kind, k => build(k, stage.rng), { label: title || name, ...meta });
  const metas = list.map(l => l.meta || {});
  return stageToObjects(stage, { stageId: `edit${seed.toString(36)}` }).filter(o => o.role === 'diorama').map((o, i) => ({ ...o, id: `dio_edit_${seed.toString(36)}_${i}`, diorama: { ...o.diorama, edited: key, ...(metas[i]?.deck ? { deck: metas[i].deck, span: metas[i].span } : {}) } }));
}

// ---------------------------------------------------------------------------------------------
// what was chosen: a piece, a building (one piece, or the pieces of a building one walks into), a room, an area
// ---------------------------------------------------------------------------------------------
const INDOOR_TAGS = ['indoor', 'room', 'corridor', 'upper_floor', 'stairs'];
function indoorClusters(objects) {
  const list = objects.filter(o => isDio(o) && !isGround(o) && o.diorama.kind !== 'entrance' && (o.diorama.floor !== undefined || o.diorama.roof || /の(床|家具|床板)$/.test(o.name) || hasTag(o, INDOOR_TAGS)));
  const parent = list.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const boxes = list.map(boxOf);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (overlapXZ(boxes[i], boxes[j], 0.3)) parent[find(i)] = find(j);
  const groups = new Map();
  list.forEach((o, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(o); });
  return [...groups.values()];
}
// the pieces of the building `obj` belongs to, or null
export function buildingGroup(objects, obj) {
  if (!isDio(obj) || isGround(obj)) return null;
  // a town's building one walks into: every piece named after it ("駅・改札", "駅・屋根", "駅・入口")
  const town = obj.name?.match(/^([^・]+)・/);
  if (town) {
    const mine = objects.filter(o => isDio(o) && !isGround(o) && o.name?.startsWith(`${town[1]}・`));
    if (mine.length > 1 && mine.some(o => o.diorama.floor !== undefined || hasTag(o, INDOOR_TAGS))) return { indoor: true, pieces: mine, footprint: unionBox(mine) };
  }
  const cluster = indoorClusters(objects).find(g => g.includes(obj));
  if (cluster && (cluster.length > 1 || (hasTag(obj, ['indoor', 'room']) && Math.max(obj.size[0], obj.size[2]) >= 8))) {
    const fp = unionBox(cluster);
    const grow = { ...fp, x0: fp.x0 - 2, x1: fp.x1 + 2, z0: fp.z0 - 2, z1: fp.z1 + 2 };
    // the building's own sign, tower or porch standing on it
    const extra = objects.filter(o => isDio(o) && !cluster.includes(o) && !isGround(o) && o.diorama.kind !== 'entrance' && Math.max(o.size[0], o.size[2]) <= 30 && insideShare(boxOf(o), grow) >= 0.7 && !/まわり|周り/.test(o.name) && !(o.diorama.colliders || []).some(c => c.walk));
    return { indoor: true, pieces: [...cluster, ...extra], footprint: fp };
  }
  if (obj.diorama.kind === 'building' || (hasTag(obj, ['house']) && Math.max(obj.size[0], obj.size[2]) <= 24) || obj.diorama.editKind) return { indoor: false, pieces: [obj], footprint: boxOf(obj) };
  return null;
}
// (after the merge with docs chapter 62) A town draws a whole row of houses as one piece ("駅前の家並み"). A change for "this
// building" takes the house under the click out of the row first: the parts that touch each other round the clicked spot
// (big slabs, kerbs and fences running along the row stay with it), and the colliders inside that house. Nothing moves.
const ROW_ACTIONS = new Set(['kind', 'remove', 'move', 'turn', 'look', 'floors']);
export function splitRow(obj, point, taken = new Set()) {
  if (!isDio(obj) || !hasTag(obj, ['house']) || Math.max(obj.size[0], obj.size[2]) <= 24 || !point) return null;
  const o = bake(obj);
  const parts = o.diorama.parts || [];
  const boxP = p => { const q = quarter(p.r?.[1] || 0), turned = p.r?.[0] || p.r?.[2]; const big = turned ? Math.max(...p.s) : null; const sx = big || (q ? p.s[2] : p.s[0]), sz = big || (q ? p.s[0] : p.s[2]); return { x0: o.pos[0] + p.p[0] - sx / 2, x1: o.pos[0] + p.p[0] + sx / 2, z0: o.pos[2] + p.p[2] - sz / 2, z1: o.pos[2] + p.p[2] + sz / 2 }; };
  const boxes = parts.map(boxP);
  const small = boxes.map(b => Math.max(b.x1 - b.x0, b.z1 - b.z0) < 14);
  const parent = parts.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < parts.length; i++) if (small[i]) for (let j = i + 1; j < parts.length; j++) if (small[j] && overlapXZ(boxes[i], boxes[j], 0.02)) parent[find(i)] = find(j);
  const groups = new Map();
  parts.forEach((_, i) => { if (!small[i]) return; const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
  const [px, , pz] = point;
  const gbox = idx => idx.reduce((b, i) => ({ x0: Math.min(b.x0, boxes[i].x0), x1: Math.max(b.x1, boxes[i].x1), z0: Math.min(b.z0, boxes[i].z0), z1: Math.max(b.z1, boxes[i].z1) }), { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
  // a house: a group at least 3 m across with a tall part (a wall); the one round the click, else the nearest
  const houses = [...groups.values()].map(idx => ({ idx, b: gbox(idx) })).filter(h => Math.min(h.b.x1 - h.b.x0, h.b.z1 - h.b.z0) >= 3 && Math.max(h.b.x1 - h.b.x0, h.b.z1 - h.b.z0) <= 24 && h.idx.some(i => parts[i].s[1] >= 2.5));
  if (houses.length < 2) return null;
  const dist = b => Math.hypot(Math.max(b.x0 - px, 0, px - b.x1), Math.max(b.z0 - pz, 0, pz - b.z1));
  const pick = houses.reduce((a, h) => (dist(h.b) < dist(a.b) ? h : a));
  if (dist(pick.b) > 6) return null;
  const inHouse = new Set(pick.idx);
  const near = (p, m = 0.3) => { const x = o.pos[0] + p[0], z = o.pos[2] + p[2]; return x > pick.b.x0 - m && x < pick.b.x1 + m && z > pick.b.z0 - m && z < pick.b.z1 + m; };
  const cols = o.diorama.colliders || [];
  const take = (list, f) => [list.filter(f), list.filter(x => !f(x))];
  const [hCols, rCols] = take(cols, c => near(c.p));
  const [hModels, rModels] = take(o.diorama.models || [], m => near(m.p));
  const stem = `${label(obj).replace(/の家並み.*$/, '')}の家`;
  let k = 1;
  while (taken.has(`${stem}${k}`)) k++;
  const title = `${stem}${k}`;
  const house = rebound({ ...o, id: `${obj.id}_house_${Math.round(pick.b.x0 * 10)}_${Math.round(pick.b.z0 * 10)}`, name: title, diorama: { ...o.diorama, title, parts: parts.filter((_, i) => inHouse.has(i)), colliders: hCols, ...(o.diorama.models ? { models: hModels } : {}), anims: [], hazards: [], splitFrom: obj.id } });
  const rest = rebound({ ...o, diorama: { ...o.diorama, parts: parts.filter((_, i) => !inHouse.has(i)), colliders: rCols, ...(o.diorama.models ? { models: rModels } : {}) } });
  if (!house || !rest) return null;
  return { house, rest };
}
const baseName = n => n.replace(/の(床|家具)$/, '').replace(/（.*）$/, '');
// the room `obj` is (or is the floor / furniture of), from the plan's floor graph
// A town (docs chapter 62) has one floor graph per building one walks into (`plan.floorGraphs`); there a room's pieces are
// named after the building ("駅・待合室") while the graph names the room alone ("待合室").
function graphsOf(plan) {
  if (plan?.town && plan.floorGraphs?.length) return plan.floorGraphs.map((fg, gi) => ({ fg, gi, prefix: fg.name ? `${fg.name}・` : '' }));
  return plan?.floorGraph ? [{ fg: plan.floorGraph, gi: null, prefix: '' }] : [];
}
// the plan's change for a room's graph rewritten as `fg2` (the town's list keeps its other buildings)
function graphPatch(plan, R, fg2) {
  if (R.gi === null || R.gi === undefined) return { floorGraph: fg2 };
  const floorGraphs = plan.floorGraphs.map((g, j) => (j === R.gi ? fg2 : g));
  return { floorGraphs, ...(plan.floorGraph === plan.floorGraphs[R.gi] ? { floorGraph: fg2 } : {}) };
}
export function roomOf(objects, plan, obj) {
  if (!isDio(obj)) return null;
  const key = obj.diorama.roomOf || baseName(obj.diorama.sourceName || obj.name);
  const G = graphsOf(plan).find(g => key.startsWith(g.prefix) && g.fg.rooms.some(m => m.name === key.slice(g.prefix.length)));
  if (!G) return null;
  const { fg, gi, prefix } = G;
  const rname = key.slice(prefix.length);
  const i = fg.rooms.findIndex(m => m.name === rname);
  const room = fg.rooms[i];
  if (!['room', 'entrance', 'hall'].includes(room.role)) return null;
  const mine = o => {
    if(!isDio(o))return false;
    const source=o.diorama.sourceName||o.name;
    return o.diorama.roomOf ? o.diorama.roomOf === key : baseName(source) === key && (source === key || source === `${key}の床` || source === `${key}の家具`);
  };
  const pieces = objects.filter(mine);
  const main = pieces.find(o => !/の(床|家具)$/.test(o.name)), floorP = pieces.find(o => /の床$/.test(o.name)), furn = pieces.find(o => /の家具$/.test(o.name));
  // the floor graph is in the plan's coordinates: a mirrored or turned stage is matched to the floor piece
  let rects = room.rects;
  if (floorP) {
    const fb = boxOf(floorP), cx = (fb.x0 + fb.x1) / 2, cz = (fb.z0 + fb.z1) / 2;
    const mid = rs => { const b = rs.reduce((a, r) => [Math.min(a[0], r[0]), Math.min(a[1], r[1]), Math.max(a[2], r[2]), Math.max(a[3], r[3])], [Infinity, Infinity, -Infinity, -Infinity]); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };
    const tries = [rects, rects.map(([x0, z0, x1, z1]) => [-x1, z0, -x0, z1]), rects.map(([x0, z0, x1, z1]) => [x0, -z1, x1, -z0]), rects.map(([x0, z0, x1, z1]) => [-x1, -z1, -x0, -z0])];
    rects = tries.find(rs => { const [x, z] = mid(rs); return Math.abs(x - cx) < 1 && Math.abs(z - cz) < 1; }) || [[Math.round(fb.x0 / 4) * 4, Math.round(fb.z0 / 4) * 4, Math.round(fb.x1 / 4) * 4, Math.round(fb.z1 / 4) * 4]];
  }
  return { key, index: i, room, rects, pieces, main, floorP, furn, floor: room.floor || 0, fg, gi, prefix, rname };
}
// an area: the chosen district / plaza / garden piece's ground, or a circle round the clicked spot
export function areaOf(objects, obj, point) {
  if (obj && isDio(obj) && !isGround(obj) && ['district', 'plaza', 'dressing', 'landmark', 'added'].includes(obj.diorama.kind) && Math.max(obj.size[0], obj.size[2]) <= 40 && !obj.diorama.floor && !hasTag(obj, INDOOR_TAGS)) {
    const b = boxOf(obj);
    return { kind: 'piece', piece: obj, box: b, centre: [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2], inside: (x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1, name: label(obj) };
  }
  const c = point ? [point[0], point[2]] : obj ? [obj.pos[0], obj.pos[2]] : null;
  if (!c) return null;
  const R = 10;
  return { kind: 'circle', r: R, box: { x0: c[0] - R, x1: c[0] + R, z0: c[1] - R, z1: c[1] + R, y0: -99, y1: 99 }, centre: c, inside: (x, z) => Math.hypot(x - c[0], z - c[1]) <= R, name: 'このあたり' };
}

// ---------------------------------------------------------------------------------------------
// the checks of a change: the stage's own checks before and after, nothing new crossing another piece, and the changed
// place reached on foot from the start
// ---------------------------------------------------------------------------------------------
// (after the merge with docs chapter 62) a big town takes about 1.4 s to check, so a stage's checks are kept with its
// list of pieces: the stage before the change is checked once, and a changed stage is the next change's "before"
const known = new WeakMap();
export function judgeChange({ before, after, plan, changed = [], removedIds = [], reach = [], beforeAnalysis = null }) {
  const planBefore = effectivePlan(plan, before), planAfter = effectivePlan(plan, after);
  const was = (beforeAnalysis?.checks && beforeAnalysis) || known.get(before) || analyzeStage(before, planBefore);
  known.set(before, was);
  const now = analyzeStage(after, planAfter);
  known.set(after, now);
  const prior = new Map(was.checks.map(c => [c.id, c.ok]));
  const broke = now.checks.filter(c => !c.ok && prior.get(c.id) !== false);
  const reasons = broke.map(c => `${c.label}を満たさなくなる（${c.detail}）`);
  // crossings: only the ones the change made (the old pieces may have touched the same neighbours)
  const changedIds = new Set(changed.map(o => o.id));
  const others = after.filter(o => !changedIds.has(o.id));
  const nowHit = crossings(changed, others);
  const oldPieces = before.filter(o => removedIds.includes(o.id));
  const oldHit = crossings(oldPieces, before.filter(o => !removedIds.includes(o.id)));
  const newHits = [...nowHit].filter(id => !oldHit.has(id));
  if (newHits.length) reasons.push(`ほかの物とぶつかる（${[...new Set(newHits.map(id => label(after.find(o => o.id === id))))].slice(0, 3).join('・')}）`);
  // the changed place reached from the start
  if (reach.length) {
    const nav = now.nav;
    const spawn = nav.nearest(planAfter.anchors.spawn[0], planAfter.anchors.spawn[2], planAfter.anchors.spawn[1]);
    const s = nav.search(spawn);
    const missed = reach.filter(r => { const n = nav.nearest(r.p[0], r.p[2], r.p[1]); return n < 0 || !s.reached(n) || Math.hypot(nav.nodes[n].x - r.p[0], nav.nodes[n].z - r.p[2]) > (r.within || 3); });
    if (missed.length) reasons.push(`${missed.map(r => r.name).join('・')}に歩いて行けなくなる`);
  }
  return { ok: !reasons.length, reasons, analysis: now, before: was };
}

// ---------------------------------------------------------------------------------------------
// the theme of the stage as it is now (its time of day may have been changed by an edit)
// ---------------------------------------------------------------------------------------------
function themeNow(session, objects) {
  const env = objects.find(o => isDio(o) && o.diorama.env)?.diorama.env;
  const mood = env && 'mood' in env ? env.mood : session.report?.mood ?? null;
  return resolveTheme(session.report?.themeId, mood);
}

// ---------------------------------------------------------------------------------------------
// small buildings by kind (a town house becomes a school, a shop, a church...): the same footprint and the door the
// same way, built with the kit's building and the kind's own marks
// ---------------------------------------------------------------------------------------------
const KIND_LOOK = {
  house: { floors: null },
  mansion: { floors: 2, wall: '#d9c9b0', roof: '#6a4a3a' },
  shop: { floors: 1, awning: true, sign: true },
  school: { floors: 3, wall: '#efe9dc', roof: '#6b7480', style: 'modern', clock: true },
  hospital: { floors: 3, wall: '#f4f4f1', roof: '#8a9aa6', style: 'modern', cross: true },
  library: { floors: 2, wall: '#cdbb98', roof: '#5f4a3a', columns: true },
  museum: { floors: 2, wall: '#e8e2d4', roof: '#7a7f86', columns: true },
  aquarium: { floors: 2, wall: '#dfeef5', roof: '#3f7fa8', style: 'modern', wave: true },
  church: { floors: 2, wall: '#efe8da', roof: '#5a6470', steeple: true },
  castle: { floors: 3, wall: '#a9a196', roof: '#4a5a6a', crenels: true },
  inn: { floors: 2, wall: '#8a5a3a', roof: '#4a3a32', lanterns: true },
  office: { floors: 5, wall: '#9aa7b4', roof: '#5f6b76', style: 'modern' },
  warehouse: { floors: 1, wall: '#8f8a7c', roof: '#6f6a62', wideDoor: true },
  tower: { tower: true },
};
function kindBuilding(k, theme, rng, kind, { w, d, floors }) {
  const L = KIND_LOOK[kind] || KIND_LOOK.house;
  k.tags?.add(kind === 'house' ? 'house' : kind);
  if (L.tower) {
    const tw = Math.min(w, 3.6), td = Math.min(d, 3.6), th = 3 + 2.9 * Math.max(2, floors || 2);
    k.solid([0, th / 2, 0], [tw, th, td], rng.pick(theme.wall));
    k.box([0, 1.15, td / 2 + 0.02], [1.2, 2.3, 0.08], shade(theme.wood, 0.7));
    roofOn(k, theme, rng, { w: tw, d: td, y: th, style: theme.building, color: rng.pick(theme.roof), wall: theme.wall[0], accent: theme.accent[0], low: true });
    return th;
  }
  const f = floors || L.floors || 2;
  const opts = { w, d, floors: f, ...(L.wall ? { wall: L.wall } : {}), ...(L.roof ? { roof: L.roof } : {}), ...(L.style ? { style: L.style } : {}), awning: !!L.awning, sign: L.sign ? rng.pick(theme.accent) : null };
  const { h } = building(k, theme, rng, opts);
  const front = d / 2 + 0.07;
  if (L.clock) { k.cyl([0, h - 0.8, front], [1.3, 0.12, 1.3], '#f6f3ea', { rx: Math.PI / 2, seg: 20 }); k.box([0, h - 0.62, front + 0.08], [0.08, 0.5, 0.04], '#2a2a2a'); k.box([0.16, h - 0.8, front + 0.08], [0.36, 0.07, 0.04], '#2a2a2a'); }
  if (L.cross) { k.box([0, h - 0.9, front], [0.3, 1.0, 0.08], '#d23a3a'); k.box([0, h - 0.9, front], [1.0, 0.3, 0.08], '#d23a3a'); }
  if (L.wave) for (let i = 0; i < 3; i++) k.box([-0.8 + i * 0.8, h - 0.9 + (i % 2) * 0.12, front], [0.7, 0.14, 0.06], '#2f7fbf');
  if (L.columns) {
    for (const x of [-w / 2 + 0.6, -w / 6, w / 6, w / 2 - 0.6]) k.cyl([x, 1.6, d / 2 + 1.1], [0.42, 3.2, 0.42], '#e9e3d6', { seg: 10 });
    k.box([0, 3.32, d / 2 + 1.0], [w + 0.2, 0.26, 2.3], '#ddd5c4');
  }
  if (L.steeple) {
    const sx = -w / 2 + 1.1;
    k.solid([sx, h + 1.6, -d / 2 + 1.1], [1.8, 3.2, 1.8], L.wall);
    k.part('cone', [sx, h + 4.2, -d / 2 + 1.1], [1.9, 2.4, 1.9], L.roof, { seg: 8 });
    k.box([sx, h + 5.9, -d / 2 + 1.1], [0.12, 1.0, 0.12], '#d8c27a'); k.box([sx, h + 6.1, -d / 2 + 1.1], [0.6, 0.12, 0.12], '#d8c27a');
  }
  if (L.crenels) {
    const n = Math.max(3, Math.round(w / 1.1));
    for (let i = 0; i < n; i++) for (const z of [d / 2 - 0.2, -d / 2 + 0.2]) k.box([-w / 2 + (i + 0.5) * w / n, h + 0.35, z], [w / n * 0.55, 0.7, 0.4], shade(L.wall, 0.92));
    for (const [x, z] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) { k.cyl([x, (h + 1.2) / 2, z], [1.3, h + 1.2, 1.3], shade(L.wall, 0.96), { seg: 10 }); k.part('cone', [x, h + 2.2, z], [1.6, 2.0, 1.6], L.roof, { seg: 10 }); }
  }
  if (L.lanterns) for (const x of [-1.0, 1.0]) k.part('sphere', [x, 2.2, d / 2 + 0.3], [0.34, 0.46, 0.34], '#d8473a', { m: 'glow' });
  if (L.wideDoor) k.box([0, 1.3, d / 2 + 0.04], [Math.min(3.2, w * 0.6), 2.6, 0.08], '#5f6a70');
  return h;
}
// the main body of a kit building (its largest solid part): footprint, turn, base, storeys
function bodyOf(o) {
  const parts = o.diorama.parts || [];
  const solid = o.diorama.colliders?.find(c => !c.walk);
  let best = null;
  for (const p of parts) if (p.g === 'box' && (!best || p.s[0] * p.s[1] * p.s[2] > best.s[0] * best.s[1] * best.s[2])) best = p;
  if (!best) return null;
  const ry = solid?.ry ?? best.r?.[1] ?? 0;
  const h = best.s[1];
  return { w: best.s[0], d: best.s[2], ry, base: o.pos[1] + best.p[1] - h / 2, at: [o.pos[0] + best.p[0], o.pos[2] + best.p[2]], floors: Math.max(1, Math.round(h / 2.9)), h };
}
function rebuildSmall(theme, key, obj, kind, { floors = null } = {}) {
  const b = bodyOf(obj);
  if (!b) return null;
  const name = kind === (obj.diorama.editKind || 'house') ? obj.name : `${BUILDING_KINDS[kind]?.name || '建物'}（${baseName(obj.name)}）`;
  const [piece] = buildPieces(theme, key, [{ name, kind: 'building', build: (k, rng) => k.at(b.at[0], b.base, b.at[1], b.ry, kk => kindBuilding(kk, theme, rng, kind, { w: b.w, d: b.d, floors: floors || (KIND_LOOK[kind]?.floors ? null : b.floors) })) }]);
  if (!piece) return null;
  const door = [b.at[0] + Math.sin(b.ry) * (b.d / 2 + 1.3), b.base, b.at[1] + Math.cos(b.ry) * (b.d / 2 + 1.3)];
  return { piece: { ...piece, diorama: { ...piece.diorama, editKind: kind } }, door };
}

// ---------------------------------------------------------------------------------------------
// big buildings one walks into: built again as another kind (or with more storeys) by the generator itself, with the
// same seed and type, so its outline comes out the same; then put where the old one stood
// ---------------------------------------------------------------------------------------------
function rebuildIndoor(objects, session, group, indoorKind, floors, key) {
  const rep = session.report, req = session.request || {};
  const name = BUILDINGS[indoorKind]?.name || '建物';
  const text = `${floors ? `${floors}階建ての` : ''}${name}`;
  let donor;
  try { donor = generateDiorama({ text, mode: rep.mode, themeId: rep.themeId, mood: req.mood ?? null, seed: rep.seed, layout: rep.layout, vary: req.vary || 0, autoCover: false }); } catch { return { error: `${name}を作れませんでした` }; }
  const clusters = indoorClusters(donor.objects).filter(c => c.length > 1).sort((a, b) => b.length - a.length);
  if (!clusters.length) return { error: `この型のステージでは${name}を建てられません` };
  const fp = group.footprint;
  const want = [fp.x1 - fp.x0, fp.z1 - fp.z0];
  for (const cluster of clusters) {
    const g = buildingGroup(donor.objects, cluster[0]);
    const dfp = g.footprint;
    const have = [dfp.x1 - dfp.x0, dfp.z1 - dfp.z0];
    let pieces = g.pieces, q = 0;
    if (Math.abs(have[0] - want[0]) > 0.8 || Math.abs(have[1] - want[1]) > 0.8) {
      if (Math.abs(have[1] - want[0]) <= 0.8 && Math.abs(have[0] - want[1]) <= 0.8) q = 1; else continue;
    }
    const dc = [(dfp.x0 + dfp.x1) / 2, (dfp.z0 + dfp.z1) / 2];
    if (q) pieces = turnGroup(pieces, q, dc);
    const shift = [(fp.x0 + fp.x1) / 2 - dc[0], fp.y0 - dfp.y0, (fp.z0 + fp.z1) / 2 - dc[1]].map(v => Math.round(v * 4) / 4);
    shift[1] = 0;
    const moved = pieces.map((o, i) => ({ ...moveBy(o, shift), id: `dio_edit_${hashString(key).toString(36)}_${i}`, diorama: { ...o.diorama, stage: `edit_${hashString(key).toString(36)}`, edited: key } }));
    // the places the checks walk to: the old building's rooms out, the new one's in
    const inOld = p => p[0] >= fp.x0 && p[0] <= fp.x1 && p[2] >= fp.z0 && p[2] <= fp.z1;
    const inNew = p => p[0] >= dfp.x0 - 0.01 && p[0] <= dfp.x1 + 0.01 && p[2] >= dfp.z0 - 0.01 && p[2] <= dfp.z1 + 0.01;
    const plan = effectivePlan(session.plan, objects);
    const turnP = p => { if (!q) return p; const [x, z] = rotXZ(p[0] - dc[0], p[2] - dc[1], q * Math.PI / 2); return [dc[0] + x, p[1], dc[1] + z]; };
    const districts = [...(plan.districts || []).filter(d => !inOld(d.p)), ...(donor.plan.districts || []).filter(d => inNew(d.p)).map(d => ({ ...d, p: turnP(d.p).map((v, i) => r3(v + shift[i])) }))];
    const fg = donor.plan.floorGraph && !q ? { ...donor.plan.floorGraph, rooms: donor.plan.floorGraph.rooms.map(m => ({ ...m, rects: m.rects.map(([x0, z0, x1, z1]) => [x0 + shift[0], z0 + shift[2], x1 + shift[0], z1 + shift[2]]) })) } : null;
    const lt = plan.anchors?.landmarkTop;
    const donorReq = { text, mode: rep.mode, themeId: rep.themeId, mood: req.mood ?? null, seed: rep.seed, layout: rep.layout, vary: req.vary || 0, autoCover: false };
    return { pieces: moved, districts, floorGraph: fg, name, donor: q ? null : { request: donorReq, shift: [shift[0], shift[2]], landmark: !!(lt && lt[0] >= fp.x0 - 2 && lt[0] <= fp.x1 + 2 && lt[2] >= fp.z0 - 2 && lt[2] <= fp.z1 + 2) } };
  }
  return { error: `今の建物と同じ大きさの${name}が作れません` };
}

// ---------------------------------------------------------------------------------------------
// rooms: furnished again as another kind, made bigger (joined with the room next door) or smaller (a wall with a door)
// ---------------------------------------------------------------------------------------------
function cellsOf(rects) {
  const cells = [], boxes = new Map();
  for (const r of rects) {
    // a rect may span several 4 m cells
    for (let x = r[0]; x < r[2] - 0.01; x += 4) for (let z = r[1]; z < r[3] - 0.01; z += 4) {
      const c = Math.round(x / 4), rr = Math.round(z / 4);
      cells.push([c, rr]); boxes.set(`${c},${rr}`, [x, z, Math.min(x + 4, r[2]), Math.min(z + 4, r[3])]);
    }
  }
  return { cells, cellBox: (c, r) => boxes.get(`${c},${r}`) || [c * 4, r * 4, c * 4 + 4, r * 4 + 4] };
}
// doors on a room's walls: gaps in the walls (nothing solid at chest height for 0.8 m along the wall line)
function doorsOf(objects, rects, floorY, skip = new Set()) {
  const world = createSpatialWorld(objects.filter(o => !skip.has(o.id)));
  const { cells, cellBox } = cellsOf(rects);
  const mine = new Set(cells.map(([c, r]) => `${c},${r}`));
  const out = [];
  for (const [c, r] of cells) {
    const [x0, z0, x1, z1] = cellBox(c, r);
    for (const [nb, line, along] of [[`${c},${r - 1}`, ['z', z0], [x0, x1]], [`${c},${r + 1}`, ['z', z1], [x0, x1]], [`${c - 1},${r}`, ['x', x0], [z0, z1]], [`${c + 1},${r}`, ['x', x1], [z0, z1]]]) {
      if (mine.has(nb)) continue;
      let run = [];
      const flush = () => { if (run.length * 0.25 >= 0.8) { const m = (run[0] + run[run.length - 1]) / 2; out.push(line[0] === 'z' ? [m, line[1]] : [line[1], m]); } run = []; };
      for (let t = along[0] + 0.25; t <= along[1] - 0.25; t += 0.25) {
        const [x, z] = line[0] === 'z' ? [t, line[1]] : [line[1], t];
        if (!world.blocked(x, z, floorY)) run.push(t); else flush();
      }
      flush();
    }
  }
  return out;
}
const floorAt = (objects, x, z, near) => { const f = createSpatialWorld(objects).floor(x, z, near + 0.6, 1.2); return Number.isFinite(f) ? f : near; };
function furnishPiece(theme, key, { name, rects, doors, kind, floorY, keepParts = [] }) {
  const { cells, cellBox } = cellsOf(rects);
  const fr = createRng(hashString(`furnish|${key}`));
  const res = furnishRoom({ room: { cells, kind, role: 'room' }, doors, cellBox, rng: fr, kind, full: true, mark: ROOM_KINDS[kind]?.mark || null });
  const [piece] = buildPieces(theme, key, [{ name, kind: 'dressing', build: (k, rng) => {
    k.tags?.add('furniture'); k.tags?.add('indoor'); k.tags?.add('room'); k.tags?.add(kind);
    for (const o of res.items) k.at(o.x, floorY, o.z, o.ry, kk => furnishItem(kk, o, theme, rng));
    for (const p of keepParts) k.parts.push(p);
  } }]);
  return piece;
}
// the ceiling lights of a furniture piece (kept when the room is furnished again)
const lightsOf = (furn, floorY) => (furn?.diorama.parts || []).filter(p => furn.pos[1] + p.p[1] - p.s[1] / 2 > floorY + 2.2).map(p => ({ ...p, p: [furn.pos[0] + p.p[0], furn.pos[1] + p.p[1], furn.pos[2] + p.p[2]] }));
function roomName(objects, key, kind, floor) {
  // the building's name of a town room ("駅・") and the floor ("2階の") stay in front
  const prefix = (key.match(/^(?:[^・]+・)?(?:\d+階の)?/) || [''])[0];
  const base = `${prefix}${ROOM_KINDS[kind]?.name || '部屋'}`;
  const taken = new Set(objects.filter(isDio).map(o => o.name));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 20; i++) if (!taken.has(`${base}${i}`)) return `${base}${i}`;
  return `${base}${floor}`;
}
function retagRoom(o, oldKind, kind, name, key, suffix = '') {
  const tags = (o.diorama.tags || []).filter(t => t !== oldKind);
  if (!tags.includes(kind)) tags.push(kind);
  return { ...o, name: `${name}${suffix}`, diorama: { ...o.diorama, title: `${name}${suffix}`, roomOf: key, roomKind: kind, tags } };
}

// ---------------------------------------------------------------------------------------------
// areas: everything that is not ground taken away inside the area (floors one walks on stay), then filled by kind
// ---------------------------------------------------------------------------------------------
const TREE_MODEL = /tree|bush|shrub|pine|palm|sakura|fir|oak|birch|plant/i;
// the parts a walkable collider stands for (floor slabs, steps), and flat paving: these stay
function groundParts(g) {
  const walk = (g.colliders || []).filter(c => c.walk);
  return p => (p.s[1] <= 0.4 && p.s[0] * p.s[2] >= 2 && !p.m) || walk.some(c => Math.abs(c.p[0] - p.p[0]) <= c.s[0] / 2 + 0.1 && Math.abs(c.p[2] - p.p[2]) <= c.s[2] / 2 + 0.1 && Math.abs(c.p[1] - p.p[1]) <= c.s[1] / 2 + 0.15 && p.s[1] <= c.s[1] + 0.3);
}
// take out of one piece what stands inside `inside` (x, z in the world); null when nothing is left
function stripPiece(o, inside, { treesOnly = false, every = 1 } = {}) {
  const g = o.diorama;
  const keep = groundParts(g);
  const W = p => [o.pos[0] + p[0], o.pos[2] + p[2]];
  // trees drawn as models: the model, its stand-in parts and its trunk collider go together
  const models = g.models || [];
  let n = 0;
  const dropModel = models.map(m => { if (!inside(...W(m.p)) || (treesOnly && !TREE_MODEL.test(m.path || ''))) return false; n++; return n % every === 0; });
  const dropSw = p => p.sw !== undefined && dropModel[p.sw];
  const near = (c, list) => list.some(m => Math.hypot(c.p[0] - m.p[0], c.p[2] - m.p[2]) < 0.9);
  const goneModels = models.filter((_, i) => dropModel[i]);
  let parts = g.parts.filter(p => {
    if (dropSw(p)) return false;
    if (p.sw !== undefined) return true;
    if (treesOnly) return true;
    return !inside(...W(p.p)) || keep(p);
  });
  let colliders = g.colliders.filter(c => {
    if (c.walk) return true;
    if (near(c, goneModels) && c.s[0] < 1.6 && c.s[2] < 1.6) return false;
    if (treesOnly) return true;
    return !inside(...W(c.p));
  });
  // trees drawn from shapes (no model): every `every`-th upright trunk goes with the crown above it
  if (treesOnly && every > 1) {
    const trunks = g.parts.filter(p => p.sw === undefined && p.g === 'cyl' && p.s[1] >= 1 && Math.max(p.s[0], p.s[2]) <= 0.9 && !p.r?.[0] && !p.r?.[2] && inside(...W(p.p)));
    const goneT = trunks.filter((_, i) => (n + i + 1) % every === 0);
    if (goneT.length) {
      const crown = p => goneT.some(t => Math.hypot(p.p[0] - t.p[0], p.p[2] - t.p[2]) < 1.7 && p.p[1] >= t.p[1] - t.s[1] / 2 - 0.05 && (p === t || p.m === 'leaf' || p.g === 'sphere' || p.g === 'cone'));
      for (let i = parts.length - 1; i >= 0; i--) if (crown(parts[i])) parts.splice(i, 1);
      for (let i = colliders.length - 1; i >= 0; i--) { const c = colliders[i]; if (!c.walk && c.s[0] < 1.2 && c.s[2] < 1.2 && goneT.some(t => Math.hypot(c.p[0] - t.p[0], c.p[2] - t.p[2]) < 0.6)) colliders.splice(i, 1); }
      n += goneT.length * every;
    }
  }
  const kept = models.filter((_, i) => !dropModel[i]);
  const remap = new Map(); models.forEach((m, i) => { if (!dropModel[i]) remap.set(i, remap.size); });
  if (parts.length === g.parts.length && colliders.length === g.colliders.length && kept.length === models.length) return o;
  if (!parts.length) return null;
  return rebound({ ...o, diorama: { ...g, parts: parts.map(p => (p.sw !== undefined ? { ...p, sw: remap.get(p.sw) } : p)), colliders, ...(g.models ? { models: kept } : {}) } });
}
// a whole piece inside the area and holding nothing walkable goes; others lose what stands inside
function clearArea(objects, area, { keepIds = new Set() } = {}) {
  const out = [], removed = [], changed = [];
  for (const o of objects) {
    if (!isDio(o) || isGround(o) || keepIds.has(o.id) || ['entrance', 'bridge', 'marker'].includes(o.diorama.kind) || o.diorama.floor !== undefined || hasTag(o, INDOOR_TAGS) || !overlapXZ(boxOf(o), area.box)) { out.push(o); continue; }
    const b = boxOf(o);
    const whole = insideShare(b, area.box) >= 0.85 && area.inside((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2) && !(o.diorama.colliders || []).some(c => c.walk);
    if (whole) { removed.push(o); continue; }
    const s = stripPiece(bake(o), area.inside);
    if (s === o || (s && s.diorama.parts.length === o.diorama.parts.length && s.diorama.colliders.length === o.diorama.colliders.length)) { out.push(o); continue; }
    if (!s) { removed.push(o); continue; }
    out.push(s); changed.push(s); removed.push(o);
  }
  return { objects: out, removed, changed };
}
// spots on a grid inside the area where a footprint of radius `r` stands on a floor with nothing in the way
function spotsIn(objects, area, { gap = 3.2, r = 0.8, rng, keepClear = [] }) {
  const world = createSpatialWorld(objects);
  const out = [];
  const { x0, x1, z0, z1 } = area.box;
  for (let x = x0 + gap / 2; x <= x1; x += gap) for (let z = z0 + gap / 2; z <= z1; z += gap) {
    const jx = x + (rng.next() - 0.5) * gap * 0.5, jz = z + (rng.next() - 0.5) * gap * 0.5;
    if (!area.inside(jx, jz) || keepClear.some(([kx, kz, kr]) => Math.hypot(kx - jx, kz - jz) < kr + r)) continue;
    const y = world.floor(jx, jz, 60);
    if (!Number.isFinite(y)) continue;
    let ok = true;
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      const f = world.floor(jx + dx, jz + dz, y + 0.1, 0.2);
      if (Math.abs(f - y) > 0.06 || world.blocked(jx + dx, jz + dz, y) || world.dangerous(jx + dx, jz + dz, y)) { ok = false; break; }
    }
    if (ok) out.push([r3(jx), r3(y), r3(jz)]);
  }
  return out;
}
// the places that must stay clear: the start, the goal, the places the checks walk to, doors of buildings nearby
function keepClearOf(plan) {
  const a = plan.anchors || {};
  return [...[a.spawn, a.goal].filter(Boolean).map(p => [p[0], p[2], 2.4]), ...(plan.districts || []).map(d => [d.p[0], d.p[2], 1.8])];
}
const FILL = {
  forest: { gaps: [3.4, 4.6, 6.2], r: 0.7, put: (k, t, rng) => tree(k, t, rng, t.tree, rng.range(0.85, 1.2)) },
  park: { gaps: [5.5, 7.5], r: 0.8, put: (k, t, rng, i) => (i % 4 === 1 ? bench(k, t) : i % 4 === 3 ? lamp(k, t, t.lamp === 'wall' ? 'post' : t.lamp) : tree(k, t, rng, t.tree, rng.range(0.8, 1.1))), centre: (k, t, rng) => (rng.chance(0.5) ? slide(k, t, rng) : swing(k, t, rng)) },
  plaza: { gaps: [6, 8], r: 0.6, put: (k, t, rng, i) => (i % 2 ? bench(k, t) : lamp(k, t, t.lamp === 'wall' ? 'post' : t.lamp)), centre: (k, t) => tieredFountain(k, t), paving: true },
  flowers: { gaps: [3, 4.2], r: 1.1, put: (k, t, rng) => planter(k, t, rng, 2.2, 1.1), dots: true },
  field: { gaps: [99], r: 0, rows: true },
  market: { gaps: [5.5, 7], r: 1.8, put: (k, t, rng) => marketStall(k, t, rng) },
  pond: { gaps: [99], r: 0, pond: true },
  empty: { gaps: [99], r: 0 },
};
function fillArea(objects, area, kind, theme, key, plan, gap) {
  const F = FILL[kind];
  const rng = createRng(hashString(`${key}|${gap}`));
  const keepClear = keepClearOf(plan);
  const spots = F.put ? spotsIn(objects, area, { gap, r: F.r, rng, keepClear }) : [];
  const world = createSpatialWorld(objects);
  const [cx, cz] = area.centre;
  const cy = world.floor(cx, cz, 60);
  const builds = [];
  const name = `${AREA_KINDS[kind]?.name || '場所'}（作り直し）`;
  builds.push({ name, kind: 'dressing', build: (k, r) => {
    k.tags?.add(kind === 'forest' ? 'tree' : kind === 'flowers' ? 'garden' : kind);
    let i = 0;
    const centreFree = Number.isFinite(cy) && !keepClear.some(([x, z, kr]) => Math.hypot(x - cx, z - cz) < kr + 2.6);
    if (F.centre && centreFree) k.at(cx, cy, cz, 0, kk => F.centre(kk, theme, r));
    for (const [x, y, z] of spots) {
      if (F.centre && centreFree && Math.hypot(x - cx, z - cz) < 3.2) continue;
      k.at(x, y, z, r.range(0, Math.PI * 2), kk => F.put(kk, theme, r, i++));
    }
    const { x0, x1, z0, z1 } = area.box;
    // looks only (no colliders): paving joints, flower dots, crop rows, a pond's water
    if (F.paving || F.dots || F.rows) {
      const step = F.rows ? 1.4 : F.dots ? 1.1 : 2;
      for (let x = x0 + step / 2; x < x1; x += step) for (let z = z0 + step / 2; z < z1; z += step) {
        if (!area.inside(x, z) || keepClear.some(([kx, kz, kr]) => Math.hypot(kx - x, kz - z) < kr * 0.6)) continue;
        const y = world.floor(x, z, 60);
        if (!Number.isFinite(y) || world.blocked(x, z, y)) continue;
        if (F.paving) k.box([x, y + 0.02, z], [step - 0.08, 0.04, step - 0.08], shade(theme.plaza, r.range(0.92, 1.06)), { m: 'plain' });
        else if (F.dots) k.part('sphere', [x + r.range(-0.3, 0.3), y + 0.12, z + r.range(-0.3, 0.3)], [0.28, 0.2, 0.28], r.pick(['#e85a7a', '#f2c94c', '#f4f1ea', '#b07ad8', '#e8743a']), { m: 'leaf' });
        else k.box([x, y + 0.09, z], [step * 0.55, 0.18, step - 0.1], ((Math.round(x / step) % 2) ? '#6f9a3a' : '#7a5a3a'), { m: 'leaf' });
      }
    }
    if (F.pond && Number.isFinite(cy)) {
      const R = Math.min(5.5, (area.r || Math.min(x1 - x0, z1 - z0) / 2) * 0.55);
      const free = keepClear.every(([kx, kz, kr]) => Math.hypot(kx - cx, kz - cz) > R + kr);
      if (free) {
        k.cyl([cx, cy + 0.04, cz], [R * 2, 0.08, R * 2], theme.water || '#4a8ab0', { seg: 28, m: 'water' });
        for (let j = 0; j < 14; j++) { const a = j / 14 * Math.PI * 2; k.part('sphere', [cx + Math.cos(a) * R, cy + 0.12, cz + Math.sin(a) * R], [1.0, 0.36, 0.8], shade(theme.rockTop || '#9a9488', r.range(0.85, 1.1))); }
        k.collider([cx, cy + 0.45, cz], [R * 1.4, 0.9, R * 1.4], false);
      }
    }
    if (!k.parts.length) k.box([cx, (Number.isFinite(cy) ? cy : 0) + 0.01, cz], [0.1, 0.02, 0.1], theme.ground);
  } });
  return buildPieces(theme, `${key}|${gap}`, builds);
}

// ---------------------------------------------------------------------------------------------
// adding: listed items on a free spot near the chosen place; a forest; a bridge over a gap
// ---------------------------------------------------------------------------------------------
// `keep`: the places the checks walk to (an area's own point, the start, the goal) stay clear
function addItems(objects, itemId, theme, near, count, key, keep = []) {
  const item = ADDABLE.find(a => a.id === itemId);
  if (!item) return null;
  const out = [];
  let all = objects;
  for (let i = 0; i < count; i++) {
    const [probe] = buildPieces(theme, `${key}|${i}`, [{ name: item.label, build: (k, rng) => item.build(k, theme, rng) }]);
    if (!probe) break;
    const world = createSpatialWorld(all);
    const others = all.filter(o => isDio(o) && Math.hypot(o.pos[0] - near[0], o.pos[2] - near[1]) < 60 + Math.max(o.size[0], o.size[2]));
    const reachR = Math.max(probe.size[0], probe.size[2]) / 2 + 1.5;
    const avoid = (x, z) => { if (keep.some(([kx, kz]) => Math.hypot(kx - x, kz - z) < reachR)) return true; const y = world.floor(x, z, 60); return !Number.isFinite(y) || crossings([moveBy(probe, [x, y, z])], others).size > 0; };
    const spot = freeSpot(all, near, probe.size[0], probe.size[2], { maxRing: 14, avoid });
    if (!spot) break;
    const [piece] = buildPieces(theme, `${key}|${i}`, [{ name: `${item.label}（足した物）`, title: item.label, build: (k, rng) => k.at(spot[0], spot[1], spot[2], 0, kk => item.build(kk, theme, rng)) }]);
    out.push(piece); all = [...all, piece];
  }
  return out;
}
// a bridge: from the walked floor nearest the chosen spot, the shortest crossing over a gap or water to floor at about
// the same height on the other side (2 to 18 m)
function bridgeFrom(objects, plan, point, theme, key) {
  const analysis = analyzeStage(objects, plan);
  const nav = analysis.nav;
  const spawn = nav.nearest(plan.anchors.spawn[0], plan.anchors.spawn[2], plan.anchors.spawn[1]);
  const reached = nav.search(spawn);
  const world = createSpatialWorld(objects);
  const found = [];
  const starts = nav.nodes.map((n, i) => [n, i]).filter(([n, i]) => reached.reached(i) && Math.hypot(n.x - point[0], n.z - point[2]) < 9);
  for (const [a] of starts.filter((_, j) => j % 3 === 0)) {
    for (let s = 0; s < 16; s++) {
      const ang = s / 16 * Math.PI * 2, dx = Math.cos(ang), dz = Math.sin(ang);
      let gap = 0, t = 0.5, landed = false;
      for (; t <= 18; t += 0.5) {
        const x = a.x + dx * t, z = a.z + dz * t;
        const f = world.floor(x, z, a.h + 1.3, 2.6);
        const ok = Number.isFinite(f) && Math.abs(f - a.h) <= 1.2 && !world.dangerous(x, z, f) && !world.blocked(x, z, f);
        // a low wall (a quay's parapet, under 1.35 m) is opened where the bridge lands; a tall one stops the search
        if (!ok) { if (world.blocked(x, z, a.h) && world.blocked(x, z, a.h + 1.35)) break; gap += 0.5; continue; }
        if (gap >= 1.5) { landed = true; break; }
        gap = 0;
      }
      if (!landed) continue;
      const bx = a.x + dx * t, bz = a.z + dz * t, by = world.floor(bx, bz, a.h + 1.3, 2.6);
      if (!Number.isFinite(by)) continue;
      let clear = true;
      for (let u = 0.5; u < t && clear; u += 0.5) for (const side of [-1.1, 0, 1.1]) {
        const x = a.x + dx * u - dz * side, z = a.z + dz * u + dx * side;
        const y = a.h + (by - a.h) * u / t;
        if (world.blocked(x, z, y) && world.blocked(x, z, y + 1.35)) { clear = false; break; }
      }
      if (!clear) continue;
      const len = t;
      const score = len + Math.hypot(a.x - point[0], a.z - point[2]) * 0.5;
      found.push({ a: [a.x, a.h, a.z], b: [bx, by, bz], len, score, ang, from: a });
    }
  }
  // a bridge is a short cut: walking round from one end to the other is far longer than the bridge (or impossible)
  found.sort((p, q) => p.score - q.score);
  let best = null;
  for (const c of found.slice(0, 60)) {
    const from = nav.nearest(c.a[0], c.a[2], c.a[1]), to = nav.nearest(c.b[0], c.b[2], c.b[1]);
    if (from < 0) continue;
    const s = nav.search(from);
    let walk = Infinity;
    if (to >= 0 && s.reached(to)) { const path = nav.pathTo(s.prev, to); walk = 0; for (let i = 1; i < path.length; i++) walk += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z); }
    if (walk > Math.max(c.len * 3, c.len + 12)) { best = c; break; }
  }
  if (!best) return null;
  const { a, b } = best;
  // the low walls in the bridge's way (2.8 m wide, from bank to bank) are taken out of their pieces
  const ux = (b[0] - a[0]) / best.len, uz = (b[2] - a[2]) / best.len;
  const inLane = (x, z, y, hx, hz) => { const rx = x - a[0], rz = z - a[2]; const along = rx * ux + rz * uz, across = Math.abs(-rx * uz + rz * ux); const reach = Math.hypot(hx, hz); return along > -0.8 - reach && along < best.len + 0.8 + reach && across < 1.4 + Math.min(reach, 0.4) && y < Math.max(a[1], b[1]) + 1.4; };
  const cut = [];
  for (const o of objects) {
    if (!isDio(o) || !(o.diorama.colliders || []).length) continue;
    const low = (q, isC) => {
      if (isC && q.walk) return false;
      const [hs0, hs2] = quarter(q.ry ?? q.r?.[1] ?? 0) ? [q.s[2], q.s[0]] : [q.s[0], q.s[2]];
      const x = o.pos[0] + q.p[0], y = o.pos[1] + q.p[1], z = o.pos[2] + q.p[2];
      const top = y + q.s[1] / 2, bottom = y - q.s[1] / 2;
      if (Math.max(hs0, hs2) > 2.6 || top > Math.max(a[1], b[1]) + 1.4 || bottom < Math.min(a[1], b[1]) - 0.7 || q.s[1] > 1.6) return false;
      return inLane(x, z, bottom, hs0 / 2, hs2 / 2);
    };
    const cols = o.diorama.colliders.filter(c => !low(c, true));
    if (cols.length === o.diorama.colliders.length) continue;
    const parts = o.diorama.parts.filter(p => !(p.g === 'box' && low(p, false)));
    cut.push({ from: o, to: { ...o, diorama: { ...o.diorama, parts, colliders: cols } } });
  }
  const ry = Math.atan2(b[0] - a[0], b[2] - a[2]);
  const run = Math.hypot(b[0] - a[0], b[2] - a[2]) + 1.2;
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const rise = b[1] - a[1];
  const deckY = Math.abs(rise) > 0.3 ? (a[1] + b[1]) / 2 : mid[1];
  return buildPieces(theme, key, [{ name: '橋（足した物）', title: '橋', kind: 'bridge', meta: { deck: [r3(mid[0]), r3(deckY), r3(mid[2])], span: run }, build: k => {
    k.tags?.add('bridge');
    k.at(mid[0], mid[1], mid[2], ry, kk => {
      if (Math.abs(rise) > 0.3) kk.at(0, -rise / 2, -run / 2, 0, k3 => stairs(k3, { width: 2.4, rise: Math.abs(rise), run, color: theme.wood, nosing: theme.trim }));
      else kk.floor([0, -0.12, 0], [2.4, 0.24, run], theme.wood);
      for (const x of [-1.25, 1.25]) {
        kk.solid([x, 0.5, 0], [0.12, 1.0, run - 0.6], shade(theme.wood, 0.8));
        for (let z = -run / 2 + 0.6; z <= run / 2 - 0.6; z += 1.6) kk.box([x, 0.55, z], [0.18, 1.1, 0.18], shade(theme.wood, 0.7));
      }
    });
  } }]).map(p => Object.assign(p, { cut }));
}

// ---------------------------------------------------------------------------------------------
// looks: material, colour, age; the time of day of the stage (or of its joined area)
// ---------------------------------------------------------------------------------------------
const MATERIAL = { brick: ['#9c4a32', 'wall'], wood: ['#8a5f3c', 'wood'], stone: ['#a9a196', null], concrete: ['#9a9a96', 'panel'], glass: ['#7fa8c0', null], white: ['#f1efe8', null], red: ['#b8423a', null], blue: ['#4a6fa8', null], yellow: ['#e2c252', null], green: ['#5f8f52', null], black: ['#3a3a3e', null], pink: ['#e8a0b4', null] };
const isWall = (p, o) => p.g === 'box' && !p.m && Math.max(p.s[0], p.s[2]) >= 1.4 && p.s[1] >= 1.2 && !(o.diorama.colliders || []).some(c => c.walk && Math.abs(c.p[1] - p.p[1]) < 0.2 && Math.abs(c.s[1] - p.s[1]) < 0.2);
function relook(o, look, inside) {
  const g = o.diorama;
  const W = p => [o.pos[0] + p[0], o.pos[2] + p[2]];
  let wallColors = new Set(g.parts.filter(p => isWall(p, o)).map(p => p.c));
  // low walls and blocks (cover, crates) have no tall wall: their plain boxes take the material
  if (!wallColors.size) wallColors = new Set(g.parts.filter(p => p.g === 'box' && !p.m && p.s[1] >= 0.3).map(p => p.c));
  const parts = g.parts.map(p => {
    if (inside && !inside(...W(p.p))) return p;
    if (look === 'old') return { ...p, c: p.m === 'glow' ? p.c : mix(shade(p.c, 0.8), '#6f6252', 0.28) };
    if (look === 'new') return { ...p, c: p.m === 'glow' ? p.c : mix(shade(p.c, 1.1), '#ffffff', 0.08) };
    const M = MATERIAL[look];
    if (!M || !wallColors.has(p.c) || p.m) return p;
    const out = { ...p, c: shade(M[0], 0.94 + (Math.abs(p.p[0] * 3 + p.p[2] * 7) % 1) * 0.12) };
    if (M[1]) out.tx = M[1]; else delete out.tx;
    if (look === 'glass') out.m = 'glass';
    return out;
  });
  return { ...o, diorama: { ...g, parts, look: look } };
}
const unlit = p => { const q = { ...p, c: p.nightOf }; delete q.m; delete q.nightOf; return q; };
function nightGlass(o, mood, theme) {
  const glass = new Set(['#3f5a6e', '#4f6f88', '#5d7f96']);
  const parts = o.diorama.parts.map(p => (mood === 'night' && glass.has(p.c) && !p.m ? { ...p, c: theme.glow, m: 'glow', nightOf: p.c } : mood !== 'night' && p.nightOf ? unlit(p) : p));
  return { ...o, diorama: { ...o.diorama, parts } };
}

// ---------------------------------------------------------------------------------------------
// the request: the reading applied to the chosen place
// ---------------------------------------------------------------------------------------------
const fail = (reason, extra = {}) => ({ ok: false, reason, ...extra });
const help = reason => fail(reason, { help: EDIT_HELP });

// `objects`: the stage now; `session`: { report, plan, request }; `selection`: { id, point }; `reading`: from
// editWords.js; `serial`: a number that makes the new pieces' names and random streams differ between edits.
export function applyEdit({ objects, session, selection = {}, reading, serial = 1, view = null, before = null }) {
  if (!reading || reading.action === 'unknown') return help('頼みを読み取れませんでした。');
  if (!session?.plan) return fail('このステージは作り直せません（生成したステージだけです）。');
  const plan = effectivePlan(session.plan, objects);
  let obj = objects.find(o => o.id === selection.id) || null;
  if (!obj && !selection.point) return fail('直したい所をクリックで選んでから、1文を書いてください。');
  // a row of houses drawn as one piece: the clicked house on its own (the rest of the row is the same as before)
  if (obj && ROW_ACTIONS.has(reading.action) && reading.unit !== 'area' && reading.unit !== 'room') {
    const row = splitRow(obj, selection.point, new Set(objects.map(o => o.name)));
    if (row) { before = (before?.checks && before) || known.get(objects) || null; objects = replaceIn(objects, [obj], [row.rest, row.house]); obj = row.house; }
    else if (hasTag(obj, ['house']) && Math.max(obj.size[0], obj.size[2]) > 24) return fail(`「${label(obj)}」は家がいくつも並んだ部品です。直したい家の壁や屋根をクリックしてから頼んでください。`);
  }
  const theme = themeNow(session, objects);
  const key = `${session.report?.seed ?? 0}|edit${serial}|${reading.action}|${reading.value || reading.look || reading.dir || ''}`;
  const point = selection.point || (obj ? [obj.pos[0], obj.pos[1] - obj.size[1] / 2, obj.pos[2]] : null);
  const ctx = { objects, session, plan, obj, theme, key, point, reading, view, serial, beforeAnalysis: before };
  const action = { kind: doKind, add: doAdd, remove: doRemove, thin: doThin, resize: doResize, floors: doFloors, move: doMove, turn: doTurn, look: doLook }[reading.action];
  if (!action) return help('頼みを読み取れませんでした。');
  try { return action(ctx); } catch (error) { return fail(`作り直しの途中で問題が起きたため、元のままにしました（${error.message}）。`); }
}

// try candidate results in order; the first one that passes the checks is taken
function firstPassing(ctx, candidates) {
  let last = null;
  for (const c of candidates) {
    if (!c) continue;
    if (c.error) { last = last || fail(c.error); continue; }
    const after = c.patch ? withPatch(c.objects, c.patch) : c.objects;
    const j = judgeChange({ before: ctx.objects, after, plan: ctx.session.plan, changed: c.changed, removedIds: c.removedIds || [], reach: c.reach || [], beforeAnalysis: ctx.beforeAnalysis });
    if (j.ok) return { ok: true, objects: after, summary: c.summary, select: c.select || c.changed?.[0]?.id || null, analysis: j.analysis, before: j.before, note: c.note || '' };
    last = fail(`作り直せませんでした：${j.reasons.join('、')}ため。元のままです。`, { reasons: j.reasons, tried: c.summary });
  }
  return last || fail('作り直せる形が見つかりませんでした。元のままです。');
}
const replaceIn = (objects, removed, added) => { const gone = new Set(removed.map(o => o.id)); const out = []; let put = false; for (const o of objects) { if (gone.has(o.id)) { if (!put) { out.push(...added); put = true; } continue; } out.push(o); } if (!put) out.push(...added); return out; };
// what the words decide when the sentence names no unit: a room before its building, a building before a piece
function unitFor(ctx, wanted) {
  const { objects, plan, obj, reading } = ctx;
  const u = reading.unit && reading.unit !== 'auto' ? reading.unit : wanted;
  if (u === 'room') return obj && roomOf(objects, plan, obj) ? 'room' : null;
  if (u === 'building') return obj && buildingGroup(objects, obj) ? 'building' : null;
  if (u === 'area') return 'area';
  if (u === 'piece') return obj && !isGround(obj) ? 'piece' : 'area';
  // auto
  if (obj && roomOf(objects, plan, obj)) return 'room';
  if (obj && buildingGroup(objects, obj)) return 'building';
  if (obj && !isGround(obj) && Math.max(obj.size[0], obj.size[2]) <= 30) return 'piece';
  return 'area';
}

// ---- 1. kind ----
function doKind(ctx) {
  const { reading } = ctx;
  const of = reading.kindOf || (ROOM_KINDS[reading.value] ? 'room' : AREA_KINDS[reading.value] ? 'area' : 'building');
  if (of === 'room') return kindRoom(ctx);
  if (of === 'area') return kindArea(ctx);
  return kindBuildingEdit(ctx);
}
function kindRoom(ctx) {
  const { objects, plan, obj, theme, key, reading } = ctx;
  const R = obj && roomOf(objects, plan, obj);
  if (!R) return fail(`部屋を選んでから頼んでください（「${ROOM_KINDS[reading.value]?.name || reading.value}」は部屋の種類です）。`);
  // (2026-12-08, docs chapter 65) said with the chosen room's own name: a school's hall is its 図書室, and
  // 「大広間・ホールは…」 read as if another room had been chosen
  if (R.room.role === 'hall') return fail(`「${String(R.room.name || '大広間').replace(/^[0-9]+階の/, '')}」はこの建物の中心の部屋（みんなが集まる部屋）なので、部屋の種類を変えられません。まわりの部屋を選んでください。`);
  const kind = reading.value;
  const oldKind = R.main?.diorama.roomKind || R.room.kind;
  if (oldKind === kind) return fail(`この部屋はもう${ROOM_KINDS[kind].name}です。`);
  const floorY = R.floorP ? floorAt(objects, R.floorP.pos[0], R.floorP.pos[2], R.floorP.pos[1]) : R.main.pos[1] - R.main.size[1] / 2;
  const doors = doorsOf(objects, R.rects, floorY, new Set(R.furn ? [R.furn.id] : []));
  const name = roomName(objects, R.key, kind, R.floor);
  const furn = furnishPiece(theme, key, { name: `${name}の家具`, rects: R.rects, doors, kind, floorY, keepParts: lightsOf(R.furn, floorY) });
  const added = [], removed = [];
  if (R.furn) removed.push(R.furn);
  if (furn) added.push({ ...retagRoom(furn, oldKind, kind, name, R.key, 'の家具'), ...(R.furn?.diorama.floor !== undefined ? { diorama: { ...retagRoom(furn, oldKind, kind, name, R.key, 'の家具').diorama, floor: R.furn.diorama.floor } } : {}) });
  let next = replaceIn(objects, removed, added);
  const rug = ROOM_FLOORS[oldKind], rug2 = ROOM_FLOORS[kind] || ROOM_FLOORS.room;
  next = next.map(o => {
    if (o === R.main) return retagRoom(o, oldKind, kind, name, R.key);
    if (o === R.floorP) { const r2 = retagRoom(o, oldKind, kind, name, R.key, 'の床'); return { ...r2, diorama: { ...r2.diorama, parts: r2.diorama.parts.map(p => (p.c === rug ? { ...p, c: rug2 } : p)) } }; }
    return o;
  });
  const reach = doors.slice(0, 2).map(([x, z]) => ({ name, p: [x, floorY, z], within: 2.5 }));
  return firstPassing(ctx, [{ objects: next, changed: added, removedIds: removed.map(o => o.id), reach, summary: `「${label(R.main || obj)}」を${ROOM_KINDS[kind].name}にしました`, select: R.main?.id }]);
}
function kindBuildingEdit(ctx) {
  const { objects, obj, theme, key, reading } = ctx;
  const G = obj && buildingGroup(objects, obj);
  if (!G) return fail(`建物を選んでから頼んでください（「${BUILDING_KINDS[reading.value]?.name || reading.value}」は建物の種類です）。`);
  const kind = reading.value;
  if (G.indoor) {
    const indoorKind = INDOOR_KIND_OF[kind];
    if (!indoorKind) return fail(`中を歩ける大きな建物は、${Object.keys(INDOOR_KIND_OF).map(k => BUILDING_KINDS[k].name).join('・')}にできます（${BUILDING_KINDS[kind]?.name || kind}はできません）。`);
    return indoorSwap(ctx, G, indoorKind, null, `建物を${BUILDING_KINDS[kind].name}にしました`);
  }
  const was = obj.diorama.editKind || 'house';
  if (was === kind) return fail(`この建物はもう${BUILDING_KINDS[kind].name}です。`);
  const r = rebuildSmall(theme, key, bake(obj), kind);
  if (!r) return fail('この建物の形を読み取れませんでした。');
  const next = replaceIn(objects, [obj], [r.piece]);
  return firstPassing(ctx, [{ objects: next, changed: [r.piece], removedIds: [obj.id], reach: [{ name: BUILDING_KINDS[kind].name, p: r.door, within: 3.5 }], summary: `「${label(obj)}」を${BUILDING_KINDS[kind].name}にしました` }]);
}
function indoorSwap(ctx, G, indoorKind, floors, summary) {
  const { objects, session, plan, key } = ctx;
  // a town's building one walks into is built with the whole town (its rooms, the town's own checks): not one by one
  if (plan.town) return fail('町の中の入れる建物は、種類や階の数をまだ変えられません。部屋を選んで「この部屋を図書室に」「この部屋を広げて」のように頼むか、外観だけの家を選んでください。');
  const sp = plan.anchors.spawn;
  const fp = G.footprint;
  if (sp[0] > fp.x0 && sp[0] < fp.x1 && sp[2] > fp.z0 && sp[2] < fp.z1) return fail('建物の中から始まるステージなので、建物ごとは作り直せません。部屋を選んで「この部屋を〜に」と頼んでください。');
  const r = rebuildIndoor(objects, session, G, indoorKind, floors, key);
  if (r.error) return fail(`${r.error}。元のままです。`);
  const next = replaceIn(objects, G.pieces, r.pieces);
  const changedNames = new Set(r.districts.map(d => d.name));
  const reach = r.districts.filter(d => !(plan.districts || []).some(o => o.name === d.name && o.p.join() === d.p.join())).slice(0, 4).map(d => ({ name: d.name, p: d.p, within: 3 }));
  return firstPassing(ctx, [{ objects: next, changed: r.pieces, removedIds: G.pieces.map(o => o.id), reach, patch: { districts: r.districts, ...(r.floorGraph ? { floorGraph: r.floorGraph } : {}), ...(r.donor ? { donor: r.donor, noCustom: false } : { noCustom: true }) }, summary, note: changedNames.size ? '' : '' , select: r.pieces.find(o => o.diorama.roof)?.id || r.pieces[0]?.id }]);
}
function kindArea(ctx) {
  const { objects, obj, point, theme, key, reading, plan } = ctx;
  const area = areaOf(objects, obj && unitFor(ctx, 'area') === 'area' ? obj : null, point);
  if (!area) return fail('場所をクリックしてから頼んでください。');
  const kind = reading.value;
  const keepIds = new Set(area.kind === 'piece' ? [] : []);
  const cleared = clearArea(objects, area, { keepIds });
  const cands = FILL[kind].gaps.map(gap => {
    const added = fillArea(cleared.objects, area, kind, theme, key, plan, gap);
    return { objects: [...cleared.objects, ...added], changed: [...cleared.changed, ...added], removedIds: cleared.removed.map(o => o.id), summary: `${area.name === 'このあたり' ? 'このあたり' : `「${area.name}」`}を${AREA_KINDS[kind].name}にしました`, select: added[0]?.id };
  });
  return firstPassing(ctx, cands);
}

// ---- 2. add ----
function doAdd(ctx) {
  const { objects, obj, point, theme, key, reading, plan } = ctx;
  const what = reading.value;
  if (what === 'floor') return doFloors({ ...ctx, reading: { ...reading, action: 'floors', amount: '+1', unit: 'building' } });
  const near = point ? [point[0], point[2]] : [obj.pos[0], obj.pos[2]];
  if (what === 'forest' || what === 'pond' || (what === 'tree' && reading.amount === 'more')) {
    // (2026-12-08, docs chapter 65) a forest as wide as the place chosen: a third of the chosen piece's shorter side
    // (8 to 18 m round; the ground of a whole stage gives the widest), not one clump of 8 m whatever was chosen
    const R = what === 'pond' ? 7 : Math.max(8, Math.min(18, obj ? Math.min(obj.size[0], obj.size[2]) / 3 : 8));
    const area = { kind: 'circle', r: R, centre: near, box: { x0: near[0] - R, x1: near[0] + R, z0: near[1] - R, z1: near[1] + R }, inside: (x, z) => Math.hypot(x - near[0], z - near[1]) <= R, name: 'このあたり' };
    const kind = what === 'pond' ? 'pond' : 'forest';
    const cands = FILL[kind].gaps.map(gap => { const added = fillArea(objects, area, kind, theme, key, plan, gap); return { objects: [...objects, ...added], changed: added, summary: `${AREA_KINDS[kind].name}を足しました${kind === 'forest' ? `（半径${Math.round(R)}mの広さ）` : ''}`, select: added[0]?.id }; });
    return firstPassing(ctx, cands);
  }
  if (what === 'bridge') {
    const pieces = bridgeFrom(objects, plan, point || obj.pos, theme, key);
    if (!pieces?.length) return fail('近くに橋をかけられる切れ目（水や谷をはさんで、同じくらいの高さの歩ける所）が見つかりませんでした。川や谷の手前をクリックしてから頼んでください。');
    const b = pieces[0];
    const cut = b.cut || [];
    delete b.cut;
    const opened = objects.map(o => cut.find(c => c.from === o)?.to || o);
    return firstPassing(ctx, [{ objects: [...opened, b], changed: [b, ...cut.map(c => c.to)], removedIds: cut.map(c => c.from.id), reach: [{ name: '橋', p: b.diorama.deck, within: 2 }], summary: `${Math.round(b.diorama.span)}mの橋をかけました` }]);
  }
  const itemId = what === 'house' && obj && buildingGroup(objects, obj) ? 'house' : what;
  const count = typeof reading.amount === 'number' ? reading.amount : reading.amount === 'more' ? 3 : 1;
  const keep = [...(ctx.plan.districts || []).map(d => [d.p[0], d.p[2]]), ...['spawn', 'goal'].map(a => ctx.plan.anchors?.[a]).filter(Boolean).map(p => [p[0], p[2]])];
  const added = addItems(objects, itemId, theme, near, count, key, keep);
  const item = ADDABLE.find(a => a.id === itemId);
  if (!added?.length) return fail(item ? `近くに「${item.label}」を置ける平らで空いた場所がありませんでした。` : '足す物を読み取れませんでした。', item ? {} : { help: EDIT_HELP });
  return firstPassing(ctx, [{ objects: [...objects, ...added], changed: added, summary: `「${item.label}」を${added.length > 1 ? `${added.length}つ` : ''}足しました${added.length < count ? `（空いた場所が${added.length}つ分でした）` : ''}`, select: added[0].id }]);
}

// ---- 3. remove / thin ----
function doRemove(ctx) {
  const { objects, obj, point, plan, reading } = ctx;
  // a chosen piece goes as a whole, however big, unless the words say the area
  const unit = obj && !isGround(obj) && (!reading.unit || reading.unit === 'auto') && !roomOf(objects, plan, obj) && !buildingGroup(objects, obj) ? 'piece' : unitFor(ctx, null);
  if (unit === 'room') {
    const R = roomOf(objects, plan, obj);
    if (!R.furn) return fail('この部屋には片付ける家具がありません。');
    return firstPassing(ctx, [{ objects: objects.filter(o => o !== R.furn), changed: [], removedIds: [R.furn.id], summary: `「${label(R.main || obj)}」の家具を片付けて空き部屋にしました`, note: '（部屋そのものは建物の一部なので残します）' }]);
  }
  if (unit === 'building' || unit === 'piece') {
    const G = unit === 'building' ? buildingGroup(objects, obj) : { pieces: [obj], footprint: boxOf(obj) };
    const sp = plan.anchors.spawn, fp = G.footprint;
    if (unit === 'building' && sp[0] > fp.x0 && sp[0] < fp.x1 && sp[2] > fp.z0 && sp[2] < fp.z1 && sp[1] >= fp.y0 - 1 && sp[1] <= fp.y1) return fail('スタート地点がある建物なので消せません。');
    const ids = new Set(G.pieces.map(o => o.id));
    // the places the checks walked to inside what goes are let go (said in the note)
    const inside = d => d.p[0] > fp.x0 && d.p[0] < fp.x1 && d.p[2] > fp.z0 && d.p[2] < fp.z1 && d.p[1] >= fp.y0 - 1 && d.p[1] <= fp.y1;
    const gone = (plan.districts || []).filter(inside);
    // the building the plan's own checks are about (its rooms are the floor graph's) takes those checks with it
    const own = G.indoor && gone.some(d => (plan.floorGraph?.rooms || []).some(m => m.name === d.name));
    const patch = gone.length ? { districts: (plan.districts || []).filter(d => !inside(d)), ...(own ? { noCustom: true, donor: null } : {}) } : null;
    const name = unit === 'building' && G.pieces.length > 1 ? (own && BUILDINGS[plan.floorGraph?.building]?.name) || '建物' : label(obj);
    return firstPassing(ctx, [{ objects: objects.filter(o => !ids.has(o.id)), changed: [], removedIds: [...ids], patch, summary: `「${name}」${unit === 'building' && G.pieces.length > 1 ? `（${G.pieces.length}部品）` : ''}を消しました${reading.value === 'empty' ? '（空き地にしました）' : ''}`, note: gone.length ? `（${own ? '建物の中の部屋の検査と、' : ''}そこにあった${gone.map(d => d.name).slice(0, 3).join('・')}${gone.length > 3 ? 'など' : ''}への検査は外しました）` : '' }]);
  }
  const area = areaOf(objects, obj, point);
  if (!area) return fail('場所をクリックしてから頼んでください。');
  const cleared = clearArea(objects, area);
  if (!cleared.removed.length) return fail('このあたりには消せる物がありません（地面や歩く床は消しません）。');
  return firstPassing(ctx, [{ objects: cleared.objects, changed: cleared.changed, removedIds: cleared.removed.map(o => o.id), summary: `${area.kind === 'piece' ? `「${area.name}」` : 'このあたり'}の物を片付けました（地面と歩く床は残しました）` }]);
}
function doThin(ctx) {
  const { objects, obj, point, reading } = ctx;
  const unit = unitFor(ctx, null);
  const treey = obj && !isGround(obj) && (hasTag(obj, ['tree']) || (obj.diorama.models || []).some(m => TREE_MODEL.test(m.path || '')));
  const target = unit === 'piece' || unit === 'building' || (treey && reading.unit !== 'area') ? { box: boxOf(obj), inside: () => true, only: obj } : areaOf(objects, obj, point);
  if (!target) return fail('場所をクリックしてから頼んでください。');
  const pass = every => {
    let removed = [], changed = [], n = 0;
    const out = [];
    for (const o of objects) {
      if (!isDio(o) || isGround(o) || (target.only && o !== target.only) || !overlapXZ(boxOf(o), target.box)) { out.push(o); continue; }
      const wholeTree = hasTag(o, ['tree']) && !(o.diorama.colliders || []).some(c => c.walk) && Math.max(o.size[0], o.size[2]) < 8;
      if (wholeTree && target.inside(o.pos[0], o.pos[2])) { n++; if (n % every === 0) { removed.push(o); continue; } out.push(o); continue; }
      const s = (o.diorama.models || []).some(m => TREE_MODEL.test(m.path || '')) || hasTag(o, ['tree']) ? stripPiece(bake(o), target.inside, { treesOnly: true, every }) : o;
      if (s === o) { out.push(o); continue; }
      removed.push(o);
      if (s) { out.push(s); changed.push(s); }
    }
    return { removed, changed, out };
  };
  // half the trees; a place with a single tree loses that one
  let { removed, changed, out } = pass(2);
  if (!removed.length) ({ removed, changed, out } = pass(1));
  const trees = list => list.reduce((t, o) => t + (o.diorama?.models || []).filter(m => TREE_MODEL.test(m.path || '')).length + (o.diorama?.parts || []).filter(p => p.sw === undefined && p.g === 'cyl' && p.s[1] >= 1 && Math.max(p.s[0], p.s[2]) <= 0.9 && !p.r?.[0] && !p.r?.[2] && hasTag(o, ['tree'])).length, 0);
  const less = trees(objects) - trees(out);
  if (!removed.length) return fail('このあたりに減らせる木がありません。');
  return firstPassing(ctx, [{ objects: out, changed, removedIds: removed.map(o => o.id), summary: less > 1 ? `木を半分ほどに減らしました（${less}本減らしました）` : '木を1本減らしました' }]);
}

// ---- 4. resize / floors ----
function scaleXZ(o, f) {
  const g = o.diorama;
  const sp = p => [r3(p[0] * f), p[1], r3(p[2] * f)];
  return rebound({ ...o, diorama: { ...g, parts: g.parts.map(p => ({ ...p, p: sp(p.p), s: [r3(p.s[0] * f), p.s[1], r3(p.s[2] * f)] })), colliders: g.colliders.map(c => ({ ...c, p: sp(c.p), s: [r3(c.s[0] * f), c.s[1], r3(c.s[2] * f)] })), hazards: (g.hazards || []).map(h => ({ ...h, p: sp(h.p), s: [r3(h.s[0] * f), h.s[1], r3(h.s[2] * f)] })), anims: (g.anims || []).map(n => (n.center ? { ...n, center: sp(n.center) } : n)), ...(g.models ? { models: g.models.map(m => ({ ...m, p: sp(m.p) })) } : {}) } });
}
function doResize(ctx) {
  const { objects, obj, reading } = ctx;
  const unit = unitFor(ctx, null);
  if (unit === 'room') return reading.amount === 'less' ? shrinkRoom(ctx) : growRoom(ctx);
  if (!obj || isGround(obj)) return fail('広げる・狭める物（広場・建物・部屋など）をクリックしてから頼んでください。');
  if (unit === 'building' && buildingGroup(objects, obj)?.indoor) return fail('中を歩ける建物の大きさは変えられません。部屋を選んで「この部屋を広げて」、または「3階建てに」と頼んでください。');
  const base = bake(obj);
  const fs = reading.amount === 'less' ? [0.75, 0.85] : [1.35, 1.2];
  // the clutter on the grown ground (benches, lamps, small props) is moved out of the way first
  const cands = fs.map(f => {
    const grown = scaleXZ(base, f);
    // the piece keeps its foot where it was
    const fixed = { ...grown, pos: [grown.pos[0] - (grown.pos[0] - obj.pos[0]), grown.pos[1], grown.pos[2] - (grown.pos[2] - obj.pos[2])] };
    let next = replaceIn(objects, [obj], [fixed]);
    const removedIds = [obj.id];
    if (f > 1) {
      const nb = boxOf(fixed), ob = boxOf(obj);
      const clutter = next.filter(o => isDio(o) && o !== fixed && !isGround(o) && Math.max(o.size[0], o.size[2]) < 4 && !(o.diorama.colliders || []).some(c => c.walk) && overlapXZ(boxOf(o), nb) && !overlapXZ(boxOf(o), ob) && ['added', 'dressing'].includes(o.diorama.kind));
      next = next.filter(o => !clutter.includes(o));
      removedIds.push(...clutter.map(o => o.id));
    }
    return { objects: next, changed: [fixed], removedIds, summary: `「${label(obj)}」を${f > 1 ? '広げ' : '狭め'}ました（${Math.round(f * 100)}%）` };
  });
  return firstPassing(ctx, cands);
}
function doFloors(ctx) {
  const { objects, obj, theme, key, reading } = ctx;
  const G = obj && buildingGroup(objects, obj);
  if (!G) return fail('建物をクリックしてから頼んでください。');
  if (G.indoor) {
    const pieces = G.pieces;
    const now = Math.max(1, ...pieces.map(o => (o.diorama.floor ?? 0) + 1));
    const want = typeof reading.amount === 'number' ? reading.amount : now + (reading.amount === '-1' ? -1 : 1);
    if (want < 1 || want > 4) return fail('中を歩ける建物は1〜4階建てにできます。');
    if (want === now) return fail(`この建物はもう${now}階建てです。`);
    const kind = Object.entries(BUILDINGS).find(([id]) => pieces.some(o => hasTag(o, [id])))?.[0] || ctx.session.plan?.floorGraph?.building || 'house';
    return indoorSwap(ctx, G, effectivePlan(ctx.session.plan, objects).floorGraph?.building || kind, want, `建物を${want}階建てにしました`);
  }
  const b = bodyOf(bake(obj));
  const kind = obj.diorama.editKind || 'house';
  const want = typeof reading.amount === 'number' ? reading.amount : b.floors + (reading.amount === '-1' ? -1 : 1);
  if (want < 1 || want > 8) return fail('1〜8階建てにできます。');
  if (want === b.floors) return fail(`この建物はもう${want}階建てです。`);
  const r = rebuildSmall(theme, key, bake(obj), kind, { floors: want });
  return firstPassing(ctx, [{ objects: replaceIn(objects, [obj], [{ ...r.piece, name: obj.name, diorama: { ...r.piece.diorama, title: label(obj) } }]), changed: [r.piece], removedIds: [obj.id], reach: [{ name: '入口', p: r.door, within: 3.5 }], summary: `「${label(obj)}」を${want}階建てにしました` }]);
}
// rooms: the next room (not a corridor, stairs or the hall) joined on; the wall between them taken out
function neighbourRooms(plan, R) {
  const fg = R.fg;
  const edges = (a, b) => a.some(([x0, z0, x1, z1]) => b.some(([u0, w0, u1, w1]) => ((Math.abs(x1 - u0) < 0.01 || Math.abs(u1 - x0) < 0.01) && Math.min(z1, w1) - Math.max(z0, w0) > 3.9) || ((Math.abs(z1 - w0) < 0.01 || Math.abs(w1 - z0) < 0.01) && Math.min(x1, u1) - Math.max(x0, u0) > 3.9)));
  return fg.rooms.map((m, i) => ({ m, i })).filter(({ m, i }) => i !== R.index && (m.floor || 0) === R.floor && m.role === 'room' && edges(R.room.rects, m.rects));
}
// the walls on the lines between two sets of cells (a wall part spanning more is cut to what is outside the shared run)
function cutShared(o, rectsA, rectsB) {
  const segs = [];
  for (const [x0, z0, x1, z1] of rectsA) for (const [u0, w0, u1, w1] of rectsB) {
    if (Math.abs(x1 - u0) < 0.01) segs.push({ ax: 'x', at: x1, lo: Math.max(z0, w0), hi: Math.min(z1, w1) });
    if (Math.abs(u1 - x0) < 0.01) segs.push({ ax: 'x', at: x0, lo: Math.max(z0, w0), hi: Math.min(z1, w1) });
    if (Math.abs(z1 - w0) < 0.01) segs.push({ ax: 'z', at: z1, lo: Math.max(x0, u0), hi: Math.min(x1, u1) });
    if (Math.abs(w1 - z0) < 0.01) segs.push({ ax: 'z', at: z0, lo: Math.max(x0, u0), hi: Math.min(x1, u1) });
  }
  const cut = list => list.flatMap(b => {
    const q = quarter(b.r?.[1] ?? b.ry ?? 0);
    const sx = q ? b.s[2] : b.s[0], sz = q ? b.s[0] : b.s[2];
    const wx = o.pos[0] + b.p[0], wz = o.pos[2] + b.p[2];
    for (const s of segs) {
      const across = s.ax === 'x' ? Math.abs(wx - s.at) : Math.abs(wz - s.at);
      const thick = s.ax === 'x' ? sx : sz;
      if (across > 0.35 || thick > 0.6) continue;
      const c = s.ax === 'x' ? wz : wx, half = (s.ax === 'x' ? sz : sx) / 2;
      const lo = c - half, hi = c + half;
      if (hi <= s.lo + 0.05 || lo >= s.hi - 0.05) continue;
      // keep what lies outside the shared run
      const keep = [[lo, Math.min(hi, s.lo)], [Math.max(lo, s.hi), hi]].filter(([a, z]) => z - a > 0.05);
      return keep.map(([a, z]) => {
        const len = z - a, mid = (a + z) / 2 - (s.ax === 'x' ? o.pos[2] : o.pos[0]);
        const s2 = [...b.s];
        if (s.ax === 'x') { if (q) s2[0] = len; else s2[2] = len; } else { if (q) s2[2] = len; else s2[0] = len; }
        const p2 = s.ax === 'x' ? [b.p[0], b.p[1], r3(mid)] : [r3(mid), b.p[1], b.p[2]];
        return { ...b, p: p2, s: s2.map(r3) };
      });
    }
    return [b];
  });
  return { ...o, diorama: { ...o.diorama, parts: cut(o.diorama.parts), colliders: cut(o.diorama.colliders) } };
}
function growRoom(ctx) {
  const { objects, plan, obj, theme, key } = ctx;
  const R = roomOf(objects, plan, obj);
  const nbs = neighbourRooms(plan, R).sort((a, b) => a.m.rects.length - b.m.rects.length);
  if (!nbs.length) return fail('となりに合わせて広げられる部屋がありません（廊下・階段・ホールとは合わせません）。');
  const kind = R.main?.diorama.roomKind || R.room.kind;
  const cands = nbs.slice(0, 2).map(({ m, i }) => {
    const nKey = `${R.prefix}${m.name}`;
    const N = roomOf(objects, plan, objects.find(o => isDio(o) && (o.diorama.roomOf || baseName(o.diorama.sourceName || o.name)) === nKey) || { role: 'diorama', diorama: {}, name: nKey });
    if (!N?.main) return null;
    // the rects of the neighbour in this stage's coordinates (matched like the room's own)
    const shift = [R.rects[0][0] - R.room.rects[0][0], R.rects[0][1] - R.room.rects[0][1]];
    const nRects = N.rects;
    const rects = [...R.rects, ...nRects];
    const floorY = R.floorP ? floorAt(objects, R.floorP.pos[0], R.floorP.pos[2], R.floorP.pos[1]) : R.main.pos[1] - R.main.size[1] / 2;
    const main = rebound(cutShared(R.main, R.rects, nRects));
    const nMain = rebound(cutShared(N.main, nRects, R.rects));
    // the neighbour's walls join the room's piece
    const joined = rebound({ ...main, diorama: { ...main.diorama, parts: [...main.diorama.parts, ...nMain.diorama.parts.map(p => ({ ...p, p: [r3(p.p[0] + nMain.pos[0] - main.pos[0]), r3(p.p[1] + nMain.pos[1] - main.pos[1]), r3(p.p[2] + nMain.pos[2] - main.pos[2])] }))], colliders: [...main.diorama.colliders, ...nMain.diorama.colliders.map(c => ({ ...c, p: [r3(c.p[0] + nMain.pos[0] - main.pos[0]), r3(c.p[1] + nMain.pos[1] - main.pos[1]), r3(c.p[2] + nMain.pos[2] - main.pos[2])] }))] } });
    const rug = ROOM_FLOORS[kind] || ROOM_FLOORS.room;
    const floorJoined = R.floorP && N.floorP ? rebound({ ...R.floorP, diorama: { ...R.floorP.diorama, parts: [...R.floorP.diorama.parts, ...N.floorP.diorama.parts.map(p => ({ ...p, c: p.c === ROOM_FLOORS[N.room.kind] ? rug : p.c, p: [r3(p.p[0] + N.floorP.pos[0] - R.floorP.pos[0]), r3(p.p[1] + N.floorP.pos[1] - R.floorP.pos[1]), r3(p.p[2] + N.floorP.pos[2] - R.floorP.pos[2])] }))], colliders: [...R.floorP.diorama.colliders, ...N.floorP.diorama.colliders.map(c => ({ ...c, p: [r3(c.p[0] + N.floorP.pos[0] - R.floorP.pos[0]), r3(c.p[1] + N.floorP.pos[1] - R.floorP.pos[1]), r3(c.p[2] + N.floorP.pos[2] - R.floorP.pos[2])] }))] } }) : R.floorP;
    const without = objects.filter(o => o !== R.furn && o !== N.furn && o !== N.main && o !== N.floorP);
    const doors = doorsOf(without.map(o => (o === R.main ? joined : o)), rects, floorY);
    const name = label(R.main);
    const furn = furnishPiece(theme, key, { name: `${name}の家具`, rects, doors, kind, floorY, keepParts: [...lightsOf(R.furn, floorY), ...lightsOf(N.furn, floorY)] });
    const furnT = furn && { ...furn, name: `${name}の家具`, diorama: { ...furn.diorama, title: `${name}の家具`, roomOf: R.key, roomKind: kind, ...(R.furn?.diorama.floor !== undefined ? { floor: R.furn.diorama.floor } : {}) } };
    const removed = [R.main, R.floorP, R.furn, N.main, N.floorP, N.furn].filter(Boolean);
    const added = [joined, floorJoined !== R.floorP ? floorJoined : null, furnT].filter(Boolean);
    let next = replaceIn(objects, removed, added);
    if (floorJoined === R.floorP && R.floorP) next = [...next, R.floorP];
    const fg = R.fg;
    const toPlan = rs => rs.map(([x0, z0, x1, z1]) => [x0 - shift[0], z0 - shift[1], x1 - shift[0], z1 - shift[1]]);
    const patch = { ...graphPatch(plan, R, { ...fg, rooms: fg.rooms.filter((_, j) => j !== i).map(mm => (mm.name === R.rname ? { ...mm, rects: [...mm.rects, ...toPlan(nRects)], cells: mm.cells + m.cells } : mm)) }), districts: (plan.districts || []).filter(d => d.name !== m.name && d.name !== nKey) };
    return { objects: next, changed: added, removedIds: removed.map(o => o.id), patch, reach: doors.slice(0, 2).map(([x, z]) => ({ name, p: [x, floorY, z], within: 2.5 })), summary: `「${name}」をとなりの「${m.name}」の所まで広げました`, select: joined.id };
  });
  if (!cands.some(Boolean)) return fail('となりの部屋の壁と床が見つからず、合わせて広げられませんでした。元のままです。');
  return firstPassing(ctx, cands);
}
function shrinkRoom(ctx, attempt = 0) {
  const { objects, plan, obj, theme, key } = ctx;
  const R = roomOf(objects, plan, obj);
  const { cells, cellBox } = cellsOf(R.rects);
  if (cells.length < 2) return fail('これ以上小さくできない部屋です（4m四方が1つ分）。');
  const floorY = R.floorP ? floorAt(objects, R.floorP.pos[0], R.floorP.pos[2], R.floorP.pos[1]) : R.main.pos[1] - R.main.size[1] / 2;
  const doors = doorsOf(objects, R.rects, floorY, new Set(R.furn ? [R.furn.id] : []));
  // cut along the longer side: the half with fewer doors becomes a small storeroom behind a wall with a door
  const xs = cells.map(([c]) => c), zs = cells.map(([, r]) => r);
  const alongX = Math.max(...xs) - Math.min(...xs) >= Math.max(...zs) - Math.min(...zs);
  const lo = alongX ? Math.min(...xs) : Math.min(...zs), hi = alongX ? Math.max(...xs) : Math.max(...zs);
  if (hi === lo) return fail('これ以上小さくできない部屋です。');
  const cutAt = Math.floor((lo + hi) / 2);
  const sideOf = ([c, r]) => ((alongX ? c : r) <= cutAt ? 0 : 1);
  const doorSide = ([x, z]) => ((alongX ? x : z) <= (cutAt + 1) * 4 ? 0 : 1);
  const keepSide = doors.filter(d => doorSide(d) === 0).length >= doors.filter(d => doorSide(d) === 1).length ? 0 : 1;
  const keepCells = cells.filter(c => sideOf(c) === keepSide), cutCells = cells.filter(c => sideOf(c) !== keepSide);
  const rectsOf = list => list.map(([c, r]) => cellBox(c, r));
  const line = (cutAt + 1) * 4;
  // Leave a 2 m door: its clear width must include the walker's radius on
  // both sides, so furnishing also recognises and reserves the entrance.
  const storeRoom = `${(R.rname.match(/^\d+階の/) || [''])[0]}物置`, store = `${R.prefix}${storeRoom}`;
  const wallC = R.main.diorama.parts.find(p => p.s[1] > 3)?.c || theme.wall[0];
  const wallPieces = buildPieces(theme, `${key}|wall`, [{ name: store, kind: R.main.diorama.kind, build: k => {
    k.tags?.add('room'); k.tags?.add('indoor'); k.tags?.add('storeroom');
    const edge = cells.filter(c => (alongX ? c[0] : c[1]) === cutAt);
    edge.forEach(([c, r], j) => {
      const [x0, z0, x1, z1] = cellBox(c, r);
      const a = alongX ? z0 : x0, b = alongX ? z1 : x1, mid = (a + b) / 2;
      for (const [s0, s1] of (j === 0 ? [[a + 0.21, mid - 1], [mid + 1, b - 0.21]] : [[a + 0.21, b - 0.21]])) {
        const len = s1 - s0, m = (s0 + s1) / 2;
        if (len < 0.1) continue;
        if (alongX) k.solid([line, floorY + 1.725, m], [0.2, 3.45, len], wallC); else k.solid([m, floorY + 1.725, line], [len, 3.45, 0.2], wallC);
      }
    });
  } }]);
  const cutRects = rectsOf(cutCells), keepRects = rectsOf(keepCells);
  const kind = R.main?.diorama.roomKind || R.room.kind;
  const furn = furnishPiece(theme, key, { name: `${label(R.main)}の家具`, rects: keepRects, doors: doorsOf([...objects, ...wallPieces].filter(o => o !== R.furn), keepRects, floorY), kind, floorY, keepParts: lightsOf(R.furn, floorY) });
  const sFurn = furnishPiece(theme, `${key}|store`, { name: `${store}の家具`, rects: cutRects, doors: doorsOf([...objects, ...wallPieces].filter(o => o !== R.furn), cutRects, floorY), kind: 'storeroom', floorY });
  const flo = R.furn?.diorama.floor;
  const tagF = (o, name, k2, roomKey) => o && { ...o, name, diorama: { ...o.diorama, title: name, roomOf: roomKey, roomKind: k2, ...(flo !== undefined ? { floor: flo } : {}) } };
  const added = [tagF(furn, `${label(R.main)}の家具`, kind, R.key), ...wallPieces.map(w => tagF(w, store, 'storeroom', store)), tagF(sFurn, `${store}の家具`, 'storeroom', store)].filter(Boolean);
  const next = replaceIn(objects, [R.furn].filter(Boolean), added);
  const sh = [R.rects[0][0] - R.room.rects[0][0], R.rects[0][1] - R.room.rects[0][1]];
  const toPlan = rs => rs.map(([x0, z0, x1, z1]) => [x0 - sh[0], z0 - sh[1], x1 - sh[0], z1 - sh[1]]);
  const fg = R.fg;
  const patch = graphPatch(plan, R, { ...fg, rooms: [...fg.rooms.map(m => (m.name === R.rname ? { ...m, rects: toPlan(keepRects), cells: keepRects.length } : m)), { name: storeRoom, kind: 'storeroom', role: 'room', cells: cutRects.length, floor: R.floor, rects: toPlan(cutRects) }] });
  const edgeCell = cells.find(c => (alongX ? c[0] : c[1]) === cutAt);
  const doorRect = cellBox(...edgeCell), inside = line + (keepSide === 0 ? 1 : -1);
  // The room centre can be occupied by its new cabinet. Verify the clear
  // standing place just inside the authored doorway, as for other rooms.
  const entry = alongX ? [inside, floorY, (doorRect[1] + doorRect[3]) / 2] : [(doorRect[0] + doorRect[2]) / 2, floorY, inside];
  const result = firstPassing(ctx, [{ objects: next, changed: added, removedIds: [R.furn?.id].filter(Boolean), patch, reach: [{ name: store, p: entry, within: 2.5 }], summary: `「${label(R.main)}」を狭めて、奥を物置にしました（扉でつながります）`, select: R.main.id }]);
  return !result.ok && attempt < 3 ? shrinkRoom({...ctx,key:`${key}|furniture${attempt+1}`},attempt+1) : result;
}

// ---- 5. move / turn ----
const VIEW_FORWARD = { fps: [0.67, -0.74], free: [0.66, -0.75], athletic: [0.65, -0.76] };
function doMove(ctx) {
  const { objects, obj, reading, view, session } = ctx;
  if (!obj || isGround(obj)) return fail('動かす物（建物・部品）をクリックしてから頼んでください。');
  const G = buildingGroup(objects, obj) || { pieces: [obj], footprint: boxOf(obj) };
  if (G.indoor) return fail('中を歩ける大きな建物は動かせません（部屋や中の物は「この部屋を〜」で直せます）。');
  const fwd = view?.forward || VIEW_FORWARD[session.report?.mode] || VIEW_FORWARD.free;
  const f = Math.hypot(fwd[0], fwd[1]) || 1;
  const F = [fwd[0] / f, fwd[1] / f], Rt = [-F[1], F[0]];
  const dir = { back: F, front: [-F[0], -F[1]], right: [-Rt[0], -Rt[1]], left: Rt }[reading.dir] || F;
  // the way snapped to the stage's grid axes (buildings stand square to the streets)
  const ax = Math.abs(dir[0]) >= Math.abs(dir[1]) ? [Math.sign(dir[0]), 0] : [0, Math.sign(dir[1])];
  const pieces = G.pieces.map(bake);
  const fp = unionBox(pieces);
  const w = fp.x1 - fp.x0, d = fp.z1 - fp.z0;
  const step = Math.max(3, Math.round(Math.max(w, d) * 0.6));
  const others = objects.filter(o => !G.pieces.includes(o));
  const world = createSpatialWorld(others);
  const footY = fp.y0;
  const floorNow = world.floor((fp.x0 + fp.x1) / 2, (fp.z0 + fp.z1) / 2, footY + 1.5, 3);
  const cands = [];
  for (let t = step; t <= step + 12; t += 2) {
    for (const side of [0, 1, -1, 2, -2]) {
      const dx = ax[0] * t + (ax[0] ? 0 : side * 1.5), dz = ax[1] * t + (ax[1] ? 0 : side * 1.5);
      const cx = (fp.x0 + fp.x1) / 2 + dx, cz = (fp.z0 + fp.z1) / 2 + dz;
      // the ground under the new place: level within 0.4 m at the middle and the corners
      const ys = [[0, 0], [-w / 2 + 0.3, -d / 2 + 0.3], [w / 2 - 0.3, -d / 2 + 0.3], [-w / 2 + 0.3, d / 2 - 0.3], [w / 2 - 0.3, d / 2 - 0.3]].map(([a, b]) => world.floor(cx + a, cz + b, footY + 1.5, 3));
      if (!ys.every(Number.isFinite) || Math.max(...ys) - Math.min(...ys) > 0.4) continue;
      const dy = Number.isFinite(floorNow) ? ys[0] - floorNow : 0;
      const moved = pieces.map(o => moveBy(o, [Math.round(dx * 4) / 4, r3(dy), Math.round(dz * 4) / 4]));
      if (crossings(moved, others).size) continue;
      cands.push({ objects: replaceIn(objects, G.pieces, moved), changed: moved, removedIds: G.pieces.map(o => o.id), reach: G.pieces.length === 1 && obj.diorama.kind === 'building' ? doorReach(moved[0]) : [], summary: `「${label(obj)}」を${{ back: '奥', front: '手前', left: '左', right: '右' }[reading.dir] || '奥'}へ${Math.round(Math.hypot(dx, dz))}m動かしました` });
      if (cands.length >= 4) break;
    }
    if (cands.length >= 4) break;
  }
  if (!cands.length) return fail(`${{ back: '奥', front: '手前', left: '左', right: '右' }[reading.dir] || 'そちら'}に、平らで空いた置き場所がありませんでした。`);
  return firstPassing(ctx, cands);
}
function doorReach(o) {
  const b = bodyOf(o);
  return b ? [{ name: '入口', p: [b.at[0] + Math.sin(b.ry) * (b.d / 2 + 1.3), b.base, b.at[1] + Math.cos(b.ry) * (b.d / 2 + 1.3)], within: 3.5 }] : [];
}
function doTurn(ctx) {
  const { objects, obj, plan, reading } = ctx;
  if (!obj || isGround(obj)) return fail('向きを変える建物・部品をクリックしてから頼んでください。');
  const G = buildingGroup(objects, obj) || { pieces: [obj], footprint: boxOf(obj) };
  if (G.indoor) return fail('中を歩ける大きな建物は向きを変えられません。');
  const pieces = G.pieces.map(bake);
  const fp = unionBox(pieces);
  const pivot = [(fp.x0 + fp.x1) / 2, (fp.z0 + fp.z1) / 2];
  const others = objects.filter(o => !G.pieces.includes(o));
  const turns = reading.dir === 'turn' ? (reading.amount === 2 ? [2] : [1, 3, 2]) : [1, 2, 3];
  const options = turns.map(q => turnGroup(pieces, q, pivot)).map(t => {
    // the turned piece keeps its centre exactly where it was (its box may now be the other way round)
    const sh = (() => { const u = unionBox(t); return [pivot[0] - (u.x0 + u.x1) / 2, 0, pivot[1] - (u.z0 + u.z1) / 2]; })();
    return t.map(o => moveBy(o, sh));
  }).filter(t => !crossings(t, others).size);
  if (!options.length) return fail('向きを変えると、まわりの物とぶつかります。');
  // which way: the entrance toward the most walked floor near it (the road), or toward the start
  let ranked = options;
  if (reading.dir === 'path' || reading.dir === 'start') {
    const analysis = analyzeStage(others, plan);
    const nav = analysis.nav;
    const sp = plan.anchors.spawn;
    const s = nav.search(nav.nearest(sp[0], sp[2], sp[1]));
    const score = t => {
      const dr = doorReach(t[0])[0];
      if (!dr) return 0;
      if (reading.dir === 'start') return -Math.hypot(dr.p[0] - sp[0], dr.p[2] - sp[2]);
      let n = 0;
      nav.nodes.forEach((nd, i) => { if (s.reached(i) && Math.hypot(nd.x - dr.p[0], nd.z - dr.p[2]) < 4) n++; });
      return n;
    };
    const now = score(pieces);
    ranked = options.map(t => ({ t, v: score(t) })).sort((a, b) => b.v - a.v).filter(o => o.v > now + (reading.dir === 'start' ? 0.5 : 2)).map(o => o.t);
    if (!ranked.length) return fail(reading.dir === 'start' ? '入口はもうスタートの方を向いています。' : '入口はもう道の方を向いています。');
  }
  return firstPassing(ctx, ranked.map(t => ({ objects: replaceIn(objects, G.pieces, t), changed: t, removedIds: G.pieces.map(o => o.id), reach: obj.diorama.kind === 'building' ? doorReach(t[0]) : [], summary: reading.dir === 'path' ? `「${label(obj)}」の入口を道の方へ向けました` : reading.dir === 'start' ? `「${label(obj)}」の入口をスタートの方へ向けました` : `「${label(obj)}」の向きを変えました` })));
}

// ---- 6. look ----
function doLook(ctx) {
  const { objects, obj, point, reading, session } = ctx;
  const look = reading.look;
  if (['night', 'sunset', 'morning', 'day'].includes(look)) {
    const mood = look === 'day' ? null : look;
    // the time of day is the sky and the light: of the joined area the spot is in, else of the whole stage
    const terrains = objects.filter(o => isDio(o) && o.diorama.kind === 'terrain' && o.diorama.env);
    const at = point || obj?.pos;
    const own = terrains.length > 1 && at ? terrains.find(o => { const b = boxOf(o); return at[0] >= b.x0 && at[0] <= b.x1 && at[2] >= b.z0 && at[2] <= b.z1; }) : null;
    const list = own ? [own] : terrains;
    if (!list.length) return fail('このステージは時間を変えられません。');
    const nowMood = list[0].diorama.env.mood ?? session.report?.mood ?? null;
    if (nowMood === mood) return fail(`もう${{ night: '夜', sunset: '夕方', morning: '朝' }[mood] || '昼'}です。`);
    const themeId = list[0].diorama.env.theme || session.report?.themeId;
    const t2 = resolveTheme(themeId, mood);
    const stages = new Set(list.map(o => o.diorama.stage));
    const next = objects.map(o => {
      if (list.includes(o)) return { ...o, diorama: { ...o.diorama, env: { ...o.diorama.env, sky: t2.sky, light: t2.light, lampBoost: t2.lampBoost, glow: t2.glow, mood } } };
      if (isDio(o) && (!own || stages.has(o.diorama.stage)) && o.diorama.parts) return nightGlass(o, mood, t2);
      return o;
    });
    const changed = next.filter((o, i) => o !== objects[i] && !list.some(t => t.id === o.id));
    return firstPassing(ctx, [{ objects: next, changed: [], removedIds: [], summary: `${own ? 'このエリア' : 'ステージ'}を${{ night: '夜', sunset: '夕方', morning: '朝' }[mood] || '昼'}にしました（空と光${changed.length ? '・窓の明かり' : ''}）`, select: obj?.id || null }]);
  }
  const unit = unitFor(ctx, null);
  let targets = [], inside = null;
  if (unit === 'room') { const R = roomOf(objects, ctx.plan, obj); targets = R.pieces; }
  else if (unit === 'building') targets = buildingGroup(objects, obj).pieces;
  else if (unit === 'piece') targets = [obj];
  else { const area = areaOf(objects, obj, point); if (!area) return fail('場所をクリックしてから頼んでください。'); inside = area.inside; targets = objects.filter(o => isDio(o) && !isGround(o) && o.diorama.parts && overlapXZ(boxOf(o), area.box)); }
  if (!targets.length) return fail('見た目を変える物がありません。');
  const set = new Set(targets.map(o => o.id));
  const next = objects.map(o => (set.has(o.id) ? relook(bake(o), look, inside) : o));
  const changedCount = next.filter((o, i) => set.has(o.id) && JSON.stringify(o.diorama.parts) !== JSON.stringify(objects[i].diorama.parts)).length;
  if (!changedCount && !['old', 'new'].includes(look)) return fail('色を変える壁が見つかりませんでした（壁のある建物を選んでください）。');
  const words = { brick: 'レンガ', wood: '木', stone: '石', concrete: 'コンクリート', glass: 'ガラス', white: '白', red: '赤', blue: '青', yellow: '黄色', green: '緑', black: '黒', pink: 'ピンク', old: '古び', new: '新しく' };
  const what = unit === 'room' ? `「${label(roomOf(objects, ctx.plan, obj)?.main || obj)}」` : unit === 'building' ? '建物' : unit === 'piece' ? `「${label(obj)}」` : 'このあたり';
  return firstPassing(ctx, [{ objects: next, changed: [], removedIds: [], summary: look === 'old' ? `${what}を古びた見た目にしました` : look === 'new' ? `${what}を新しい見た目にしました` : `${what}の壁を${words[look]}にしました`, select: obj?.id || null }]);
  // (theme is the stage's own; looks keep shapes and colliders, so the walk checks stay as they were)
}
export { themeNow, THEMES };
