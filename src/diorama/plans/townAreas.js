// (2026-12-07, docs chapter 62, A) What stands in each area of a town (plans/town.js lays the areas out). Every area is a
// square block with a cross of streets through its middle and a small square where they meet; the four corners between
// the streets (the quadrants) hold the area's main buildings, which one walks into (enterable.js), its small houses,
// shops and stalls (only outsides), trees and the things of its kind.
// Which buildings are walked into (docs ch.62): every main building of an area (its station, school, church, shrine,
// temple, castle, inn, hospital, offices, factory, warehouse, lighthouse, and two or three of its shops, cafés and
// bakeries, one or two of its houses); the rows of small houses and shops along the streets, market stalls, huts and
// sheds are outsides only.
import { enterableBuilding, kindSize, KIND_LOOK } from '../enterable.js';
import { BUILDING_RULES } from '../buildingRules.js';
import { building, tree, lamp, bench, planter, marketStall, landmark, crate, barrel, banner, rockLump, shade, blockBuilding } from '../kit.js';
import { pond, flowerField, containers } from '../kitMore.js';
import { torii, stoneLantern, train, statueFountain, tieredFountain, slide, swing, parkedCar } from '../kitParts.js';
import { BUILDINGS } from '../floorGraph.js';
import { createStage, stageToObjects } from '../stage.js';
import { buildNavigation } from '../validate.js';
import { createRng, hashString } from '../rng.js';

// (the building alone on flat ground, walked as the game walks: from outside its door to every room of every floor;
// furniture that leaves less than a walker's width, a door blocked by a stair, are found here and the building is laid
// out again, before anything else of the town is placed round it)
// (the walk grid's 0.5 m points fall differently in the town: a gap a walker only just fits through passes on one
// alignment and not the other, so both are walked, a quarter step apart)
function walkableAlone(stage, from, b, y) {
  const { x0, z0, x1, z1 } = b.rect;
  return [0, 0.25].every(sh => {
    const tmp = createStage(stage.theme, createRng(1));
    tmp.piece('地面', 'terrain', k => k.floor([(x0 + x1) / 2 - sh / 2, y - 0.5, (z0 + z1) / 2 - sh / 2], [x1 - x0 + 10 + sh, 1, z1 - z0 + 10 + sh], '#808080'));
    tmp.pieces.push(...stage.pieces.slice(from));
    const nav = buildNavigation(stageToObjects(tmp, { stageId: 'w', title: 'w' }));
    const s0 = nav.search(nav.nearest(b.start[0], b.start[2], b.start[1]));
    return b.districts.every(d => s0.reached(nav.nearest(d.p[0], d.p[2], d.p[1])));
  });
}

// each kind of area: its ground, its main buildings (walked into; the first always, the others by chance), what lines
// its streets, how many trees, its own things
export const AREA_LOOK = {
  station: { main: [['station', 1], ['shop', 0.7], ['cafe', 0.4]], decor: 'shops', trees: 0.15, own: 'rails' },
  shops: { main: [['bakery', 0.9], ['cafe', 0.8], ['shop', 0.8], ['diner', 0.5]], decor: 'shops', trees: 0.1, ground: 'plaza', own: 'banners' },
  market: { main: [['diner', 0.8], ['shop', 0.5]], decor: 'stalls', trees: 0.1, ground: 'plaza', own: 'stalls' },
  homes: { main: [['home', 1], ['home', 0.6]], decor: 'houses', trees: 0.45, ground: 'grass' },
  school: { main: [['school', 1]], decor: 'houses', trees: 0.3, own: 'yard' },
  harbor: { main: [['warehouse', 1], ['diner', 0.5]], decor: 'sheds', trees: 0.05, own: 'piers' },
  hill: { main: [['tower', 0.6], ['shrine', 0.3]], decor: 'none', trees: 0.9, ground: 'grass', own: 'view' },
  castle: { main: [['castle', 1], ['home', 0.4]], decor: 'houses', trees: 0.3, own: 'walls' },
  shrine: { main: [['shrine', 1]], decor: 'houses', trees: 0.6, ground: 'grass', own: 'torii' },
  temple: { main: [['temple', 1]], decor: 'houses', trees: 0.5, own: 'pagoda' },
  church: { main: [['church', 1], ['cafe', 0.4]], decor: 'houses', trees: 0.3, own: 'fountain' },
  park: { main: [['cafe', 0.4]], decor: 'none', trees: 0.7, ground: 'grass', own: 'park' },
  plaza: { main: [['cafe', 0.8], ['museum', 0.5], ['library', 0.4]], decor: 'shops', trees: 0.2, ground: 'plaza', own: 'fountain' },
  fields: { main: [['home', 1], ['warehouse', 0.5]], decor: 'none', trees: 0.15, ground: 'grass', own: 'fields' },
  factory: { main: [['factory', 1], ['warehouse', 0.8]], decor: 'sheds', trees: 0.05, own: 'yard_crates' },
  beach: { main: [['cafe', 0.5]], decor: 'none', trees: 0.25, own: 'beach' },
  forest: { main: [['home', 0.35]], decor: 'none', trees: 1.0, ground: 'grass' },
  onsen: { main: [['inn', 1], ['inn', 0.4]], decor: 'houses', trees: 0.35, own: 'steam' },
  hospital: { main: [['hospital', 1]], decor: 'houses', trees: 0.35, own: 'cars' },
  offices: { main: [['office', 1], ['office', 0.8], ['cafe', 0.4]], decor: 'towers', trees: 0.15, ground: 'plaza' },
  cape: { main: [['lighthouse', 1]], decor: 'none', trees: 0.1, ground: 'grass', own: 'rocks' },
  base: { main: [['spacebase', 0.6], ['facility', 1]], decor: 'sheds', trees: 0, own: 'masts' },
};

const grow = (r, m) => ({ x0: r.x0 - m, z0: r.z0 - m, x1: r.x1 + m, z1: r.z1 + m });
const hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

// the four corners between the streets: their box and which way the streets are (sx: the street along x = cx is east
// (+1) or west (-1) of the corner; sz likewise for the street along z = cz)
function quadrants(A, S, SW) {
  const e = 4, s = SW / 2 + 2;
  const { x0, z0, x1, z1 } = A.rect, cx = A.cx, cz = A.cz;
  return [
    { id: 'nw', x0: x0 + e, z0: z0 + e, x1: cx - s, z1: cz - s, sx: 1, sz: 1 },
    { id: 'ne', x0: cx + s, z0: z0 + e, x1: x1 - e, z1: cz - s, sx: -1, sz: 1 },
    { id: 'sw', x0: x0 + e, z0: cz + s, x1: cx - s, z1: z1 - e, sx: 1, sz: -1 },
    { id: 'se', x0: cx + s, z0: cz + s, x1: x1 - e, z1: z1 - e, sx: -1, sz: -1 },
  ].map(q => ({ ...q, w: q.x1 - q.x0, d: q.z1 - q.z0 }));
}

export function fillArea(stage, A, { rng, theme, mode, S, SW, counts, text }) {
  const look = AREA_LOOK[A.kind] || AREA_LOOK.homes;
  const h = A.h;
  const Q = rng.shuffle(quadrants(A, S, SW));
  const taken = [];
  const enterables = [];
  const free = (r, m = 0) => taken.every(t => !hits(grow(r, m), t));
  // the area's own things first claim a corner (the school's yard, the station's rails, the piers...)
  const ownQ = ['rails', 'yard', 'park', 'fields', 'pagoda', 'beach'].includes(look.own) ? Q.pop() : null;
  // (2026-12-09, docs chapter 66) the cape of an island: its lighthouse on the point of land out from the block
  // (plans/town.js shapeIsland), its door towards the block's street; tried as the corners' buildings are
  let onPoint = null;
  if (A.spit && look.main.some(([kind]) => kind === 'lighthouse')) {
    const { lot, side } = A.spit;
    const n = (counts.lighthouse = (counts.lighthouse || 0) + 1);
    const label = `${BUILDINGS.lighthouse?.name || 'lighthouse'}${n > 1 ? n : ''}`;
    const from = stage.pieces.length;
    for (let t = 0; t < 5 && !onPoint; t++) {
      const b = enterableBuilding(stage, { kind: 'lighthouse', x0: lot.x0, z0: lot.z0, cols: 3, rows: 3, side, rng: createRng(hashString(`point|${t}|${rng.int(0, 1e9)}`)), prefix: `${label}・`, text, label, y: h, floors: 0 });
      if (b && walkableAlone(stage, from, b, h) && mustRoomsFound('lighthouse', b).found === mustRoomsFound('lighthouse', b).of) onPoint = b;
      else stage.pieces.length = from;
    }
    if (onPoint) { taken.push(grow(onPoint.rect, 1.5)); enterables.push({ ...onPoint, area: A.name }); } else counts.lighthouse--;
  }
  // ---- the main buildings, one to a corner, facing a street ----
  for (const [kind, p] of look.main) {
    if (onPoint && kind === 'lighthouse') continue;
    if (!enterables.length ? false : !rng.chance(p)) continue;
    if (!enterables.length && p < 1 && !rng.chance(p) && look.main.length > 1) continue;
    const q = Q.find(qq => !qq.used);
    if (!q) break;
    const [wantC, wantR] = kindSize(kind, rng);
    // the side it faces: the street along its longer free edge, or as drawn
    const faceX = rng.chance(0.5);
    const side = faceX ? (q.sx > 0 ? 'e' : 'w') : (q.sz > 0 ? 's' : 'n');
    const alongLen = faceX ? q.d : q.w, deepLen = faceX ? q.w : q.d;
    const cols = Math.max(KIND_LOOK[kind]?.cols[0] >= 5 ? 4 : 2, Math.min(wantC, Math.floor((alongLen - 3) / 4)));
    const rows = Math.max(2, Math.min(wantR, Math.floor((deepLen - 3) / 4)));
    if (cols * 4 > alongLen - 2 || rows * 4 > deepLen - 2) continue;
    const W = faceX ? rows * 4 : cols * 4, D = faceX ? cols * 4 : rows * 4;
    const bx0 = q.sx > 0 ? q.x1 - 1.5 - W : q.x0 + 1.5, bz0 = q.sz > 0 ? q.z1 - 1.5 - D : q.z0 + 1.5;
    const n = (counts[kind] = (counts[kind] || 0) + 1);
    const label = `${BUILDINGS[kind]?.name || kind}${n > 1 ? n : ''}`;
    // (up to 3 layouts of it; one every room of which is walked to stays, else the corner gets small houses)
    const from = stage.pieces.length;
    let b = null, best = null;
    // (2026-12-07) a layout whose ground floor lacks a room every build of the kind has (a bakery without its
    // workshop, a station without its gate) is tried again; the walkable one with the most of them stays
    const make = key => enterableBuilding(stage, { kind, x0: bx0, z0: bz0, cols: faceX ? rows : cols, rows: faceX ? cols : rows, side, rng: createRng(hashString(key)), prefix: `${label}・`, text, label, y: h, floors: 0 });
    const tries = Array.from({ length: 5 }, (_, t) => `again|${kind}|${t}|${rng.int(0, 1e9)}`);
    for (const key of tries) {
      b = make(key);
      if (!b || !walkableAlone(stage, from, b, h)) { stage.pieces.length = from; b = null; continue; }
      const score = mustRoomsFound(kind, b);
      if (score.found === score.of) break;
      if (!best || score.found > best.found) best = { ...score, key };
      stage.pieces.length = from; b = null;
    }
    if (!b && best) { b = make(best.key); if (b && !walkableAlone(stage, from, b, h)) { stage.pieces.length = from; b = null; } }
    if (!b) { counts[kind]--; continue; }
    q.used = true;
    taken.push(grow(b.rect, 1.5));
    // the way to its door kept clear
    taken.push({ x0: b.door[0] - 2.5 + b.out[0] * 2, z0: b.door[1] - 2.5 + b.out[1] * 2, x1: b.door[0] + 2.5 + b.out[0] * 2, z1: b.door[1] + 2.5 + b.out[1] * 2 });
    enterables.push({ ...b, area: A.name });
  }
  // ---- the area's own things ----
  const k0 = { theme, rng };
  void k0;
  stage.piece(`${A.name}の${ownName(look.own)}`, 'dressing', k => ownThings(k, theme, rng, A, look.own, ownQ, Q, taken, h, SW, mode), { label: `${A.name}の${ownName(look.own)}` });
  // ---- the streets' small buildings (outsides only) ----
  if (look.decor !== 'none') stage.piece(`${A.name}の家並み`, 'building', k => {
    for (const q of Q) {
      // lots along both street edges of the corner, every 7-9 m
      for (const alongX of [true, false]) {
        const len = alongX ? q.w : q.d;
        for (let t = 2; t < len - 5; t += rng.range(7, 9)) {
          const w = look.decor === 'towers' ? rng.range(8, 11) : rng.range(5, 6.5), d = look.decor === 'towers' ? rng.range(8, 10) : rng.range(5, 6.5);
          const x = alongX ? q.x0 + t + w / 2 : (q.sx > 0 ? q.x1 - 1.2 - d / 2 : q.x0 + 1.2 + d / 2);
          const z = alongX ? (q.sz > 0 ? q.z1 - 1.2 - d / 2 : q.z0 + 1.2 + d / 2) : q.z0 + t + w / 2;
          const r = alongX ? { x0: x - w / 2, z0: z - d / 2, x1: x + w / 2, z1: z + d / 2 } : { x0: x - d / 2, z0: z - w / 2, x1: x + d / 2, z1: z + w / 2 };
          if (r.x1 > q.x1 || r.z1 > q.z1 || r.x0 < q.x0 || r.z0 < q.z0 || !free(r, 0.6)) continue;
          taken.push(r);
          const ry = alongX ? (q.sz > 0 ? 0 : Math.PI) : (q.sx > 0 ? Math.PI / 2 : -Math.PI / 2);
          k.at(x, h, z, ry, kk => {
            if (look.decor === 'stalls') marketStall(kk, theme, rng);
            else if (look.decor === 'towers') blockBuilding(kk, theme, rng, { w, d, h: rng.range(10, 22), color: rng.pick(['#9aa6b2', '#b8bcc0', '#7f8a96', '#c8c0b0']) });
            else if (look.decor === 'sheds') building(kk, theme, rng, { w, d, floors: 1, wall: rng.pick(['#9aa4a8', '#a89a84', '#8a8a80']) });
            else building(kk, theme, rng, { w, d, floors: rng.pick([1, 2, 2, 3]), awning: look.decor === 'shops' && rng.chance(0.6) });
          });
        }
      }
    }
  }, { label: `${A.name}の家並み（外観だけ）` });
  // ---- trees, lamps and benches on what is left ----
  stage.piece(`${A.name}の木と街灯`, 'dressing', k => {
    const style = A.kind === 'beach' || A.kind === 'cape' ? 'palm' : A.kind === 'shrine' || A.kind === 'temple' ? rng.pick(['pine', theme.tree]) : theme.tree;
    for (const q of Q) {
      const step = look.trees > 0.8 ? 4.2 : 6;
      for (let z = q.z0 + 2; z < q.z1 - 1; z += step) for (let x = q.x0 + 2; x < q.x1 - 1; x += step) {
        if (!rng.chance(look.trees)) continue;
        const jx = x + rng.range(-1, 1), jz = z + rng.range(-1, 1);
        const r = { x0: jx - 1, z0: jz - 1, x1: jx + 1, z1: jz + 1 };
        if (!free(r, 0.5)) continue;
        taken.push(r);
        k.at(jx, h, jz, rng.range(0, 6.28), kk => tree(kk, theme, rng, style, rng.range(0.8, 1.15)));
      }
    }
    // street lamps along the cross, on the pavement edge (off the walk's middle)
    for (let t = -S / 2 + 10; t < S / 2 - 6; t += 16) {
      if (Math.abs(t) < 10) continue;
      k.at(A.cx + SW / 2 + 0.6, h, A.cz + t, 0, kk => lamp(kk, theme));
      k.at(A.cx + t, h, A.cz - SW / 2 - 0.6, 0, kk => lamp(kk, theme));
    }
  }, { label: `${A.name}の木と街灯` });
  return { enterables, point: [A.cx, h, A.cz] };
}

const OWN_NAMES = { rails: '線路とホーム', banners: '旗と看板', stalls: '屋台の並び', yard: '校庭', piers: '岸壁と桟橋', view: '見晴らし', walls: '石垣', torii: '鳥居と灯籠', pagoda: '五重塔', fountain: '噴水', park: '池と遊具', fields: '畑', yard_crates: '資材置き場', beach: '砂浜', steam: '湯けむり', cars: '駐車場', rocks: '岩場', masts: 'アンテナ' };
const ownName = own => OWN_NAMES[own] || '広場';

function ownThings(k, theme, rng, A, own, ownQ, Q, taken, h, SW, mode) {
  const q = ownQ;
  const mid = q ? [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2] : [A.cx + 12, A.cz + 12];
  const claim = r => taken.push(r);
  // (a thing at a spot only where nothing of the area stands yet, a building's door included)
  const put = (x, z, r, fn) => { const box = { x0: x - r, z0: z - r, x1: x + r, z1: z + r }; if (!taken.every(t => !hits(box, t))) return false; taken.push(box); fn(); return true; };
  // (the square where the streets meet: a few planters on its corners, its middle kept open)
  for (const [dx, dz] of [[-6, -6], [6, 6]]) put(A.cx + dx, A.cz + dz, 1.2, () => k.at(A.cx + dx, h, A.cz + dz, Math.PI / 4, kk => planter(kk, theme, rng, 1.6, 1.0)));
  switch (own) {
    case 'rails': {
      // a platform the length of the corner with a train beside it, steps up at one end
      const alongX = q.w >= q.d;
      const len = Math.min(alongX ? q.w : q.d, 26) - 2;
      k.at(mid[0], h, mid[1], alongX ? 0 : Math.PI / 2, kk => {
        kk.floor([0, 0.45, -2], [len, 0.9, 4], shade(theme.plaza, 0.9));
        kk.box([0, 0.92, -0.05], [len, 0.04, 0.12], '#f0d040');
        for (let x = -len / 2 + 3; x < len / 2 - 2; x += 6) { kk.cyl([x, 1.8, -3.4], [0.16, 2.6, 0.16], theme.metal); kk.box([x, 3.1, -2.6], [5.6, 0.12, 2.4], shade(theme.roof[0], 1.1)); }
        kk.at(len / 2 + 0.9, 0, -2, -Math.PI / 2, k3 => { for (let i = 0; i < 3; i++) k3.floor([0, 0.15 + i * 0.3, -0.5 + i * 0.5 + 1.1], [3.6, 0.3, 0.5], theme.path); });
        kk.at(0, 0, 2.2, 0, k3 => train(k3, theme, rng, 2));
      });
      claim({ x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1 });
      break;
    }
    case 'yard': {
      // the school's yard: a running track painted on the ground, a flag pole, play things on one edge
      const w = q.w - 4, d = q.d - 4;
      k.box([mid[0], h + 0.03, mid[1]], [w, 0.04, d], '#c8a87a').pat = 0;
      k.box([mid[0], h + 0.05, mid[1]], [w - 4, 0.02, 0.15], '#ffffff');
      for (const s of [-1, 1]) k.box([mid[0], h + 0.05, mid[1] + s * (d / 2 - 2)], [w - 4, 0.02, 0.15], '#ffffff');
      k.cyl([q.x0 + 2, h + 4, q.z0 + 2], [0.12, 8, 0.12], theme.metal);
      k.box([q.x0 + 2.7, h + 7.3, q.z0 + 2], [1.4, 0.9, 0.05], '#ffffff');
      k.at(q.x1 - 4, h, q.z0 + 4, 0, kk => slide(kk, theme, rng));
      k.at(q.x1 - 9, h, q.z0 + 4, 0, kk => swing(kk, theme, rng));
      claim({ x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1 });
      break;
    }
    case 'park': {
      k.at(mid[0], h, mid[1], 0, kk => pond(kk, theme, rng, Math.min(5, q.w / 5)));
      for (const a of [0, 1.6, 3.2, 4.7]) k.at(mid[0] + Math.sin(a) * 8, h, mid[1] + Math.cos(a) * 8, a + Math.PI, kk => bench(kk, theme));
      k.at(q.x0 + 4, h, q.z0 + 4, 0, kk => slide(kk, theme, rng));
      k.at(q.x1 - 5, h, q.z1 - 5, rng.range(0, 3), kk => flowerField(kk, theme, rng, 6, 4));
      claim({ x0: mid[0] - 10, z0: mid[1] - 10, x1: mid[0] + 10, z1: mid[1] + 10 });
      claim({ x0: q.x0, z0: q.z0, x1: q.x0 + 8, z1: q.z0 + 8 });
      break;
    }
    case 'fields': {
      // rows of crops (low green boxes) with paths between
      for (let z = q.z0 + 2; z < q.z1 - 2; z += 3) k.box([mid[0], h + 0.25, z], [q.w - 4, 0.5, 1.6], shade(theme.grass, rng.range(0.75, 0.95)), { m: 'leaf' });
      claim({ x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1 });
      break;
    }
    case 'pagoda': {
      k.at(mid[0], h, mid[1], 0, kk => landmark(kk, theme, rng, 'pagoda', 7));
      for (const s of [-1, 1]) k.at(mid[0] + s * 7, h, mid[1] + 8, 0, kk => stoneLantern(kk, theme));
      claim({ x0: mid[0] - 8, z0: mid[1] - 8, x1: mid[0] + 8, z1: mid[1] + 8 });
      break;
    }
    case 'beach': {
      // sand over the corner, parasols and loungers
      k.box([mid[0], h + 0.03, mid[1]], [q.w, 0.05, q.d], '#e6d3a0').pat = 0;
      for (let i = 0; i < 6; i++) {
        const x = q.x0 + 4 + rng.range(0, q.w - 8), z = q.z0 + 4 + rng.range(0, q.d - 8);
        k.cyl([x, h + 1.2, z], [0.08, 2.4, 0.08], '#e8e8e8');
        k.part('cone', [x, h + 2.5, z], [2.6, 0.7, 2.6], rng.pick(['#e05040', '#3a8ad0', '#f0c040', '#40a070']), { seg: 10 });
        k.box([x + 1.2, h + 0.25, z], [0.7, 0.2, 1.8], '#f4f0e6');
      }
      claim({ x0: q.x0, z0: q.z0, x1: q.x1, z1: q.z1 });
      break;
    }
    case 'piers': case 'rocks': {
      // on the edges that face the water: piers out over it (harbour) or rocks (cape), boats moored
      const edges = [];
      const { x0, z0, x1, z1 } = A.rect;
      for (const [side, p, u] of [['s', [A.cx + 14, z1], [0, 1]], ['n', [A.cx - 14, z0], [0, -1]], ['e', [x1, A.cz + 14], [1, 0]], ['w', [x0, A.cz - 14], [-1, 0]]]) if (!A.gates[side]) edges.push({ side, p, u });
      for (const e of edges.slice(0, 2)) {
        if (own === 'piers') {
          const len = 16;
          k.floor([e.p[0] + e.u[0] * (len / 2), h - 0.2, e.p[1] + e.u[1] * (len / 2)], e.u[0] ? [len, 0.4, 3.2] : [3.2, 0.4, len], theme.wood || '#7a5a3a');
          for (let t = 2; t < len; t += 3) for (const s of [-1, 1]) k.cyl([e.p[0] + e.u[0] * t + (e.u[0] ? 0 : s * 1.5), h - 1.2, e.p[1] + e.u[1] * t + (e.u[1] ? 0 : s * 1.5)], [0.3, 2.2, 0.3], shade(theme.wood || '#7a5a3a', 0.7), { seg: 8 });
          // a boat beside it
          const bx = e.p[0] + e.u[0] * 10 + (e.u[0] ? 0 : 4), bz = e.p[1] + e.u[1] * 10 + (e.u[1] ? 0 : 4);
          k.box([bx, 0.3, bz], e.u[0] ? [6, 1.0, 2.2] : [2.2, 1.0, 6], rng.pick(['#f0ece4', '#c84a3a', '#3a6a9a']));
          k.box([bx, 1.0, bz], [1.6, 1.0, 1.6], '#e8e4dc');
        } else for (let i = 0; i < 5; i++) k.at(e.p[0] + e.u[0] * rng.range(2, 8) + (e.u[0] ? 0 : rng.range(-12, 12)), WATER_TOP, e.p[1] + e.u[1] * rng.range(2, 8) + (e.u[1] ? 0 : rng.range(-12, 12)), 0, kk => rockLump(kk, theme, rng, rng.range(2, 4), rng.range(1, 2.4), rng.range(2, 4)));
      }
      // crates on the quay
      for (let i = 0; i < 4; i++) { const x = A.cx + rng.range(-20, 20), z = A.cz + rng.pick([-1, 1]) * rng.range(9, 12); const r = { x0: x - 1, z0: z - 1, x1: x + 1, z1: z + 1 }; if (taken.every(t => !hits(r, t))) { k.at(x, h, z, 0, kk => (i % 2 ? crate(kk, theme, rng, 1.2) : barrel(kk, theme, rng))); taken.push(r); } }
      break;
    }
    case 'walls': {
      // low stone walls round the castle's corner, open towards the streets
      const b = Q.find(qq => qq.used) || Q[0];
      const c = shade(theme.wall[1] || '#8a8070', 0.85);
      if (b.sz > 0) k.solid([(b.x0 + b.x1) / 2, h + 0.6, b.z0 - 0.4], [b.w, 1.2, 0.8], c); else k.solid([(b.x0 + b.x1) / 2, h + 0.6, b.z1 + 0.4], [b.w, 1.2, 0.8], c);
      if (b.sx > 0) k.solid([b.x0 - 0.4, h + 0.6, (b.z0 + b.z1) / 2], [0.8, 1.2, b.d], c); else k.solid([b.x1 + 0.4, h + 0.6, (b.z0 + b.z1) / 2], [0.8, 1.2, b.d], c);
      break;
    }
    case 'torii': {
      // gates over the street towards the shrine, stone lanterns along it
      const b = Q.find(qq => qq.used);
      const toward = b ? (b.sz > 0 ? -1 : 1) : 1;
      // (the course's platforms run above the streets: there no gates over them, only the lanterns)
      if (mode !== 'athletic') for (let i = 0; i < 3; i++) k.at(A.cx, h, A.cz + toward * (12 + i * 7), 0, kk => torii(kk, theme, SW + 1));
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.at(A.cx + s * (SW / 2 + 0.9), h, A.cz + toward * (10 + i * 6), 0, kk => stoneLantern(kk, theme));
      break;
    }
    case 'fountain': for (const [dx, dz] of [[13, -13], [-13, 13], [-13, -13], [13, 13]]) if (put(A.cx + dx, A.cz + dz, 4.5, () => k.at(A.cx + dx, h, A.cz + dz, 0, kk => statueFountain(kk, theme)))) break; break;
    case 'banners': for (let t = -20; t <= 20; t += 10) if (Math.abs(t) > 8) k.at(A.cx - SW / 2 - 0.5, h, A.cz + t, 0, kk => banner(kk, rng.pick(theme.accent || ['#c83a2e']), 3.2)); break;
    case 'stalls': break;
    case 'steam': for (let i = 0; i < 4; i++) k.part('sphere', [A.cx + rng.range(-20, 20), h + 4 + rng.range(0, 3), A.cz + rng.range(-20, 20)], [3, 2, 3], '#f4f4f4', { m: 'cloud', shadow: false }); break;
    case 'cars': for (let i = 0; i < 5; i++) { const x = A.cx + SW / 2 + 3 + i * 3, z = A.cz + SW / 2 + 3; const r = { x0: x - 1.2, z0: z - 2.4, x1: x + 1.2, z1: z + 2.4 }; if (taken.every(t => !hits(r, t))) { k.at(x, h, z, Math.PI / 2, kk => parkedCar(kk, theme, rng)); taken.push(r); } } break;
    case 'masts': for (let i = 0; i < 3; i++) { const x = A.cx + rng.range(-25, 25), z = A.cz + rng.pick([-1, 1]) * rng.range(28, 33); put(x, z, 0.8, () => { k.cyl([x, h + 5, z], [0.3, 10, 0.3], theme.metal); k.part('sphere', [x, h + 10.4, z], [1, 1, 1], theme.glow || '#e05050', { m: 'glow' }); }); } break;
    case 'view': for (const s of [-1, 1]) put(A.cx + s * 10, A.cz + 10, 1.4, () => k.at(A.cx + s * 10, h, A.cz + 10, Math.PI, kk => bench(kk, theme))); break;
    case 'yard_crates': for (let i = 0; i < 3; i++) { const x = A.cx + rng.range(-25, 25), z = A.cz + rng.pick([-1, 1]) * rng.range(9, 11); const r = { x0: x - 3, z0: z - 1.5, x1: x + 3, z1: z + 1.5 }; if (taken.every(t => !hits(r, t))) { k.at(x, h, z, 0, kk => containers(kk, theme, rng)); taken.push(r); } } break;
    default: break;
  }
  void tieredFountain;
}
const WATER_TOP = 0;

// the rooms every build of a kind has, on its ground floor (buildingRules.js mustRooms, or the spine kinds' must list)
function mustRoomsFound(kind, b) {
  const R = BUILDING_RULES[kind];
  const must = R?.mustRooms || (R?.must || []).map(x => x.name);
  const names = (b.floorGraph?.rooms || []).map(m => m.name);
  // (a corridor building's must rooms downstairs, by its door; a house's bedroom may be upstairs: 「2階の寝室」)
  const upOk = !R?.must;
  const found = must.filter(nm => names.some(x => x === nm || x.startsWith(nm) || (upOk && x.endsWith(`の${nm}`)))).length;
  // the pairs the rules join by a door (台所 and 食堂, 工房 and 売り場)
  const pairs = b.floorGraph?.doorPairs || [];
  const links = (R?.mustLinks || []).filter(([u, v]) => pairs.some(([a, c]) => (names[a] === u && names[c] === v) || (names[a] === v && names[c] === u))).length;
  return { found: found + links, of: must.length + (R?.mustLinks?.length || 0) };
}
