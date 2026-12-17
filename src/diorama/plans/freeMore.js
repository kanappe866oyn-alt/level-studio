// More free-mode skeletons (places to wander):
//   hill    — 段々の丘の町: four terraces rising to the landmark, two stairs per step so you can go up one way and down another
//   lake    — 湖を囲む町: a promenade around a lake, the landmark on an island reached by two bridges
//   oldtown — 旧市街の広場めぐり: a grid of streets lined with houses, three plazas, the landmark in the main square
import { pickVary } from '../rng.js';
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { stairs, building, landmark, lamp, tree, bench, planter, marketStall, archBridge, crate, barrel, banner, shade } from '../kit.js';
import { envOf } from './fps.js';
import { createTown, emitHouses, scatterProps } from './townFill.js';

const W = 72, D = 52;

export function island(map, exponent = 6) {
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const x = map.cx(i), z = map.cz(j);
    const e = Math.abs(x / (W / 2)) ** exponent + Math.abs(z / (D / 2)) ** exponent;
    const n = Math.sin(x * 0.7 + z * 0.3) * 0.05 + Math.sin(z * 0.9 - x * 0.2) * 0.04;
    if (e < 0.93 + n) map.set(i, j, { h: 0, s: 'ground' });
  }
}
export function helpers(map) {
  const dry = (x, z, h = 0, r = 0.8) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => { const c = map.get(map.ci(x + dx), map.cj(z + dz)); return c && c.s !== 'water' && c.s !== 'goo' && Math.abs(c.h - h) < 0.01; });
  const place = (k, x, h, z, ry, fn, r) => { if (dry(x, z, h, r)) { k.at(x, h, z, ry, fn); return true; } return false; };
  const open = (x, z, r) => map.circle(x, z, r, c => c && { ...c, noRail: true });
  return { dry, place, open };
}
export function gate(k, theme, x, z, ry) {
  k.at(x, 0, z, ry, kk => {
    for (const s of [-1, 1]) { kk.solid([s * 2.4, 2.2, 0], [1.2, 4.4, 1.2], theme.wall[0]); kk.box([s * 2.4, 4.6, 0], [1.5, 0.4, 1.5], shade(theme.wall[0], 0.85)); kk.at(s * 2.4, 0, 0.9, 0, k3 => lamp(k3, theme)); }
    kk.part('arch', [0, 4.3, 0], [6, 1.6, 1.2], shade(theme.wall[0], 0.95));
    kk.box([0, 5.4, 0], [6.4, 0.5, 1.4], theme.roof[0]);
    kk.box([0, 4.5, 0.62], [2.6, 0.6, 0.08], theme.accent[0]);
  });
}
// a row of houses along x (facing +z), skipping blocked x ranges
function houseRow(k, theme, rng, { x0, x1, z, h, skip = [], depth = 5, walls }) {
  let x = x0;
  let n = 0;
  while (x < x1 - 3.5) {
    const w = rng.pick([3.8, 4.4, 5]);
    const cxm = x + w / 2;
    if (skip.some(([a, b]) => cxm + w / 2 > a && cxm - w / 2 < b) || x + w > x1) { x += 1; continue; }
    k.at(cxm, h, z, 0, kk => {
      building(kk, theme, rng, { w, d: depth, floors: rng.pick([2, 2, 3]), awning: rng.chance(0.4), wall: walls ? walls[n % walls.length] : undefined });
      if (rng.chance(0.35)) kk.at(0, 3.4, depth / 2 + 0.06, 0, k3 => banner(k3, rng.pick(theme.accent), 1.4));
    });
    x += w + 0.05; n++;
  }
}

// ---------------------------------------------------------------------------------------------------------------
export function planHillTown(stage, { rng: layoutRng, vary = 0 } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = new TileMap(W, D);
  island(map);
  const STEP = 2.4;
  // where each step is (the terrace depths change from map to map)
  const e0 = 10 + pickVary(lr, [-2, 0, 2], vary), e1 = -2 + pickVary(lr, [-2, 0, 2], vary, vary + 1), e2 = -14 + pickVary(lr, [-2, 0], vary, (vary >> 1) & 1);
  const levels = [{ z0: e0, z1: 26 }, { z0: e1, z1: e0 }, { z0: e2, z1: e1 }, { z0: -26, z1: e2 }];
  levels.forEach((L, i) => map.rect(-36, L.z0, 36, L.z1, c => c && { h: i * STEP, s: i === 0 ? 'plaza' : 'path', ...(i ? { wall: theme.wallDark } : {}) }));
  const { place, open } = helpers(map);
  // two stairs on each step, at shifting places: up one side, down the other
  const edges = [e0, e1, e2];
  const stairX = edges.map((_, i) => {
    const a = [-18, -10, -22][i] + lr.int(-3, 3), b = [14, 22, 10][i] + lr.int(-3, 3);
    return [a, b];
  });
  const run = STEP / 0.3 * 0.4;
  edges.forEach((ez, i) => stairX[i].forEach(x => open(x, ez - 1, 1.9)));
  stage.piece('段々の地形', 'terrain', k => { emitTerrain(k, map, theme, { baseY: -2.4 }); emitSkirt(k, map, theme, rng, { baseY: -2.4 }); }, { label: '段々の地形', env: envOf(theme, 'free') });
  stage.piece('入口の門', 'entrance', k => { gate(k, theme, 0, 23.5, 0); k.marker('spawn', [0, 0, 20.5], '丘のふもとの広場'); }, { label: '入口の門' });
  stage.piece('段をつなぐ階段', 'route', k => {
    edges.forEach((ez, i) => stairX[i].forEach(x => k.at(x, i * STEP, ez + run, 0, kk => stairs(kk, { width: 3, rise: STEP, run, color: theme.path, side: theme.wallDark, railColor: theme.trim }))));
  }, { label: '段をつなぐ階段' });
  // houses against the retaining wall at the back of each terrace, avoiding the stair landings
  levels.slice(0, 3).forEach((L, i) => {
    stage.piece(`${i + 1}段目の家並み`, 'district', k => {
      const skip = [...(stairX[i] || []).map(x => [x - 3, x + 3]), ...(i > 0 ? stairX[i - 1].map(x => [x - 3, x + 3]) : [])];
      houseRow(k, theme, rng, { x0: -33, x1: 33, z: L.z0 + 3.0, h: i * STEP, skip: [...skip, [-5.5, 5.5]], walls: rng.shuffle(theme.wall) });
      const landings = i > 0 ? stairX[i - 1] : [];
      for (let x = -28; x <= 28; x += 9) if (landings.every(sx => Math.abs(sx - x) > 3.5)) place(k, x + rng.range(-1, 1), i * STEP, L.z1 - 1.4, 0, kk => (rng.chance(0.5) ? lamp(kk, theme) : planter(kk, theme, rng, 1.8, 0.9)));
    }, { label: `${i + 1}段目の家並み` });
  });
  // the top terrace: landmark, garden and a lookout bench row
  const top = 3 * STEP;
  let lmTop = 20;
  stage.piece('丘の上の主役', 'landmark', k => k.at(0, top, (e2 - 26) / 2 - 1, 0, kk => { lmTop = landmark(kk, theme, rng, theme.landmark, 6).top; }), { label: '丘の上の主役' });
  stage.piece('丘の上の庭', 'district', k => {
    for (const [x, z] of [[-14, e2 - 5], [-24, e2 - 7], [14, e2 - 5], [24, e2 - 8], [-8, -24], [8, -24]]) place(k, x, top, z, 0, kk => tree(kk, theme, rng, theme.tree === 'round' ? rng.pick(['round', 'cypress']) : theme.tree, 0.9));
    for (const x of [-16, -6, 6, 16]) place(k, x, top, e2 - 1.2, Math.PI, kk => bench(kk, theme));
    k.marker('goal', [9, top, e2 - 3], '丘の上の見晴らし');
  }, { label: '丘の上の庭' });
  stage.piece('ふもとの広場', 'plaza', k => {
    k.cyl([0, 0.03, 16], [9, 0.04, 9], theme.trim, { seg: 32 });
    k.at(0, 0, 16, 0, kk => { kk.cyl([0, 0.4, 0], [3.4, 0.8, 3.4], theme.trim, { seg: 20 }); kk.cyl([0, 0.72, 0], [3, 0.1, 3], theme.water, { m: 'water' }); kk.cyl([0, 1.4, 0], [0.6, 1.8, 0.6], theme.trim); kk.collider([0, 0.5, 0], [3, 1, 3], false); });
    for (const [x, z] of [[-12, 19.5], [12, 19.5], [-22, 20], [22, 20]]) place(k, x, 0, z, Math.PI / 2, kk => marketStall(kk, theme, rng));
  }, { label: 'ふもとの広場' });
  const stairPts = edges.flatMap((ez, i) => stairX[i].map(x => ({ id: `stair${i}_${x}`, p: [x, i * STEP + 1, ez + run / 2] })));
  // more houses: along both sides of the foot plaza and on the open parts of each terrace, the view up the middle kept
  {
    const lmZ = (e2 - 26) / 2 - 1;
    const town = createTown(stage, map, {
      keep: [[0, 20.5, 5], [0, STEP + 0, e0 - 2, 3], [0, e0 - 2, 3.5], [0, e1 - 2, 3.5], [9, e2 - 3, 4]].map(p => p.length === 4 ? [p[0], p[2], p[3]] : p),
      views: [{ ax: 0, az: 20.5, bx: 0, bz: lmZ, t: 1, r: 4.5 }],
    });
    const toMiddle = x => Math.atan2(-x, 0) || 0;
    town.fill(-34, e0 + 1, 34, 25, { h: 0, max: 6, face: toMiddle, floors: [2, 2, 3] });
    levels.slice(1, 3).forEach((L, i) => town.fill(-34, L.z0 + 1, 34, L.z1 - 1, { h: (i + 1) * STEP, max: 3, face: () => 0, floors: [2] }));
    emitHouses(stage, town);
    scatterProps(stage, town, 'ふもとの屋台と花', { x0: -30, z0: e0 + 2, x1: 30, z1: 24, h: 0, max: 6, kinds: ['stall', 'planter', 'crates', 'bench'] });
  }
  return {
    map,
    anchors: { spawn: [0, 0, 20.5], goal: [9, top, e2 - 3], landmarkTop: [0, top + lmTop - 0.5, (e2 - 26) / 2 - 1] },
    districts: [
      { id: 'foot', name: 'ふもとの広場', p: [0, 0, 20.5] },
      { id: 'l1', name: '2段目の通り', p: [0, STEP, e0 - 2] },
      { id: 'l2', name: '3段目の通り', p: [0, 2 * STEP, e1 - 2] },
      { id: 'top', name: '丘の上の見晴らし', p: [9, top, e2 - 3] },
    ],
    bridges: stairPts,
    loopLabel: '階段',
    story: `丘のふもとの広場から、家並みの並ぶ段を階段で登り、頂上の${theme.landmark === 'clocktower' ? '時計塔' : '主役'}と見晴らしの庭へ。各段に階段が2か所ずつあり、片方で登ってもう片方で下りる回り道ができます。どの段からも頂上の目印が見え、上へ行くほど町全体を見渡せます。`,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// (2026-12-10, docs chapter 72) two ways round the lake: 'middle' (the lake in the middle, the lookout east, the garden
// south-west: the old one) and 'corner' (the lake to the north-east, the south-west a raised lookout hill with houses,
// the garden south-east). Before,
// every build of a lake sentence was the middle one and E (compare with the stages made before) never found one less
// alike than 84-92 % (its other builds with a press number are assembled skeletons, which lose the sentence's 「小さな」).
const LAKE_WAYS = {
  middle: { lx: 0, lz: 0, look: { x0: 24, x1: 36, z0: -8, z1: 8, cx: 30, cz: 0, side: 1, h: 1.8 }, garden: { x0: -32, x1: -14, z0: 6, z1: 20, bench: [[-12, 12, 0.5], [-20, 4, 0]], planter: [[-26, 2], [-16, 18]], name: '南西の庭園', at: [-14, 0, 8] }, dockHouse: [22, -17], crates: [[17, -15], [19, -14]], barrel: [15.5, -18], lookName: '東の見晴らし台' },
  north: { lx: -6, lz: 3, look: { x0: -18, x1: 20, z0: -26, z1: -16, cx: 2, cz: -21, side: -1, h: 3, houses: true, twoStairs: true }, garden: { x0: 14, x1: 32, z0: 8, z1: 22, bench: [[12, 16, -0.5], [20, 8, 0]], planter: [[28, 10], [16, 22]], name: '南東の庭園', at: [16, 0, 12] }, dockHouse: [28, -9], crates: [[23, -13], [25, -13]], barrel: [30, -15], lookName: '北の高台' },
  corner: { lx: 14, lz: -6, look: { x0: -36, x1: -8, z0: 5, z1: 26, cx: -24, cz: 14, side: -1, h: 3, houses: true }, garden: { x0: 14, x1: 32, z0: 12, z1: 22, bench: [[12, 16, -0.5], [20, 10, 0]], planter: [[28, 12], [16, 22]], name: '南東の庭園', at: [16, 0, 14] }, dockHouse: [31, -13], crates: [[22, -23], [24, -23]], barrel: [20, -24], lookName: '西の見晴らしの丘' },
};
// (the way is drawn from the seed, half and half, on a stream of its own so the layout's other draws stay as they were;
// a press takes the other one)
// ('north', 2026-12-10: a third way, the north a raised terrace with houses and the lake a little south, as with two
// ways every lake build was still at least 80 % alike one of them once both were made)
export const LAKE_WAY_NAMES = ['middle', 'corner', 'north'];
export const lakeWayOf = (vary = 0, draw = 0) => LAKE_WAY_NAMES[(Math.floor(draw * 3) + vary) % 3];
export function planLakeTown(stage, { rng: layoutRng, vary = 0, text = '' } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  let way = lakeWayOf(vary, stage.streamFor ? stage.streamFor('湖の回り方').next() : 0);
  // ('corner' has its hill by the gate and no far end: a sentence asking for a shortcut 「奥まで行くと近道」 takes the north)
  if (/近道|ショートカット/.test(text)) way = 'north';
  const P = LAKE_WAYS[way], LK = P.look, G = P.garden;
  const townLook = (stage.streamFor ? stage.streamFor('湖の町並み') : lr).pick([
    { ring: 6, outer: 3, floors: [1], name: '開けた湖畔' },
    { ring: 12, outer: 10, floors: [1, 2], name: '湖畔の家並み' },
    { ring: 18, outer: 5, floors: [2, 3], name: '湖を囲む宿場' },
    { ring: 4, outer: 16, floors: [1, 2], name: '岸の奥へ広がる村' },
  ]);
  const map = new TileMap(W, D);
  island(map);
  const liquid = theme.hazardLiquid ? 'goo' : 'water';
  const L = { x: P.lx + lr.int(-4, 4) + (vary ? [0, 5, -5, 3, -3][vary % 5] * (way === 'corner' ? 0.4 : 1) : 0), z: P.lz + pickVary(lr, [-3, -2, -1], vary), r: 13 };
  map.circle(L.x, L.z, L.r + 3, c => c && { h: 0, s: 'path' });
  map.circle(L.x, L.z, L.r, { h: -1.0, s: liquid, depth: 0.8 }, c => !!c);
  // A complete walking ring must remain around broad landmarks and their
  // entrance props, whichever bridge is closed by the loop inspection.
  map.circle(L.x, L.z, 7.5, { h: 0.5, s: 'plaza' }, c => !!c);
  map.rect(LK.x0, LK.z0, LK.x1, LK.z1, c => c && { h: LK.h, s: 'plaza', wall: theme.wallDark });
  const { place, open } = helpers(map);
  const bridges = [
    { id: 'south', x: L.x, z: L.z + 10.8, ry: 0, len: 8.8 },
    { id: 'east', x: L.x + 10.8, z: L.z, ry: Math.PI / 2, len: 8.8 },
  ];
  for (const b of bridges) for (const s of [-1, 1]) open(b.x + Math.sin(b.ry) * s * 5.1, b.z + Math.cos(b.ry) * s * 5.1, 2.6);
  for (const b of bridges) open(b.x-Math.sin(b.ry)*2,b.z-Math.cos(b.ry)*2,2.2);
  // The shore rim follows 2 m terrain cells, rather than the bridge end.
  // Clear that crossing itself even when the lake centre shifts between cells.
  for (const b of bridges) open(b.x+Math.sin(b.ry)*2.2,b.z+Math.cos(b.ry)*2.2,3);
  const lookEdge = LK.side > 0 ? LK.x0 : LK.x1;
  open(lookEdge, LK.cz, 1.6);
  // ('north': stairs at both ends of the long terrace, so the lookout is a way round and not a dead end: a shortcut
  // asked for in the sentence finds its door there)
  const backEdge = LK.side > 0 ? LK.x1 : LK.x0;
  if (LK.twoStairs) open(backEdge, LK.cz, 1.6);
  // A return from the far terrace crosses its south face, rather than
  // relying on accidental gaps between the seeded houses and lamps.
  const returnX=Math.max(L.x+15.5,6),returnFace=map.cellBounds(LK.x0,LK.z0,LK.x1,LK.z1).z1;
  const returnLanding=way==='north'&&/近道|ショートカット/.test(text)?[returnX,LK.h,returnFace-.5]:null;
  if(returnLanding)open(returnX,returnFace,3);
  stage.piece('湖と岸辺', 'terrain', k => { emitTerrain(k, map, theme, { baseY: -2.4 }); emitSkirt(k, map, theme, rng, { baseY: -2.4 }); }, { label: '湖と岸辺', env: envOf(theme, 'free') });
  stage.piece('入口の門', 'entrance', k => { gate(k, theme, -2, 23.5, 0); k.marker('spawn', [-2, 0, 20.5], '湖へ下りる入口'); }, { label: '入口の門' });
  bridges.forEach((b, i) => stage.piece(`湖の橋${i + 1}`, 'bridge', k => k.at(b.x, 0, b.z, b.ry, kk => archBridge(kk, theme, { len: b.len, width: 3, deckY: 0.05 })), { label: `湖の橋${i + 1}` }));
  // the long buildings of the stage-2 worlds (the school, the manor) fit the island only smaller (else a bridge loop closes)
  stage.piece('湖の島の主役', 'landmark', k => {
    k.at(L.x-1.2,.5,L.z-1.2,theme.landmark==='temple'?Math.PI:0,kk=>landmark(kk,theme,rng,theme.landmark,['school','manor','ferris_wheel','temple'].includes(theme.landmark)?4:5.5));
    // The temple includes a detached bell tower; its constant-size annex is
    // wider than the hall's size argument. Fit the complete solid footprint.
    if(theme.landmark==='temple'){
      const cs=k.colliders,minX=Math.min(...cs.map(c=>c.p[0]-c.s[0]/2)),maxX=Math.max(...cs.map(c=>c.p[0]+c.s[0]/2)),minZ=Math.min(...cs.map(c=>c.p[2]-c.s[2]/2)),maxZ=Math.max(...cs.map(c=>c.p[2]+c.s[2]/2));
      const f=Math.min(1,8/(maxX-minX),8/(maxZ-minZ)),cx=(minX+maxX)/2,cz=(minZ+maxZ)/2;
      for(const p of [...k.parts,...cs]){p.p[0]=L.x+(p.p[0]-cx)*f;p.p[2]=L.z+(p.p[2]-cz)*f;p.s[0]*=f;p.s[2]*=f;}
    }
  }, { label: '湖の島の主役' });
  stage.piece('北西の市場', 'district', k => {
    let z = -18, n = 0;
    const walls = rng.shuffle(theme.wall);
    while (z < 2) { const w = rng.pick([4.2, 4.8, 5.4]); k.at(-31, 0, z + w / 2, Math.PI / 2, kk => building(kk, theme, rng, { w, d: 6, floors: rng.pick([2, 3]), awning: true, wall: walls[n++ % walls.length] })); z += w + 0.05; }
    for (const z2 of [-18, -10, -2]) place(k, -24, 0, z2, Math.PI / 2, kk => marketStall(kk, theme, rng));
  }, { label: '北西の市場' });
  stage.piece('北東の船着き場', 'district', k => {
    const sx = L.x + 9.4, sz = L.z - 9.4;
    k.at(sx, 0, sz, 3 * Math.PI / 4, kk => {
      for (let i = 0; i < 4; i++) kk.floor([0, -0.15, -i * 1.6 - 0.2], [2.4, 0.3, 1.62], i % 2 ? theme.wood : shade(theme.wood, 1.1));
      kk.floor([0, -0.15, 1.2], [2.4, 0.3, 2.4], shade(theme.wood, 0.9));
      kk.at(2.4, -1.0, -3.6, 0.2, k3 => { k3.box([0, 0.5, 0], [2.2, 1.1, 4.4], theme.wood); k3.box([0, 1.1, 0], [1.9, 0.1, 4], shade(theme.wood, 1.25)); k3.cyl([0, 3.2, 0], [0.14, 4.4, 0.14], shade(theme.wood, 0.7)); k3.part('wedge', [0, 3.4, 0.5], [0.08, 3.4, 2.2], '#f4efe2'); k3.collider([0, 0.6, 0], [2.2, 1.2, 4.4], false); });
    });
    k.at(P.dockHouse[0], 0, P.dockHouse[1], -Math.PI / 2, kk => building(kk, theme, rng, { w: 6, d: 5, floors: 1 }));
    for (const [x, z] of P.crates) place(k, x, 0, z, 0, kk => crate(kk, theme, rng, 1));
    place(k, P.barrel[0], 0, P.barrel[1], 0, kk => barrel(kk, theme, rng));
  }, { label: '北東の船着き場' });
  stage.piece(G.name, 'district', k => {
    const used = [];
    for (let i = 0; i < 40 && used.length < 9; i++) {
      const x = G.x0 + rng.range(0, G.x1 - G.x0), z = G.z0 + rng.range(0, G.z1 - G.z0);
      if (used.some(([ux, uz]) => Math.hypot(ux - x, uz - z) < 5)) continue;
      if (place(k, x, 0, z, 0, kk => tree(kk, theme, rng, theme.tree), 1.2)) used.push([x, z]);
    }
    for (const [x, z, ry] of G.bench) place(k, x, 0, z, ry, kk => bench(kk, theme));
    for (const [x, z] of G.planter) place(k, x, 0, z, 0, kk => planter(kk, theme, rng, 2, 1.2));
  }, { label: G.name });
  const goal = [LK.cx - 3 * LK.side, LK.h, LK.cz + 3];
  stage.piece(P.lookName, 'district', k => {
    k.at(lookEdge - LK.side * LK.h * 0.4 / 0.3 * 1, 0, LK.cz, -LK.side * Math.PI / 2, kk => stairs(kk, { width: 3, rise: LK.h, run: LK.h / 0.3 * 0.4, color: theme.path, nosing: theme.trim }));
    if (LK.twoStairs) k.at(backEdge + LK.side * LK.h * 0.4 / 0.3, 0, LK.cz, LK.side * Math.PI / 2, kk => stairs(kk, { width: 3, rise: LK.h, run: LK.h / 0.3 * 0.4, color: theme.path, nosing: theme.trim }));
    k.at(LK.cx, LK.h, LK.cz, 0, kk => { for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) kk.solid([x, 1.4, z], [0.35, 2.8, 0.35], theme.trim); for (let i = -2; i <= 2; i++) kk.box([i, 2.9, 0], [0.18, 0.2, 4.8], theme.wood); kk.at(0, 0, 0, Math.PI / 2, k3 => bench(k3, theme)); });
    k.marker('goal', goal, P.lookName);
  }, { label: P.lookName });
  stage.piece('岸辺の街灯', 'dressing', k => {
    const ends = bridges.flatMap(b => [-1, 1].map(s => [b.x + Math.sin(b.ry) * s * 5.2, b.z + Math.cos(b.ry) * s * 5.2]));
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 + 0.2, x = L.x + Math.cos(a) * (L.r + 1.6), z = L.z + Math.sin(a) * (L.r + 1.6);
      if (ends.some(([ex, ez]) => Math.hypot(ex - x, ez - z) < 4)) continue; // keep the bridge ends clear
      place(k, x, 0, z, 0, kk => lamp(kk, theme));
    }
  }, { label: '岸辺の街灯' });
  // a ring of houses facing the lake round the promenade, then houses and stalls on the open shore
  // (the dock's point on the shore off the pier's end: 17.7 m out from the lake's middle, past the promenade)
  const dockAt = way === 'middle' ? [17, 0, -12] : [L.x + 12.5, 0, L.z - 12.5];
  {
    const town = createTown(stage, map, {
      keep: [[-2, 20.5, 5], [-20, -14, 3.5], [dockAt[0], dockAt[2], 3.5], [G.at[0], G.at[2], 3.5], [L.x, L.z, L.r + 2.4],...(returnLanding?[[returnX,returnFace-1,4]]:[])],
      views: [{ ax: -2, az: 20.5, bx: L.x, bz: L.z, t: 0.7, r: 3 }],
    });
    town.ring(L.x, L.z, L.r + 3.4, { max: townLook.ring, floors: townLook.floors });
    town.fill(-34, -24, 34, 24, { max: townLook.outer, floors: townLook.floors, face: (x, z) => Math.atan2(L.x - x, L.z - z) });
    // ('corner': houses on the raised lookout hill too, facing the lake)
    if (LK.houses) town.fill(LK.x0 + 2, LK.z0 + 1, LK.x1 - 2, LK.z1 - 2, { h: LK.h, max: 5, face: (x, z) => Math.atan2(L.x - x, L.z - z), floors: [2] });
    emitHouses(stage, town);
    scatterProps(stage, town, '岸辺の屋台と花', { x0: -32, z0: -22, x1: 32, z1: 22, max: 10, kinds: ['stall', 'planter', 'bench', 'crates', 'tree'], face: (x, z) => Math.atan2(L.x - x, L.z - z) });
  }
  const where = `北西の市場、北東の船着き場、${G.name}、${P.lookName}`;
  return {
    map,
    anchors: { spawn: [-2, 0, 20.5], goal, landmarkTop: [L.x, 20, L.z] },
    districts: [
      { id: 'gate', name: '入口', p: [-2, 0, 20.5] },
      { id: 'market', name: '北西の市場', p: [-20, 0, -14] },
      { id: 'island', name: '湖の島', p: [L.x + 3.6, 0.5, L.z + 3.6] },
      { id: 'dock', name: '北東の船着き場', p: dockAt },
      { id: 'garden', name: G.name, p: G.at },
      { id: 'lookout', name: P.lookName, p: goal },
    ],
    bridges: bridges.map(b => ({ id: b.id, p: [b.x, 0.5, b.z] })),
    ...(returnLanding?{bridgeHints:[{a:returnLanding,b:[returnX,0,returnFace+9]}]}:{}),
    lakeWay: way,
    settlement: townLook.name,
    story: `湖をぐるりと囲む遊歩道の町。入口から湖畔に出ると、湖の島に建つ${theme.landmark === 'clocktower' ? '時計塔' : '主役'}が${way === 'corner' ? '右手の奥' : '正面'}に見えます。${where}を巡り、2本の橋のどちらからでも島へ渡れます。`,
  };
}

// ---------------------------------------------------------------------------------------------------------------
export function planOldTown(stage, { rng: layoutRng } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = new TileMap(W, D);
  island(map, 8);
  const vx = [-20 + lr.int(-2, 2), 0, 20 + lr.int(-2, 2)];
  const hz = [-10 + lr.int(-1, 1), 6];
  const main = { x: 0, z: 6, r: lr.pick([8, 9]) };
  const smalls = [{ x: vx[0], z: hz[0], r: 5 }, { x: vx[2], z: hz[0], r: 5 }];
  for (const x of vx) map.rect(x - 3, -26, x + 3, 26, c => c && { h: 0, s: 'path' });
  for (const z of [...hz, 20]) map.rect(-36, z - 3, 36, z + 3, c => c && { h: 0, s: 'path' });
  // the upper town: everything behind the back street sits one storey higher, with stairs at each street
  const UP = 1.8, upZ = hz[0] - 3, run = UP / 0.3 * 0.4;
  map.rect(-36, -26, 36, upZ, c => c && { ...c, h: UP, wall: theme.wallDark });
  for (const p of [main, ...smalls]) map.circle(p.x, p.z, p.r, c => c && { ...c, s: 'plaza' });
  const { place, open } = helpers(map);
  for (const x of vx) open(x, upZ - 1, 2.8);
  stage.piece('旧市街の石畳', 'terrain', k => { emitTerrain(k, map, theme, { baseY: -2.4 }); emitSkirt(k, map, theme, rng, { baseY: -2.4 }); }, { label: '旧市街の石畳', env: envOf(theme, 'free') });
  stage.piece('入口の門', 'entrance', k => { gate(k, theme, 0, 23.6, 0); k.marker('spawn', [0, 0, 20.5], '旧市街の入口'); }, { label: '入口の門' });
  stage.piece('上の町への階段', 'route', k => {
    // (2026-12-08, docs chapter 65) the stairs end at the upper town's real face (its whole 2 m cells reach past upZ):
    // ending at upZ left the face 0.9 m above the third step, where the test play's walker stopped
    const face = map.cellBounds(-36, -26, 36, upZ).z1;
    for (const x of vx) k.at(x, 0, face + run, 0, kk => stairs(kk, { width: 5, rise: UP, run, color: theme.path, side: theme.wallDark, railColor: theme.trim }));
  }, { label: '上の町への階段' });
  // blocks between the streets: houses facing the street on each side (gaps make alleys)
  const xs = [-36, ...vx.flatMap(x => [x - 3, x + 3]), 36];
  const zs = [-26, ...[...hz, 20].flatMap(z => [z - 3, z + 3]), 26];
  const inPlaza = (x, z, pad = 2.5) => [main, ...smalls].some(p => Math.hypot(p.x - x, p.z - z) < p.r + pad);
  let blockNo = 0;
  for (let bi = 0; bi < xs.length; bi += 2) for (let bj = 0; bj < zs.length - 2; bj += 2) {
    const x0 = xs[bi], x1 = xs[bi + 1], z0 = zs[bj], z1 = zs[bj + 1];
    const bh = z1 <= upZ + 0.01 ? UP : 0;
    if (x1 - x0 < 6 || z1 - z0 < 6) continue;
    blockNo++;
    stage.piece(`街区${blockNo}`, 'district', k => {
      const walls = rng.shuffle(theme.wall);
      let n = 0;
      // houses along the four sides, facing outward; only where the ground is dry and not in a plaza
      const side = (ax, az, bx, bz, ry) => {
        const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
        let t = 0.4;
        while (t < len - 3.6) {
          const w = rng.pick([3.8, 4.4, 5]);
          if (t + w > len - 0.2) break;
          const mx = ax + ux * (t + w / 2), mz = az + uz * (t + w / 2);
          // the centre of the house sits 2.6 m inside the block edge
          const nx = -uz, nz = ux;
          const hx = mx - nx * 2.6, hz2 = mz - nz * 2.6;
          if (!inPlaza(hx, hz2) && rng.next() > 0.12) {
            // Low domes need a lower surrounding skyline to remain a useful
            // direction marker from the raised back streets as well.
            place(k, hx, bh, hz2, ry, kk => building(kk, theme, rng, { w, d: 4.8, floors: rng.pick(['dome','temple'].includes(theme.landmark)?[1,2,2,2]:[2, 2, 3, 3]), awning: rng.chance(0.3), wall: walls[n++ % walls.length] }), 1.6);
          }
          t += w + 0.05;
        }
      };
      side(x0, z1, x1, z1, 0); // south side faces +z
      side(x1, z0, x0, z0, Math.PI); // north side faces -z
      if (z1 - z0 > 11) { side(x1, z1 - 5, x1, z0 + 5, Math.PI / 2); side(x0, z0 + 5, x0, z1 - 5, -Math.PI / 2); }
      if (x1 - x0 > 11 && z1 - z0 > 11) place(k, (x0 + x1) / 2, bh, (z0 + z1) / 2, 0, kk => tree(kk, theme, rng, theme.tree, 1.1), 1);
    }, { label: `街区${blockNo}` });
  }
  let lmTop = 20;
  const pedestal = theme.landmark === 'dome' ? 4 : 2;
  // New outdoor worlds may inherit a low turbine or another broad landmark.
  // Keep it above the old town's upper rows, without changing its footprint.
  const landmarkTheme=theme.outdoor?{...theme,landmarkScaleKind:theme.landmark,landmarkScale:{h:theme.landmarkScale?.h||1,v:Math.max(2.4,theme.landmarkScale?.v||1)}}:theme;
  stage.piece('大広場の主役', 'landmark', k => k.at(main.x, 0, main.z, 0, kk => { kk.solid([0, pedestal/2, 0], [10, pedestal, 10], shade(theme.trim, 0.9)); kk.box([0, pedestal+.05, 0], [10.4, 0.12, 10.4], theme.trim); kk.at(0, pedestal, 0, 0, k3 => { lmTop = pedestal + landmark(k3, landmarkTheme, rng, theme.landmark, 6.5).top; }); }), { label: '大広場の主役' });
  stage.piece('広場の噴水と市', 'plaza', k => {
    k.cyl([main.x, 0.03, main.z], [main.r * 2 - 1, 0.04, main.r * 2 - 1], theme.trim, { seg: 40 });
    smalls.forEach((p, i) => k.at(p.x, 0, p.z, 0, kk => {
      if (i === 0) { kk.cyl([0, 0.4, 0], [3, 0.8, 3], theme.trim, { seg: 18 }); kk.cyl([0, 0.72, 0], [2.6, 0.1, 2.6], theme.water, { m: 'water' }); kk.cyl([0, 1.3, 0], [0.5, 1.6, 0.5], theme.trim); kk.collider([0, 0.5, 0], [2.6, 1, 2.6], false); }
      else for (const [x, z, ry] of [[-2.2, 0, Math.PI / 2], [2.2, 0, -Math.PI / 2]]) kk.at(x, 0, z, ry, k3 => marketStall(k3, theme, rng));
    }));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.4; place(k, main.x + Math.cos(a) * (main.r - 1), 0, main.z + Math.sin(a) * (main.r - 1), 0, kk => (i % 2 ? lamp(kk, theme) : bench(kk, theme))); }
    k.marker('goal', [smalls[1].x, 0, smalls[1].z + 3.4], '東の市場の広場');
  }, { label: '広場の噴水と市' });
  // stalls / planters / benches along the streets. (No extra houses: the blocks already hide the landmark from
  // close to half the standing spots, and more houses pushed that under the check's 50 %.)
  {
    const town = createTown(stage, map, {
      keep: [[0, 20.5, 5], [main.x, main.z, main.r + 1], ...smalls.map(p => [p.x, p.z, p.r + 1]), [vx[1], -20, 3.5]],
      views: [{ ax: 0, az: 20.5, bx: main.x, bz: main.z, t: 1, r: 3.5 }],
    });
    scatterProps(stage, town, '通りの屋台と花', { x0: -32, z0: upZ + 1, x1: 32, z1: 24, h: 0, max: 12, gap: 2.6, kinds: ['stall', 'planter', 'bench', 'crates'] });
    scatterProps(stage, town, '上の町の屋台と花', { x0: -32, z0: -24, x1: 32, z1: upZ - 1, h: UP, max: 6, gap: 2.6, kinds: ['planter', 'stall', 'bench'] });
  }
  return {
    map,
    anchors: { spawn: [0, 0, 20.5], goal: [smalls[1].x, 0, smalls[1].z + 3.4], landmarkTop: [main.x, lmTop - 0.5, main.z] },
    minLevels: 2,
    districts: [
      { id: 'gate', name: '旧市街の入口', p: [0, 0, 20.5] },
      { id: 'main', name: '大広場', p: [main.x + main.r - 1.5, 0, main.z] },
      { id: 'west', name: '西の噴水広場', p: [smalls[0].x + 3.5, 0, smalls[0].z] },
      { id: 'east', name: '東の市場の広場', p: [smalls[1].x, 0, smalls[1].z + 3.4] },
      { id: 'back', name: '上の町の通り', p: [vx[1], UP, -20] },
    ],
    story: `石畳の通りが碁盤の目に走る旧市街。入口から大通りを進むと大広場に${theme.landmark === 'clocktower' ? '時計塔' : '主役'}がそびえ、路地を抜けると西の噴水広場、東の市場の広場に出ます。奥は一段高い「上の町」で、通りごとの階段で上り下りできます。通りは格子状につながっているので、どの道を選んでも一周でき、高い目印が家並みの上から方向を教えてくれます。`,
  };
}
