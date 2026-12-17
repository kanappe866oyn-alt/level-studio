// (2026-11-18, docs chapter 44, stage 2) An FPS skeleton put together for one request. One half (the west team's) is
// laid out and mirrored (x -> -x), so both teams have the same ground, distances and sight lines.
// The half is a small lattice: the base column, K lane columns (0 to 3) and the middle line (the axis). Three lanes
// walk straight from the base to the middle, one slot per column; with four rows the slots no lane uses become ponds
// or blocks. Heights, sizes, which slots are open squares and which are
// only paths, and the cross-links between lanes come from the seed. The shape asked for decides the middle line:
//   islands  the bases and the middle are three islands, a bridge per lane
//   split    a river on the middle line, a bridge per lane
//   ring     a pond in the middle; the outer lanes go round it, the middle lane crosses it on a bridge
//   enclose  a court on the middle line between two building rows
//   rise     the outer lanes on cliffs above the valley lane
//   line     a long narrow field
//   center / cross  a square on the middle line with a tower / a cross-shaped square
// Checks of its own: three lanes apart from each other (`routes`), each base as far from the middle (`balance`).
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { landmark, archBridge, shade, blockBuilding, catwalk } from '../kit.js';
import { createRng, hashString } from '../rng.js';
import { worldGroup, GROUP_NAMES, FILLS, FILL_NAMES, COVER_KINDS, blockFill, laneCover, squareProp, hall, dressFor, EDGES, EDGE_NAMES, FLOORS, HEIGHT_USES, skirtFor, lotWall } from './assembledDress.js';
// (2026-12-10, docs chapter 72) words of water in a sentence (the rim may be water only then, see `edge` below)
const WATER_WORDS = /水|海|港|川|湖|池|運河|ダム|堀|島|岸|浜|沼|滝|waterside|water|sea|river|lake|harbou?r|canal|dam/i;
import { placesIn, placesOfRoles, PLACE_LANDMARKS } from '../placeWords.js';
import { envOf } from './fps.js';
import { dockCrane } from './fpsField.js';
import { shapeName } from '../skeleton.js';
import { snap, rectOf, centreOf, edgeAlong, stairTo, stepBridge, DEFAULT_ROLES } from './assembledParts.js';
import { VARIETY_SHAPES } from '../varietyShapes.js';

const LANE_NAMES = ['北', '中', '南'];
const FPS_VARIETY_STORIES = {
  S: '曲がる前線をたどり、高さの違う両側の道から回り込めます。',
  comb: '主な通りから横道が延び、道を切り替えて攻められます。',
  doubleRing: '中央の池を回る両側の道と、中央を渡る橋で攻防が分かれます。',
  fan: '中央の広場へ道が集まり、両側の高い道からも攻められます。',
  branches: '曲がる道と枝道を進み、端の接続から別の道へ移れます。',
  staircase: '高さの違う両側の通りを、階段と横道でつないでいます。',
  ribbon: '長く曲がる細い戦場を、途中で道を切り替えながら進めます。',
  arcade: '中央の中庭を囲む棟と並行する道があり、横道から回り込めます。',
};
// the east copy of a west piece, mirrored x -> -x part by part (so both teams meet exactly the same shapes)
function mirrored(stage, src, name, kind, meta) {
  if (!src) return null;
  const mx = p => [-p[0], p[1], p[2]];
  return stage.piece(name, kind, k => {
    for (const part of src.parts) k.parts.push({ ...part, p: mx(part.p), r: [part.r[0], -part.r[1], -part.r[2]] });
    for (const c of src.colliders) k.colliders.push({ ...c, p: mx(c.p), ry: -(c.ry || 0) });
    for (const m of src.models || []) k.models.push({ ...m, p: mx(m.p), ry: -(m.ry || 0) });
    for (const t of src.tags || []) k.tags.add(t);
  }, meta);
}
const CENTRED = new Set(['ring', 'enclose', 'cross', 'center', 'split', 'islands', 'rise']);

// Consecutive presses occupy separate slots even when every press also gets
// a new seed. The rim cycles, while seed chooses a floor/height combination
// within that press's slot. Thus the first five looks cannot collide.
export function frontFinish(edges, floors, heights, textOffset, press, seedOffset) {
  const phaseCount = Math.ceil(5 / edges.length), combinations = floors.length * heights.length;
  const phase = Math.floor(press / edges.length) % phaseCount;
  const bucketCount = Math.floor((combinations - 1 - phase) / phaseCount) + 1;
  const bucket = seedOffset % bucketCount;
  const rank = (Math.floor(textOffset / 7) + phase + phaseCount * bucket) % combinations;
  const height = Math.floor(rank / floors.length), floor = (rank % floors.length + height) % floors.length;
  return { edge: edges[(textOffset + press) % edges.length], floor: floors[floor], heightUse: heights[height] };
}

export function planAssembledFps(stage, opts) {
  const sk = opts.skeleton || { shape: 'auto', areas: [] };
  const { theme, rng } = stage;
  const lr = opts.rng || rng;
  let requestedShape=sk.shape||'auto';
  if(requestedShape==='auto'&&!sk.count&&!sk.placed)requestedShape=lr.pick(['auto','auto',...Object.keys(VARIETY_SHAPES).filter(id=>!VARIETY_SHAPES[id].outdoor)]);
  const baseProfile=sk.fpsProfile||VARIETY_SHAPES[requestedShape]?.fps;
  const structure=stage.streamFor('前線の骨組み');
  // Keep the requested central structure, but vary the number of approach
  // courts, the depth of the field and the height of its flanks. A fixed
  // profile otherwise repeated the same three-lane lattice for every seed.
  const heightScale=structure.pick([.5,1,1.5]);
  const profile=baseProfile?{...baseProfile,K:baseProfile.authored?baseProfile.K:structure.pick([1,2,3]),
    D:Math.max(40,Math.min(56,baseProfile.D+structure.pick([-8,0,8]))),
    // Four-row fields have less room for the bend into the middle. Cap the
    // flank at the height whose stair fits that band; a taller stair crossed
    // the neighbouring lane even though every place remained reachable.
    heights:baseProfile.heights.map(h=>+Math.min(baseProfile.R===4?3.6:4.8,h*heightScale).toFixed(1))}:null;
  const shape = profile?.core || requestedShape;
  // (2026-11-21, docs chapter 45) how this build is dressed, on a stream of its own (the skeleton's draws stay as they
  // were): the world's parts (assembledDress.js), what fills the ground between the lanes (the world's buildings and
  // structures, water, or both), a raised lane with catwalks, raised squares, roofed halls, the squares' floor
  const group = worldGroup(theme);
  // (2026-11-22, docs chapter 46) the places the request names (港・倉庫・駅・市場…) and the type's roles carried by a
  // press (TYPE_SKELETONS: the docks keep their harbour) add their parts to the world's (assembledDress.js dressFor)
  const places = [...new Set([...placesIn(opts.text || '').map(q => q.id), ...placesOfRoles((sk.areas || []).map(a => a.role))])];
  const dress = dressFor(group, places);
  const look = createRng(Math.floor(lr.next() * 4294967296));
  const watery = ['canal_city', 'undersea', 'japanese_town', 'onsen_town'].includes(theme.id);
  // (ch.46) a place with parts of its own never leaves the gaps all water (its parts would not show)
  const fillMode = look.chance(watery ? 0.3 : 0.08) && !dress.placeFills.length ? 'water' : look.chance(0.35) ? 'mixed' : 'built';
  const fillBias = look.pick(dress.placeFills.length ? dress.placeFills : FILLS[group]);
  // (ch.46, stage 2) the field as a whole, per press: its rim, its squares' floor and its way of using height, each
  // the next of its world's list on every press (from an offset of the seed), so the five builds of one sentence are
  // five different combinations; a harbour always faces the water
  const press = opts.vary || 0;
  // (a press changes the seed too, so the step starts from the sentence: press p takes the p-th next of each list)
  const textBase = hashString(`${opts.text || ''}|${theme.id}`), finishOffset = stage.streamFor('前線の仕上げ').int(0, 65535);
  const textOff = textBase + finishOffset;
  // (2026-12-10, docs chapter 72) a rim of water only when the sentence speaks of water (or the place is a harbour):
  // 「廃工場で撃ち合う」 took the canyon dam's list and every build was a works ringed by water (recheck 11)
  const waterSaid = WATER_WORDS.test(opts.text || '') || watery;
  const edgeList = waterSaid || !opts.text ? EDGES[group] : EDGES[group].filter(e => e !== 'water');
  const harbor = places.includes('harbor');
  const finish = frontFinish(harbor ? ['water'] : edgeList.length ? edgeList : EDGES[group], FLOORS[group], HEIGHT_USES, textBase, press, finishOffset);
  // Preserve the dressing stream's draws; the finish has a stream of its own.
  for (let i = 0; i < (harbor ? 2 : 3); i++) look.int(0, 59);
  const { edge, floor: floorS, heightUse } = finish;
  // (the press's use of height is added to the seed's own draws, never taken from them: forcing the lanes' heights made
  // the five builds' floors alike and some first tries fail the lane checks)
  const elevated = look.chance(0.5) !== ((opts.vary || 0) % 2 === 1) || heightUse === 'catwalks';
  const stepped = look.chance(0.55) || heightUse === 'terraces';
  // (2026-11-26, docs chapter 51) a school whose yard is asked for (校庭・グラウンド・運動場) is not roofed over: the squares
  // stay open and the middle one is the yard with its track lines (the AI-read 「学校の校舎と校庭で…」 drew roofed halls and
  // no yard). The draw is made all the same, so the draws after it stay in step.
  const yardAsked = places.includes('school') && /校庭|グラウンド|運動場/.test(opts.text || '');
  const hallDraw = look.pick([0, 1, 1, 2]);
  const halls = yardAsked ? 0 : Math.max(hallDraw, heightUse === 'halls' ? 2 : 0);
  look.pick([0, 1, 2]); // (the old floor draw, kept so the draws after it stay in step)
  const squareS = floorS, pathS = floorS === 'path' ? 'plaza' : 'path';
  const coverKinds = dress.placeCover.length ? [...look.shuffle([...dress.placeCover]).slice(0, 2), ...look.shuffle(COVER_KINDS[group].filter(c => !dress.placeCover.includes(c))).slice(0, 1)] : look.shuffle([...COVER_KINDS[group]]).slice(0, 3);
  const long = shape === 'line';
  let K = shape === 'islands' ? 0 : long ? 3 : shape === 'enclose' ? lr.pick([1, 2]) : lr.pick([1, 2, 2, 3]);
  // four rows only when no shape is asked (a shaped middle is built for three lanes; four rows made those fields large and slow)
  let R = shape === 'auto' ? lr.pick([3, 4, 4]) : 3;
  // (ch.46, stage 2) a field with no asked shape takes its lane-column count and row count from the sentence and the
  // press of 「別の配置で作る」 (the next of each list on every press), so the first build and four presses never share
  // their lattice (the seed's draws above are still made, so the draws after them stay in step); a redesign (a later
  // try after a failed check) keeps the seed's own choice, so it does not try the same lattice again
  if (shape === 'auto' && !opts.attempt) { K = [1, 2, 3][(Math.floor(textOff / 3) + press) % 3]; R = [3, 4][(Math.floor(textOff / 11) + press) % 2]; }
  if(profile){K=profile.K;R=profile.R;}
  if(sk.orderedRoles?.length)K=Math.max(K,Math.ceil(sk.orderedRoles.length/3));
  // (a wide field is kept shallower: the sight-line analysis grows with the area)
  const D = profile?.D || (long ? lr.pick([30, 34]) : R === 4 ? (K >= 3 ? 52 : lr.pick([52, 56])) : K >= 3 || shape === 'enclose' || shape === 'ring' ? lr.pick([44, 48]) : lr.pick([44, 48, 52]));
  const axisHalf = shape==='islands'&&baseProfile?.authored?Math.max(14,profile.axis):profile?.axis || (shape === 'enclose' ? 12 : shape === 'cross' || shape === 'center' ? 8 : shape === 'islands' ? 11 : lr.pick([5, 6, 7]));
  // the field stays within about 112 m (a wider one makes the sight-line analysis and the cover slow)
  const colW = long ? 12 : Math.max(10, Math.min(lr.pick([13, 15, 17]), K ? (56 - 17 - axisHalf) / K : 99));
  const baseW = 10;
  const HW = 3 + baseW + 4 + K * colW + axisHalf + (shape === 'islands' ? 10 : 0);
  const W = snap(HW) * 2;
  // (ch.46) a harbour's field (and any field whose rim is water this press) faces the water: a margin of sea round it,
  // a harbour's rim a quay (bollards) with the docks type's cranes standing in the water
  const quay = places.includes('harbor');
  // (10 m: with a 6 m margin three press builds failed the three-lane check on the north lane, cause not pinned down;
  // from 10 m on all 17 waterside builds tried passed)
  const M = edge === 'water' ? 10 : 0;
  const map = new TileMap(W + 2 * M, D + 2 * M);
  const liquid = theme.hazardLiquid ? 'goo' : 'water';
  const wet = { h: -1.0, s: liquid, depth: 0.8 };
  const rowZ = r => -D / 2 + (r + 0.5) * D / R;
  const colX = c => -W / 2 + 3 + baseW + 4 + (c - 0.5) * colW; // c = 1..K
  const baseX = -W / 2 + 3 + baseW / 2;
  // the three lanes: the rows they start at (in the base) and end at (on the middle line), never crossing
  const pick3 = () => (R === 3 ? [0, 1, 2] : lr.pick([[0, 1, 2], [0, 1, 3], [0, 2, 3], [1, 2, 3]]));
  const startRows = pick3();
  // lanes run straight (a lane that changed rows needed paths bent through the next lane); with four rows the spare row
  // between or beside them becomes ponds and blocks
  const endRows = CENTRED.has(shape) ? [0, 1, 2] : [...startRows];
  const lanes = [0, 1, 2].map(i => {
    const path = [];
    let r = startRows[i];
    for (let c = 1; c <= K; c++) {
      const need = endRows[i] - r;
      if (need && (Math.abs(need) >= K - c + 1 || lr.chance(0.5))) r += Math.sign(need);
      path.push(r);
    }
    return path;
  });
  for (let c = 0; c < K; c++) for (let i = 1; i < 3; i++) if (lanes[i][c] <= lanes[i - 1][c]) lanes[i][c] = Math.min(R - 1, lanes[i - 1][c] + 1);
  // the middle-line areas sit on the rows the lanes really end on (the line above may have moved a lane)
  if (K && !CENTRED.has(shape)) for (let i = 0; i < 3; i++) endRows[i] = lanes[i][K - 1];
  // heights: the middle lane low, the others from the seed (rise: on cliffs)
  const laneH = profile ? [...profile.heights] : shape === 'rise' ? [6, 0, 6] : [lr.pick([0, 1.2, 2.4, 3.6]), 0, lr.pick([0, 1.2, 2.4, 3.6])];
  if (!profile && laneH[0] === laneH[2] && shape !== 'rise') laneH[2] = laneH[0] === 0 ? lr.pick([1.2, 2.4]) : 0;
  if (sk.count >= 3 && shape !== 'islands' && new Set(laneH).size < 3) { laneH[0] = 1.2; laneH[2] = 3.6; }
  // a raised lane (its squares joined by catwalks): one outer lane at 2.4 m or more
  if (elevated && shape !== 'rise' && shape !== 'islands' && K >= 2 && Math.max(laneH[0], laneH[2]) < 2.4) { const j = look.pick([0, 2]); laneH[j] = look.pick([2.4, 3.6]); if (laneH[2 - j] === laneH[j]) laneH[2 - j] = 0; }
  // most builds: both outer lanes raised, at two heights (the floor reads in layers, as a type's catwalk and base do)
  if (shape !== 'rise' && shape !== 'islands' && look.chance(0.75)) for (const j of [0, 2]) if (laneH[j] === 0) laneH[j] = laneH[2 - j] === 1.2 ? look.pick([2.4, 3.6]) : 1.2;
  const roles = [...(sk.orderedRoles?.length?sk.orderedRoles:(sk.areas || []).map(a => a.role).filter(r => !/基地|拠点/.test(r))), ...lr.shuffle(DEFAULT_ROLES.fps)];
  // areas of the west half
  const half = [];
  const base = { id: 'base', name: '西の拠点', role: '基地', h: 0, team: 'a', ...rectOf(baseX, (rowZ(startRows[0]) + rowZ(startRows[2])) / 2, baseW + (shape === 'islands' ? snap(lr.range(0, 6)) : 0), rowZ(startRows[2]) - rowZ(startRows[0]) + snap(lr.range(8, 14))) };
  half.push(base);
  const laneAreas = [0, 1, 2].map(i => lanes[i].map((r, c) => {
    // an open square, or only a path through the slot
    // (a raised lane keeps open squares: a 4 m path piece on a raised lane left its stairs no room)
    const open = c === K - 1 || lr.chance(0.6) || laneH[i] > 0 || !!sk.orderedRoles?.length;
    const w = open ? lr.range(colW * 0.55, colW * 0.8) : 4, d = open ? lr.range(8, Math.min(14, D / R - 2)) : 4;
    const role=roles[(sk.orderedRoles?.length>3?i*K+c:i)%roles.length];
    const a = { id: `l${i}c${c}`, lane: i, open, name: `${role}（${LANE_NAMES[i]}${K > 1 ? c + 1 : ''}）`, role, h: laneH[i], ...rectOf(colX(c + 1) + lr.range(-1.5, 1.5), rowZ(r), w, d) };
    // a river on the middle line: the last squares run to its bank
    if (shape === 'split' && c === K - 1) a.x1 = -6;
    // the ring's pond: the middle lane's last square runs to its edge (the bridge starts there)
    if (shape === 'ring' && i === 1 && c === K - 1) a.x1 = Math.max(a.x0 + 4, -Math.max(axisHalf + 2, W / 6 + 2));
    half.push(a);
    return a;
  }));
  // raised squares: an open square between two open neighbours stands 1.2 m above its lane (stairs on the paths)
  if (stepped && shape !== 'islands' && !long) for (const row of laneAreas) for (let c = 0; c < K - 1; c++) {
    const prevOpen = c === 0 || row[c - 1].open;
    if (row[c].open && prevOpen && row[c + 1].open && look.chance(0.5)) row[c].h = +(row[c].h + 1.2).toFixed(1);
  }
  // the middle line
  const axisAreas = [];
  if (shape === 'islands') axisAreas.push({ id: 'mid', name: '真ん中の島', role: '島', h: 0, axis: true, ...rectOf(0, 0, axisHalf * 2 * (baseProfile?.authored?1:lr.range(0.6, 1)), D * lr.range(0.6, 0.85)) });
  else if (shape === 'enclose') {
    // the court on the middle lane, the outer lanes' streets beyond the two building rows
    axisAreas.push({ id: 'm1', lane: 1, name: '中庭', role: '中庭', h: 0, axis: true, ...rectOf(0, 0, axisHalf * 2, 14) });
    for (const i of [0, 2]) axisAreas.push({ id: `m${i}`, lane: i, name: `${LANE_NAMES[i]}の通り`, role: '通り', h: laneH[i], axis: true, ...rectOf(0, rowZ(i) + (i === 0 ? -2 : 2), axisHalf * 2 + 6, 8) });
  }
  else if (shape === 'cross' || shape === 'center') axisAreas.push({ id: 'mid', name: shape === 'cross' ? '十字の広場' : '塔の広場', role: '広場', h: 0, axis: true, ...rectOf(0, 0, axisHalf * 2, D - 12) });
  else if (shape !== 'split') for (let i = 0; i < 3; i++) if (!(shape === 'ring' && i === 1)) axisAreas.push({ id: `m${i}`, lane: i, name: i === 1 ? '中央' : `${LANE_NAMES[i]}の中央`, role: '中央', h: laneH[i], axis: true, ...rectOf(0, rowZ(endRows[i]) + (shape === 'ring' ? (i === 0 ? -2 : 2) : 0), axisHalf * 2, shape === 'ring' ? 8 : i === 1 ? Math.max(14, Math.min(16, D / R)) : lr.range(8, Math.min(14, D / R - 2))) });
  // the outer lanes' ends on the middle line may stand a step higher still (stairs on both teams' paths)
  if (stepped && !['ring', 'split', 'enclose', 'islands', 'cross', 'center'].includes(shape)) for (const a of axisAreas) if (a.lane === 0 || a.lane === 2) { if (look.chance(0.6)) a.h = +(a.h + 1.2).toFixed(1); }
  half.push(...axisAreas);
  const mirrorA = a => ({ ...a, id: a.id + '_e', name: a.name.replace('西', '東'), x0: -a.x1, x1: -a.x0, team: a.team ? 'b' : undefined });
  const all = [...half, ...half.filter(a => !a.axis).map(mirrorA)];
  const byId = Object.fromEntries(all.map(a => [a.id, a]));
  // links (west half): base -> the lane's slots -> the middle; a bend is an L-shaped path
  const links = [];
  for (let i = 0; i < 3; i++) {
    const ids = ['base', ...laneAreas[i].map(a => a.id)];
    for (let c = 1; c < ids.length; c++) links.push({ a: ids[c - 1], b: ids[c], lane: i });
    const last = ids[ids.length - 1];
    if (shape === 'islands') links.push({ a: 'base', b: 'mid', lane: i, kind: 'bridge', z: rowZ(i) });
    else if (shape === 'split' || (shape === 'ring' && i === 1)) links.push({ a: last, b: last + '_e', lane: i, kind: 'bridge', axisCross: true });
    else if (axisAreas.length === 1) links.push({ a: last, b: 'mid', lane: i });
    else links.push({ a: last, b: `m${i}`, lane: i });
  }
  // cross-links between neighbouring lanes in a column (a way to switch lanes)
  if (K) for (const c of lr.shuffle([...Array(K).keys()]).slice(0, lr.int(1, Math.min(2, K)))) {
    const i = lr.int(0, 1);
    if (Math.abs(lanes[i][c] - lanes[i + 1][c]) === 1) links.push({ a: laneAreas[i][c].id, b: laneAreas[i + 1][c].id, cross: true });
  }
  if(profile?.cross)for(let c=0;c<K;c++)if(profile.cross==='all'||c===0||c===K-1)for(let i=0;i<2;i++)if(Math.abs(lanes[i][c]-lanes[i+1][c])===1&&!links.some(l=>l.a===laneAreas[i][c].id&&l.b===laneAreas[i+1][c].id))links.push({a:laneAreas[i][c].id,b:laneAreas[i+1][c].id,cross:true});
  const mirrorL = l => ({ ...l, a: byId[l.a].axis ? l.a : l.a + '_e', b: byId[l.b].axis ? l.b : l.b + '_e' });
  const linksAll = [...links, ...links.filter(l => !l.axisCross).map(mirrorL)];
  // water first: the islands' sea, the river, the ring's pond
  if (shape === 'islands') for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) map.set(i, j, wet);
  if (shape === 'split') map.rect(-6, -D / 2, 6, D / 2, wet);
  if (shape === 'ring') {
    // the pond fills the middle third of the field (it is what the arena goes round)
    const pw = Math.max(axisHalf + 2, -laneAreas[1][K - 1].x1);
    map.rect(-pw, rowZ(0) + 5, pw, rowZ(2) - 5, { h: -0.6, s: liquid, depth: 0.6 });
    // an islet for the landmark, north of the middle lane's bridge
    map.circle(0, (rowZ(0) + rowZ(1)) / 2 + 1, 3.6, { h: 0, s: 'ground' });
  }
  // paths: straight, or two legs (along x at the first area's row, then along z) for a bend
  // (ch.45) 5 m: an automatic cover wall (2.4 m) on a path leaves room to pass either side
  const pathW = 5;
  const segs = [];
  for (const l of linksAll) {
    const A = byId[l.a], B = byId[l.b];
    if (l.kind === 'bridge') { segs.push({ l, A, B, bridge: true }); continue; }
    const [ax, az] = centreOf(A), [bx, bz] = centreOf(B);
    const zo = [Math.max(A.z0, B.z0) + 2, Math.min(A.z1, B.z1) - 2], xo = [Math.max(A.x0, B.x0) + 2, Math.min(A.x1, B.x1) - 2];
    let legs,legAxes;
    if (!l.cross && zo[0] <= zo[1]) { const z = snap((zo[0] + zo[1]) / 2); legs = [[[Math.min(A.x1, B.x1), z], [Math.max(A.x0, B.x0), z]]]; legAxes=[0]; }
    else if (xo[0] <= xo[1]) { const x = snap((xo[0] + xo[1]) / 2); legs = [[[x, Math.min(A.z1, B.z1)], [x, Math.max(A.z0, B.z0)]]]; legAxes=[1]; }
    else { const cz = snap(az), cx = snap(bx); legs = [[[ax, cz], [cx, cz]], [[cx, cz], [cx, bz]]]; legAxes=[0,1]; }
    // a raised lane's squares at the same height are joined by a catwalk (one straight leg, both squares open)
    const walkway = !l.cross && legs.length === 1 && A.h >= 2.4 && Math.abs(A.h - B.h) < 0.05 && A.lane !== undefined && B.lane !== undefined && !A.axis && !B.axis && A.open && B.open;
    segs.push({ l, A, B, legs, legAxes, h: Math.min(A.h, B.h), walkway });
  }
  for (const sg of segs.filter(q => q.legs && !q.walkway)) for (const [[x0, z0], [x1, z1]] of sg.legs) map.rect(Math.min(x0, x1) - pathW / 2, Math.min(z0, z1) - pathW / 2, Math.max(x0, x1) + pathW / 2, Math.max(z0, z1) + pathW / 2, { h: sg.h, s: pathS });
  for (const A of all) map.rect(A.x0, A.z0, A.x1, A.z1, { h: A.h, s: A.team === 'a' ? 'team_a' : A.team === 'b' ? 'team_b' : squareS, ...(A.h > 0.5 ? { wall: shade(theme.rock[0], 1.05) } : {}) });
  // the gaps between the lanes inside the field are water (falling in sends a player back; the island's rock rim stays
  // at the field's outer edge only)
  // (2026-11-21) the walkways' strips first (water under a catwalk), then the gaps: the world's structures in the
  // west half, mirrored, or water (fillMode). A structure stands on a plinth in the water, not on ground: ground under it
  // would be standing spots the sight-line analysis has to weigh (it made the fields 40% slower)
  const walkways = segs.filter(q => q.walkway);
  for (const sg of walkways) for (const [[x0, z0], [x1, z1]] of sg.legs) map.rect(Math.min(x0, x1) - 3, Math.min(z0, z1) - 3, Math.max(x0, x1) + 3, Math.max(z0, z1) + 3, { h: -1.0, s: liquid, depth: 0.8 }, c => !c);
  const fills = [];
  if (shape !== 'islands') {
    const xs = all.flatMap(a => [a.x0, a.x1]), zs = all.flatMap(a => [a.z0, a.z1]);
    const bx0 = Math.min(...xs), bz0 = Math.min(...zs), bx1 = Math.max(...xs), bz1 = Math.max(...zs);
    if (fillMode !== 'water') {
      // empty cells of the west half, as rectangles (greedy, at most 7 cells a side)
      const i0 = map.ci(bx0 + 0.01), i1 = Math.min(map.ci(bx1 - 0.01), map.W / 2 - 1), j0 = map.cj(bz0 + 0.01), j1 = map.cj(bz1 - 0.01);
      const taken = new Set();
      const empty = (i, j) => !map.get(i, j) && !taken.has(`${i},${j}`);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (!empty(i, j)) continue;
        let w = 1;
        while (i + w <= i1 && w < 7 && empty(i + w, j)) w++;
        let d = 1;
        while (j + d <= j1 && d < 7 && [...Array(w).keys()].every(q => empty(i + q, j + d))) d++;
        for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) taken.add(`${i + a},${j + b}`);
        const x0 = map.cx(i) - 1, z0 = map.cz(j) - 1, x1 = map.cx(i + w - 1) + 1, z1 = map.cz(j + d - 1) + 1;
        const wet = fillMode === 'mixed' && Math.min(w, d) >= 2 && look.chance(0.4);
        fills.push({ x0, z0, x1, z1, wet, kind: wet ? null : look.chance(0.5) ? fillBias : look.pick(dress.fills) });
      }
      // (ch.46) the place shows: the largest fill away from the middle line is one of the place's own
      if (dress.placeFills.length) {
        const big = fills.filter(f => !f.wet && Math.min(f.x1 - f.x0, f.z1 - f.z0) >= 5.9).sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) * (Math.abs((b.x0 + b.x1) / 2) > W / 4 ? 2 : 1) - (a.x1 - a.x0) * (a.z1 - a.z0) * (Math.abs((a.x0 + a.x1) / 2) > W / 4 ? 2 : 1));
        if (big.length && !big.some(f => dress.placeFills.includes(f.kind))) big[0].kind = dress.placeFills[0];
      }
      for (const f of fills) for (const sx of [1, -1]) {
        const [a, b] = sx > 0 ? [f.x0, f.x1] : [-f.x1, -f.x0];
        map.rect(a + 0.01, f.z0 + 0.01, b - 0.01, f.z1 - 0.01, f.wet ? { h: -0.8, s: liquid, depth: 0.7 } : { h: -1.0, s: liquid, depth: 0.8, bld: true }, c => !c);
      }
    }
    map.rect(bx0, bz0, bx1, bz1, { h: -1.0, s: liquid, depth: 0.8 }, c => !c);
    if (M) map.rect(-W / 2 - M, -D / 2 - M, W / 2 + M, D / 2 + M, { h: -1.0, s: liquid, depth: 0.8 }, c => !c);
  } else if (fillMode !== 'water') {
    // islands: islets of the world's structures in the sea, away from the land and off the bridges' rows
    const nearLand = (i, j) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = map.get(i + a, j + b); if (!c || c.s !== liquid) return true; } return false; };
    const onRow = j => [0, 1, 2].some(r => Math.abs(map.cz(j) - rowZ(r)) < 3.2);
    const taken = new Set();
    for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W / 2 - 2; i++) {
      const ok = (a, b) => !taken.has(`${a},${b}`) && !nearLand(a, b) && !onRow(b) && a < map.W / 2 - 2;
      if (!ok(i, j)) continue;
      let w = 1; while (w < 4 && ok(i + w, j)) w++;
      let d = 1; while (d < 4 && [...Array(w).keys()].every(q => ok(i + q, j + d))) d++;
      for (let a = -1; a <= w; a++) for (let b = -1; b <= d; b++) taken.add(`${i + a},${j + b}`);
      if (w < 2 || d < 2 || !look.chance(0.6)) continue;
      fills.push({ x0: map.cx(i) - 1, z0: map.cz(j) - 1, x1: map.cx(i + w - 1) + 1, z1: map.cz(j + d - 1) + 1, wet: false, force: true, kind: look.chance(0.5) ? fillBias : look.pick(dress.fills) });
    }
    for (const f of fills) for (const sx of [1, -1]) { const [a, b] = sx > 0 ? [f.x0, f.x1] : [-f.x1, -f.x0]; map.rect(a + 0.01, f.z0 + 0.01, b - 0.01, f.z1 - 0.01, { h: -1.0, s: liquid, depth: 0.8, bld: true }); }
  }
  // the slots no lane uses: a pond or a block to go round
  const used = new Set(lanes.flatMap(p => p.map((r, c) => `${c},${r}`)));
  const features = [];
  if (shape === 'auto' && fillMode === 'water') for (let c = 0; c < K; c++) for (let r = 0; r < R; r++) if (!used.has(`${c},${r}`) && lr.chance(0.7)) features.push({ x: colX(c + 1), z: rowZ(r), kind: lr.pick(['pond', 'block', 'block']) });
  for (const f of features.filter(q => q.kind === 'pond')) for (const sx of [1, -1]) map.rect(sx * f.x - colW * 0.3, f.z - 4, sx * f.x + colW * 0.3, f.z + 4, { h: -0.6, s: liquid, depth: 0.6 }, c => !c);
  for (const f of features.filter(q => q.kind === 'block')) for (const sx of [1, -1]) map.rect(sx * f.x - snap(colW * 0.25) - 1, f.z - 4, sx * f.x + snap(colW * 0.25) + 1, f.z + 4, { h: 0, s: 'ground' }, c => !c);
  // stairs where a path meets a higher area (on the leg that touches it)
  const stairsAt = [];
  for (const sg of segs.filter(q => q.legs && Math.abs(q.A.h - q.B.h) > 0.05)) {
    const Hi = sg.A.h > sg.B.h ? sg.A : sg.B, Lo = Hi === sg.A ? sg.B : sg.A;
    const inHi = ([x, z]) => x >= Hi.x0 - 0.1 && x <= Hi.x1 + 0.1 && z >= Hi.z0 - 0.1 && z <= Hi.z1 + 0.1;
    // the leg with an end at the higher area, walked from its other end
    const found=sg.legs.findIndex(([p,q])=>inHi(p)||inHi(q)),li=found<0?sg.legs.length-1:found;
    const leg=sg.legs[li],axis=sg.legAxes[li],hi=centreOf(Hi),lo=centreOf(Lo);
    // Snapping can make a connecting leg zero-length, or put its nominal
    // low end inside the high area. Keep its authored axis and start from
    // the low centre projected onto that leg, including at a bend.
    const from=axis===0?[lo[0],leg[0][1]]:[leg[0][0],lo[1]];
    const sign=Math.sign(hi[axis]-lo[axis]),ux=axis===0?sign:0,uz=axis===1?sign:0;
    const d=Math.abs(hi[axis]-from[axis]);
    let t = 0;
    while (t < d + 30) { const c = map.get(map.ci(from[0] + ux * (t + 0.05)), map.cj(from[1] + uz * (t + 0.05))); if (c && c.h >= Hi.h - 0.01) break; t += 0.05; }
    // (ch.46) the top step reaches 5 cm into the higher area: the search above stops one 5 cm step short of its edge, and
    // the 4 cm strip of low floor left between the stairs and the edge cut a lane wherever a navigation node fell in it
    // (it depends on the grid's offset, so the lane checks failed at random and fields were redesigned)
    const tx = from[0] + ux * (t + 0.1), tz = from[1] + uz * (t + 0.1);
    map.circle(tx, tz, 1.9, c => c && { ...c, noRail: true });
    stairsAt.push({ tx, tz, ux, uz, h0: Lo.h, rise: Hi.h - Lo.h });
  }
  // the catwalks' ends: no rail where they meet a square
  const catwalks = walkways.map(sg => { const [[x0, z0], [x1, z1]] = sg.legs[0]; for (const [x, z] of [[x0, z0], [x1, z1]]) map.circle(x, z, 1.9, c => c && { ...c, noRail: true }); return { x0, z0, x1, z1, h: sg.h, lane: sg.l.lane }; });
  // bridges, along x
  const bridges = [];
  for (const sg of segs.filter(q => q.bridge)) {
    const A = sg.A, B = sg.B;
    const lo = Math.max(A.z0, B.z0) + 2, hi = Math.min(A.z1, B.z1) - 2;
    const z = sg.l.z !== undefined ? Math.max(B.z0 + 2, Math.min(B.z1 - 2, Math.max(A.z0 + 2, Math.min(A.z1 - 2, sg.l.z)))) : snap((lo + hi) / 2);
    const ux = Math.sign(centreOf(B)[0] - centreOf(A)[0]);
    const ea = edgeAlong(map, centreOf(A)[0], z, ux, 0, A.h), eb = edgeAlong(map, centreOf(B)[0], z, -ux, 0, B.h);
    const pa = [centreOf(A)[0] + ux * (ea - 0.6), z], pb = [centreOf(B)[0] - ux * (eb - 0.6), z];
    map.circle(pa[0], pa[1], 1.8, c => c && { ...c, noRail: true });
    map.circle(pb[0], pb[1], 1.8, c => c && { ...c, noRail: true });
    bridges.push({ A, B, lane: sg.l.lane, pa, pb, len: Math.abs(pb[0] - pa[0]), mid: [(pa[0] + pb[0]) / 2, z], ry: Math.atan2(pb[0] - pa[0], 0) });
  }
  stage.piece('組み立てた戦場の地形', 'terrain', k => { emitTerrain(k, map, theme, { baseY: -2.6 }); emitSkirt(k, map, theme, rng, { baseY: -2.6, openRim: true, style: skirtFor(edge, theme), under: edge === 'cliff' ? null : ['floating', 'jungle', 'tech', 'toy'].includes(theme.base) ? theme.base : 'canyon' }); }, { label: '組み立てた戦場の地形', env: envOf(theme, 'fps') });
  // (ch.46) a walled lot: the group's wall along every rim edge of the land (not where a way leaves the field)
  if (edge === 'wall') {
    const runs = [];
    for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
      const c = map.get(i, j);
      if (!c || c.s === liquid || c.noRail) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!map.get(i + di, j + dj)) runs.push({ x: map.cx(i) + di * 1.5, z: map.cz(j) + dj * 1.5, h: c.bldTop ?? c.h, along: di === 0, n: i * 7 + j });
    }
    // (west half built, the east copied mirrored: both teams see the same wall)
    const west = stage.piece('敷地の塀 西', 'dressing', k => runs.filter(r => r.x < 0).forEach(r => k.at(r.x, r.h, r.z, r.along ? 0 : Math.PI / 2, kk => lotWall(kk, theme, group, 2.02, r.n))), { label: '敷地の塀（西）' });
    mirrored(stage, west, '敷地の塀 東', 'dressing', { label: '敷地の塀（東）' });
  }
  if (edge === 'water' && !quay) {
    // a waterside rim: a stone curb on the land cells facing the open water
    const rimCells = [];
    for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
      const c = map.get(i, j);
      if (!c || c.s === liquid || c.h < -0.5 || c.bld) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = map.get(i + di, j + dj); if (n && n.s === liquid && (Math.abs(map.cx(i + di)) > W / 2 || Math.abs(map.cz(j + dj)) > D / 2 - 0.01)) rimCells.push({ x: map.cx(i) + di * 0.85, z: map.cz(j) + dj * 0.85, h: c.h, along: di === 0 }); }
    }
    stage.piece('水路の縁石', 'dressing', k => rimCells.forEach(r => k.box([r.x, r.h + 0.08, r.z], r.along ? [2.02, 0.16, 0.34] : [0.34, 0.16, 2.02], shade(theme.plaza || '#c8c0b0', 0.85))), { label: '水路の縁石' });
  }
  if (quay) {
    // the quay: the land cells on the field's rim that face the open water get a curb, every third one a bollard
    const xs = all.flatMap(a => [a.x0, a.x1]), zs = all.flatMap(a => [a.z0, a.z1]);
    const qx0 = Math.min(...xs), qx1 = Math.max(...xs), qz0 = Math.min(...zs), qz1 = Math.max(...zs);
    const out = (i, j) => { const x = map.cx(i), z = map.cz(j); return x < qx0 || x > qx1 || z < qz0 || z > qz1; };
    const wetAt = (i, j) => { const c = map.get(i, j); return !!c && c.s === liquid; };
    const rim = [];
    for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
      const c = map.get(i, j);
      if (!c || c.s === liquid || c.h < -0.5 || c.bld) continue;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (wetAt(i + di, j + dj) && out(i + di, j + dj)) rim.push({ x: map.cx(i) + di * 0.85, z: map.cz(j) + dj * 0.85, h: c.h, along: di === 0, n: i + j });
    }
    stage.piece('岸壁の係船柱', 'dressing', k => rim.forEach(r => {
      k.box([r.x, r.h + 0.06, r.z], r.along ? [2.02, 0.12, 0.3] : [0.3, 0.12, 2.02], '#d8d2c4');
      if (r.n % 3 === 0) { k.cyl([r.x, r.h + 0.35, r.z], [0.42, 0.6, 0.42], '#2a2a2e', { seg: 10 }); k.cyl([r.x, r.h + 0.68, r.z], [0.55, 0.08, 0.55], '#2a2a2e', { seg: 10 }); }
    }), { label: '岸壁と係船柱' });
    // two cranes in the water off the north or south rim, mirrored, their jibs out over the sea
    const north = look.chance(0.5), cz = north ? qz0 - 4.2 : qz1 + 4.2, cx = -snap(Math.max(8, W / 4));
    const west = stage.piece('港のクレーン 西', 'dressing', k => k.at(cx, -1.0, cz, north ? Math.PI : 0, kk => { dockCrane(kk, theme); for (const c of kk.colliders) c.walk = false; }), { label: '港のクレーン（西）' });
    mirrored(stage, west, '港のクレーン 東', 'dressing', { label: '港のクレーン（東）' });
  }
  if (stairsAt.length) stage.piece('高台への階段', 'route', k => { for (const s of stairsAt) stairTo(k, theme, s.tx, s.tz, s.ux, s.uz, s.h0, s.rise, 3.2); }, { label: '高台への階段' });
  bridges.forEach((B, i) => stage.piece(`橋${i + 1}`, 'bridge', k => k.at(B.mid[0], 0, B.mid[1], B.ry, kk => {
    if (Math.abs(B.A.h - B.B.h) < 0.05) archBridge(kk, theme, { len: B.len + 0.6, width: 3.2, deckY: B.A.h + 0.05 });
    else stepBridge(kk, theme, { len: B.len + 0.6, h0: B.A.h + 0.05, h1: B.B.h + 0.05 });
  }), { label: `橋${i + 1}` }));
  features.filter(f => f.kind === 'block').forEach((f, i) => { for (const sx of [-1, 1]) stage.piece(`${sx < 0 ? '西' : '東'}の建物${i + 1}`, 'building', k => k.at(sx * f.x, 0, f.z, 0, kk => blockBuilding(kk, theme, stage.rng, { w: snap(colW * 0.5), d: 6, h: 5, color: theme.wall[1] })), { label: `${sx < 0 ? '西' : '東'}の建物${i + 1}`, snapCenter: 0.25 }); });
  // the middle: a tower (center) or the landmark, on the middle line
  const mid = byId.mid || byId.m1 || byId.m0 || null;
  const lmAt = shape === 'ring' ? [0, 0, (rowZ(0) + rowZ(1)) / 2 + 1] : shape === 'split' ? [0, -1, rowZ(0) - 4] : mid ? [0, mid.h, ['center', 'cross', 'enclose', 'islands'].includes(shape) ? 0 : (mid.z0 > 0 ? mid.z1 - 1.8 : mid.z0 + 1.8)] : [0, 0, 0];
  // the landmark is seen across the field: taller than a type's (8 m footprint scale)
  let lmTop = 12;
  // (ch.46) a place's own centre piece (a harbour's lighthouse, a station, a school) unless the request asked for one
  const lmKind = (!opts.contents?.centerpiece && places.map(id => PLACE_LANDMARKS[id]).find(Boolean)) || theme.landmark;
  stage.piece('中央の主役', 'landmark', k => k.at(lmAt[0], lmAt[1], lmAt[2], 0, kk => { lmTop = lmAt[1] + landmark(kk, theme, rng, lmKind, 8).top; }), { label: shape === 'center' ? '真ん中の塔' : '中央の主役' });
  if (shape === 'enclose') for (const s of [-1, 1]) stage.piece(`中庭の${s < 0 ? '北' : '南'}の棟`, 'building', k => k.at(0, 0, s * 9.5, 0, kk => blockBuilding(kk, theme, stage.rng, { w: axisHalf * 2 + 4, d: 3, h: 6, color: theme.wall[1] })), { label: `中庭の${s < 0 ? '北' : '南'}の棟`, snapCenter: 0.25 });
  // cover in the open lane squares, mirrored pairs (off the paths' lines): the world's kinds (assembledDress.js)
  const coverSpots = [];
  const wayEnds = [...stairsAt.flatMap(q => [[q.tx, q.tz], [q.tx - q.ux * 3, q.tz - q.uz * 3]]), ...catwalks.flatMap(c => [[c.x0, c.z0], [c.x1, c.z1]]), ...bridges.flatMap(B => [B.pa, B.pb])];
  // (islands: the middle island too, its west half, mirrored)
  for (const A of half.filter(a => (a.lane !== undefined && a.x1 - a.x0 > 6 && !a.axis) || (shape === 'islands' && a.id === 'mid'))) {
    for (let c = 0; c < lr.int(1, 2); c++) {
      const x = A.id === 'mid' ? lr.range(A.x0 + 2, -2.5) : lr.range(A.x0 + 2, A.x1 - 2), z = lr.range(A.z0 + 2, A.z1 - 2);
      if (Math.abs(z - (A.z0 + A.z1) / 2) < 2.2) continue;
      // (ch.46) never on a stair's landing or where a catwalk or bridge meets the square: a cover there (its shape is
      // drawn at random) could close the way up, and a lane failed its check whenever the draws fell that way
      if (wayEnds.some(([wx, wz]) => Math.hypot(Math.abs(x) - Math.abs(wx), z - wz) < 4.2)) continue;
      coverSpots.push({ x, z, h: A.h, kind: lr.int(0, 2), turn: lr.chance(0.5) ? Math.PI / 2 : 0 });
    }
  }
  coverSpots.forEach((c, i) => {
    const kind = coverKinds[(c.kind + i) % coverKinds.length];
    const w = stage.piece(`遮蔽物 西${i + 1}`, 'cover', k => k.at(-Math.abs(c.x), c.h, c.z, c.turn, kk => laneCover(kk, theme, stage.rng, kind)), { label: `遮蔽物（西${i + 1}）` });
    mirrored(stage, w, `遮蔽物 東${i + 1}`, 'cover', { label: `遮蔽物（東${i + 1}）` });
  });
  // the world's structures between the lanes (west, then the mirrored east copy)
  fills.filter(f => !f.wet).forEach((f, i) => {
    const w = f.x1 - f.x0, d = f.z1 - f.z0, name = FILL_NAMES[Math.min(w, d) < 3.9 ? 'wall' : f.kind] || '建物';
    const west = stage.piece(`${name} 西${i + 1}`, 'building', k => k.at((f.x0 + f.x1) / 2, 0, (f.z0 + f.z1) / 2, 0, kk => { kk.solid([0, -0.6, 0], [w, 1.2, d], shade(theme.rock?.[0] || '#888', 0.9)); blockFill(kk, theme, stage.rng, f.kind, w, d, Math.abs((f.x0 + f.x1) / 2) < W / 4 ? 3.2 : 6.5); for (const c of kk.colliders) c.walk = false; /* never stood on: a roof level with a raised lane would join the lanes */ }), { label: `${name}（西${i + 1}）`, snapCenter: 0.25 });
    mirrored(stage, west, `${name} 東${i + 1}`, 'building', { label: `${name}（東${i + 1}）`, snapCenter: 0.25 });
  });
  // catwalks between a raised lane's squares (both halves are in the list)
  catwalks.forEach((c, i) => stage.piece(`高架の渡り廊下${i + 1}`, 'route-high', k => {
    const len = Math.hypot(c.x1 - c.x0, c.z1 - c.z0) + 0.6, along = Math.abs(c.x1 - c.x0) >= Math.abs(c.z1 - c.z0);
    k.at((c.x0 + c.x1) / 2, 0, (c.z0 + c.z1) / 2, along ? 0 : Math.PI / 2, kk => catwalk(kk, theme, { len, width: 4.6, /* wide enough to pass an automatic cover wall (2.4 m) on it */ h: c.h, color: shade(theme.metal || '#888', 1.25), rail: theme.trim, base: -1, pillarEvery: 5 }));
  }, { label: `高架の渡り廊下${i + 1}` }));
  // roofed halls with an open middle (吹き抜け) over some open squares, and props in the squares' corners
  const openSquares = half.filter(a => a.lane !== undefined && !a.axis && a.open && a.x1 - a.x0 >= 8 && a.z1 - a.z0 >= 8);
  look.shuffle([...openSquares]).slice(0, halls).forEach((A, i) => {
    const w = stage.piece(`吹き抜けの屋根 西${i + 1}`, 'building', k => k.at((A.x0 + A.x1) / 2, A.h, (A.z0 + A.z1) / 2, 0, kk => hall(kk, theme, A.x1 - A.x0, A.z1 - A.z0, 5.2)), { label: `吹き抜けの屋根（西${i + 1}）` });
    mirrored(stage, w, `吹き抜けの屋根 東${i + 1}`, 'building', { label: `吹き抜けの屋根（東${i + 1}）` });
  });
  openSquares.forEach((A, i) => {
    const corners = look.shuffle([[A.x0 + 1.1, A.z0 + 1.1], [A.x1 - 1.1, A.z0 + 1.1], [A.x0 + 1.1, A.z1 - 1.1], [A.x1 - 1.1, A.z1 - 1.1]]).slice(0, look.int(1, 2));
    const w = stage.piece(`広場の小物 西${i + 1}`, 'dressing', k => corners.forEach(([x, z]) => k.at(x, A.h, z, look.range(0, 6.28), kk => squareProp(kk, theme, stage.rng, group, dress.props))), { label: `広場の小物（西${i + 1}）` });
    mirrored(stage, w, `広場の小物 東${i + 1}`, 'dressing', { label: `広場の小物（東${i + 1}）` });
  });
  if (yardAsked) {
    const size = a => (a.x1 - a.x0) * (a.z1 - a.z0);
    const mid = [byId.mid, byId.m1].find(a => a && a.x1 - a.x0 >= 8 && a.z1 - a.z0 >= 8);
    const yard = mid || [...openSquares].sort((a, b) => size(b) - size(a))[0];
    if (yard) {
      const track = k => {
        const w = yard.x1 - yard.x0, d = yard.z1 - yard.z0, white = '#f3f1ea';
        for (const inset of [1.2, 2.3]) {
          const lw = w - inset * 2, ld = d - inset * 2;
          if (lw < 3 || ld < 3) continue;
          for (const s of [-1, 1]) { k.box([0, 0.03, s * ld / 2], [lw, 0.03, 0.14], white); k.box([s * lw / 2, 0.03, 0], [0.14, 0.03, ld], white); }
        }
      };
      const at = (yard.x0 + yard.x1) / 2, az = (yard.z0 + yard.z1) / 2;
      if (yard.axis) stage.piece('校庭（白線のトラック）', 'dressing', k => k.at(at, yard.h, az, 0, track), { label: '校庭（白線のトラック）' });
      else { const w = stage.piece('校庭 西', 'dressing', k => k.at(at, yard.h, az, 0, track), { label: '校庭（西）' }); mirrored(stage, w, '校庭 東', 'dressing', { label: '校庭（東）' }); }
    }
  }
  stage.piece('拠点の旗', 'dressing', k => { for (const s of [-1, 1]) { k.cyl([s * (-baseX + 3), 3, base.z0 + 1], [0.2, 6, 0.2], theme.metal); k.box([s * (-baseX + 2.2), 5.2, base.z0 + 1], [1.6, 1, 0.06], s < 0 ? theme.teamA : theme.teamB); } }, { label: '拠点の旗' });
  // the spawns on the landmark's row, so it is in view from the start
  const spawnZ = Math.max(base.z0 + 2, Math.min(base.z1 - 2, snap(lmAt[2])));
  const spawnA = [baseX - 1, 0, spawnZ], spawnB = [-baseX + 1, 0, spawnZ];
  stage.piece('西の出撃地点', 'entrance', k => k.marker('spawn', spawnA, '西の拠点'), { label: '西の出撃地点' });
  stage.piece('東の出撃地点', 'goal', k => k.marker('goal', spawnB, '東の拠点'), { label: '東の出撃地点' });
  // each lane's ground for the routes check: its areas, paths and bridges in both halves
  const laneCells = [0, 1, 2].map(() => new Set());
  const addRect = (set, x0, z0, x1, z1) => { for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) for (let z = Math.floor(z0); z <= Math.ceil(z1); z++) set.add(`${x},${z}`); };
  const shared = axisAreas.length === 1 ? axisAreas[0] : null;
  for (const sg of segs) {
    if (sg.l.lane === undefined) continue;
    for (const A of [sg.A, sg.B]) if (A.id !== 'base' && A.id !== 'base_e' && A !== shared) addRect(laneCells[sg.l.lane], A.x0 - 1, A.z0 - 1, A.x1 + 1, A.z1 + 1);
    for (const [[x0, z0], [x1, z1]] of sg.legs || []) addRect(laneCells[sg.l.lane], Math.min(x0, x1) - 3, Math.min(z0, z1) - 3, Math.max(x0, x1) + 3, Math.max(z0, z1) + 3);
  }
  for (const B of bridges) if (B.lane !== undefined) addRect(laneCells[B.lane], Math.min(B.pa[0], B.pb[0]) - 2, B.mid[1] - 2.5, Math.max(B.pa[0], B.pb[0]) + 2, B.mid[1] + 2.5);
  const inBase = (x, z) => [byId.base, byId.base_e].some(b => x > b.x0 - 3 && x < b.x1 + 3 && z > b.z0 - 3 && z < b.z1 + 3);
  // one shared middle (islands, cross, court, tower square): each lane crosses it in its own band
  const band = i => [rowZ(endRows[i]) - D / R / 2, rowZ(endRows[i]) + D / R / 2];
  // (ch.46) a node a hair's breadth off a metre line counts for the cells on both sides: the navigation grid's offset
  // comes from the terrain's outline, and a clean rim (a walled lot, a quay) put the nodes 2 mm off the lines
  const inLane = (i, x, z) => { for (const dx of [-0.01, 0.01]) for (const dz of [-0.01, 0.01]) if (laneCells[i].has(`${Math.floor(x + dx)},${Math.floor(z + dz)}`)) return true; return false; };
  const laneTest = i => (x, y, z) => inBase(x, z) || inLane(i, x, z) || (!!shared && x > shared.x0 - 1 && x < shared.x1 + 1 && z > band(i)[0] && z < band(i)[1]);
  const midBridge = bridges.find(B => B.lane === 1 && B.A.id.startsWith('l'));
  const centreP = midBridge ? [0, midBridge.A.h + 0.95, midBridge.mid[1]] : shape === 'enclose' ? [0, 0, 5.5] : shared ? [0, shared.h, (rowZ(0) + rowZ(1)) / 2] : (() => { const m = byId.m1 || byId.m0, c = rowZ(endRows[byId.m1 ? 1 : 0]), half = Math.min((m.z1 - m.z0) / 2, D / R / 2); return [0, m.h, lmAt[2] < c ? c + half - 1.4 : c - half + 1.4]; })();
  const districts = [
    { id: 'base_a', name: '西の拠点', p: spawnA },
    { id: 'base_b', name: '東の拠点', p: spawnB },
    { id: 'middle', name: mid?.name || '中央', p: centreP },
    ...all.filter(a => a.lane !== undefined && !a.axis && a.open).map(a => ({ id: a.id, name: a.name, p: [(a.x0 + a.x1) / 2, a.h, (a.z0 + a.z1) / 2] })),
  ];
  const customChecks = ({ at, search, path }) => {
    const a = at(spawnA), b = at(spawnB);
    const ok3 = [0, 1, 2].map(i => search(a, { allow: laneTest(i) }).reached(b));
    const ok = ok3.filter(Boolean).length;
    const m = at(centreP);
    const da = path(a, m), db = path(b, m);
    const balance = da && db ? +(Math.min(da, db) / Math.max(da, db)).toFixed(2) : 0;
    return {
      checks: [
        { id: 'routes', ok: ok >= 3, label: '拠点間に独立した3ルートがある', detail: LANE_NAMES.map((n2, i) => `${n2}: ${ok3[i] ? '通行可' : '不可'}`).join(' / ') },
        { id: 'balance', ok: balance >= 0.9, label: '両拠点から中央までの距離がつり合う', detail: `比 ${balance}` },
      ],
      metrics: { routes: ok, balance },
    };
  };
  return {
    map,
    anchors: { spawn: spawnA, goal: spawnB, landmarkTop: [lmAt[0], lmTop - 0.5, lmAt[2]] },
    districts,
    customChecks,
    // (ch.46) the automatic cover walls in the world group's shapes (sightlines.js proposeCover)
    coverStyle: group,
    coverAvoid: wayEnds.map(([x, z]) => [x, z]),
    minLevels: Math.min(3, new Set([0, ...laneH]).size),
    variant: { shape:requestedShape, K, R, lanes: lanes.map(p => p.join('')).join('/'), heights: laneH.join(','), look: { group, places, edge, heightUse, fill: fillMode, bias: fillBias, catwalks: catwalks.length, halls, stepped, floor: squareS } },
    assembly: { shape:requestedShape, areas: all.filter(a => a.open !== false).map(a => ({ name: a.name, h: a.h })), links: linksAll.map(l => [l.a, l.b, l.kind || 'path']) },
    story: (profile ? `${VARIETY_SHAPES[requestedShape].name}対戦マップ。${VARIETY_SHAPES[requestedShape].story || FPS_VARIETY_STORIES[requestedShape]}西と東の拠点は北・中・南の3本の道で結ばれています。` : `西と東の拠点を北・中・南の3本の道で結ぶ、左右対称の対戦マップ（${shapeName('fps', shape)}）。`) +
      `${laneH[0] !== laneH[2] ? `北の道は高さ${laneH[0]}m、南の道は${laneH[2]}mで、` : ''}${K > 1 ? '道は途中で曲がり、' : ''}道どうしは途中でつながって回り込めます。左右対称なので、どちらの拠点も不利になりません。`,
  };
}
