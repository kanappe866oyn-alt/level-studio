// (2026-11-18, docs chapter 44, stage 2) A skeleton put together for one request, instead of a fixed type.
// The request's skeleton (skeleton.js: a shape, a count and the areas, never coordinates) is laid out here:
//   1. the areas take slots on a coarse lattice in the order the shape gives (L字: along two arms, コの字: three
//      sides round a pond, 中庭: round a court, 島: apart in the sea, 二つに分かれた: either side of a river,
//      谷底から崖の上: a chain rising in steps, 一本道: one long row, no shape: a random walk over the lattice), with
//      sizes and heights from the request or the seed;
//   2. the areas and the ways between them are painted on the 2 m tile map (the same map the fixed types use): paths
//      at the lower area's height with a stair up to the higher one, bridges over water, and for a course a row of
//      jump stones over the gap;
//   3. the areas are filled by their role (houses round a market, trees in a wood, cover in a lane, a landmark on the
//      main area) and the walk is checked; a failed check makes generate.js lay it out again with another seed.
// The rules of each mode are kept here, by construction and by checks of its own:
//   free     — every area there and back (validate.js reach), the landmark seen, a loop when bridges are crossed
//   athletic — areas one after the other, the goal reached by jumps, no way round an area (check `order`)
//   FPS      — one half built and mirrored, so both teams have the same distances, routes and sight lines; checks
//              `routes` (three lanes apart from each other) and `balance` (each base as far from the middle)
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { landmark, lamp, archBridge, shade, blinkPlatform } from '../kit.js';
import { envOf } from './fps.js';
import { createTown, emitHouses, scatterProps } from './townFill.js';
import { SHAPE_NAMES, tsu, plainNames } from '../skeleton.js';
import { RUN, snap, LIQUID, rectOf, centreOf, edgeAlong, stairTo, stepBridge, DEFAULT_ROLES } from './assembledParts.js';
import { planAssembledFps } from './assembledFps.js';
import { planSections, gapNeeded, emitSection, dressCourse, sectionName, KIND_NAMES } from './assembledCourse.js';
import { PLACES, PLACE_LANDMARKS, placesIn } from '../placeWords.js';
import { VARIETY_SHAPES, varietyLattice } from '../varietyShapes.js';


// the role of an area decides how it is filled
const TOWN = /市場|商店|屋台|町|村|家|漁村|温泉|学校|校舎|修道院|宿/;
const NATURE = /森|林|竹|公園|庭|花|畑|丘|谷|草|木|湿地/;
const HARBOR = /港|桟橋|岸|漁村|波止場|埠頭/; // (ch.46: a fishing village's area is its harbour too)
const LANDMARK_ROLE = /城|寺|神社|塔|見張り|高台|遺跡|闘技場/;
const surfaceFor = (role, mode) => (mode === 'fps' ? 'plaza' : TOWN.test(role) || /広場|中庭|基地|闘技場/.test(role) ? 'plaza' : NATURE.test(role) ? 'grass' : HARBOR.test(role) ? 'path' : 'ground');

// ---------------------------------------------------------------------------------------------------------------
// 1. slots on the lattice per shape (non-FPS). Returns { C, R, seq: [[c, r]], links: [[i, j, kind?]], water, heights? }
function latticeFor(shape, mode, rng, count, vary) {
  const extra=varietyLattice(shape,mode,rng,count);
  if(extra)return extra;
  const athletic = mode === 'athletic';
  const flipX = rng.chance(0.5), flipZ = rng.chance(0.5);
  const fx = (C, R, seq) => seq.map(([c, r]) => [flipX ? C - 1 - c : c, flipZ ? R - 1 - r : r]);
  const chain = seq => seq.slice(1).map((_, i) => [i, i + 1]);
  // the slots round the edge of a C x R lattice, clockwise from the top left
  const perimeter = (C, R) => [...Array(C).keys()].map(c => [c, 0]).concat([...Array(R - 1).keys()].map(r => [C - 1, r + 1]), [...Array(C - 1).keys()].map(c => [C - 2 - c, R - 1]), [...Array(R - 2).keys()].map(r => [0, R - 2 - r]));
  if (shape === 'line') {
    const C = Math.max(3, Math.min(6, count || rng.int(3, 6))), seq = Array.from({ length: C }, (_, c) => [c, 0]);
    return { C, R: 1, seq, links: chain(seq), long: true };
  }
  if (shape === 'L') {
    const C = rng.pick([3, 4]), R = rng.pick([3, 4]);
    const seq = [];
    for (let c = 0; c < C; c++) seq.push([c, R - 1]);
    for (let r = R - 2; r >= 0; r--) seq.push([C - 1, r]);
    const s = fx(C, R, seq);
    return { C, R, seq: rng.chance(0.5) ? s : s.reverse(), links: chain(s) };
  }
  if (shape === 'U') {
    const C = rng.pick([3, 4]), R = rng.pick([3, 4]);
    const seq = [];
    for (let r = 0; r < R; r++) seq.push([0, r]);
    for (let c = 1; c < C - 1; c++) seq.push([c, R - 1]);
    for (let r = R - 1; r >= 0; r--) seq.push([C - 1, r]);
    const s = fx(C, R, seq);
    // the inside of the U is a pond (not walked): the middle columns above the bottom row
    return { C, R, seq: s, links: chain(s), pond: { c0: 1, c1: C - 2, r0: flipZ ? 1 : 0, r1: flipZ ? R - 1 : R - 2, open: flipZ ? 'r1' : 'r0' } };
  }
  if (shape === 'ring' || (shape === 'center' && athletic)) {
    const C = shape === 'center' ? 3 : rng.pick([3, 3, 4]), R = shape === 'center' ? 3 : rng.pick([3, 4]);
    const per = perimeter(C, R);
    const start = rng.int(0, per.length - 1), dir = rng.chance(0.5) ? 1 : -1;
    const seq = per.map((_, i) => per[(start + dir * i + 2 * per.length) % per.length]);
    // (ch.45) the ring ends on a side's middle slot, next to the centre (from a corner the last way in would be diagonal)
    if (shape === 'center' && (seq[seq.length - 1][0] !== 1 && seq[seq.length - 1][1] !== 1)) seq.push(seq.shift());
    if (shape === 'center') { seq.push([1, 1]); return { C, R, seq, links: chain(seq), goalCenter: true }; }
    const links = chain(seq);
    if (!athletic) links.push([seq.length - 1, 0]);
    // a course round the ring stops one slot short of the start (no shortcut from the goal back to the start)
    if (athletic) seq.pop();
    return { C, R, seq, links: athletic ? chain(seq) : links, pond: { c0: 1, c1: C - 2, r0: 1, r1: R - 2 } };
  }
  if (shape === 'cross' || shape === 'center') {
    // a 5 x 5 lattice: the middle and four arms of one or two slots each
    const seq = [[2, 2]], links = [];
    for (const [dc, dr] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const len = rng.pick([1, 1, 2]);
      let prev = 0;
      for (let k = 1; k <= len; k++) { seq.push([2 + dc * k, 2 + dr * k]); links.push([prev, seq.length - 1]); prev = seq.length - 1; }
    }
    return { C: 5, R: 5, seq, links, hub: 0 };
  }
  if (shape === 'islands') {
    const n = Math.max(2, Math.min(5, count || rng.int(3, 5)));
    const [C, R] = n <= 3 ? rng.pick([[3, 2], [3, 3], [2, 2]]) : rng.pick([[3, 3], [4, 3]]);
    const cells = rng.shuffle([...Array(C * R).keys()].map(k => [k % C, Math.floor(k / C)]).filter(([c, r]) => !(C === 3 && R === 3 && c === 1 && r === 1)));
    let picked = cells.slice(0, n);
    // a cycle round the middle (no bridge cuts it in two); a course goes one way only
    const mc = (C - 1) / 2, mr = (R - 1) / 2;
    picked.sort((a, b) => Math.atan2(a[1] - mr, a[0] - mc) - Math.atan2(b[1] - mr, b[0] - mc));
    if (!athletic && n >= 3) {
      // A cycle must surround an area: random, collinear islands made its
      // closing bridge overlap the other bridges, so removing one cut all ways.
      const rim = perimeter(C, R), offset = rng.int(0, rim.length - 1);
      picked = Array.from({ length: n }, (_, i) => rim[(offset + Math.floor(i * rim.length / n)) % rim.length]);
    }
    const links = chain(picked);
    if (!athletic && n >= 3) links.push([n - 1, 0]);
    if (!athletic && n === 2) links.push([0, 1, 'second']);
    return { C, R, seq: picked, links: links.map(l => [...l.slice(0, 2), 'bridge', l[2]]), sea: true };
  }
  if (shape === 'split') {
    // two halves either side of a river (the middle column), joined by two bridges
    const R = rng.pick([2, 3, 4]);
    const seq = [];
    for (let r = 0; r < R; r++) seq.push([0, r]);
    for (let r = R - 1; r >= 0; r--) seq.push([2, r]);
    const links = [];
    for (let r = 0; r < R - 1; r++) { links.push([r, r + 1]); links.push([R + r, R + r + 1]); }
    const b1 = rng.int(0, R - 1);
    let b2 = rng.int(0, R - 1);
    if (b2 === b1) b2 = (b1 + 1) % R;
    for (const r of [b1, b2]) links.push([r, 2 * R - 1 - r, 'bridge']);
    if (athletic) return { C: 3, R, seq, links: chain(seq).map(([a, b]) => (a === R - 1 ? [a, b, 'bridge'] : [a, b])), river: true };
    return { C: 3, R, seq, links, river: true };
  }
  if (shape === 'rise' || shape === 'fall') {
    const n = Math.max(3, Math.min(5, rng.int(3, 5)));
    const paths = [Array.from({ length: n }, (_, c) => [c, 0]), [[0, 0], [1, 0], [2, 0], [2, 1], [1, 1]], [[0, 1], [0, 0], [1, 0], [2, 0], [2, 1]], [[0, 0], [1, 0], [1, 1], [2, 1], [2, 0]]];
    const seq = rng.pick(paths).slice(0, n);
    const C = Math.max(...seq.map(q => q[0])) + 1, R = Math.max(2, Math.max(...seq.map(q => q[1])) + 1);
    const s = fx(C, R, seq);
    return { C, R, seq: s, links: chain(s), climb: true };
  }
  // no shape asked: a random walk over a random lattice (a tree with one loop for a town, a path for a course)
  const [C, R] = rng.pick([[3, 3], [4, 3], [3, 2], [4, 2], [4, 3]]);
  const N = Math.min(C * R - 1, rng.int(4, 6));
  for (let tries = 0; tries < 40; tries++) {
    const seq = [[rng.int(0, C - 1), rng.int(0, R - 1)]];
    const links = [];
    const free = ([c, r]) => c >= 0 && r >= 0 && c < C && r < R && !seq.some(s => s[0] === c && s[1] === r);
    while (seq.length < N) {
      const from = athletic ? seq.length - 1 : rng.int(0, seq.length - 1);
      const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dc, dr]) => [seq[from][0] + dc, seq[from][1] + dr]).filter(free);
      if (!opts.length) { if (athletic) break; if (seq.every((s, i) => ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => free([seq[i][0] + dc, seq[i][1] + dr])))) break; continue; }
      seq.push(rng.pick(opts)); links.push([from, seq.length - 1]);
    }
    if (seq.length < Math.min(N, 4)) continue;
    if (!athletic) {
      const extra = [];
      for (let i = 0; i < seq.length; i++) for (let j = i + 1; j < seq.length; j++) if (Math.abs(seq[i][0] - seq[j][0]) + Math.abs(seq[i][1] - seq[j][1]) === 1 && !links.some(l => (l[0] === i && l[1] === j) || (l[0] === j && l[1] === i))) extra.push([i, j]);
      if (extra.length) links.push(rng.pick(extra));
    }
    return { C, R, seq, links, random: true };
  }
  return latticeFor('line', mode, rng, 4, vary);
}

// ---------------------------------------------------------------------------------------------------------------
// ---------------------------------------------------------------------------------------------------------------
// free and athletic
export function planAssembled(stage, opts = {}) {
  const sk = opts.skeleton || { shape: 'auto', areas: [] };
  if (stage.theme && opts.mode === 'fps') return planAssembledFps(stage, opts);
  const mode = opts.mode || 'free';
  const athletic = mode === 'athletic';
  const { theme, rng } = stage;
  const lr = opts.rng || rng;
  let shape = sk.shape === 'enclose' && athletic ? 'ring' : sk.shape || 'auto';
  const automaticAreas = mode === 'free' && shape === 'auto' && !sk.count && !sk.placed;
  if(shape==='auto'&&!sk.count&&!sk.placed)shape=lr.pick(['auto','auto',...Object.keys(VARIETY_SHAPES).filter(id=>!VARIETY_SHAPES[id].outdoor)]);
  if (shape === 'enclose') return planEnclosed(stage, { ...opts, mode });
  // An unspecified town should vary in the number of districts as well as
  // their arrangement. Named shapes and explicit area counts stay complete.
  // Keeping these automatic recipes compact also avoids building 13 areas
  // when the sentence only asked for a few places.
  const areaCount = automaticAreas ? stage.streamFor('区域の数').int(Math.min(8,Math.max(4,sk.areas?.length||0,placesIn(opts.text||'').length)),8) : sk.count;
  const L = latticeFor(shape, mode, lr, areaCount, opts.vary || 0);
  let centreKind = theme.landmark;
  // (2026-11-22, docs chapter 46) the places the request names: a town gets an area for each one the skeleton's roles
  // leave out (its role dresses it: a harbour's quay and cargo, a market's stalls), a course their props and sections
  const placeIds = [...new Set([...placesIn(opts.text || '').map(q => q.id), ...(sk.areas || []).flatMap(a => placesIn(a.role).map(q => q.id))])];
  const asked = athletic ? sk.areas || [] : [...(sk.areas || []), ...placesIn(opts.text || '').filter(q => !(sk.areas || []).some(a => placesIn(a.role).some(x => x.id === q.id))).map(q => ({ role: q.word === 'コンテナ' ? '倉庫' : q.word, size: 'medium', height: 'level', at: 'any' }))].slice(0, 6);
  // roles: asked areas placed first where they say they are, then in order; the rest from the mode's list
  const n = L.seq.length;
  const roles = new Array(n).fill(null);
  const where = { left: s => -s[0], right: s => s[0], back: s => -s[1], front: s => s[1], center: s => -Math.hypot(s[0] - (L.C - 1) / 2, s[1] - (L.R - 1) / 2) };
  const askedLeft = [];
  for (const a of asked) {
    if (where[a.at]) { const order = L.seq.map((s, i) => [i, where[a.at](s)]).filter(([i]) => !roles[i]).sort((p, q) => q[1] - p[1]); if (order.length) { roles[order[0][0]] = a; continue; } }
    askedLeft.push(a);
  }
  for (const a of askedLeft) { const i = roles.findIndex(r => !r); if (i >= 0) roles[i] = a; }
  // a course's areas are named in order (the first is the start's, the last the goal's)
  // islands are named as islands (the request check reads the island tag from the names)
  const defaults = L.sea || shape === 'islands' ? ['小島', '小島', '小島', '小島', '小島'] : athletic ? ['岩場', '中ほどの台地', '見晴らしの台地', '高台', '吊り橋の台地', '風の台地', '雲の台地'] : lr.shuffle(DEFAULT_ROLES[mode] || DEFAULT_ROLES.free);
  let di = 0;
  for (let i = 0; i < n; i++) if (!roles[i]) roles[i] = { role: athletic && i === 0 ? 'スタートの台地' : athletic && i === n - 1 ? 'ゴールの台地' : defaults[di++ % defaults.length], size: lr.pick(['small', 'medium', 'medium', 'large']), height: 'level', at: 'any' };
  // heights: a climb rises step by step (2.4 m; 3 levels asked: 3.6 m), a course goes up gently, a town varies
  const levelsAsked = sk.count && (shape === 'rise' || shape === 'fall') ? sk.count : 0;
  let heights = L.seq.map((_, i) => {
    if (L.climb) {
      const steps = levelsAsked ? Math.min(levelsAsked, n) : n;
      const top = 7.2;
      const k = Math.floor(i * steps / n);
      return Math.round(top * k / Math.max(1, steps - 1) / 1.2) * 1.2;
    }
    if (athletic) return Math.min(9.6, Math.round((i * lr.range(0.9, 1.6)) / 1.2) * 1.2 + (L.goalCenter && i === n - 1 ? 1.2 : 0));
    if (roles[i].height === 'high') return 3.6;
    if (roles[i].height === 'low') return 0;
    return lr.pick([0, 0, 1.2, 2.4, 3.6]);
  });
  if (shape === 'fall') heights.reverse();
  // (2026-11-21, docs chapter 45) a course over land: its sections (assembledCourse.js) take turns (jump, cross, climb,
  // something to time) and decide the heights (a climb's own heights stay); the plateaus are then spaced for them
  const course = athletic && !L.sea ? planSections(L.links.length, lr, { fixed: L.climb ? heights : null, fall: shape === 'fall' && !L.climb, goalUp: !!L.goalCenter, short: shape !== 'auto', prefer: [...(opts.course?.modules || []), ...placeIds.flatMap(id => PLACES[id]?.sections || [])] }) : null;
  if (course) heights = course.heights;
  // linked areas differ by 4.8 m at most (one stair); a town keeps 3 levels for the checker's height check
  if (!course) for (const [a, b] of L.links) if (Math.abs(heights[a] - heights[b]) > 4.8 && !L.climb) heights[b] = heights[a] + Math.sign(heights[b] - heights[a]) * 4.8;
  // the field: a course's plateaus are 10-14 m and the lattice pitch leaves each gap room for its section
  const dims = course ? L.seq.map((_, i) => { const b = ({ small: 10, medium: 12, large: 14 }[roles[i].size] || 12) * (shape === 'auto' ? 1 : shape === 'L' || shape === 'U' ? 2.2 : 1.4) /* a shaped course's plateaus larger, so the shape reads */ + (i === L.seq.length - 1 && !L.goalCenter ? 6 : 0); /* the goal's plateau carries the centre piece (not a goal in the middle of a ring: it would come near the ring's sections) */ return { w: snap(b * lr.range(0.9, 1.15)), d: snap(L.long ? b * lr.range(0.8, 1) : b * lr.range(0.9, 1.15)) }; }) : null;
  let pitch = null;
  if (course) {
    const clear = L.goalCenter ? 10 : 6; // (a goal in the middle of a ring: more room, so no section passes within a jump of it)
    let px = Math.max(...dims.map(q => q.w)) + clear, pz = Math.max(...dims.map(q => q.d)) + clear;
    L.links.forEach(([a, b], li) => {
      const need = gapNeeded(course.sections[li], heights[b] - heights[a]) + 2.4;
      if (L.seq[a][0] !== L.seq[b][0]) px = Math.max(px, need + (dims[a].w + dims[b].w) / 2);
      else pz = Math.max(pz, need + (dims[a].d + dims[b].d) / 2);
    });
    pitch = { x: Math.ceil(px / 2) * 2, z: Math.ceil(pz / 2) * 2 };
  }
  // (a 5 x 5 cross gets a larger field, so its areas have room for houses)
  const big = course ? { W: Math.ceil((L.C * pitch.x + 8) / 4) * 4, D: Math.ceil((L.R * pitch.z + 8) / 4) * 4 } : L.long ? { W: 104, D: 28 } : athletic ? { W: 84, D: 64 } : L.C >= 5 ? { W: 100, D: 84 } : { W: 84, D: 64 };
  const W = big.W, D = big.D;
  const map = new TileMap(W, D);
  const sw = course ? pitch.x : W / L.C, sd = course ? pitch.z : D / L.R;
  const slotC = course ? ([c, r]) => [-L.C * sw / 2 + (c + 0.5) * sw, -L.R * sd / 2 + (r + 0.5) * sd] : ([c, r]) => [-W / 2 + (c + 0.5) * sw, -D / 2 + (r + 0.5) * sd];
  // a shaped course keeps its areas larger, so the shape reads in the overview (the stones cross shorter gaps)
  const FRAC = athletic ? (shape === 'auto' ? { small: 0.42, medium: 0.5, large: 0.58 } : { small: 0.7, medium: 0.76, large: 0.82 }) : { small: 0.7, medium: 0.8, large: 0.88 };
  const areas = L.seq.map((s, i) => {
    const [cx, cz] = slotC(s);
    const f = FRAC[roles[i].size] || FRAC.medium;
    const w = course ? dims[i].w : Math.max(8, sw * f * lr.range(0.85, 1.12)), d = course ? dims[i].d : Math.max(8, sd * (L.long ? lr.range(0.5, 0.85) : f * lr.range(0.85, 1.12)));
    const jx = course ? lr.range(-1, 1) : lr.range(-1, 1) * Math.max(0, (sw - w) / 2 - 3) * 0.5, jz = course ? (L.long ? 0 : lr.range(-1, 1)) : L.long ? 0 : lr.range(-1, 1) * Math.max(0, (sd - d) / 2 - 3) * 0.5;
    const name = roles.slice(0, i).some(r => r.role === roles[i].role) ? `${roles[i].role}${i + 1}` : roles[i].role;
    return { i, slot: s, role: roles[i].role, name, h: heights[i], ...rectOf(cx + jx, cz + jz, w, d) };
  });
  // (2026-11-23, docs chapter 47) a town whose centre piece is a lighthouse (a harbour asked for): the harbour area (or
  // the lighthouse's own) holds it, on the sea. The area gives up its outer 5 m on the side nearest the field's edge,
  // and that strip out to the edge is sea, so the lighthouse stands at the water (it stood by a pond, or inland)
  const lmEarly = !athletic && ((!opts.contents?.centerpiece && placeIds.map(id => PLACE_LANDMARKS[id]).find(Boolean)) || theme.landmark);
  // (2026-11-24, docs chapter 49) a press with no harbour area (houses and an islet only): the area nearest the field's
  // edge, so the lighthouse still stands at the sea (it stood among the houses: 「家並みに灯台が立ちます」)
  const edgeGap = a => Math.min(a.x0 + W / 2, W / 2 - a.x1, a.z0 + D / 2, D / 2 - a.z1);
  const seaIdx = lmEarly === 'lighthouse' && !L.sea ? (() => { const i = areas.findIndex(a => /灯台/.test(a.role)); const h = i >= 0 ? i : areas.findIndex(a => HARBOR.test(a.role)); if (h >= 0) return h; const big = areas.filter(a => Math.max(a.x1 - a.x0, a.z1 - a.z0) >= 14).sort((a, b) => edgeGap(a) - edgeGap(b))[0]; return big ? areas.indexOf(big) : -1; })() : -1;
  if (seaIdx >= 0) {
    const A = areas[seaIdx];
    const gaps = [['x0', A.x0 + W / 2], ['x1', W / 2 - A.x1], ['z0', A.z0 + D / 2], ['z1', D / 2 - A.z1]].filter(([k]) => (k[0] === 'x' ? A.x1 - A.x0 : A.z1 - A.z0) >= 14).sort((a, b) => a[1] - b[1]);
    if (gaps.length) { const k = gaps[0][0]; A.sea = k; A[k] += k.endsWith('0') ? 5 : -5; }
  }
  // two halves of a town: their areas run to the river's banks (the bridges cross only the river)
  if (L.river && !athletic) for (const A of areas) { if (A.slot[0] === 0) A.x1 = snap(-sw / 2 + 2); if (A.slot[0] === 2) A.x0 = snap(sw / 2 - 2); }
  // water: the sea round islands, a river between two halves, a pond inside a ring or a U
  const liquid = theme.hazardLiquid ? 'goo' : 'water';
  const wet = { h: -1.0, s: liquid, depth: 0.8 };
  // Fill the gaps before placing the dry plateaus and obstacle sections.
  // Do not change the outline or the links: swimming never replaces a jump.
  if (athletic && stage.courseWater) for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) map.set(i, j, { h: -1.2, s: 'water', depth: 0.8 });
  if (L.sea) for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) map.set(i, j, wet);
  if (L.river && !athletic) map.rect(-sw / 2 + 2, -D / 2, sw / 2 - 2, D / 2, wet);
  if (L.pond && !athletic && L.pond.c1 >= L.pond.c0 && L.pond.r1 >= L.pond.r0) {
    const x0 = -W / 2 + L.pond.c0 * sw, x1 = -W / 2 + (L.pond.c1 + 1) * sw, z0 = -D / 2 + L.pond.r0 * sd, z1 = -D / 2 + (L.pond.r1 + 1) * sd;
    // inset from the areas round it; a U's pond runs out at its open side
    const ins = 0.12;
    map.rect(x0 + sw * ins, z0 + (L.pond.open === 'r0' ? 0 : sd * ins), x1 - sw * ins, z1 - (L.pond.open === 'r1' ? 0 : sd * ins), { h: -0.6, s: liquid, depth: 0.6 });
  }
  // links: a path at the lower height between the two areas (a stair up to the higher), a bridge over water, a row
  // of jump stones on a course
  const lw = athletic ? 0 : 4;
  const links = L.links.map(([a, b, kind]) => {
    const A = areas[a], B = areas[b];
    const [ax, az] = centreOf(A), [bx, bz] = centreOf(B);
    const horiz = Math.abs(A.slot[0] - B.slot[0]) >= Math.abs(A.slot[1] - B.slot[1]);
    let p0, p1;
    if (horiz) {
      const lo = Math.max(A.z0, B.z0) + 2, hi = Math.min(A.z1, B.z1) - 2;
      const z = lo <= hi ? snap((lo + hi) / 2) + (kind === 'second' ? (hi - lo > 6 ? 4 : 0) : 0) : (az + bz) / 2;
      const [L0, R0] = ax < bx ? [A, B] : [B, A];
      p0 = [L0.x1, z]; p1 = [R0.x0, z];
      if (L0 !== A) [p0, p1] = [p1, p0];
    } else {
      const lo = Math.max(A.x0, B.x0) + 2, hi = Math.min(A.x1, B.x1) - 2;
      const x = lo <= hi ? snap((lo + hi) / 2) : (ax + bx) / 2;
      const [T0, B0] = az < bz ? [A, B] : [B, A];
      p0 = [x, T0.z1]; p1 = [x, B0.z0];
      if (T0 !== A) [p0, p1] = [p1, p0];
    }
    // (ch.45) a course over the sea: its islands need not be side by side, so the stones run centre to centre, leaving
    // and reaching each island at its edge (a crossing worked out for side-by-side slots missed the next island)
    if (athletic && L.sea) {
      const d = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / d, uz = (bz - az) / d;
      const edge = (R0, sx) => Math.min((R0.x1 - R0.x0) / 2 / Math.max(1e-6, Math.abs(ux)), (R0.z1 - R0.z0) / 2 / Math.max(1e-6, Math.abs(uz))) * sx;
      p0 = [ax + ux * edge(A, 1), az + uz * edge(A, 1)]; p1 = [bx - ux * edge(B, 1), bz - uz * edge(B, 1)];
    }
    const wetBetween = (L.sea || (L.river && kind === 'bridge')) && !athletic;
    return { a, b, A, B, p0, p1, horiz, kind: athletic ? 'stones' : wetBetween || kind === 'bridge' ? 'bridge' : 'path', h: Math.min(A.h, B.h) };
  });
  for (const L0 of links.filter(l => l.kind === 'path')) {
    const [x0, z0] = L0.p0, [x1, z1] = L0.p1;
    if (L0.horiz) map.rect(Math.min(x0, x1) - 0.5, z0 - lw / 2, Math.max(x0, x1) + 0.5, z0 + lw / 2, { h: L0.h, s: 'path' });
    else map.rect(x0 - lw / 2, Math.min(z0, z1) - 0.5, x0 + lw / 2, Math.max(z0, z1) + 0.5, { h: L0.h, s: 'path' });
  }
  for (const A of areas) map.rect(A.x0, A.z0, A.x1, A.z1, { h: A.h, s: surfaceFor(A.role, mode), ...(A.h > 0.5 ? { wall: shade(theme.rock[0], 1.05) } : {}) });
  // (ch.45) a course's plateaus of 10 m or more: a lookout up in the corner farthest from the way across (jumped onto)
  const lookouts = [];
  if (course) areas.forEach((A, i) => {
    if (Math.min(A.x1 - A.x0, A.z1 - A.z0) < 10) return;
    const pts = links.filter(l => l.a === i || l.b === i).map(l => (l.a === i ? l.p0 : l.p1));
    const corner = [[A.x0, A.z0, 1, 1], [A.x1, A.z0, -1, 1], [A.x0, A.z1, 1, -1], [A.x1, A.z1, -1, -1]].map(c => [c, Math.min(...pts.map(p => Math.hypot(p[0] - c[0], p[1] - c[1])))]).sort((a, b) => b[1] - a[1])[i === areas.length - 1 ? 1 : 0][0];
    const [cx, cz, sx, sz] = corner; // (the goal's: the second farthest corner, the centre piece takes the farthest)
    // a 4 x 4 m top 1.2 m up and a 2 m step 0.6 m up in front of it (two short jumps)
    const r = { x0: Math.min(cx, cx + sx * 4), x1: Math.max(cx, cx + sx * 4), z0: Math.min(cz, cz + sz * 4), z1: Math.max(cz, cz + sz * 4), h: +(A.h + 1.2).toFixed(1) };
    map.rect(Math.min(cx, cx + sx * 6), r.z0, Math.max(cx, cx + sx * 6), r.z1, { h: +(A.h + 0.6).toFixed(1), s: 'plaza', wall: shade(theme.rock[0], 1.15) });
    map.rect(r.x0, r.z0, r.x1, r.z1, { h: r.h, s: 'plaza', wall: shade(theme.rock[0], 1.15) });
    lookouts.push(r);
  });
  // a 2 m green margin round the areas of a town (not on a course: the gaps there are to be jumped)
  if (!athletic && !L.sea) for (const A of areas) map.rect(A.x0 - 2, A.z0 - 2, A.x1 + 2, A.z1 + 2, { h: A.h, s: 'grass' }, c => !c);
  // (ch.47) the harbour's sea: from the area's edge out to the field's edge, along the area and 2 m beyond it
  const seaA = seaIdx >= 0 && areas[seaIdx].sea ? areas[seaIdx] : null;
  if (seaA) {
    const k = seaA.sea, onlyOpen = c => !c || c.s === 'grass';
    const r = k === 'x0' ? [-W / 2, seaA.z0 - 2, seaA.x0, seaA.z1 + 2] : k === 'x1' ? [seaA.x1, seaA.z0 - 2, W / 2, seaA.z1 + 2] : k === 'z0' ? [seaA.x0 - 2, -D / 2, seaA.x1 + 2, seaA.z0] : [seaA.x0 - 2, seaA.z1, seaA.x1 + 2, D / 2];
    map.rect(r[0], r[1], r[2], r[3], wet, onlyOpen);
  }
  // stairs where a path meets a higher area
  const stairsAt = [];
  for (const L0 of links.filter(l => l.kind === 'path' && Math.abs(l.A.h - l.B.h) > 0.05)) {
    const Hi = L0.A.h > L0.B.h ? L0.A : L0.B, Lo = Hi === L0.A ? L0.B : L0.A;
    const [hx, hz] = centreOf(Hi), [cx, cz] = centreOf(Lo);
    // Adjacent areas can overlap after their bounds snap to 2 m cells.
    // Their nominal edge may already be inside the high floor. Search from
    // the low area's centre along the corridor, so the stair finishes at
    // the first real high cell, rather than starting underneath it.
    const lx = L0.horiz ? cx : L0.p0[0], lz = L0.horiz ? L0.p0[1] : cz;
    const ux = L0.horiz ? Math.sign(hx - cx) : 0, uz = L0.horiz ? 0 : Math.sign(hz - cz);
    const d = Math.hypot(hx - lx, hz - lz) || 1;
    // the top edge: the first cell at the higher height going from the lower end towards the higher area
    let t = 0;
    while (t < d + 30) { const c = map.get(map.ci(lx + ux * (t + 0.05)), map.cj(lz + uz * (t + 0.05))); if (c && c.h >= Hi.h - 0.01) break; t += 0.05; }
    const tx = lx + ux * t, tz = lz + uz * t;
    map.circle(tx, tz, 1.9, c => c && { ...c, noRail: true });
    stairsAt.push({ tx, tz, ux, uz, h0: Lo.h, rise: Hi.h - Lo.h });
  }
  // bridge ends: open the rails
  const bridges = [];
  for (const L0 of links.filter(l => l.kind === 'bridge')) {
    const [ax, az] = centreOf(L0.A), [bx, bz] = centreOf(L0.B);
    // islands: straight from centre to centre (neighbours may be diagonal); a river: along the path line
    let ux, uz, sx, sz, tx, tz;
    if (L.sea) { const d = Math.hypot(bx - ax, bz - az); ux = (bx - ax) / d; uz = (bz - az) / d; sx = ax; sz = az; tx = bx; tz = bz; }
    else { ux = L0.horiz ? Math.sign(bx - ax) : 0; uz = L0.horiz ? 0 : Math.sign(bz - az); sx = L0.horiz ? ax : L0.p0[0]; sz = L0.horiz ? L0.p0[1] : az; tx = L0.horiz ? bx : L0.p1[0]; tz = L0.horiz ? L0.p1[1] : bz; }
    const ea = edgeAlong(map, sx, sz, ux, uz, L0.A.h), eb = edgeAlong(map, tx, tz, -ux, -uz, L0.B.h);
    const pa = [sx + ux * (ea - 0.6), sz + uz * (ea - 0.6)];
    const pb = [tx - ux * (eb - 0.6), tz - uz * (eb - 0.6)];
    map.circle(pa[0], pa[1], 1.8, c => c && { ...c, noRail: true });
    map.circle(pb[0], pb[1], 1.8, c => c && { ...c, noRail: true });
    bridges.push({ ...L0, pa, pb, len: Math.hypot(pb[0] - pa[0], pb[1] - pa[1]), mid: [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2], ry: Math.atan2(pb[0] - pa[0], pb[1] - pa[1]) });
  }
  // a course: no rail where the stones leave an area and arrive at the next
  if (athletic) for (const L0 of links) for (const p of [L0.p0, L0.p1]) map.circle(p[0], p[1], 2.4, c => c && { ...c, noRail: true });
  // the terrain's name says what it is (the request check reads islands, a valley, a town from it)
  const terrainName = shape === 'islands' ? (athletic ? '浮かぶ小島の地形' : '小島と海の地形') : athletic ? '台地と谷の地形' : '組み立てた町の地形';
  stage.piece(terrainName, 'terrain', k => { emitTerrain(k, map, theme, { baseY: athletic ? -4 : -2.6 }); emitSkirt(k, map, theme, rng, { baseY: athletic ? -4 : -2.6, openRim: true, fitFloor: athletic }); }, { label: terrainName, env: envOf(theme, mode) });
  if(L.wetGaps)stage.piece('入り江と土手道の間の水面','backdrop',k=>{
    // Water fills the gaps below the causeways. It must not generate the
    // automatic bank rails that would seal a stair's lower landing.
    for(let j=0;j<map.D;j++)for(let i=0;i<map.W;){
      if(map.get(i,j)){i++;continue;}
      const start=i;while(i<map.W&&!map.get(i,j))i++;
      k.box([map.cx(start)+(i-start-1),-1,map.cz(j)],[(i-start)*2,.12,2],theme.water,{m:'water'});
    }
  },{label:'入り江の水面（土手道の下）'});
  if (stairsAt.length) stage.piece('台地をつなぐ階段', 'route', k => { for (const s of stairsAt) stairTo(k, theme, s.tx, s.tz, s.ux, s.uz, s.h0, s.rise, 3.4); }, { label: '台地をつなぐ階段' });
  bridges.forEach((B, i) => stage.piece(`橋${i + 1}`, 'bridge', k => k.at(B.mid[0], 0, B.mid[1], B.ry, kk => {
    if (Math.abs(B.A.h - B.B.h) < 0.05) archBridge(kk, theme, { len: B.len + 0.6, width: 3.2, deckY: B.A.h + 0.05 });
    else stepBridge(kk, theme, { len: B.len + 0.6, h0: B.A.h + 0.05, h1: B.B.h + 0.05 });
  }), { label: `橋${i + 1}（${B.A.name}と${B.B.name}）` }));
  // a course: jump stones over each gap
  const stones = [], beams = [];
  if (athletic) links.forEach((L0, li) => {
    // (ch.45) a module section between the plateaus (assembledCourse.js); jump stones and the stepped beam stay here
    if (course && emitSection(stage, theme, rng, L0, course.sections[li], li + 1)) return;
    const [x0, z0] = L0.p0, [x1, z1] = L0.p1;
    const dist = Math.hypot(x1 - x0, z1 - z0), dh = L0.B.h - L0.A.h;
    const k = Math.max(1, Math.ceil((dist - 1) / 2.6), Math.ceil(Math.abs(dh) / 0.95) - 1);
    const ux = (x1 - x0) / (dist || 1), uz = (z1 - z0) / (dist || 1);
    // (ch.45: a course's stones stay within 0.6 m of the line, so the way across reads as one row)
    const wobble = course ? lr.range(-0.6, 0.6) : lr.range(-1.2, 1.2);
    // how this gap is crossed: jump stones, stones that blink in turn, or a narrow stepped beam (islands: stones only,
    // the gaps between them are the point)
    const style = course ? { stones: 'stones', blinkStones: 'blink', stepBeam: 'beam' }[course.sections[li].id] : shape === 'islands' ? 'stones' : lr.pick(['stones', 'stones', 'blink', 'beam']);
    if (style === 'beam') { beams.push({ x0, z0, x1, z1, h0: L0.A.h, h1: L0.B.h }); return; }
    for (let s = 1; s <= k; s++) {
      const t = s / (k + 1);
      const side = Math.sin(t * Math.PI) * wobble;
      stones.push({ li, x: x0 + (x1 - x0) * t - uz * side, z: z0 + (z1 - z0) * t + ux * side, h: L0.A.h + dh * t, round: lr.chance(0.4), blink: style === 'blink' && s % 3 ? s : 0 });
    }
  });
  if (beams.length) stage.piece('細い平均台', 'route', k => beams.forEach(b => {
    const len = Math.hypot(b.x1 - b.x0, b.z1 - b.z0), ry = Math.atan2(b.x1 - b.x0, b.z1 - b.z0);
    const steps = Math.max(4, Math.ceil(Math.abs(b.h1 - b.h0) / 0.25), Math.ceil(len / 1.5));
    k.at((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2, ry, kk => {
      for (let i = 0; i < steps; i++) {
        const z = -len / 2 - 0.5 + (len + 1) * (i + 0.5) / steps, y = b.h0 + (b.h1 - b.h0) * (i + 1) / steps;
        kk.floor([0, y - 0.15, z], [1.1, 0.3, (len + 1) / steps + 0.02], i % 2 ? theme.wood : shade(theme.wood, 0.9));
        if (i % 2 === 0) kk.box([0, y - 2.3, z], [0.3, 4, 0.3], shade(theme.wood, 0.6));
      }
    });
  }), { label: '細い平均台（落ちないように渡る）' });
  const blinks = stones.filter(q => q.blink);
  if (blinks.length) stage.piece('消える足場', 'route', k => blinks.forEach(q => k.at(q.x, 0, q.z, 0, kk => blinkPlatform(kk, theme, { w: 2.4, d: 2.4, h: q.h, period: 5.6, phase: -(q.blink % 3) * 0.12, color: theme.accent[0] }))), { label: '消える足場（交互に現れる）' });
  const still = stones.filter(q => !q.blink);
  if (still.length) {
    const cols = [theme.accent[0], theme.accent[1] || theme.trim, theme.trim];
    stage.piece('跳び石', 'route', k => still.forEach((s, i) => {
      if (s.round) { k.cyl([s.x, s.h - 0.2, s.z], [2.4, 0.4, 2.4], cols[i % cols.length]); k.collider([s.x, s.h - 0.2, s.z], [2.2, 0.4, 2.2], true); }
      else k.floor([s.x, s.h - 0.2, s.z], [2.2, 0.4, 2.2], cols[i % cols.length]);
      k.box([s.x, s.h - 3.4, s.z], [0.6, 6, 0.6], shade(theme.rock[0], 0.8));
    }), { label: '跳び石（すき間を跳ぶ）' });
  }
  // the main area (the landmark's): asked by role, else the middle of a cross, the top of a climb, the largest
  const mainIdx = (() => {
    if (athletic) return n - 1;
    if (seaA) return seaIdx;
    // On terraced layouts the landmark belongs above the lower districts.
    // A low ruin chosen by role was hidden behind the higher plateaus.
    if (L.climb || VARIETY_SHAPES[shape]?.outdoor) return heights.indexOf(Math.max(...heights));
    const byRole = areas.findIndex(a => LANDMARK_ROLE.test(a.role));
    if (byRole >= 0) return byRole;
    if (L.hub !== undefined) return L.hub;
    return areas.map((a, i) => [i, (a.x1 - a.x0) * (a.z1 - a.z0)]).sort((p, q) => q[1] - p[1])[0][0];
  })();
  const M = areas[mainIdx];
  const startIdx = athletic || L.climb || shape === 'line' || shape === 'L' || shape === 'U' ? (shape === 'fall' ? 0 : 0) : areas.findIndex((a, i) => i !== mainIdx);
  const S = areas[startIdx];
  // (ch.47) the lighthouse 3.5 m in from the harbour's sea edge
  const [mx, mz] = M === seaA ? (() => { const [cx, cz] = centreOf(M); const k = M.sea; return k === 'x0' ? [M.x0 + 3.5, cz] : k === 'x1' ? [M.x1 - 3.5, cz] : k === 'z0' ? [cx, M.z0 + 3.5] : [cx, M.z1 - 3.5]; })() : centreOf(M);
  // the start: the start area's side away from the next area
  const nextOf = links.find(l => l.a === startIdx || l.b === startIdx);
  const toward = nextOf ? centreOf(nextOf.a === startIdx ? nextOf.B : nextOf.A) : [mx, mz];
  const [scx, scz] = centreOf(S);
  const away = [scx - toward[0], scz - toward[1]], al = Math.hypot(...away) || 1;
  const reach = Math.min((S.x1 - S.x0), (S.z1 - S.z0)) / 2 - 2.5;
  const spawnP = [scx + away[0] / al * Math.max(0, reach), S.h, scz + away[1] / al * Math.max(0, reach)];
  const keep = [[spawnP[0], spawnP[2], 4], [mx, mz, athletic ? 3 : 6], ...stairsAt.flatMap(s => [[s.tx, s.tz, 3], [s.tx - s.ux * (s.rise * RUN + 1.2), s.tz - s.uz * (s.rise * RUN + 1.2), 3]]), ...bridges.flatMap(B => [[B.pa[0], B.pa[1], 3], [B.pb[0], B.pb[1], 3]]), ...links.flatMap(l => [[l.p0[0], l.p0[1], 3.2], [l.p1[0], l.p1[1], 3.2]])];
  // (2026-11-23, docs chapter 47) the piece is the lamp at the start; the start itself is the marker (one 「スタート」 in the list)
  stage.piece('スタートの灯り', 'entrance', k => { k.marker('spawn', spawnP, 'スタート'); k.at(spawnP[0] + 1.6, S.h, spawnP[2], 0, kk => lamp(kk, theme)); }, { label: 'スタートの灯り' });
  let lmTop = M.h + 14;
  let goalP;
  if (athletic) {
    goalP = [mx, M.h, mz];
    stage.piece('ゴールの旗', 'goal', k => {
      k.marker('goal', goalP, 'ゴール');
      k.cyl([mx + 1.6, M.h + 2.5, mz], [0.18, 5, 0.18], theme.metal);
      k.box([mx + 2.3, M.h + 4.4, mz], [1.4, 0.9, 0.06], theme.accent[0]);
    }, { label: 'ゴールの旗' });
    areas.forEach((A, i) => { if (i > 0 && i < n - 1) stage.piece(`休憩地点${i}`, 'checkpoint', k => { const [x, z] = centreOf(A); k.marker('checkpoint', [x, A.h, z], `${A.name}の休憩地点`); }, { label: `${A.name}の休憩地点` }); });
  } else {
    // (ch.46) a town's centre piece is the place's own when the request names one (a harbour's lighthouse...)
    const lmKind = (!opts.contents?.centerpiece && placeIds.map(id => PLACE_LANDMARKS[id]).find(Boolean)) || theme.landmark;
    centreKind = lmKind;
    const minLandmarkHeight = VARIETY_SHAPES[shape]?.outdoor ? 2.4 : L.climb && lmKind === 'clocktower' ? 1.6 : n >= 10 && lmKind === 'lighthouse' ? 1.5 : ['dome', 'temple'].includes(lmKind) ? 1.35 : 1;
    const lmTheme = minLandmarkHeight > 1 ? { ...theme, landmarkScaleKind: lmKind, landmarkScale: { h: theme.landmarkScale?.h || 1, v: Math.max(minLandmarkHeight, theme.landmarkScale?.v || 1) } } : theme;
    const mainPiece=stage.piece(`${M.name}の主役`, 'landmark', k => k.at(mx, M.h, mz, lr.range(0, Math.PI * 2), kk => { lmTop = M.h + landmark(kk, lmTheme, rng, lmKind, 6).top; }), { label: `${M.name}の主役` });
    if(VARIETY_SHAPES[shape]?.outdoor&&mainPiece){
      // A six-column land plan has narrower districts. Fit the real rotated
      // footprint, keeping a 2.8m circulation strip on all four sides. Raising
      // a temple alone made it visible but still sealed its own destination.
      const footprint=mainPiece.parts.concat(mainPiece.colliders);
      const extent=axis=>Math.max(...footprint.map(p=>Math.abs(p.p[axis]-(axis===0?mx:mz))+(Math.abs(Math.cos(p.ry||p.r?.[1]||0))*p.s[axis]+Math.abs(Math.sin(p.ry||p.r?.[1]||0))*p.s[2-axis])/2));
      const factor=Math.min(1,Math.max(1,(M.x1-M.x0)/2-2.8)/extent(0),Math.max(1,(M.z1-M.z0)/2-2.8)/extent(2));
      if(factor<1)for(const p of footprint){p.p[0]=mx+(p.p[0]-mx)*factor;p.p[2]=mz+(p.p[2]-mz)*factor;p.s[0]*=factor;p.s[2]*=factor;}
    }
    goalP = M === seaA ? (M.sea[0] === 'x' ? [mx + (M.sea === 'x0' ? 1 : -1) * Math.min(6, (M.x1 - M.x0) - 5), M.h, mz] : [mx + Math.min(6, (M.x1 - M.x0) / 2 - 1.5), M.h, mz]) : [mx + Math.min(6, (M.x1 - M.x0) / 2 - 1.5), M.h, mz];
  }
  // fill each area by its role
  if (!athletic) {
    // Every district's centre is a walking destination. Keep houses and props
    // off it, including the terminal villages on the new branching layouts.
    keep.push(...areas.map(A => [...centreOf(A), 3.2]));
    const town = createTown(stage, map, { keep, views: [{ ax: spawnP[0], az: spawnP[2], bx: mx, bz: mz, t: 0.75, r: 3.2 }] });
    const floors = VARIETY_SHAPES[shape]?.outdoor || ['dome','temple','candy_house'].includes(centreKind) ? [1] : [2,2,3];
    for (const A of areas) {
      if (A === M) continue;
      if (TOWN.test(A.role) || (!NATURE.test(A.role) && !HARBOR.test(A.role))) {
        const before = town.houses.length;
        // houses along the edges, facing in (the long sides first; the short sides too when the area is deep enough)
        const max = TOWN.test(A.role) ? 4 : 2;
        town.row(A.x0, A.z0, A.x1, A.z0, { h: A.h, off: 0.4, face: 1, max, floors, row: A.name });
        town.row(A.x1, A.z1, A.x0, A.z1, { h: A.h, off: 0.4, face: 1, max, floors, row: A.name });
        if (A.x1 - A.x0 >= 16) { town.row(A.x0, A.z1, A.x0, A.z0, { h: A.h, off: 0.4, face: 1, max: 2, floors, row: A.name }); town.row(A.x1, A.z0, A.x1, A.z1, { h: A.h, off: 0.4, face: 1, max: 2, floors, row: A.name }); }
        // too few on the edges (links and the landmark's view take them): houses where they fit in the area, facing its middle
        if (town.houses.length - before < 2) { const [cx, cz] = centreOf(A); town.fill(A.x0 + 1, A.z0 + 1, A.x1 - 1, A.z1 - 1, { h: A.h, max: TOWN.test(A.role) ? 4 : 2, floors, face: (x, z) => Math.atan2(cx - x, cz - z), row: A.name }); }
      }
    }
    emitHouses(stage, town, { prefix: '家' });
    for (const A of areas) {
      const kinds = /市場|商店|屋台/.test(A.role) ? ['stall', 'stall', 'planter', 'bench'] : NATURE.test(A.role) ? ['tree', 'tree', 'planter', 'tree'] : HARBOR.test(A.role) ? ['crates', 'crates', 'bench'] : ['bench', 'planter', 'tree'];
      const pieceName = NATURE.test(A.role) ? `${A.name}の木立` : HARBOR.test(A.role) ? `${A.name}の岸壁と荷` : `${A.name}の小物`;
      scatterProps(stage, town, pieceName, { x0: A.x0 + 1, z0: A.z0 + 1, x1: A.x1 - 1, z1: A.z1 - 1, h: A.h, max: NATURE.test(A.role) ? 14 : 8, gap: NATURE.test(A.role) ? 2.2 : 2.8, kinds });
    }
    // lamps along the paths
    stage.piece('道の灯り', 'dressing', k => links.filter(l => l.kind === 'path').forEach(l => { const [x, z] = [(l.p0[0] + l.p1[0]) / 2, (l.p0[1] + l.p1[1]) / 2]; const c = map.get(map.ci(x + (l.horiz ? 0 : 2.6)), map.cj(z + (l.horiz ? 2.6 : 0))); if (c && Math.abs(c.h - l.h) < 0.01 && !LIQUID.has(c.s)) k.at(x + (l.horiz ? 0 : 2.6), l.h, z + (l.horiz ? 2.6 : 0), 0, kk => lamp(kk, theme)); }), { label: '道の灯り' });
  } else {
    // (ch.45) a course: the world's props along the plateaus' edges and the centre piece on a free slot's islet
    const usedSlots = new Set(L.seq.map(q => q.join(',')));
    // (2026-11-22, docs chapter 46, stage 3) the scenery islet only in a free slot next to the course (the one nearest its
    // middle): an islet in a far corner made the overview frame a wide empty sea around a small course
    const used = L.seq;
    const midC = [used.reduce((a, q) => a + q[0], 0) / used.length, used.reduce((a, q) => a + q[1], 0) / used.length];
    const freeSlot = [...Array(L.C * L.R).keys()].map(q => [q % L.C, Math.floor(q / L.C)])
      .filter(q => !usedSlots.has(q.join(',')) && used.some(u => Math.abs(u[0] - q[0]) + Math.abs(u[1] - q[1]) === 1))
      .sort((a, b) => Math.hypot(a[0] - midC[0], a[1] - midC[1]) - Math.hypot(b[0] - midC[0], b[1] - midC[1]))[0];
    // (not on the sea course: its stones may cross a free slot between two islands)
    // the islet stands 4 m off the rim of the plateau next to that slot, on the slot's side (no section runs there)
    const isW = snap(Math.min(sw, sd) * 0.45);
    const fs0 = freeSlot && !L.sea && (() => {
      const ui = used.findIndex(u => Math.abs(u[0] - freeSlot[0]) + Math.abs(u[1] - freeSlot[1]) === 1), A = areas[ui], dx = freeSlot[0] - used[ui][0], dz = freeSlot[1] - used[ui][1];
      return dx ? [(dx > 0 ? A.x1 : A.x0) + dx * (4 + isW / 2), (A.z0 + A.z1) / 2] : [(A.x0 + A.x1) / 2, (dz > 0 ? A.z1 : A.z0) + dz * (4 + isW / 2)];
    })();
    dressCourse(stage, theme, rng, lr, {
      places: placeIds,
      areas, links, lookouts, keep: [...keep, ...areas.map(A => [...centreOf(A), 3]), ...lookouts.map(r => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, 3.4])],
      free: fs0 ? { x: fs0[0], z: fs0[1], h: Math.max(...heights) * 0.5, w: isW, d: isW } : null,
      // the centre piece on the goal's plateau, in the corner farthest from where the course arrives
      goal: (() => { const inc = links.find(l => l.b === n - 1)?.p1 || [mx, mz]; const ins = course ? 3.2 : 2.2; const c = [[M.x0 + ins, M.z0 + ins], [M.x1 - ins, M.z0 + ins], [M.x0 + ins, M.z1 - ins], [M.x1 - ins, M.z1 - ins]].sort((a, b) => Math.hypot(b[0] - inc[0], b[1] - inc[1]) - Math.hypot(a[0] - inc[0], a[1] - inc[1]))[0]; return { x: c[0], z: c[1], h: M.h, size: course ? 5 : 4 }; })(),
    });
  }
  // districts: every area (its centre, or a free spot near it)
  const spotIn = A => {
    const [x, z] = centreOf(A);
    if (A === M && !athletic) return goalP;
    return [x, A.h, z];
  };
  const districts = areas.map(A => ({ id: `area${A.i}`, name: A.name, p: A === S ? spawnP : spotIn(A) }));
  // (2026-11-24, docs chapter 48) the centre piece's place by its plain name (「港3」 -> 港; a lighthouse's place -> 海ぎわ)
  const story = athletic
    ? course ? `${SHAPE_NAMES[shape] || 'ばらばらの配置'}に並んだ${tsu(n)}の台地を、${course.sections.map(q => sectionName(q.id)).join('・')}で順に越えていくコース。${areas.map(a => a.name).join('→')}と進み、最後の台地のゴールを目指します。` : `${SHAPE_NAMES[shape] || 'ばらばらの配置'}に並んだ${tsu(n)}の台地を、跳び石で順に渡っていくコース。${areas.map(a => a.name).join('→')}と進み、最後の台地のゴールを目指します。`
    : `${SHAPE_NAMES[shape] || 'ばらばらの配置'}につながった${tsu(n)}の場所を歩く町。${plainNames(areas).join('・')}を${bridges.length ? '道と橋' : '道と階段'}で行き来し、${/灯台/.test(M.name) ? '海ぎわ' : M === seaA || (L.sea && centreKind === 'lighthouse') ? `${plainNames([M])[0]}の海ぎわ` : plainNames([M])[0]}に${centreKind === 'clocktower' ? '時計塔' : centreKind === 'lighthouse' ? '灯台' : '主役'}が立ちます。`;
  const customChecks = athletic ? ({ at, search }) => {
    // one after the other: with any middle area closed, the goal cannot be reached
    const goalNode = at(goalP);
    const skipped = areas.filter((A, i) => i > 0 && i < n - 1).filter(A => search(at(spawnP), { blockedNodes: q => q.x > A.x0 - 0.5 && q.x < A.x1 + 0.5 && q.z > A.z0 - 0.5 && q.z < A.z1 + 0.5 }).reached(goalNode));
    return { checks: [{ id: 'order', ok: !skipped.length, label: '台地を順番に渡ってゴールへ（飛ばせる台地がない）', detail: skipped.length ? `飛ばせる台地: ${skipped.map(a => a.name).join('・')}` : `${tsu(n)}の台地を順に` }], metrics: { areas: n } };
  } : null;
  return {
    map,
    anchors: { spawn: spawnP, goal: goalP, ...(athletic ? {} : { landmarkTop: [mx, lmTop - 0.5, mz] }) },
    districts,
    ...(bridges.length >= 2 && !athletic ? { bridges: bridges.map((B, i) => ({ id: `b${i}`, p: [B.mid[0], B.A.h, B.mid[1]] })) } : {}),
    minLevels: Math.min(3, new Set(heights).size + (bridges.length ? 0 : 0)) || 1,
    ...(customChecks ? { customChecks } : {}),
    // (ch.45) each section's line, plateau edge to plateau edge, for the walking tool (tools/diorama_section_walk.mjs)
    ...(course ? { sectionLines: links.map((l, i) => ({ id: course.sections[i].id, kind: course.sections[i].kind, p0: l.p0, p1: l.p1, h0: l.A.h, h1: l.B.h })) } : {}),
    variant: { shape, lattice: `${L.C}x${L.R}`, areas: n, heights: heights.join(',') },
    // (ch.46) a course's overview frames its plateaus and sections, not the whole lattice (generate.js overviewCamera)
    ...(athletic ? { cameraFrame: 'pieces' } : {}),
    assembly: { shape, areas: areas.map(a => ({ name: a.name, h: a.h })), links: links.map(l => [l.a, l.b, l.kind]), ...(course ? { sections: course.sections.map(q => `${KIND_NAMES[q.kind]}:${sectionName(q.id)}`) } : {}) },
    story,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 中庭を囲む (free): an open court in the middle, rows of houses round it on four sides with gaps off the diagonals,
// a street round the outside, the entrance square outside one gap
function planEnclosed(stage, opts) {
  const { theme, rng } = stage;
  const lr = opts.rng || rng;
  const W = 104, D = 84;
  const map = new TileMap(W, D);
  const cw = snap(lr.range(18, 40)), cd = snap(lr.range(14, 28));
  const court = { x0: -cw / 2, x1: cw / 2, z0: -cd / 2, z1: cd / 2 };
  const ring = 10, street = snap(lr.range(4, 6)); // the building ring and the street round it
  const outer = { x0: court.x0 - ring - street, x1: court.x1 + ring + street, z0: court.z0 - ring - street, z1: court.z1 + ring + street };
  // one side of the street opens into a square (east or south: the entrance is on the west)
  // (a square on one side would move the court off the middle: the streets stay even)
  const wide = 'none', plaza = 0;
  if (wide === 'east') outer.x1 += plaza;
  if (wide === 'south') outer.z1 += plaza;
  map.rect(outer.x0, outer.z0, outer.x1, outer.z1, { h: 0, s: 'path' });
  if (wide !== 'none') map.rect(wide === 'east' ? outer.x1 - plaza + 1 : outer.x0 + 1, wide === 'south' ? outer.z1 - plaza + 1 : outer.z0 + 1, outer.x1 - 1, outer.z1 - 1, { h: 0, s: 'plaza' }, c => c && c.s === 'path');
  // one or two annexes outside the street (a garden or a market), on sides with room for them
  const room = { north: outer.z0 + D / 2 - 4, south: D / 2 - outer.z1 - 4, east: W / 2 - outer.x1 - 4, west: outer.x0 + W / 2 - 4 };
  // annexes come in pairs on opposite sides with the same depth, so the court stays in the middle of the town
  const pairs = [['north', 'south'], ['east', 'west']].filter(([a, b]) => Math.min(room[a], room[b]) >= 10);
  const pair = pairs.length ? lr.pick(pairs) : [];
  const pairDeep = pair.length ? snap(Math.min(room[pair[0]], room[pair[1]], lr.range(10, 16))) : 0;
  const annexes = pair.map((sideName, i) => {
    const deep = pairDeep, along = snap(lr.range(16, 28));
    const ns = sideName === 'north' || sideName === 'south';
    const span = ns ? outer.x1 - outer.x0 : outer.z1 - outer.z0;
    const off = snap(lr.range(-(span - along) / 2, (span - along) / 2));
    const r = ns ? { x0: off - along / 2, x1: off + along / 2, z0: sideName === 'north' ? outer.z0 - deep : outer.z1, z1: sideName === 'north' ? outer.z0 : outer.z1 + deep }
      : { z0: off - along / 2, z1: off + along / 2, x0: sideName === 'west' ? outer.x0 - deep : outer.x1, x1: sideName === 'west' ? outer.x0 : outer.x1 + deep };
    return { ...r, side: sideName, name: i === 0 ? lr.pick(['外の庭園', '外の市場']) : '裏の畑' };
  });
  for (const A of annexes) map.rect(A.x0, A.z0, A.x1, A.z1, { h: 0, s: /市場/.test(A.name) ? 'plaza' : 'grass' });
  map.rect(outer.x0 - 2, outer.z0 - 2, outer.x1 + 2, outer.z1 + 2, { h: 0, s: 'grass' }, c => !c);
  map.rect(court.x0, court.z0, court.x1, court.z1, { h: 0.6, s: 'plaza', wall: shade(theme.rock[0], 1.05) });
  // gaps (gates) through the building ring: one on each side, a third of the way along (never on a diagonal)
  const side = lr.chance(0.5) ? 1 : -1;
  const gates = [[court.x0 + cw / 3 * (side > 0 ? 1 : 2), court.z0, 0, -1], [court.x0 + cw / 3 * (side > 0 ? 2 : 1), court.z1, 0, 1], [court.x0, court.z0 + cd / 3 * (side > 0 ? 2 : 1), -1, 0], [court.x1, court.z0 + cd / 3 * (side > 0 ? 1 : 2), 1, 0]];
  const stairsAt = gates.map(([x, z, ux, uz]) => { map.circle(x, z, 1.9, c => c && { ...c, noRail: true }); return { tx: x, tz: z, ux: -ux, uz: -uz, h0: 0, rise: 0.6 }; });
  stage.piece('中庭と回廊の地形', 'terrain', k => { emitTerrain(k, map, theme, { baseY: -2.6 }); emitSkirt(k, map, theme, rng, { baseY: -2.6, openRim: true }); }, { label: '中庭と回廊の地形', env: envOf(theme, 'free') });
  stage.piece('中庭への段', 'route', k => { for (const s of stairsAt) stairTo(k, theme, s.tx, s.tz, s.ux, s.uz, 0, 0.6, 3.4); }, { label: '中庭への段' });
  // the building ring: houses along each side of the court, facing the court, except at the gates
  const gateKeep = gates.map(([x, z, ux, uz]) => [x + ux * 5, z + uz * 5, 3.6]);
  const spawnP = [outer.x0 + street / 2, 0, (outer.z0 + outer.z1) / 2 + lr.range(-6, 6)];
  const keep = [[spawnP[0], spawnP[2], 4], ...gateKeep, ...gates.map(([x, z]) => [x, z, 3])];
  const town = createTown(stage, map, { keep });
  const off = 0.6;
  town.row(court.x0 - 1, court.z0 - off, court.x1 + 1, court.z0 - off, { h: 0, off: 0.2, face: -1, floors: [2, 3], depth: [5, 5.6], row: '北の棟' });
  town.row(court.x1 + 1, court.z1 + off, court.x0 - 1, court.z1 + off, { h: 0, off: 0.2, face: -1, floors: [2, 3], depth: [5, 5.6], row: '南の棟' });
  town.row(court.x0 - off, court.z1 + 1, court.x0 - off, court.z0 - 1, { h: 0, off: 0.2, face: -1, floors: [2, 3], depth: [5, 5.6], row: '西の棟' });
  town.row(court.x1 + off, court.z0 - 1, court.x1 + off, court.z1 + 1, { h: 0, off: 0.2, face: -1, floors: [2, 3], depth: [5, 5.6], row: '東の棟' });
  emitHouses(stage, town, { prefix: '中庭を囲む棟' });
  const [mx, mz] = [lr.range(-3, 3), lr.range(-2, 2)];
  let lmTop = 16;
  stage.piece('中庭の主役', 'landmark', k => k.at(mx, 0.6, mz, lr.range(0, 6.28), kk => { lmTop = 0.6 + landmark(kk, theme, rng, theme.landmark, 6).top; }), { label: '中庭の主役' });
  scatterProps(stage, town, '中庭の植え込み', { x0: court.x0 + 2, z0: court.z0 + 2, x1: court.x1 - 2, z1: court.z1 - 2, h: 0.6, max: 6, kinds: ['planter', 'bench', 'tree'] });
  for (const A of annexes) scatterProps(stage, town, /市場/.test(A.name) ? `${A.name}の屋台` : `${A.name}の木立`, { x0: A.x0 + 1, z0: A.z0 + 1, x1: A.x1 - 1, z1: A.z1 - 1, h: 0, max: 8, gap: 2.6, kinds: /市場/.test(A.name) ? ['stall', 'stall', 'planter'] : ['tree', 'tree', 'planter'] });
  scatterProps(stage, town, '外の通りの小物', { x0: outer.x0, z0: outer.z0, x1: outer.x1, z1: outer.z1, h: 0, max: 8, kinds: ['tree', 'bench', 'planter'] });
  stage.piece('入口', 'entrance', k => { k.marker('spawn', spawnP, '入口'); k.at(spawnP[0], 0, spawnP[2] + 2, 0, kk => lamp(kk, theme)); }, { label: '入口' });
  const goalP = [mx + 5, 0.6, mz];
  const districts = [
    { id: 'gate', name: '入口', p: spawnP },
    { id: 'court', name: '中庭', p: goalP },
    { id: 'north', name: '北の通り', p: [0, 0, outer.z0 + 2] },
    { id: 'south', name: '南の通り', p: [0, 0, outer.z1 - 2] },
    { id: 'east', name: '東の通り', p: [outer.x1 - 2, 0, 0] },
    ...annexes.map((A, i) => ({ id: `annex${i}`, name: A.name, p: [(A.x0 + A.x1) / 2, 0, (A.z0 + A.z1) / 2] })),
  ];
  return {
    map,
    anchors: { spawn: spawnP, goal: goalP, landmarkTop: [mx, lmTop - 0.5, mz] },
    districts, minLevels: 2,
    variant: { shape: 'enclose', court: `${cw}x${cd}`, side, wide, annexes: annexes.map(a => a.side).join(',') },
    assembly: { shape: 'enclose', areas: districts.map(d => ({ name: d.name, h: d.p[1] })), links: [] },
    story: `中庭をぐるりと棟が囲む町。外の通りから4つの門をくぐって、${theme.landmark === 'clocktower' ? '時計塔' : '主役'}の立つ中庭へ入ります。棟の外は一周できる通りです。`,
  };
}

