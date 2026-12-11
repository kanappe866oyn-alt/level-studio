// "Connect these two floors with a stair" as one operation, shared by the person (pick the lower and the upper floor, look at the
// proposal, confirm) and by the AI (names the same two floors in JSON). Neither writes coordinates: this computes them from the real
// floors, the real ground and the real obstacles, then checks the result by walking it.
//
// A connection says WHAT is joined and HOW, never where the steps go:
//   { kind: 'stairs', fromId, toId, fromPoint?, toPoint?, shape: 'auto' | 'straight' | 'switchback', width?, side?, landingDepth? }
//   - fromId: the lower floor (a platform, the ground, a road's end on the generated terrain '__generated_terrain'); a building
//     resolves to the floor it stands on.
//   - toId: the upper floor (a flat box floor: porch, deck, mezzanine, roof, terrace); a building resolves to the floor in front of its door.
//   - fromPoint: where the walker arrives on the lower floor (a road's end); the stair turns its foot toward it.
//   - side: which edge of the upper floor the stair reaches ('+x' '-x' '+z' '-z' as the world direction the stair leaves it), else the
//     one facing the approach.
// The parts (one flight, or two flights and a landing) are ordinary editable objects: role climb / platform, with their own XYZ.
// A plan is only reported as built when it was walked up and down on the result; every check is returned with its reason.
import { boxesOverlap, createSpatialWorld, footprintContains, getBounds, getCollisionParts, isUpright, isWalkable, surfaceTop, worldXZ, WALKING } from './spatialGeometry.js';
import { vegetationCollisionParts } from './vegetationOverlap.js';
import { validateObjects } from './rules.js';
import { GENERATED_SURFACES } from './generatedSurface.js';
import { inspectGeneratedNavigation } from './generatedStageInspection.js';

export const TERRAIN_ID = '__generated_terrain';
export const SHAPES = ['auto', 'straight', 'switchback'];
export const SIDES = ['+x', '-x', '+z', '-z'];
const STEP_RISE = 0.4, STEP_RUN = 0.6, GAP = 0.1, DEFAULT_WIDTH = 2, MIN_WIDTH = 0.9, MIN_RISE = 0.3, MAX_RISE = 12, HEADROOM = 1.9, LANDING_MIN = 1.2;
// a flight longer than this (more than ~9 steps) is folded back by default when it fits
const FOLD_STEPS = 9;
const IGNORED = new Set(['ground', 'landform', 'path', 'light', 'spawn', 'goal', 'checkpoint', 'exit', 'objective', 'room', 'trap', 'switch', 'key']);
const FLOOR_ROLES = new Set(['platform', 'corridor', 'bridge', 'climb']);
const r3 = v => +v.toFixed(3);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const norm = v => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
const rotate = (o, x, z) => { const a = o.rot?.[1] || 0, c = Math.cos(a), s = Math.sin(a); return [c * x + s * z, -s * x + c * z]; };
const heightOn = (floor, x, z) => { const y = surfaceTop(floor, x, z); return Number.isFinite(y) ? y : null; };
const boxTop = o => o.pos[1] + o.size[1] / 2;

export function normalizeConnectionSpec(raw) {
  const text = v => typeof v === 'string' && v.trim() ? v.trim() : undefined;
  const point = v => Array.isArray(v) && v.length >= 2 && Number.isFinite(v[0]) && Number.isFinite(v[1]) ? [Number(v[0]), Number(v[1])] : undefined;
  const number = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi ? Number(v) : undefined;
  if (!raw || typeof raw !== 'object') return { error: '接続の指定がありません。' };
  const kind = text(raw.kind) || 'stairs';
  if (kind !== 'stairs') return { error: `接続の種類「${kind}」は未対応です（現在は階段のみ）。` };
  const fromId = text(raw.fromId ?? raw.from_id), toId = text(raw.toId ?? raw.to_id);
  if (!fromId || !toId) return { error: '下側の接続先と上側の接続先の両方が必要です。' };
  if (fromId === toId) return { error: '下側と上側に同じ床は指定できません。' };
  const shape = text(raw.shape) || 'auto';
  if (!SHAPES.includes(shape)) return { error: `形「${shape}」は未対応です（auto / straight / switchback）。` };
  const side = text(raw.side);
  const spec = { kind, fromId, toId, shape };
  if (side && SIDES.includes(side)) spec.side = side;
  const fromPoint = point(raw.fromPoint ?? raw.from_point), toPoint = point(raw.toPoint ?? raw.to_point);
  if (fromPoint) spec.fromPoint = fromPoint;
  if (toPoint) spec.toPoint = toPoint;
  const width = number(raw.width, MIN_WIDTH, 8);
  if (width !== undefined) spec.width = width;
  const landingDepth = number(raw.landingDepth ?? raw.landing_depth, LANDING_MIN, 8);
  if (landingDepth !== undefined) spec.landingDepth = landingDepth;
  const id = text(raw.id);
  if (id && /^[\w-]{1,40}$/.test(id)) spec.id = id;
  return spec;
}

// What a floor id means: an object that can be stood on, a building (the floor it stands on / in front of its door), or the ground.
export function resolveFloor(objects, id, role) {
  let object = objects.find(o => o.id === id);
  if (!object && id === 'ground') object = objects.find(o => o.role === 'ground');
  if (!object) return { error: `${id}という物体がありません。` };
  let doorPoint;
  if (object.role === 'building') {
    const [x, z] = [object.pos[0], object.pos[2]], bottom = object.pos[1] - object.size[1] / 2;
    const under = objects.filter(o => o !== object && isWalkable(o) && !(role === 'to' && o.terrainProfile) && o.role !== 'climb' && isUpright(o) &&
      Number.isFinite(surfaceTop(o, x, z)) && Math.abs(surfaceTop(o, x, z) - bottom) <= 0.6).sort((p, q) => (surfaceTop(q, x, z) - surfaceTop(p, x, z)));
    if (!under.length) {
      // Nothing flat under it (a cabin on the terrain): the stair ends on the ground in front of the door, a flat stretch of the ground there.
      if (role !== 'to') return { error: `${id}（建物）が立っている床が見つかりません。` };
      const D = 2.4, W = 4, front = rotate(object, 0, 1), centre = [object.pos[0] + front[0] * (object.size[2] / 2 + D / 2), object.pos[2] + front[1] * (object.size[2] / 2 + D / 2)];
      const grounds = objects.filter(o => (o.role === 'landform' || o.role === 'ground') && isWalkable(o) && isUpright(o));
      const tops = grounds.map(g => surfaceTop(g, centre[0], centre[1])).filter(Number.isFinite);
      if (!tops.length) return { error: `${id}（建物）の玄関の前に地面が見つかりません。` };
      const top = Math.max(...tops);
      return { floor: { id, name: `${object.name || id}の玄関前`, role: 'platform', type: 'box', virtual: true, pos: [centre[0], top - 0.1, centre[1]], size: [W, 0.2, D], rot: [0, object.rot?.[1] || 0, 0], variant: 1 }, doorPoint: [centre[0], centre[1]], virtual: true };
    }
    const front = rotate(object, 0, object.size[2] / 2 + 1.2);
    doorPoint = [object.pos[0] + front[0], object.pos[2] + front[1]];
    object = under[0];
  }
  if (!isWalkable(object) || object.role === 'climb' && role === 'to') return { error: `${id}は歩ける床ではありません。` };
  if (role === 'to') {
    if (object.type !== 'box' || object.terrainProfile || object.customModelUrl || !isUpright(object)) return { error: `${id}は上側の接続先にできません（水平な箱形の床が必要です）。` };
  }
  return { floor: object, doorPoint };
}

function obstacleParts(objects, exclude) {
  const skip = new Set(exclude);
  return objects.filter(o => !skip.has(o) && !IGNORED.has(o.role) && Array.isArray(o.pos) && Array.isArray(o.size) && o.type !== 'spline')
    .flatMap(o => vegetationCollisionParts(o, getCollisionParts(o)));
}

// Where the walker arrives: the given point, else the nearest road end, else the start marker, else the middle of the lower floor.
function approachPoint(objects, from, spec, roadEnds, to) {
  if (spec.fromPoint) return spec.fromPoint;
  const target = [to.pos[0], to.pos[2]];
  // a start marker on the lower floor is where people arrive; otherwise a person standing on a named floor (a rest platform, a deck) starts from its middle
  const spawn = objects.find(o => o.role === 'spawn');
  if (spawn && from.role !== 'ground' && !from.terrainProfile && Number.isFinite(surfaceTop(from, spawn.pos[0], spawn.pos[2]))) return [spawn.pos[0], spawn.pos[2]];
  if (from.role !== 'ground' && !from.terrainProfile) return [from.pos[0], from.pos[2]];
  if (roadEnds?.length) return [...roadEnds].sort((a, b) => Math.hypot(a[0] - target[0], a[1] - target[1]) - Math.hypot(b[0] - target[0], b[1] - target[1]))[0];
  if (spawn && Number.isFinite(surfaceTop(from, spawn.pos[0], spawn.pos[2]))) return [spawn.pos[0], spawn.pos[2]];
  // no marker: people come in from the side of the lower floor farthest from the upper floor
  const away = norm([from.pos[0] - to.pos[0], from.pos[2] - to.pos[2]]), reach = 0.7 * Math.min(from.size[0], from.size[2]) / 2;
  return from.size && Number.isFinite(reach) && Math.hypot(from.pos[0] - to.pos[0], from.pos[2] - to.pos[2]) > 0.01 ? [from.pos[0] + away[0] * reach, from.pos[2] + away[1] * reach] : [from.pos[0], from.pos[2] + reach];
}

const frameOf = (to, def) => ({ ...def, nW: norm(rotate(to, ...def.n)), tW: norm(rotate(to, ...def.t)), at: a => worldXZ(to, def.n[0] * def.reach + def.t[0] * a, def.n[1] * def.reach + def.t[1] * a) });

function frames(to, spec, approach) {
  const hx = to.size[0] / 2, hz = to.size[2] / 2;
  let list = [{ key: '+x', n: [1, 0], t: [0, 1], half: hz, reach: hx }, { key: '-x', n: [-1, 0], t: [0, 1], half: hz, reach: hx },
    { key: '+z', n: [0, 1], t: [1, 0], half: hx, reach: hz }, { key: '-z', n: [0, -1], t: [1, 0], half: hx, reach: hz }].map(d => frameOf(to, d));
  if (to.virtual) list = list.filter(f => f.key === '+z');
  if (spec.side) {
    const axis = { '+x': [1, 0], '-x': [-1, 0], '+z': [0, 1], '-z': [0, -1] }[spec.side];
    list = list.filter(f => dot(f.nW, axis) > 0.7);
  }
  const toward = norm([approach[0] - to.pos[0], approach[1] - to.pos[2]]);
  return list.sort((a, b) => dot(b.nW, toward) - dot(a.nW, toward));
}

// Flat standing room at the foot, and steps that do not tunnel into a hillside.
function groundProblems(ctx, foot, dir, side, width, steps, run, low, rise) {
  const problems = [];
  // The test play's stair check wants a floor level with the stair's foot (within 12 cm) 0.38 m beyond it, across the stair; the same is required here.
  const spread = Math.max(0, width - 0.8) / 2, beyond = [-1, 0, 1].map(k => ctx.heightAt(foot[0] - dir[0] * 0.38 + side[0] * k * spread, foot[1] - dir[1] * 0.38 + side[1] * k * spread));
  const flat = [0.5, 1.0].flatMap(along => [-width / 2, 0, width / 2].map(l => ctx.heightAt(foot[0] - dir[0] * along + side[0] * l, foot[1] - dir[1] * along + side[1] * l)));
  if (beyond.some(h => h === null) || flat.some(h => h === null)) problems.push('足元の一部が下側の床の外に出ている');
  else if (beyond.some(h => Math.abs(h - low) > 0.1)) problems.push(`階段の足元が平らでない（手前の床と下端の差${Math.max(...beyond.map(h => Math.abs(h - low))).toFixed(2)}m。12cm以内が必要）`);
  else if (Math.max(...flat) - Math.min(...flat) > 0.35) problems.push(`足元が平らでない（高低差${(Math.max(...flat) - Math.min(...flat)).toFixed(2)}m）`);
  if (ctx.sloped) for (let i = 0; i < steps; i++) {
    const along = run * (i + 0.5) / steps, stepTop = low + rise * (i + 1) / steps;
    for (const lateral of [-width / 2, 0, width / 2]) {
      const h = ctx.heightAt(foot[0] + dir[0] * along + side[0] * lateral, foot[1] + dir[1] * along + side[1] * lateral);
      if (h !== null && h > stepTop + 0.5) { problems.push('階段が斜面にめり込む（地面が段より高い）'); return problems; }
    }
  }
  return problems;
}

const flightObject = (id, name, foot, dir, width, low, rise, run, fromId, toId, stepRise) => ({
  id, name, role: 'climb', type: 'box', variant: 1,
  pos: [r3(foot[0] + dir[0] * run / 2), r3(low + rise / 2), r3(foot[1] + dir[1] * run / 2)], size: [r3(width), r3(rise), r3(run - 0.004)], // 2 mm off each end: the stair meets the floors it joins without being counted as overlapping them
  rot: [0, r3(Math.atan2(dir[0], dir[1])), 0], stairFrom: fromId, stairTo: toId,
  ...(stepRise !== undefined && Math.round(rise / stepRise) !== Math.max(1, Math.round(rise / STEP_RISE)) ? { stepRise: r3(stepRise) } : {}),
});

function straightCandidate(ctx, frame, a, width) {
  const { from, to } = ctx, e = frame.at(a), n = frame.nW, top = boxTop(to), d = [-n[0], -n[1]];
  let run = STEP_RUN, low = null, rise = 0, count = 1;
  const seen = [];
  for (let i = 0; i < 8; i++) {
    low = ctx.heightAt(e[0] + n[0] * (run + 0.38), e[1] + n[1] * (run + 0.38));
    if (low === null) return { problems: ['階段の足元が下側の床の外になる'] };
    rise = top - low; count = Math.max(1, Math.round(rise / STEP_RISE));
    const next = count * STEP_RUN;
    if (Math.abs(next - run) < 1e-6) break;
    // a slope can make the run swing between two lengths: settle on the shorter one
    if (seen.some(v => Math.abs(v - next) < 1e-6)) { run = Math.min(run, next); break; }
    seen.push(run); run = next;
  }
  // the height is taken at the foot the stair finally has
  low = ctx.heightAt(e[0] + n[0] * (run + 0.38), e[1] + n[1] * (run + 0.38));
  if (low === null) return { problems: ['階段の足元が下側の床の外になる'] };
  rise = top - low; count = Math.max(1, Math.round(rise / STEP_RISE));
  if (rise < MIN_RISE) return { problems: [], tooLow: rise };
  if (rise > MAX_RISE) return { problems: [`高さ${rise.toFixed(1)}mは階段にできる範囲を超える`] };
  const foot = [e[0] + n[0] * run, e[1] + n[1] * run];
  const problems = groundProblems(ctx, foot, d, frame.tW, width, count, run, low, rise);
  if (run / count < 0.4 || run / count > 1.3) problems.push(`1段の奥行が${(run / count).toFixed(2)}mになり階段として不自然`);
  const flight = flightObject(`${ctx.id}_flight`, '階段', foot, d, width, low, rise, run, from.id, to.id);
  return { problems, parts: [flight], flights: [{ id: flight.id, steps: count, run, rise, low }], landing: null, foot, start: foot, leads: [[foot[0] - d[0] * 0.9, foot[1] - d[1] * 0.9]], edge: e, normal: n, lateral: a, top, rise, steps: count, run, width, shape: 'straight', volumes: [{ foot, dir: d, width, run, bottom: low, top, side: frame.tW }] };
}

// A stair anchored at both ends: its foot flush with the edge of the named lower floor (a rest platform, a deck), its top flush with the edge
// of the upper floor, however far apart they are (within a gentle flight). The ground between is whatever it is; a hillside taller than the
// stair is refused, as is one that leaves the stair standing on nothing steeper than a person can step down.
function spanCandidate(ctx, frame, a, width, point = ctx.approach, fixedReach = null) {
  const { from, to } = ctx;
  const e = frame.at(a), n = frame.nW, top = boxTop(to), d = [-n[0], -n[1]];
  let reach = null, low = null, foot = null, footPad = null;
  if (from.role === 'ground' || from.terrainProfile) {
    // On the ground or the terrain the foot stands where the road ends (the point people arrive at), straight out from the upper floor's edge.
    if (!ctx.approachGiven) return null;
    const reachAt = fixedReach ?? (point[0] - e[0]) * n[0] + (point[1] - e[1]) * n[1], across = Math.abs((point[0] - e[0]) * frame.tW[0] + (point[1] - e[1]) * frame.tW[1] - a);
    if (reachAt < 1.2 || reachAt > 30 || (fixedReach === null && across > 12)) return null;
    reach = reachAt; foot = [e[0] + n[0] * reach, e[1] + n[1] * reach];
    // The ground at the foot may be a little uneven: the foot then gets a level landing of its own (a solid block up to the stair's bottom).
    const patch = [0.38, 1.0].flatMap(al => [-1, 0, 1].map(k => ctx.heightAt(foot[0] + n[0] * al + frame.tW[0] * k * width / 2, foot[1] + n[1] * al + frame.tW[1] * k * width / 2)));
    if (patch.some(h => h === null)) return null;
    low = Math.min(...patch);
    if (Math.max(...patch) - low > 0.6) return { problems: ['階段の足元の地面が急で、踊り場を置けない'] };
    if (Math.max(...patch) - low > 0.1) footPad = { depth: 1.4 };
  } else {
    if (from.type !== 'box' || !isUpright(from)) return null;
    for (let s = 0.3; s <= 30; s += 0.1) {
      const inside = [-width / 2, 0, width / 2].every(l => footprintContains(from, e[0] + n[0] * s + frame.tW[0] * l, e[1] + n[1] * s + frame.tW[1] * l, 0.05));
      if (inside) { reach = s; break; }
    }
    if (reach === null) return null;
    foot = [e[0] + n[0] * reach, e[1] + n[1] * reach]; low = heightOn(from, foot[0] + n[0] * 0.1, foot[1] + n[1] * 0.1);
    if (low === null) return null;
  }
  const rise = top - low;
  if (rise < MIN_RISE) return { problems: [], tooLow: rise };
  if (rise > MAX_RISE) return { problems: [`高さ${rise.toFixed(1)}mは階段にできる範囲を超える`] };
  const footProblems = !footPad && (from.role === 'ground' || from.terrainProfile) ? groundProblems(ctx, foot, d, frame.tW, width, 1, reach, low, rise) : [];
  // On a gentle slope the risers are made lower so the treads stay a stride long (a flight of low steps up the hillside).
  const count = Math.max(1, Math.round(rise / STEP_RISE), Math.ceil(reach / 0.9)), stepRise = rise / count, problems = [...footProblems];
  if (stepRise < 0.12) return { problems: [`坂が緩く（1段の高さ${stepRise.toFixed(2)}m）、階段にせず坂のままでよい`] };
  // A long flight stops at a landing half way (flat, as wide as the stair, a stride and a half long).
  const LD = 1.2, withLanding = count >= 9 && reach - LD >= count * 0.4;
  const n1 = withLanding ? Math.floor(count / 2) : count, n2 = count - n1, tread = (withLanding ? reach - LD : reach) / count;
  if (tread < 0.4 || tread > 1.0) problems.push(`1段の奥行が${tread.toFixed(2)}mになり階段として不自然`);
  const runA = tread * n1, runB = tread * n2, riseA = stepRise * n1, riseB = stepRise * n2, landingTop = low + riseA;
  const at = (s0, l = 0) => [foot[0] + d[0] * s0 + frame.tW[0] * l, foot[1] + d[1] * s0 + frame.tW[1] * l];
  const terrains = ctx.standable.filter(f => f.terrainProfile);
  const buried = (s0, run0, lowAt, rise0, steps0) => {
    for (let i = 0; i < steps0; i++) for (const l of [-width / 2, 0, width / 2]) for (const t of terrains) {
      const p = at(s0 + run0 * (i + 0.5) / steps0, l), h = heightOn(t, p[0], p[1]);
      if (h !== null && h > lowAt + rise0 * (i + 1) / steps0 + 0.5) return true;
    }
    return false;
  };
  if (!problems.length && (buried(0, runA, low, riseA, n1) || (withLanding && buried(runA + LD, runB, landingTop, riseB, n2)))) problems.push('階段が斜面にめり込む（地面が段より高い）');
  const flightA = flightObject(`${ctx.id}_flight${withLanding ? 1 : ''}`, withLanding ? '階段（下）' : '階段', foot, d, width, low, riseA, runA, from.id, withLanding ? `${ctx.id}_landing` : to.id, stepRise);
  let padPart = null, padVolume = null;
  if (footPad) {
    const c0 = [foot[0] + n[0] * (footPad.depth / 2), foot[1] + n[1] * (footPad.depth / 2)], w2 = width + 0.4;
    const unders = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0]].map(([u, v]) => ctx.heightAt(c0[0] + frame.tW[0] * u * w2 + n[0] * v * footPad.depth, c0[1] + frame.tW[1] * u * w2 + n[1] * v * footPad.depth));
    const floorBase = unders.every(h => h !== null) ? Math.min(...unders) : low - 0.3, thick = Math.max(0.3, low - floorBase);
    padPart = { id: `${ctx.id}_foot`, name: '登り口の踊り場', role: 'platform', type: 'box', variant: 1, pos: [r3(c0[0]), r3(low - thick / 2), r3(c0[1])], size: [r3(w2), r3(thick), r3(footPad.depth)], rot: [0, r3(Math.atan2(n[0], n[1])), 0] };
    padVolume = { foot: [foot[0], foot[1]], dir: [n[0], n[1]], width: w2, run: footPad.depth, bottom: floorBase, top: low, side: frame.tW };
  }
  const base = { problems, span: true, footPad: !!padPart, approachPoint: point, across: Math.abs((point[0] - e[0]) * frame.tW[0] + (point[1] - e[1]) * frame.tW[1] - a), foot, start: foot, leads: [[foot[0] - d[0] * 0.9, foot[1] - d[1] * 0.9]], edge: e, normal: n, lateral: a, top, rise, steps: count, run: reach, width, shape: 'straight' };
  const padSummary = padPart ? { id: padPart.id, size: padPart.size, height: r3(low) } : null;
  if (!withLanding) return { ...base, parts: [...(padPart ? [padPart] : []), flightA], flights: [{ id: flightA.id, steps: count, run: reach, rise, low }], landing: padSummary, volumes: [{ foot, dir: d, width, run: reach, bottom: low, top, side: frame.tW }, ...(padVolume ? [padVolume] : [])] };
  // the landing is a solid block from the ground up
  const lc = at(runA + LD / 2), under = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0]].map(([u, v]) => { const p = at(runA + LD / 2 + v * LD, u * width); return ctx.heightAt(p[0], p[1]); });
  const floorBase = under.every(h => h !== null) ? Math.min(...under) : low, thick = Math.max(0.3, landingTop - floorBase);
  const landing = { id: `${ctx.id}_landing`, name: '踊り場', role: 'platform', type: 'box', variant: 1, pos: [r3(lc[0]), r3(landingTop - thick / 2), r3(lc[1])], size: [r3(width), r3(thick), r3(LD)], rot: [0, r3(Math.atan2(d[0], d[1])), 0] };
  const upper = at(runA + LD), flightB = flightObject(`${ctx.id}_flight2`, '階段（上）', upper, d, width, landingTop, riseB, runB, landing.id, to.id, stepRise);
  return { ...base, parts: [...(padPart ? [padPart] : []), flightA, landing, flightB], flights: [{ id: flightA.id, steps: n1, run: runA, rise: riseA, low }, { id: flightB.id, steps: n2, run: runB, rise: riseB, low: landingTop }], landing: { id: landing.id, size: landing.size, height: r3(landingTop) },
    volumes: [...(padVolume ? [padVolume] : []), { foot, dir: d, width, run: runA, bottom: low, top: landingTop, side: frame.tW }, { foot: at(runA), dir: d, width, run: LD, bottom: floorBase, top: landingTop, side: frame.tW }, { foot: upper, dir: d, width, run: runB, bottom: landingTop, top, side: frame.tW }] };
}

// skew: how many steps shorter the lower flight is than half. A shorter lower flight starts further from the upper floor's edge, which leaves
// room in front of its foot even when it stands under the upper floor's width (a room whose loft spans the whole width).
function switchbackCandidate(ctx, frame, a, width, sigma, landingDepth, skew = 0) {
  const { from, to } = ctx, e = frame.at(a), n = frame.nW, t = frame.tW, top = boxTop(to), dUp = [-n[0], -n[1]];
  const lane1 = [t[0] * sigma * (width + GAP), t[1] * sigma * (width + GAP)];
  let n1 = Math.max(1, 2 - skew), n2 = 4 - n1, low = null, rise = 0, count = 4;
  for (let i = 0; i < 6; i++) {
    const start = [e[0] + n[0] * (n2 * STEP_RUN - n1 * STEP_RUN) + lane1[0], e[1] + n[1] * (n2 * STEP_RUN - n1 * STEP_RUN) + lane1[1]];
    low = ctx.heightAt(start[0] - n[0] * 0.38, start[1] - n[1] * 0.38);
    if (low === null) return { problems: ['折り返しの下の階段の足元が下側の床の外になる'] };
    rise = top - low; count = Math.max(2, Math.round(rise / STEP_RISE));
    const m1 = Math.max(1, Math.floor(count / 2) - skew), m2 = count - m1;
    if (m1 === n1 && m2 === n2) break;
    n1 = m1; n2 = m2;
  }
  if (rise < MIN_RISE * 2) return { problems: [], tooLow: rise };
  if (rise > MAX_RISE) return { problems: [`高さ${rise.toFixed(1)}mは階段にできる範囲を超える`] };
  const run1 = n1 * STEP_RUN, run2 = n2 * STEP_RUN, stepH = rise / count, rise1 = stepH * n1, rise2 = stepH * n2, landingH = low + rise1;
  // flight 2 climbs into the edge; flight 1 climbs beside it away from the edge; the landing joins their far ends.
  const foot2 = [e[0] + n[0] * run2, e[1] + n[1] * run2];
  const foot1 = [e[0] + n[0] * (run2 - run1) + lane1[0], e[1] + n[1] * (run2 - run1) + lane1[1]];
  const depth = Math.max(landingDepth || 0, LANDING_MIN, width);
  const centre = [e[0] + n[0] * (run2 + depth / 2) + lane1[0] / 2, e[1] + n[1] * (run2 + depth / 2) + lane1[1] / 2];
  const lateralSize = 2 * width + GAP;
  // the landing is a solid block from the ground up, so nothing hangs in the air under it
  const corners = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [0, 0]].map(([u, v]) => [centre[0] + t[0] * u * lateralSize + n[0] * v * depth, centre[1] + t[1] * u * lateralSize + n[1] * v * depth]);
  const under = corners.map(p => ctx.heightAt(p[0], p[1]));
  const problems = [];
  if (under.some(h => h === null)) problems.push('踊り場が下側の床の外に出る');
  const base = under.every(h => h !== null) ? Math.min(...under) : low;
  const thick = Math.max(0.3, landingH - base);
  const landing = { id: `${ctx.id}_landing`, name: '踊り場', role: 'platform', type: 'box', variant: 1, pos: [r3(centre[0]), r3(landingH - thick / 2), r3(centre[1])], size: [r3(lateralSize), r3(thick), r3(depth)], rot: [0, r3(Math.atan2(n[0], n[1])), 0] };
  problems.push(...groundProblems(ctx, foot1, [n[0], n[1]], t, width, n1, run1, low, rise1));
  // the foot of the lower flight is entered from its front (steps higher than a step block a side entry): that front must not be under the upper floor
  if (footprintContains(to, foot1[0] - n[0] * 0.9, foot1[1] - n[1] * 0.9, -0.4)) problems.push('下の階段の手前（入口）が上側の床の下になり、歩いて入れない');
  const lowerFlight = flightObject(`${ctx.id}_flight1`, '階段（下）', foot1, [n[0], n[1]], width, low, rise1, run1, from.id, landing.id);
  const upperFlight = flightObject(`${ctx.id}_flight2`, '階段（上）', foot2, dUp, width, landingH, rise2, run2, landing.id, to.id);
  return {
    problems, parts: [lowerFlight, landing, upperFlight],
    flights: [{ id: lowerFlight.id, steps: n1, run: run1, rise: rise1, low }, { id: upperFlight.id, steps: n2, run: run2, rise: rise2, low: landingH }],
    landing: { id: landing.id, size: landing.size, height: r3(landingH) }, foot: foot1, start: foot1, leads: [[foot1[0] - n[0] * 0.9, foot1[1] - n[1] * 0.9]], centre, edge: e, normal: n, lateral: a, top, rise, steps: count, run: run1, width, shape: 'switchback',
    volumes: [
      { foot: foot1, dir: [n[0], n[1]], width, run: run1, bottom: low, top: landingH, side: t },
      { foot: foot2, dir: dUp, width, run: run2, bottom: landingH, top, side: t },
      { foot: [centre[0] - n[0] * depth / 2, centre[1] - n[1] * depth / 2], dir: [n[0], n[1]], width: lateralSize, run: depth, bottom: base, top: landingH, side: t, centred: true },
    ],
  };
}

// The oriented rectangle of a flight in plan, as a thin box from its bottom to head height above its top.
const volumeBox = v => {
  const bottom = v.bottom - 0.02, topY = v.top + HEADROOM, run = v.run;
  const centre = [v.foot[0] + v.dir[0] * run / 2, v.foot[1] + v.dir[1] * run / 2];
  return { pos: [centre[0], (bottom + topY) / 2, centre[1]], size: [v.width, topY - bottom, run], rot: [0, Math.atan2(v.dir[0], v.dir[1]), 0] };
};

function collisionsOf(candidate, obstacles) {
  const hits = [];
  for (const v of candidate.volumes) {
    const box = volumeBox(v);
    for (const part of obstacles) {
      // a rug or kerb lower than the stair's foot is walked over, not run into
      if (part.pos[1] + part.size[1] / 2 <= v.bottom + 0.3) continue;
      if (boxesOverlap(box, part)) { hits.push(part.id || 'object'); break; }
    }
  }
  return hits;
}

// Walk the result on the real surfaces (the same step and clearance limits as the test play): A* over a grid, so a long approach
// from a road end costs little. `cell` is the grid pitch; sub-steps of 0.1 m are tested along each move.
export function walkRoute(world, from, to, { margin = 3, maxNodes = 6000, cell = 0.25, within = [] } = {}) {
  const xs = [from.x, to.x, ...within.flatMap(b => [b.minX, b.maxX])], zs = [from.z, to.z, ...within.flatMap(b => [b.minZ, b.maxZ])];
  const minX = Math.min(...xs) - margin, maxX = Math.max(...xs) + margin, minZ = Math.min(...zs) - margin, maxZ = Math.max(...zs) + margin;
  const y0 = world.floor(from.x, from.z, from.y + 0.05);
  if (!Number.isFinite(y0)) return { found: false, reason: '出発点が通れない' };
  const memo = new Map();
  const floorAt = (x, z, y) => { const k = `${x.toFixed(3)}:${z.toFixed(3)}:${y.toFixed(3)}`; let v = memo.get(k); if (v === undefined) { v = world.floor(x, z, y); memo.set(k, v); } return v; };
  const canWalk = (ax, az, ay, bx, bz) => {
    let y = ay;
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1));
    for (let i = 1; i <= steps; i++) {
      const x = ax + (bx - ax) * i / steps, z = az + (bz - az) * i / steps, next = floorAt(x, z, y);
      if (!Number.isFinite(next) || y - next > WALKING.stepHeight + 1e-5 || world.dangerous(x, z, next)) return null;
      y = next;
    }
    return y;
  };
  const heap = [];
  const push = item => { heap.push(item); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const key = (x, z, y) => `${Math.round(x / cell)}:${Math.round(z / cell)}:${Math.round(y * 20)}`;
  const h = (x, z) => Math.hypot(x - to.x, z - to.z);
  const best = new Map([[key(from.x, from.z, y0), 0]]);
  push([h(from.x, from.z), 0, from.x, from.z, y0]);
  let expanded = 0;
  while (heap.length) {
    const [, cost, x, z, y] = pop();
    if (h(x, z) <= 0.6 && Math.abs(y - to.y) <= (to.tolerance ?? 0.2)) return { found: true, length: +cost.toFixed(1), expanded };
    if (++expanded > maxNodes) return { found: false, reason: `探索範囲が大きすぎる（${maxNodes}点）`, expanded };
    if (cost > (best.get(key(x, z, y)) ?? Infinity) + 1e-9) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx * cell, nz = z + dz * cell;
      if (nx < minX || nx > maxX || nz < minZ || nz > maxZ) continue;
      const ny = canWalk(x, z, y, nx, nz);
      if (ny === null) continue;
      const next = cost + Math.hypot(dx, dz) * cell, k = key(nx, nz, ny);
      if (next >= (best.get(k) ?? Infinity) - 1e-9) continue;
      best.set(k, next); push([next + h(nx, nz), next, nx, nz, ny]);
    }
  }
  return { found: false, reason: '最後まで歩いて届かない', expanded };
}

export function checkConnection(objects, plan, spec, ctx) {
  const c = plan.candidate, { from, to } = ctx, checks = [];
  const add = (id, label, passed, detail) => checks.push({ id, label, passed, detail });
  const lastFlight = c.parts.filter(p => p.role === 'climb').at(-1), firstFlight = c.parts.find(p => p.role === 'climb');
  const topGap = Math.abs(lastFlight.pos[1] + lastFlight.size[1] / 2 - boxTop(to));
  add('top-height', '上端が上側の床の高さに合っている', topGap <= 0.02, `階段の上端と${to.id}の上面の差${topGap.toFixed(3)}m`);
  const [fx, fz] = c.foot, footH = ctx.heightAt(fx, fz);
  const footGap = footH === null ? Infinity : Math.abs(firstFlight.pos[1] - firstFlight.size[1] / 2 - footH);
  add('foot-height', '下端が下側の床の高さに合っている', footGap <= (c.footPad ? 0.7 : 0.12), `階段の下端と${from.id}の面の差${Number.isFinite(footGap) ? footGap.toFixed(3) : '床の外'}m`);
  const stepTall = Math.max(...c.flights.map(f => f.rise / Math.max(1, f.steps)));
  add('step-height', '1段の高さが歩ける範囲', stepTall <= WALKING.stepHeight + 1e-6, `1段の高さは最大${stepTall.toFixed(2)}m（歩ける上限${WALKING.stepHeight}m）`);
  add('width', '通路幅', c.width >= MIN_WIDTH - 1e-6 && (!spec.width || c.width >= spec.width - 1e-6), `幅${c.width.toFixed(2)}m${spec.width ? `（指定${spec.width}m）` : ''}`);
  const hits = collisionsOf(c, obstacleParts(objects, [from, to, ...objects.filter(o => o.connection?.id === ctx.id)]));
  add('clear', '階段の上と周りに物がない', hits.length === 0, hits.length ? `${[...new Set(hits)].join('、')}とぶつかる` : '周囲の物と重ならない（頭上1.9mまで確認）');
  // A shape that already fails its own geometry is not worth walking.
  if (checks.some(x => !x.passed)) {
    for (const [id, label] of [['walk-up', '下側から上側へ歩いて登れる'], ['walk-down', '上側から下側へ歩いて戻れる']]) add(id, label, false, '形が成立しないため歩行検査を省略した');
    return { checks, passed: false, facing: 0 };
  }
  const after = [...objects.filter(o => o.connection?.id !== ctx.id), ...c.parts];
  const world = createSpatialWorld(after), inner = [c.edge[0] - c.normal[0] * 0.9, c.edge[1] - c.normal[1] * 0.9];
  const goal = { x: inner[0], z: inner[1], y: boxTop(to), tolerance: 0.5 }, within = c.parts.map(getBounds);
  let up = null, startPoint = null;
  for (const lead of c.leads) {
    const y = ctx.heightAt(lead[0], lead[1]);
    if (y === null) continue;
    const found = walkRoute(world, { x: lead[0], z: lead[1], y }, goal, { margin: 2.5, within });
    if (!up || found.found) { up = found; startPoint = { x: lead[0], z: lead[1], y }; }
    if (found.found) break;
  }
  if (!up) add('walk-up', '下側から上側へ歩いて登れる', false, '階段の手前が下側の床の外');
  else {
    const down = walkRoute(world, goal, startPoint, { margin: 2.5, within });
    add('walk-up', '下側から上側へ歩いて登れる', up.found, up.found ? `階段の手前から約${up.length}m歩いて上側の床に着く` : up.reason);
    add('walk-down', '上側から下側へ歩いて戻れる', down.found, down.found ? `上側の床から約${down.length}m歩いて下側の床に戻る` : down.reason);
  }
  // The same inspection a generated stage goes through (a landing level with each end of every stair, nothing standing in the stair): a stair it would
  // refuse is not proposed, so a confirmed proposal never stops the stage later.
  const ids = new Set(c.parts.map(p => p.id));
  const inspected = inspectGeneratedNavigation(validateObjects(after)).issues.filter(t => [...ids].some(id => t.startsWith(id + ':')));
  add('inspection', '生成時の歩行検査（階段の両端の踊り場・通路）に通る', inspected.length === 0, inspected.length ? inspected[0] : '階段の両端に高さの合う踊り場があり、通路を塞ぐ物がない');
  // From where the road ends (not just the foot of the stair): can a person get from there to the upper floor?
  const arrive = heightOn(from, ctx.approach[0], ctx.approach[1]) ?? ctx.heightAt(ctx.approach[0], ctx.approach[1]);
  if (arrive !== null && ctx.approachMatters) {
    const there = walkRoute(world, { x: ctx.approach[0], z: ctx.approach[1], y: arrive }, goal, { margin: 6, cell: 0.5, maxNodes: 15000, within });
    add('walk-from-approach', '道の終点（到着点）から上側の床まで歩いて行ける', there.found, there.found ? `到着点から約${there.length}m` : there.reason);
  }
  const requested = spec.shape === 'auto' ? null : spec.shape;
  if (requested) {
    const shapeOk = c.shape === requested && (requested !== 'switchback' || (c.parts.length === 3 && c.parts.filter(p => p.role === 'climb').length === 2 && c.parts.some(p => p.role === 'platform')));
    add('shape', requested === 'switchback' ? '指定どおり踊り場をはさむ折り返しの形になっている' : '指定どおりまっすぐな階段になっている', shapeOk, shapeOk ? `${c.shape === 'switchback' ? '2つの階段と踊り場' : '1本の階段'}を作った` : `${requested}は作れず${c.shape}になった`);
  }
  // Reading from the ground: does the walker head squarely at the stair? (a folded stair is read as one mass: its middle, and the way on to the upper floor)
  const aimAt = c.shape === 'switchback' ? c.centre : c.start, first = c.shape === 'switchback' ? [-c.normal[0], -c.normal[1]] : [-c.normal[0], -c.normal[1]];
  const arrival = c.approachPoint || ctx.approach, heading = norm([aimAt[0] - arrival[0], aimAt[1] - arrival[1]]);
  const facing = Math.round(Math.acos(Math.max(-1, Math.min(1, dot(heading, first)))) * 180 / Math.PI);
  // Only a stated arrival point (the road's end, the person's pick, a start marker) can fail the reading of the stair; a guessed one is advisory.
  const stated = ctx.approachGiven || ctx.approachFromMarker;
  add('direction', stated ? '道の到着点から見て、階段が進む方向に向いている' : '（参考）入口側から見て、階段が進む方向に向いている', facing <= 100, `${stated ? '到着点' : '推定した入口側の点'}から階段へ向かう向きと、上り方向との差${facing}度`);
  checks.at(-1).advisory = !stated;
  return { checks, passed: checks.filter(x => !x.advisory).every(x => x.passed), facing };
}

const sideName = nW => (Math.abs(nW[0]) >= Math.abs(nW[1]) ? (nW[0] > 0 ? '+x' : '-x') : (nW[1] > 0 ? '+z' : '-z'));

// Plan one connection on the objects as they are. Returns the parts to add (not yet added) and everything that was checked.
export function planStairConnection(objects, rawSpec, { id, roadEnds = [], roadPaths = [], allowFallback = true } = {}) {
  const spec = normalizeConnectionSpec(rawSpec);
  if (spec.error) return { ok: false, spec: rawSpec, issues: [spec.error], checks: [] };
  const fromResolved = resolveFloor(objects, spec.fromId, 'from'), toResolved = resolveFloor(objects, spec.toId, 'to');
  const early = [fromResolved.error, toResolved.error].filter(Boolean);
  if (early.length) return { ok: false, spec, issues: early, checks: [] };
  const from = fromResolved.floor, to = toResolved.floor;
  if (from === to) return { ok: false, spec, issues: ['下側と上側が同じ床です。'], checks: [] };
  const connectionId = id || spec.id || (() => { let n = 1; while (objects.some(o => o.connection?.id === `conn_${n}` || o.id.startsWith(`conn_${n}_`))) n++; return `conn_${n}`; })();
  const approach = approachPoint(objects, from, spec, roadEnds, to);
  // The foot of the stair stands on the lower floor named, or on the ground that joins it (the terrain, the ground slab): a small
  // landing a few metres from the upper floor is joined by walking, and the walk is checked from the named floor to the upper one.
  const standable = [from, ...objects.filter(o => o !== from && o !== to && (o.role === 'landform' || o.role === 'ground') && isWalkable(o) && isUpright(o))];
  const heightAt = (x, z) => { let best = null; for (const f of standable) { const y = heightOn(f, x, z); if (y !== null && (best === null || y > best)) best = y; } return best; }; // the highest surface there: a terrain over a ground slab, a platform over both
  // Where the road is first low enough to need a stair up to the upper floor (about a metre or more below it): walking back along each road from
  // its end near the destination. A stair can begin there and take the place of the last stretch of the road's own climb.
  const roadStarts = [];
  for (const road of roadPaths) {
    const pts = (road?.points || []).filter(q => q && Number.isFinite(q.x) && Number.isFinite(q.z));
    if (pts.length < 2 || roadStarts.length >= 2) continue;
    const dist = q => Math.hypot(q.x - to.pos[0], q.z - to.pos[2]), route = dist(pts[0]) < dist(pts.at(-1)) ? pts : [...pts].reverse(), topY = boxTop(to);
    search: for (let i = 0; i + 1 < route.length; i++) {
      const a0 = route[i], b0 = route[i + 1], len = Math.hypot(b0.x - a0.x, b0.z - a0.z) || 1;
      for (let k = 0; k <= len; k += 1) {
        const x = a0.x + (b0.x - a0.x) * k / len, z = a0.z + (b0.z - a0.z) * k / len, y = heightAt(x, z);
        if (y !== null && topY - y >= 1.0 && Math.hypot(x - to.pos[0], z - to.pos[2]) <= 35) { roadStarts.push([x, z]); break search; }
      }
    }
  }
  const ctx = { id: connectionId, from, to, roadStarts, approach, objects, heightAt, standable, approachGiven: !!(spec.fromPoint || roadEnds.length || roadStarts.length), approachFromMarker: !!objects.find(o => o.role === 'spawn' && Number.isFinite(surfaceTop(from, o.pos[0], o.pos[2]))), sloped: standable.some(f => f.terrainProfile), approachMatters: !!(spec.fromPoint || roadEnds.length || (!from.terrainProfile && from.role !== 'ground')) };
  const obstacles = obstacleParts(objects, [from, to, ...objects.filter(o => o.connection?.id === connectionId)]);
  const targetPoint = spec.toPoint || toResolved.doorPoint;
  const attempt = shape => {
    const out = [];
    for (const frame of frames(to, spec, approach)) {
      const widthWanted = spec.width ?? Math.min(DEFAULT_WIDTH, Math.max(MIN_WIDTH, frame.half * 2 - 0.2));
      const width = Math.min(widthWanted, frame.half * 2 - 0.2);
      if (width < MIN_WIDTH) { out.push({ frame, problems: [`${frame.key}側の辺が狭く幅${MIN_WIDTH}mの階段を付けられない`] }); continue; }
      const amax = frame.half - width / 2 - 0.1;
      const aim = targetPoint || approach;
      const e0 = frame.at(0), aimLateral = (aim[0] - e0[0]) * frame.tW[0] + (aim[1] - e0[1]) * frame.tW[1];
      const laterals = [...new Set([aimLateral, 0, -amax, amax, aimLateral + width, aimLateral - width].map(v => r3(Math.max(-amax, Math.min(amax, v)))))];
      for (const a of laterals) {
        const sigmas = shape === 'switchback' ? [1, -1] : [0];
        for (const [sigma, skew] of sigmas.flatMap(sg => (shape === 'switchback' ? [0, 1, 2] : [0]).map(k => [sg, k]))) {
          // on terrain: also a stair whose foot is the first level ground (the foot of the slope up to the door) at least a metre below the top
          const scans = [];
          if (shape === 'straight' && (from.role === 'ground' || from.terrainProfile)) for (let r = 2; r <= 24; r += 0.5) {
            const lowAt = ctx.heightAt(frame.at(a)[0] + frame.nW[0] * (r + 0.38), frame.at(a)[1] + frame.nW[1] * (r + 0.38));
            if (lowAt !== null && boxTop(to) - lowAt >= 1.0) { scans.push(r); break; }
          }
          for (const [pi, point, fixed] of (shape === 'straight' ? [[ctx.approach, null], ...ctx.roadStarts.map(q => [q, null]), ...scans.map(r => [ctx.approach, r])] : []).map(([q, f], i) => [i, q, f])) {
            const spanned = spanCandidate(ctx, frame, a, width, point, fixed);
            if (!spanned || spanned.tooLow !== undefined) continue;
            if (!spanned.parts) { out.push({ frame, problems: spanned.problems }); continue; }
            const spanHits = collisionsOf(spanned, obstacles);
            out.push({ frame, c: spanned, problems: [...spanned.problems, ...(spanHits.length ? [`${[...new Set(spanHits)].join('、')}とぶつかる`] : [])], score: -20 + pi * 0.5 + Math.abs(a - aimLateral) * 0.3 + (spanned.across || 0) * 0.3 });
          }
          const c = shape === 'switchback' ? switchbackCandidate(ctx, frame, a, width, sigma, spec.landingDepth, skew) : straightCandidate(ctx, frame, a, width);
          if (!c) continue;
          if (c.tooLow !== undefined) { out.push({ frame, tooLow: c.tooLow, problems: [] }); continue; }
          if (!c.parts) { out.push({ frame, problems: c.problems }); continue; }
          const problems = [...c.problems];
          // the ground in front of a door (no floor object there) has to be level at the top of the stair, as a floor would be
          if (to.virtual) {
            const spread = Math.max(0, width - 0.8) / 2, tops = [-1, 0, 1].map(k => ctx.heightAt(c.edge[0] - c.normal[0] * 0.38 + frame.tW[0] * k * spread, c.edge[1] - c.normal[1] * 0.38 + frame.tW[1] * k * spread));
            if (tops.some(h => h === null || Math.abs(h - c.top) > 0.1)) problems.push('玄関の前の地面が階段の上端の高さで平らでない');
          }
          const hits = collisionsOf(c, obstacles);
          if (hits.length) problems.push(`${[...new Set(hits)].join('、')}とぶつかる`);
          const toward = dot(frame.nW, norm([approach[0] - to.pos[0], approach[1] - to.pos[2]]));
          const distance = Math.hypot(c.start[0] - approach[0], c.start[1] - approach[1]);
          // a stair standing on the named lower floor is preferred to one on the ground beside it
          const outside = ctx.from.type === 'box' && !ctx.from.terrainProfile && ctx.from.role !== 'ground' && c.volumes.some(v => !footprintContains(ctx.from, v.foot[0] + v.dir[0] * v.run / 2, v.foot[1] + v.dir[1] * v.run / 2));
          out.push({ frame, c, problems, score: distance - toward * 2 + Math.abs(a - aimLateral) * 0.3 + (sigma ? 0.2 : 0) + skew * 0.1 + (outside ? 6 : 0) });
        }
      }
    }
    return out;
  };
  const tryShape = shape => {
    const tried = attempt(shape);
    const low = tried.find(t => t.tooLow !== undefined);
    if (low && !tried.some(t => t.c)) return { tooLow: low.tooLow, tried };
    const valid = tried.filter(t => t.c && !t.problems.length).sort((p, q) => p.score - q.score);
    return { valid, tried };
  };
  const order = spec.shape === 'auto' ? ['straight', 'switchback'] : [spec.shape];
  let chosen = null, triedAll = [], fallbackFrom = null;
  const deadline = Date.now() + 5000;
  const evaluate = pool => {
    for (const cand of pool.slice(0, 10)) {
      if (Date.now() > deadline) { triedAll.push('配置の検査に時間がかかりすぎたため、残りの案は試さなかった'); break; }
      const plan = { candidate: cand.c, side: cand.frame.key };
      const result = checkConnection(objects, plan, spec, ctx);
      if (globalThis.__connDebug) console.log(cand.frame.key, JSON.stringify(cand.c.parts.map(p => [p.id, p.pos, p.size, p.rot[1]])), JSON.stringify(result.checks.filter(x => !x.passed)));
      if (result.checks.filter(x => !['direction', 'shape'].includes(x.id)).every(x => x.passed)) return { cand, result };
      triedAll.push(`${cand.frame.key}側: ${result.checks.filter(x => !x.passed).map(x => x.detail).join(' / ')}`);
    }
    return null;
  };
  let tooLow = null;
  const shapes = spec.shape === 'auto' ? order : [spec.shape];
  const pools = shapes.map(shape => ({ shape, ...tryShape(shape) }));
  for (const pool of pools) if (pool.tooLow !== undefined) tooLow = pool.tooLow;
  // auto: fold a long flight back when that fits, otherwise the straight one
  const byShape = Object.fromEntries(pools.map(p => [p.shape, p]));
  let sequence = shapes.slice();
  if (spec.shape === 'auto' && byShape.straight?.valid?.length && byShape.switchback?.valid?.length) {
    const longest = byShape.straight.valid[0].c.steps > FOLD_STEPS && !byShape.straight.valid[0].c.span;
    if (longest) sequence = ['switchback', 'straight'];
  }
  for (const shape of sequence) {
    const pool = byShape[shape]?.valid || [];
    for (const t of byShape[shape]?.tried || []) if (t.problems?.length && !t.c) triedAll.push(...t.problems.map(p => `${t.frame.key}側: ${p}`));
    for (const t of byShape[shape]?.tried || []) if (t.c && t.problems.length) triedAll.push(`${t.frame.key}側(${shape}): ${t.problems.join(' / ')}`);
    const found = evaluate(pool);
    if (found) { chosen = { ...found, shape }; break; }
  }
  // an explicitly requested shape that cannot be built: say so, and (for the AI path) build the other shape instead
  if (!chosen && spec.shape !== 'auto' && allowFallback) {
    const other = spec.shape === 'switchback' ? 'straight' : 'switchback';
    const pool = tryShape(other);
    const found = pool.valid?.length ? evaluate(pool.valid) : null;
    if (found) { chosen = { ...found, shape: other }; fallbackFrom = spec.shape; }
  }
  if (!chosen && tooLow !== null && !triedAll.length) return { ok: true, noStairNeeded: true, spec, issues: [`${spec.toId}と${spec.fromId}の高さの差は${tooLow.toFixed(2)}mと小さく、階段は要りません。`], checks: [], parts: [] };
  if (!chosen) return { ok: false, spec, connectionId, issues: [`${spec.fromId}→${spec.toId}をつなぐ階段を置けませんでした。`, ...[...new Set(triedAll)].slice(0, 8)], checks: [] };
  const { cand, result } = chosen, c = cand.c;
  // The stair is made of the upper floor's material and colour (a wooden porch gets wooden steps), so it reads as part of the same place.
  const surface = to.spatialAppearance?.moduleId === 'direct_generation' ? to.spatialAppearance.surface : to.surface;
  const finish = { surface: GENERATED_SURFACES.includes(surface) ? surface : 'concrete', ...(typeof to.color === 'string' && /^#[\da-f]{6}$/i.test(to.color) ? { color: to.color } : {}) };
  const parts = c.parts.map(p => ({ ...p, ...finish, connection: { id: connectionId, kind: 'stairs', part: p.role === 'platform' ? 'landing' : 'flight', shape: c.shape, fromId: from.id, toId: to.id } }));
  const summary = {
    id: connectionId, kind: 'stairs', shape: c.shape, requestedShape: spec.shape, shapeFulfilled: !fallbackFrom && (spec.shape === 'auto' || spec.shape === c.shape),
    fromId: from.id, toId: to.id, width: r3(c.width), rise: r3(c.rise), steps: c.steps, flights: c.flights.map(f => ({ id: f.id, steps: f.steps, run: r3(f.run), rise: r3(f.rise) })),
    landing: c.landing, side: sideName(cand.frame.nW), approach: ctx.approach.map(r3), facingDegrees: result.facing,
  };
  const issues = fallbackFrom ? [`${fallbackFrom === 'switchback' ? '折り返し階段' : 'まっすぐな階段'}の指定は敷地・障害物のため成立せず、${c.shape === 'switchback' ? '折り返し' : 'まっすぐ'}の階段にした。`] : [];
  return { ok: true, spec, connectionId, parts, summary, checks: result.checks, passed: result.passed, issues, fallbackFrom };
}

export function removeConnection(objects, connectionId) {
  return objects.filter(o => o.connection?.id !== connectionId);
}

// Plan and add (the same path for the person's confirmed proposal and for the AI's JSON).
export function applyStairConnection(objects, rawSpec, { normalize = x => x, validate = () => true, roadEnds = [], allowFallback = true, id } = {}) {
  const base = id ? removeConnection(objects, id) : objects;
  const plan = planStairConnection(base, rawSpec, { id, roadEnds, allowFallback });
  if (!plan.ok || plan.noStairNeeded) return { objects, plan, changes: [], applied: false };
  const parts = plan.parts;
  let next;
  try { next = normalize([...base, ...parts]); } catch (error) { return { objects, plan: { ...plan, ok: false, issues: [...plan.issues, `配置後の検証で失敗: ${error.message}`] }, changes: [], applied: false }; }
  if (!validate(next)) return { objects, plan: { ...plan, ok: false, issues: [...plan.issues, '配置後の全体検査を通らなかったため取り消した。'] }, changes: [], applied: false };
  return {
    objects: next, plan, applied: true,
    changes: [{ kind: 'connectionBuilt', id: plan.connectionId, reason: `${plan.summary.fromId}→${plan.summary.toId}を${plan.summary.shape === 'switchback' ? '踊り場をはさむ折り返し階段' : 'まっすぐな階段'}でつないだ（高さ${plan.summary.rise}m・${plan.summary.steps}段・幅${plan.summary.width}m）`, summary: plan.summary, checks: plan.checks.map(({ id: cid, passed, detail }) => ({ id: cid, passed, detail })), ...(plan.fallbackFrom ? { fallbackFrom: plan.fallbackFrom } : {}) }],
  };
}

// Floors a person can pick in the editor (labels carry the height so two floors of the same name can be told apart).
export function connectionFloors(objects) {
  const floors = objects.filter(o => isWalkable(o) && o.role !== 'climb' && Array.isArray(o.pos) && Array.isArray(o.size))
    .map(o => ({ id: o.id, name: o.name || o.id, role: o.role, top: o.terrainProfile ? null : r3(boxTop(o)), canBeUpper: o.type === 'box' && !o.terrainProfile && !o.customModelUrl && isUpright(o) }));
  // a building can be the upper end: the stair then ends on the ground in front of its door
  const buildings = objects.filter(o => o.role === 'building' && Array.isArray(o.pos) && Array.isArray(o.size)).map(o => ({ id: o.id, name: `${o.name || o.id}の玄関前`, role: 'building', top: null, canBeUpper: true, building: true }));
  return [...floors.sort((a, b) => (a.top ?? -Infinity) - (b.top ?? -Infinity)), ...buildings];
}

// A proposal is made for the map as it was; if any floor or object moved since, the proposal is stale. Compared by content, since the
// editor replaces the objects array for reasons that change nothing (a model's measured size arriving).
export function sceneSignature(objects) {
  return objects.map(o => `${o.id}|${o.pos?.map(v => +v.toFixed(3))}|${o.size?.map(v => +v.toFixed(3))}|${o.rot?.map(v => +v.toFixed(3))}|${o.role}`).join(';');
}
