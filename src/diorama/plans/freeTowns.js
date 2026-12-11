// Four more free-mode skeletons (places to wander), each a different shape of town:
//   harbor  — 港町: the sea fills the front; a quay with jetties and boats, a breakwater and a pier that meet at the
//             lighthouse (either one gets you there), the town one storey up behind a sea wall, an upper street above
//   valley  — 谷間の村: a valley floor between two cliffs (the back one 9.6 m, the front one 4.8 m), a river from a
//             waterfall with three bridges, switchback stairs up both cliffs to the temple and the lookout
//   walled  — 城壁で囲まれた町: a ring wall with a walk on top, a moat, three gates with bridges; streets from the
//             gates meet at the keep in the middle; fields outside
//   terraces — 段々畑の山村: a hill of contour terraces (rice paddies and tea rows) rising to the shrine on top; two
//             stairs per terrace on different sides, so the climb winds round the hill
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { stairs, building, landmark, lamp, tree, bench, marketStall, archBridge, crate, barrel, shade } from '../kit.js';
import { envOf } from './fps.js';
import { island, helpers, gate } from './freeMore.js';
import { createTown, emitHouses, scatterProps } from './townFill.js';

const W = 72, D = 52;
const terrain = (stage, map, label) => stage.piece(label, 'terrain', k => { emitTerrain(k, map, stage.theme, { baseY: -2.4 }); emitSkirt(k, map, stage.theme, stage.rng, { baseY: -2.4 }); }, { label, env: envOf(stage.theme, 'free') });
const lmWord = theme => (theme.landmark === 'clocktower' ? '時計塔' : theme.landmark === 'pagoda' ? '五重塔' : theme.landmark === 'keep' ? '天守' : '主役');

function boat(k, theme, rng, len = 5) {
  const c = rng.pick(theme.accent);
  k.box([0, -0.55, 0], [1.9, 0.8, len], theme.wood);
  k.box([0, -0.12, 0], [2.0, 0.12, len + 0.1], c);
  k.part('wedge', [0, -0.55, len / 2 + 0.6], [1.9, 0.8, 1.2], theme.wood, { ry: Math.PI });
  k.cyl([0, 1.5, -0.3], [0.12, 3.6, 0.12], shade(theme.wood, 0.7));
  if (rng.chance(0.6)) k.part('wedge', [0, 1.7, 0.4], [0.08, 2.6, 1.8], '#f4efe2');
}
function lighthouse(k, theme) {
  const red = theme.accent[0], white = '#f4f1ea';
  k.cyl([0, 0.6, 0], [5.2, 1.2, 5.2], shade(theme.trim, 0.9), { seg: 20 });
  for (let i = 0; i < 6; i++) k.cyl([0, 1.2 + i * 2 + 1, 0], [3.4 - i * 0.12, 2, 3.4 - i * 0.12], i % 2 ? red : white, { seg: 18 });
  k.collider([0, 7, 0], [3.2, 14, 3.2], false);
  k.cyl([0, 13.4, 0], [4.2, 0.3, 4.2], theme.metal, { seg: 18 });
  k.cyl([0, 14.4, 0], [2.2, 1.8, 2.2], theme.glow, { m: 'glow', seg: 14 });
  k.part('cone', [0, 16.0, 0], [2.8, 1.4, 2.8], red);
  k.cyl([0, 17.1, 0], [0.12, 1, 0.12], theme.metal);
  return 16.6;
}

// ---------------------------------------------------------------------------------------------------------------
export function planHarbor(stage, { rng: layoutRng, text = '' } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = new TileMap(W, D);
  island(map, 7);
  const seaZ = lr.pick([6, 8]), quay0 = seaZ - 8; // on the 2 m tile grid
  const TOWN = 1.8, UP = 3.6, upZ = -12 + lr.pick([0, -2]);
  const liquid = theme.hazardLiquid ? 'goo' : 'water';
  map.rect(-36, quay0, 36, seaZ, c => c && { h: 0, s: 'plaza' });
  map.rect(-36, upZ, 36, quay0, c => c && { h: TOWN, s: 'path', wall: theme.wallDark });
  map.rect(-36, -26, 36, upZ, c => c && { h: UP, s: 'path', wall: theme.wallDark });
  map.rect(-36, seaZ, 36, 26, c => c && { h: -1.0, s: liquid, depth: 0.8 });
  // the breakwater from the east end of the quay, the pier from the middle; both reach the lighthouse head
  const head = { x: lr.pick([10, 12]), z: 20.5 };
  const pierX = head.x - 2;
  map.band([[30, seaZ - 1], [30, head.z], [head.x, head.z]], 4, c => c && { h: 0, s: 'path' });
  map.band([[pierX, seaZ - 1], [pierX, head.z]], 3.4, c => c && { h: 0, s: 'path' });
  map.circle(head.x, head.z, 4.2, c => c && { h: 0, s: 'plaza' });
  const { place, open } = helpers(map);
  const j = lr.int(-1, 1);
  const quayStairs = [-11 + j, 3 + j, 17 + j];
  const upStairs = [-16 + lr.int(-2, 2), 14 + lr.int(-2, 2)];
  const run = 1.8 / 0.3 * 0.4;
  for (const x of quayStairs) open(x, quay0 - 1, 1.9);
  for (const x of upStairs) open(x, upZ - 1, 1.9);
  terrain(stage, map, '港と町の地形');
  stage.piece('港の入口', 'entrance', k => { gate(k, theme, -33, 4.5, Math.PI / 2); k.marker('spawn', [-30, 0, (quay0 + seaZ) / 2], '港の入口'); }, { label: '港の入口' });
  stage.piece('岸壁の階段', 'route', k => { for (const x of quayStairs) k.at(x, 0, quay0 + run, 0, kk => stairs(kk, { width: 3, rise: TOWN, run, color: theme.path, side: theme.wallDark, railColor: theme.trim })); }, { label: '岸壁の階段' });
  stage.piece('上の通りへの階段', 'route', k => { for (const x of upStairs) k.at(x, TOWN, upZ + run, 0, kk => stairs(kk, { width: 3, rise: UP - TOWN, run, color: theme.path, side: theme.wallDark, railColor: theme.trim })); }, { label: '上の通りへの階段' });
  let lmTop = 16;
  stage.piece('灯台', 'landmark', k => k.at(head.x, 0, head.z + 1, 0, kk => { lmTop = lighthouse(kk, theme); }), { label: '灯台' });
  // (round 4 of widening, 2026-11-17) 「岬の先の灯台」: the lighthouse head is a rocky cape, cliffs of rock round it
  // dropping into the sea (looks only, round the head's edge)
  if (/岬|断崖|崖の上/.test(String(text || ''))) stage.piece('岬の崖', 'dressing', k => {
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, r = 5.2 + (i % 3) * 0.5; if (Math.sin(a) < -0.55) continue; k.part('rock', [head.x + Math.cos(a) * r, -1.2 - (i % 2) * 0.4, head.z + Math.sin(a) * r], [2.6, 3.6 + (i % 3) * 0.6, 2.2], theme.rock[i % theme.rock.length], { m: 'rock' }); }
    k.tags?.add('cliff');
  }, { label: '岬の崖' });
  stage.piece('防波堤の灯りと係船柱', 'dressing', k => {
    for (let z = seaZ + 2; z < head.z - 3; z += 5) { k.at(31.4, 0, z, 0, kk => lamp(kk, theme)); k.cyl([pierX - 1.2, 0.3, z + 1.5], [0.4, 0.6, 0.4], theme.metal); }
    for (let x = head.x + 6; x < 28; x += 5) k.at(x, 0, head.z + 1.4, 0, kk => lamp(kk, theme));
    for (let x = -30; x < 30; x += 4.5) if (Math.abs(x - pierX) > 3 && Math.abs(x - 30) > 3) k.cyl([x, 0.3, seaZ - 0.5], [0.4, 0.6, 0.4], theme.metal);
  }, { label: '防波堤の灯りと係船柱' });
  const jetties = [-21 + lr.int(-1, 1), -3 + lr.int(-1, 1)];
  for (const x of jetties) open(x, seaZ - 1, 1.6);
  stage.piece('木の桟橋と舟', 'district', k => {
    for (const x of jetties) {
      k.floor([x, -0.15, seaZ + 4.6], [2.4, 0.3, 9.2], theme.wood);
      for (let z = seaZ + 1; z < seaZ + 9; z += 2.2) for (const s of [-1, 1]) k.box([x + s * 1.1, -0.9, z], [0.25, 1.6, 0.25], shade(theme.wood, 0.6));
      k.at(x + 2.6, 0, seaZ + 5.5, 0, kk => boat(kk, theme, rng, 5));
      if (rng.chance(0.7)) k.at(x - 2.6, 0, seaZ + 6.5, 0, kk => boat(kk, theme, rng, 4.2));
    }
    for (const [x, z, ry] of [[20, seaZ + 6, 0.3], [-30, seaZ + 9, -0.4], [26, seaZ + 12, 1.2]]) k.at(x, 0, z, ry, kk => boat(kk, theme, rng, 5.5));
  }, { label: '木の桟橋と舟' });
  stage.piece('魚市場', 'district', k => {
    const x0 = -28, x1 = -15;
    for (const x of [x0, (x0 + x1) / 2, x1]) for (const z of [quay0 + 1.2, quay0 + 5.2]) k.solid([x, 1.7, z], [0.35, 3.4, 0.35], theme.wood);
    k.box([(x0 + x1) / 2, 3.55, quay0 + 3.2], [x1 - x0 + 1.4, 0.3, 5.4], theme.roof[0]);
    k.part('gable', [(x0 + x1) / 2, 4.3, quay0 + 3.2], [x1 - x0 + 1.4, 1.2, 5.6], shade(theme.roof[0], 0.9), { ry: 0 });
    for (const x of [-25, -19]) k.at(x, 0, quay0 + 2.3, 0, kk => marketStall(kk, theme, rng));
    k.at(-22, 0, quay0 + 5.6, 0, kk => { crate(kk, theme, rng, 0.8); kk.at(1, 0, 0, 0, k3 => barrel(k3, theme, rng)); });
  }, { label: '魚市場' });
  stage.piece('港の倉庫とクレーン', 'district', k => {
    k.at(25, 0, quay0 + 2.4, 0, kk => building(kk, theme, rng, { w: 6.4, d: 4.4, floors: 1, style: theme.building, awning: false }));
    k.at(10.5 + (pierX - 8), 0, quay0 + 4.5, 0, kk => {
      for (const [x, z] of [[-1.4, -1.2], [1.4, -1.2], [-1.4, 1.2], [1.4, 1.2]]) kk.solid([x, 3, z], [0.3, 6, 0.3], theme.accent[1] || theme.metal);
      kk.box([0, 6.2, 0], [3.2, 0.4, 2.8], theme.accent[1] || theme.metal);
      kk.box([0, 6.8, 2.2], [0.5, 0.5, 7], theme.accent[0]);
      kk.box([0, 4.6, 5.2], [0.06, 4, 0.06], '#333333');
      kk.box([0, 2.5, 5.2], [1.2, 0.8, 1.2], theme.metal);
    });
    for (const [x, z] of [[26.5, quay0 + 6.6], [13.5, quay0 + 1.4]]) k.at(x, 0, z, 0, kk => { crate(kk, theme, rng, 1); kk.at(1.1, 0, 0, 0.3, k3 => crate(k3, theme, rng, 0.8)); });
  }, { label: '港の倉庫とクレーン' });
  const sq = { x: -4 + lr.int(-2, 2), z: (upZ + quay0) / 2 };
  stage.piece('町の広場', 'plaza', k => {
    k.cyl([sq.x, TOWN + 0.03, sq.z], [9, 0.04, 9], theme.trim, { seg: 32 });
    k.at(sq.x, TOWN, sq.z, 0, kk => { kk.cyl([0, 0.4, 0], [3, 0.8, 3], theme.trim, { seg: 20 }); kk.cyl([0, 0.72, 0], [2.6, 0.1, 2.6], theme.water, { m: 'water' }); kk.cyl([0, 1.3, 0], [0.5, 1.6, 0.5], theme.trim); kk.collider([0, 0.5, 0], [2.6, 1, 2.6], false); });
    for (const a of [0.5, 2.1, 3.7, 5.3]) place(k, sq.x + Math.cos(a) * 4.2, TOWN, sq.z + Math.sin(a) * 4.2, -a, kk => bench(kk, theme));
  }, { label: '町の広場' });
  stage.piece('上の通りの見晴らし', 'district', k => {
    for (const x of [-26, -6, 6, 26]) place(k, x, UP, upZ - 1.3, Math.PI, kk => bench(kk, theme));
    for (const x of [-20, 0, 20]) place(k, x, UP, upZ - 1.2, 0, kk => lamp(kk, theme));
  }, { label: '上の通りの見晴らし' });
  // houses: the town level and the upper street, with the view from the gate to the lighthouse kept
  {
    const town = createTown(stage, map, {
      keep: [[-30, 4.5, 5], [sq.x, sq.z, 5.5], [0, upZ - 4, 3.5]],
      views: [{ ax: -30, az: 4.5, bx: head.x, bz: head.z, t: 1, r: 3 }],
    });
    town.row(-34, quay0 - 0.2, 34, quay0 - 0.2, { h: TOWN, off: 0.6, face: -1, max: 10, floors: [2, 3] });
    town.fill(-34, upZ + 1, 34, quay0 - 1, { h: TOWN, max: 8, face: () => 0, floors: [2, 3] });
    town.row(-34, -25, 34, -25, { h: UP, off: 0.4, face: 1, max: 10, floors: [2, 3] });
    emitHouses(stage, town);
    scatterProps(stage, town, '町の屋台と花', { x0: -32, z0: upZ + 1, x1: 32, z1: quay0 - 1, h: TOWN, max: 8, kinds: ['stall', 'planter', 'bench', 'crates'] });
    scatterProps(stage, town, '岸壁の荷物', { x0: -30, z0: quay0 + 1, x1: 30, z1: seaZ - 1, h: 0, max: 8, gap: 2.4, kinds: ['crates', 'planter', 'bench'] });
  }
  return {
    map,
    anchors: { spawn: [-30, 0, (quay0 + seaZ) / 2], goal: [head.x, 0, head.z - 3], landmarkTop: [head.x, lmTop, head.z + 1] },
    districts: [
      { id: 'gate', name: '港の入口', p: [-30, 0, (quay0 + seaZ) / 2] },
      { id: 'market', name: '魚市場', p: [-22, 0, quay0 + 4.2] },
      { id: 'light', name: '灯台の先端', p: [head.x, 0, head.z - 3] },
      { id: 'quayE', name: '東の岸壁', p: [22, 0, quay0 + 5.6] },
      { id: 'square', name: '町の広場', p: [sq.x + 5.5, TOWN, sq.z] },
      { id: 'upper', name: '上の通り', p: [0, UP, upZ - 3] },
    ],
    bridges: [{ id: 'breakwater', p: [30, 0, (seaZ + head.z) / 2] }, { id: 'pier', p: [pierX, 0, (seaZ + head.z) / 2] }, ...quayStairs.map(x => ({ id: `q${x}`, p: [x, 1, quay0 + run / 2] })), ...upStairs.map(x => ({ id: `u${x}`, p: [x, 2.6, upZ + run / 2] }))],
    variant: { sea: seaZ, head: head.x, upper: upZ },
    story: `海に面した港町。港の入口から岸壁を歩くと、魚市場、木の桟橋と舟、東の倉庫とクレーンが並びます。灯台へは東の防波堤と中央の突堤のどちらからでも渡れます。` +
      `岸壁の階段で一段上の町に上がると噴水の広場、さらに上の通りからは港と灯台を見渡せます。`,
  };
}

// ---------------------------------------------------------------------------------------------------------------
export function planValley(stage, { rng: layoutRng, vertical = null } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = new TileMap(W, D);
  island(map, 7);
  const N = 9.6, S = 4.8, nz = -12, sz = 10;
  const liquid = theme.hazardLiquid ? 'goo' : 'water';
  map.rect(-36, nz, 36, sz, c => c && { h: 0, s: 'ground' });
  map.rect(-36, -26, 36, nz, c => c && { h: N, s: 'grass', wall: theme.rock[0] });
  map.rect(-36, sz, 36, 26, c => c && { h: S, s: 'grass', wall: theme.rock[1] || theme.rock[0] });
  map.rect(-36, -3, 36, 1, c => c && { ...c, s: 'path' });
  // (2026-12-09, docs chapter 69) 「崖の上の道」: a path along the top of the back cliff, 4 m wide, its rail on the edge
  // (the drop's own rail); the houses up there stand back from it. Only when the words (or the AI) ask
  const cliffPath = !!vertical?.includes('cliff_path');
  if (cliffPath) map.rect(-34, nz - 4, 34, nz, c => c && c.h === N && { ...c, s: 'path', rail: 'high' });
  // the river: down from the waterfall at the back cliff, then east to the island's edge
  const wf = lr.pick([0, 4, 8]), rz = lr.pick([-1, 1]);
  map.band([[wf, nz - 0.5], [wf, rz], [37, rz]], 4, c => c && c.h === 0 && { h: -0.8, s: liquid, depth: 0.8 });
  const { place, open } = helpers(map);
  const bridges = [
    { id: 'b1', x: wf, z: (nz + rz) / 2 - 1, ry: Math.PI / 2 },
    { id: 'b2', x: wf + lr.pick([10, 12]), z: rz, ry: 0 },
    { id: 'b3', x: wf + lr.pick([20, 22]), z: rz, ry: 0 },
  ];
  for (const b of bridges) for (const s of [-1, 1]) open(b.x + Math.sin(b.ry) * s * 3.4, b.z + Math.cos(b.ry) * s * 3.4, 1.6);
  // stairs: two switchbacks up the back cliff (two flights and a landing), two flights up the front cliff
  const nStairs = [-30 + lr.int(0, 3), wf + 7 + lr.int(0, 3)];
  const sStairs = [-26 + lr.int(0, 3), wf + 6 + lr.int(0, 4)];
  // (2026-12-09, docs chapter 69: with the cliff path, the way off the stair's top only at its last steps, so a walk west
  // along the path does not step off the stair's side half way up)
  for (const x of nStairs) open(x + 15.4 + (cliffPath ? 0.6 : 0), nz - 1, cliffPath ? 1.0 : 1.6);
  for (const x of sStairs) open(x + 6.2, sz + 1, 1.6);
  terrain(stage, map, '谷と崖の地形');
  stage.piece('谷の入口', 'entrance', k => { gate(k, theme, -33.5, -1, Math.PI / 2); k.marker('spawn', [-30, 0, -1], '谷の入口'); }, { label: '谷の入口' });
  bridges.forEach((b, i) => stage.piece(`川の橋${i + 1}`, 'bridge', k => k.at(b.x, 0, b.z, b.ry, kk => archBridge(kk, theme, { len: 7.4, width: 3, deckY: 0.05 })), { label: `川の橋${i + 1}` }));
  stage.piece('奥の崖の階段', 'route', k => {
    for (const x of nStairs) {
      k.at(x, 0, nz + 1.5, -Math.PI / 2, kk => stairs(kk, { width: 3, rise: N / 2, run: 6.4, color: theme.path, railColor: theme.trim }));
      k.floor([x + 7.9, N / 4, nz + 1.5], [3, N / 2, 3], shade(theme.rock[0], 1.05));
      k.at(x + 9.4, N / 2, nz + 1.5, -Math.PI / 2, kk => stairs(kk, { width: 3, rise: N / 2, run: 6.4, color: theme.path, railColor: theme.trim }));
    }
  }, { label: '奥の崖の階段' });
  stage.piece('手前の崖の階段', 'route', k => {
    for (const x of sStairs) k.at(x, 0, sz - 1.5, -Math.PI / 2, kk => stairs(kk, { width: 3, rise: S, run: 6.4, color: theme.path, railColor: theme.trim }));
  }, { label: '手前の崖の階段' });
  stage.piece('崖の滝', 'dressing', k => {
    k.box([wf, N - 0.05, nz - 1.2], [3.6, 0.15, 2.4], theme.water, { m: 'water', shadow: false });
    k.box([wf, N / 2 - 0.4, nz + 0.15], [3.4, N + 0.8, 0.5], theme.water, { m: 'falls', shadow: false });
    for (let i = 0; i < 6; i++) k.part('sphere', [wf + rng.range(-1.6, 1.6), -0.6, nz + 1 + rng.range(0, 1.5)], [rng.range(1, 1.8), 0.5, rng.range(1, 1.6)], theme.foam || '#f2fbff', { m: 'foam', shadow: false });
  }, { label: '崖の滝' });
  // the back plateau: the landmark near the edge (so the valley sees it) and a lookout over the falls
  const lm = { x: lr.pick([-12, -16]), z: nz - 6 };
  let lmTop = 20;
  stage.piece('崖の上の主役', 'landmark', k => k.at(lm.x, N, lm.z, 0, kk => { lmTop = N + landmark(kk, theme, rng, theme.landmark, 6).top; }), { label: '崖の上の主役' });
  stage.piece('崖の上の見晴らし', 'district', k => {
    k.at(wf + 4, N, nz - 2.2, 0, kk => { for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) kk.solid([x, 1.3, z], [0.3, 2.6, 0.3], theme.wood); kk.part('pyr', [0, 3.2, 0], [5, 1.4, 5], theme.roof[0], { ry: Math.PI / 4 }); kk.at(0, 0, 0, 0, k3 => bench(k3, theme)); });
    for (const [x, z] of [[-30, -20], [-24, -23], [20, -22], [28, -18], [8, -23]]) place(k, x, N, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.9));
  }, { label: '崖の上の見晴らし' });
  stage.piece('手前の高台', 'district', k => {
    k.at(-2, S, sz + 4, 0, kk => { kk.floor([0, 0.2, 0], [6, 0.4, 4], theme.wood); for (const x of [-2.6, 2.6]) kk.solid([x, 1.4, -1.6], [0.3, 2.4, 0.3], theme.wood); kk.at(0, 0.4, 0.6, Math.PI, k3 => bench(k3, theme)); });
    for (const [x, z] of [[-30, 20], [-14, 22], [12, 21], [26, 19]]) place(k, x, S, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.85));
  }, { label: '手前の高台' });
  {
    const town = createTown(stage, map, {
      keep: [[-30, -1, 5], [wf, nz + 3, 4], [lm.x, lm.z, 6], [-2, sz + 4, 4.5], [wf + 4, nz - 2, 3.5], ...nStairs.map(x => [x + 15.4, nz - 1.5, 3]), ...sStairs.map(x => [x + 6.2, sz + 1.5, 3])],
      views: [{ ax: -30, az: -1, bx: lm.x, bz: lm.z, t: 1, r: 3 }],
    });
    town.row(-30, nz + 5.6, 34, nz + 5.6, { h: 0, off: 0.3, face: -1, max: 6, floors: [2] });
    town.row(-30, sz - 5.6, 34, sz - 5.6, { h: 0, off: 0.3, face: 1, max: 6, floors: [2] });
    town.fill(-30, sz + 2, 32, 24, { h: S, max: 6, face: () => 0, floors: [1, 2] });
    town.fill(-32, -24, 32, nz - (cliffPath ? 5 : 2), { h: N, max: 4, face: () => Math.PI, floors: [1, 2] });
    emitHouses(stage, town);
    scatterProps(stage, town, '谷の屋台と花', { x0: -28, z0: nz + 2, x1: 32, z1: sz - 2, h: 0, max: 10, gap: 2.6, kinds: ['stall', 'planter', 'bench', 'crates', 'tree'] });
    scatterProps(stage, town, '高台の畑と花', { x0: -32, z0: sz + 2, x1: 32, z1: 24, h: S, max: 8, gap: 2.6, kinds: ['planter', 'tree', 'bench', 'crates'] });
  }
  return {
    map,
    anchors: { spawn: [-30, 0, -1], goal: [wf + 4, N, nz - 5], landmarkTop: [lm.x, lmTop - 0.5, lm.z] },
    districts: [
      { id: 'mouth', name: '谷の入口', p: [-30, 0, -1] },
      { id: 'west', name: '西の村', p: [-16, 0, -1] },
      { id: 'ne', name: '川の北岸', p: [wf + 16, 0, rz - 3.6] },
      { id: 'se', name: '川の南岸', p: [wf + 16, 0, (rz + sz) / 2 + 1] },
      { id: 'top', name: '崖の上の見晴らし', p: [wf + 4, N, nz - 5] },
      { id: 'front', name: '手前の高台', p: [-2, S, sz + 7.5] },
      // (2026-12-09, docs chapter 69) the cliff path's two ends, and the valley's floor by its own name
      ...(cliffPath ? [{ id: 'cliffW', name: '崖の上の道（西）', p: [-26, N, nz - 2] }, { id: 'cliffE', name: '崖の上の道（東）', p: [26, N, nz - 2] }] : []),
      ...(vertical?.includes('valley') ? [{ id: 'floor', name: '谷底', p: [-8, 0, -1] }] : []),
    ],
    bridges: [...bridges.map(b => ({ id: b.id, p: [b.x, 0.5, b.z] })), ...nStairs.map(x => ({ id: `n${x}`, p: [x + 7.9, N / 2, nz + 1.5] })), ...sStairs.map(x => ({ id: `s${x}`, p: [x + 3.2, S / 2, sz - 1.5] }))],
    variant: { falls: wf, river: rz, landmark: lm.x, ...(cliffPath ? { cliffPath: true } : {}) },
    story: `両側を崖に挟まれた谷間の村。谷の入口から川沿いの道を進むと、奥の崖から滝が落ち、川には3本の橋がかかります。` +
      `奥の崖（高さ${N}m）は踊り場つきの階段2か所で、崖の上の${lmWord(theme)}と見晴らし台へ。手前の崖（${S}m）の上は畑と家の高台で、谷全体を見下ろせます。` +
      (cliffPath ? '奥の崖の上には、ふちに手すりのある道が端から端まで通っていて、谷底を見下ろしながら歩けます。' : ''),
  };
}

// ---------------------------------------------------------------------------------------------------------------
export function planWalled(stage, { rng: layoutRng } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = new TileMap(W, D);
  island(map, 8);
  const WH = 4.8;
  const X0 = -28, X1 = 28, Z0 = -22, Z1 = 16; // outer face of the wall (on the 2 m tile grid)
  const liquid = theme.hazardLiquid ? 'goo' : 'water';
  const gw = lr.pick([-6, -4, -2]), ge = lr.pick([-8, -4, 0]); // the west and east gates' z
  const wallCell = c => c && { h: WH, s: 'path', wall: theme.wallDark, rail: 'high' };
  map.rect(X0 - 4, Z0 - 4, X1 + 4, Z1 + 4, c => c && { h: -0.9, s: liquid, depth: 0.8 }); // the moat
  map.rect(X0, Z0, X1, Z1, wallCell);
  map.rect(X0 + 4, Z0 + 4, X1 - 4, Z1 - 4, c => c && { h: 0, s: 'ground' });
  // gates: openings in the wall
  map.rect(-2, Z1 - 4, 2, Z1, c => c && { h: 0, s: 'path' });
  map.rect(X0, gw - 2, X0 + 4, gw + 2, c => c && { h: 0, s: 'path' });
  map.rect(X1 - 4, ge - 2, X1, ge + 2, c => c && { h: 0, s: 'path' });
  // streets from the gates to the square in the middle
  const sq = { x: lr.pick([-2, 0, 2]), z: -3 };
  map.rect(-2, sq.z, 2, Z1 - 4, c => c && c.h === 0 && { h: 0, s: 'path' });
  map.rect(X0 + 4, gw - 2, sq.x, gw + 2, c => c && c.h === 0 && { h: 0, s: 'path' });
  map.rect(sq.x, ge - 2, X1 - 4, ge + 2, c => c && c.h === 0 && { h: 0, s: 'path' });
  map.circle(sq.x, sq.z, 8, c => c && c.h === 0 && { h: 0, s: 'plaza' });
  // fields outside the moat
  map.rect(-36, Z1 + 4, 36, 26, c => c && { h: 0, s: 'grass' });
  map.rect(X1 + 4, -26, 36, 26, c => c && { h: 0, s: 'grass' });
  map.rect(-36, -26, X0 - 4, 26, c => c && { h: 0, s: 'grass' });
  const { place, open } = helpers(map);
  // stairs up onto the wall walk, along the inner face (rising along x)
  const run = WH / 0.3 * 0.4; // 6.4
  const wallStairs = [{ x: -16 + lr.int(-2, 2), z: Z0 + 5.5, dir: 1 }, { x: 10 + lr.int(-2, 2), z: Z0 + 5.5, dir: 1 }, { x: -15 + lr.int(-1, 1), z: Z1 - 5.5, dir: -1 }, { x: 16 + lr.int(-1, 1), z: Z1 - 5.5, dir: 1 }];
  for (const s of wallStairs) open(s.x + s.dir * (run+.4), s.z + Math.sign(s.z) * 2.5, 1.8);
  // the wall walk crosses each gateway on a deck: no parapet where the walk meets it
  for (const [x, z] of [[0, Z1 - 2], [X0 + 2, gw], [X1 - 2, ge]]) open(x, z, 4.3);
  // and where each moat bridge lands on the fields
  for (const [x, z] of [[0, Z1 + 5], [X0 - 5, gw], [X1 + 5, ge]]) open(x, z, 1.8);
  terrain(stage, map, '城壁と堀の地形');
  stage.piece('南の門前', 'entrance', k => { k.marker('spawn', [0, 0, 23], '南の門前'); k.at(-5, 0, 23.5, 0, kk => lamp(kk, theme)); k.at(5, 0, 23.5, 0, kk => lamp(kk, theme)); }, { label: '南の門前' });
  const gates = [
    { id: 'S', name: '南の門', x: 0, z: Z1 - 2, along: 'z', bridge: [0, Z1 + 2] },
    { id: 'W', name: '西の門', x: X0 + 2, z: gw, along: 'x', bridge: [X0 - 2, gw] },
    { id: 'E', name: '東の門', x: X1 - 2, z: ge, along: 'x', bridge: [X1 + 2, ge] },
  ];
  gates.forEach(g => stage.piece(g.name, 'entrance', k => {
    const ry = g.id === 'S' ? 0 : g.id === 'W' ? -Math.PI / 2 : Math.PI / 2; // local +z points out of the town
    k.at(g.x, 0, g.z, ry, kk => {
      // the deck over the gateway carries the wall walk; towers either side (outside the walk)
      kk.floor([0, WH - 0.3, 0], [4.2, 0.6, 4], shade(theme.wall[0], 0.9));
      kk.part('arch', [0, WH - 1.2, 0], [4.2, 1.6, 4.1], shade(theme.wall[0], 0.95));
      for (const s of [-1, 1]) {
        kk.solid([s * 3.4, (WH + 3) / 2, 2.9], [2.6, WH + 3, 1.8], theme.wall[0]);
        kk.part('pyr', [s * 3.4, WH + 3.9, 2.9], [3, 1.8, 2.2], theme.roof[0]);
      }
      kk.box([0, WH + 0.6, 2.05], [2.2, 0.8, 0.08], theme.accent[0]);
    });
    k.at(g.bridge[0], 0, g.bridge[1], g.along === 'z' ? 0 : Math.PI / 2, kk => archBridge(kk, theme, { len: 5.6, width: 3.4, deckY: 0.05 }));
  }, { label: g.name }));
  stage.piece('城壁への階段', 'route', k => {
    for (const s of wallStairs) {
      k.at(s.x, 0, s.z, s.dir > 0 ? -Math.PI / 2 : Math.PI / 2, kk => stairs(kk, { width: 2.6, rise: WH, run, color: theme.path, side: theme.wallDark, railColor: theme.trim }));
      // A full top landing joins the sideways wall walk. A last 0.4 m tread
      // alone could miss every half-metre navigation column at some offsets.
      k.floor([s.x+s.dir*(run+.4),WH-.15,s.z+Math.sign(s.z)*.75],[1.2,.3,4.4],theme.path);
    }
  }, { label: '城壁への階段' });
  stage.piece('城壁の狭間と櫓', 'dressing', k => {
    // merlons on the outer edge of the wall walk (looks only; the rail keeps walkers on the wall)
    const merlon = (x, z) => k.box([x, WH + 1.35, z], [1.0, 0.6, 1.0], shade(theme.wall[0], 1.05));
    for (let x = X0 + 0.5; x <= X1 - 0.5; x += 2) { if (Math.abs(x) > 3.5) merlon(x, Z1 - 0.2); merlon(x, Z0 + 0.2); }
    for (let z = Z0 + 0.5; z <= Z1 - 0.5; z += 2) { if (Math.abs(z - gw) > 3.5) merlon(X0 + 0.2, z); if (Math.abs(z - ge) > 3.5) merlon(X1 - 0.2, z); }
    for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) k.at(x, 0, z, 0, kk => { kk.cyl([0, (WH + 3.6) / 2, 0], [4.4, WH + 3.6, 4.4], theme.wall[0], { seg: 16 }); kk.collider([0, (WH + 3.6) / 2, 0], [3.4, WH + 3.6, 3.4], false); kk.part('cone', [0, WH + 5, 0], [5, 2.8, 5], theme.roof[0]); });
  }, { label: '城壁の狭間と櫓' });
  let lmTop = 20;
  stage.piece('中央の主役', 'landmark', k => k.at(sq.x, 0, sq.z - 1, 0, kk => { kk.solid([0, 0.6, 0], [9, 1.2, 9], shade(theme.trim, 0.9)); kk.at(0, 1.2, 0, 0, k3 => { lmTop = 1.2 + landmark(k3, theme, rng, theme.landmark, 6.5).top; }); }), { label: '中央の主役' });
  stage.piece('広場の市', 'plaza', k => {
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3; place(k, sq.x + Math.cos(a) * 7, 0, sq.z + Math.sin(a) * 7, -a, kk => (i % 2 ? lamp(kk, theme) : marketStall(kk, theme, rng))); }
  }, { label: '広場の市' });
  stage.piece('外の畑', 'district', k => {
    const rows = (x0, z0, x1, z1) => { for (let z = z0; z < z1; z += 1.2) k.box([(x0 + x1) / 2, 0.2, z], [x1 - x0, 0.4, 0.5], rng.pick(theme.foliage), { m: 'leaf' }); };
    rows(-32, Z1 + 5.5, -8, Z1 + 9.5);
    rows(8, Z1 + 5.5, 32, Z1 + 9.5);
    for (const [x, z] of [[-34, -10], [34, 6], [-34, 8], [33, -16]]) place(k, x, 0, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.85));
    place(k, -14, 0, Z1 + 7, 0, kk => { kk.cyl([0, 2.2, 0], [1.6, 4.4, 1.6], theme.wall[0], { seg: 10 }); kk.part('cone', [0, 5, 0], [2, 1.4, 2], theme.roof[0]); for (let i = 0; i < 4; i++) kk.box([0, 3.8, 0.9], [0.3, 4.4, 0.06], theme.wood, { rz: i * Math.PI / 4 }); }, 1.4);
  }, { label: '外の畑' });
  {
    const town = createTown(stage, map, {
      keep: [[0, 23, 5], [sq.x, sq.z, 9.5], ...gates.map(g => [g.x, g.z, 5]), ...wallStairs.map(s => [s.x + s.dir * run / 2, s.z, 4.6]), ...wallStairs.map(s=>[s.x+s.dir*(run+.4),s.z+Math.sign(s.z)*.75,3.5])],
      views: [{ ax: 0, az: 23, bx: sq.x, bz: sq.z, t: 1, r: 3 }],
    });
    const toSquare = (x, z) => Math.atan2(sq.x - x, sq.z - z);
    town.fill(X0 + 5, Z0 + 5, X1 - 5, Z1 - 5, { h: 0, max: 20, face: toSquare, floors: [2, 2, 3] });
    emitHouses(stage, town);
    scatterProps(stage, town, '通りの屋台と花', { x0: X0 + 5, z0: Z0 + 5, x1: X1 - 5, z1: Z1 - 5, h: 0, max: 10, gap: 2.4, kinds: ['planter', 'crates', 'bench', 'stall'] });
  }
  return {
    map,
    anchors: { spawn: [0, 0, 23], goal: [sq.x + 7.5, 0, sq.z + 1], landmarkTop: [sq.x, lmTop - 0.5, sq.z - 1] },
    districts: [
      { id: 'gate', name: '南の門前', p: [0, 0, 23] },
      { id: 'square', name: '中央の広場', p: [sq.x + 7.5, 0, sq.z + 1] },
      { id: 'west', name: '西の門の内側', p: [X0 + 6, 0, gw] },
      { id: 'east', name: '東の門の内側', p: [X1 - 6, 0, ge] },
      { id: 'wallN', name: '北の城壁の上', p: [0, WH, Z0 + 2] },
      { id: 'wallS', name: '南の城壁の上', p: [-8, WH, Z1 - 2] },
      { id: 'field', name: '東の畑', p: [33, 0, 0] },
    ],
    bridges: [...gates.map(g => ({ id: g.id, p: [g.x, 0, g.z] })), ...wallStairs.map((s, i) => ({ id: `w${i}`, p: [s.x + s.dir * run / 2, WH / 2, s.z] }))],
    variant: { square: sq.x, west: gw, east: ge },
    story: `城壁と堀に囲まれた町。南の門前から橋を渡って門をくぐると、通りの先に${lmWord(theme)}の建つ広場があります。西と東にも門があり、どの門からでも出入りできます。` +
      `城壁の上は一周歩ける通路で、階段4か所から上がれます。壁の上からは町の家並みと外の畑を見渡せます。`,
  };
}

// ---------------------------------------------------------------------------------------------------------------
export function planTerraces(stage, { rng: layoutRng } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = new TileMap(W, D);
  island(map, 6);
  const STEP = 1.8;
  const C = { x: lr.pick([-2, 0, 2]), z: -5 };
  const radii = [22, 17, 12, 7.5]; // a ring of this (stretched) radius is one terrace higher
  const level = (x, z) => { const e = Math.hypot((x - C.x) / 1.2, z - C.z); let l = 0; for (const r of radii) if (e < r) l++; return l; };
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const c = map.get(i, j);
    if (!c) continue;
    const l = level(map.cx(i), map.cz(j));
    // dry-stone terrace walls with a coping, no railings (a 1.8 m step down is fine to walk off)
    map.set(i, j, { h: l * STEP, s: l === 0 ? 'ground' : l === radii.length ? 'plaza' : 'grass', ...(l ? { wall: shade(theme.rock[0], 1.05), noRail: true } : {}) });
  }
  // a pond at the foot
  const pond = { x: lr.pick([-26, -24]), z: 16 };
  map.circle(pond.x, pond.z, 4.2, c => c && c.h === 0 && { h: -0.8, s: theme.hazardLiquid ? 'goo' : 'water', depth: 0.8 });
  // stairs: two per terrace, on different sides (rays from the top along +z, -x, +x, -z)
  const rays = { S: [0, 1], W: [-1, 0], E: [1, 0], N: [0, -1] };
  const plan = [];
  for (let k = 0; k < radii.length; k++) {
    // the foot of the hill is widest at the front and the west; the east and back strips are narrow
    const allowed = k === 0 ? ['S', 'W'] : ['S', 'W', 'E', 'N'];
    let made = 0;
    for (const ray of lr.shuffle(allowed)) {
      if (made >= 2) break;
      const [dx, dz] = rays[ray];
      // walk out from the top along the ray to the first cell at this terrace's height or lower
      let i = map.ci(C.x), j = map.cj(C.z), prev = null;
      for (let n = 0; n < 40; n++) {
        const c = map.get(i, j);
        if (!c) break;
        if (c.h <= k * STEP + 0.01) { prev = { i, j }; break; }
        i += dx; j += dz;
      }
      if (!prev) continue;
      const run = STEP / 0.3 * 0.4;
      // the edge between the two cells, and the stair rising towards the top from there
      const ex = map.cx(prev.i) - dx * 1, ez = map.cz(prev.j) - dz * 1;
      const foot = [ex + dx * run, ez + dz * run];
      const okFoot = [0.4, 1.4, run, run + 1.0].every(t => { const c = map.get(map.ci(ex + dx * t), map.cj(ez + dz * t)); return c && Math.abs(c.h - k * STEP) < 0.01; });
      if (!okFoot) continue;
      plan.push({ k, ray, ex, ez, foot, ry: Math.atan2(dx, dz), run });
      made++;
    }
  }
  const { place, open } = helpers(map);
  for (const s of plan) { open(s.ex - (s.foot[0] - s.ex) * 0.25, s.ez - (s.foot[1] - s.ez) * 0.25, 1.9); open(s.foot[0], s.foot[1], 1.2); }
  terrain(stage, map, '段々畑の地形');
  stage.piece('村の入口', 'entrance', k => { gate(k, theme, 2, 24, 0); k.marker('spawn', [2, 0, 21.5], '村の入口'); }, { label: '村の入口' });
  stage.piece('畑の石段', 'route', k => {
    for (const s of plan) k.at(s.foot[0], s.k * STEP, s.foot[1], s.ry, kk => stairs(kk, { width: 2.4, rise: STEP, run: s.run, color: theme.path, nosing: theme.trim }));
  }, { label: '畑の石段' });
  let lmTop = 18;
  const top = radii.length * STEP;
  stage.piece('頂上の主役', 'landmark', k => k.at(C.x, top, C.z, 0, kk => { lmTop = top + landmark(kk, theme, rng, theme.landmark, 5).top; }), { label: '頂上の主役' });
  // fields: paddies (still water with rice rows) on the middle terraces, tea rows on the upper one, kept off the
  // stairs and their landings
  const nearStair = (x, z, r = 3.2) => plan.some(s => Math.hypot(s.ex - x, s.ez - z) < r || Math.hypot(s.foot[0] - x, s.foot[1] - z) < r);
  for (let l = 1; l < radii.length; l++) stage.piece(`${l}段目の畑`, 'district', k => {
    const h = l * STEP;
    for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
      const c = map.get(i, j);
      if (!c || Math.abs(c.h - h) > 0.01) continue;
      const x = map.cx(i), z = map.cz(j);
      // every cell of the terrace that is not at a stair (or the way up the front) is a plot: a paddy with rice
      // tufts on the lower terraces, tea rows on the top one; the dykes between plots are the paths
      if (nearStair(x, z, 2.6) || (l === 1 && Math.abs(x - 2) < 2.5 && z > 8)) continue;
      if (l < radii.length - 1) {
        k.box([x, h + 0.03, z], [1.6, 0.04, 1.6], theme.water, { m: 'water', shadow: false });
        for (const [a, b] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) k.box([x + a, h + 0.2, z + b], [0.22, 0.36, 0.22], shade(theme.grass, 1.15), { m: 'leaf' });
      } else k.box([x, h + 0.3, z], [1.5, 0.6, 1.1], shade(theme.grass, 0.85), { m: 'leaf' });
    }
  }, { label: `${l}段目の畑` });
  stage.piece('ふもとの池と水車', 'district', k => {
    k.at(pond.x + 5, 0, pond.z - 3, 0, kk => { kk.cyl([0, 2, 0], [0.4, 4, 3.6], theme.wood, { rz: Math.PI / 2, seg: 16 }); kk.solid([0.7, 1.3, 0], [0.4, 2.6, 0.4], shade(theme.wood, 0.7)); });
    for (const a of [0.4, 1.6, 2.8]) place(k, pond.x + Math.cos(a) * 6, 0, pond.z + Math.sin(a) * 6 - 1, 0, kk => tree(kk, theme, rng, theme.tree, 0.85));
    place(k, pond.x + 6.5, 0, pond.z + 3, 0, kk => bench(kk, theme));
  }, { label: 'ふもとの池と水車' });
  {
    const keep = [[2, 21.5, 5], [C.x, C.z, 5.5], [pond.x, pond.z, 6.5], ...plan.flatMap(s => [[s.ex, s.ez, 3], [s.foot[0], s.foot[1], 5.5]])];
    const town = createTown(stage, map, { keep, views: [{ ax: 2, az: 21.5, bx: C.x, bz: C.z, t: 0.6, r: 3.2 }] });
    const toTop = (x, z) => Math.atan2(C.x - x, C.z - z);
    town.fill(-34, -24, 34, 24, { h: 0, max: 14, face: toTop, floors: [1, 2] });
    town.fill(-34, -24, 34, 24, { h: STEP, max: 4, face: toTop, floors: [1, 2] });
    emitHouses(stage, town);
    scatterProps(stage, town, 'ふもとの屋台と花', { x0: -32, z0: -22, x1: 32, z1: 22, h: 0, max: 10, gap: 2.6, kinds: ['planter', 'crates', 'tree', 'bench', 'stall'] });
    scatterProps(stage, town, '頂上の庭', { x0: C.x - 9, z0: C.z - 8, x1: C.x + 9, z1: C.z + 8, h: top, max: 4, gap: 2.4, kinds: ['bench', 'planter', 'tree'] });
  }
  const groundNear = (x0, z0) => {
    for (let r = 0; r <= 10; r += 0.5) for (let a = 0; a < 6.28; a += 0.5) {
      const x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
      if ([[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([dx, dz]) => { const c = map.get(map.ci(x + dx), map.cj(z + dz)); return c && c.h === 0 && c.s !== 'water' && c.s !== 'goo'; })) return [x, 0, z];
    }
    return [x0, 0, z0];
  };
  const ringPoint = (l, ang) => {
    const want = l * STEP;
    for (let r = 0; r <= 24; r += 0.5) for (const da of [0, 0.15, -0.15, 0.3, -0.3]) {
      const a = ang + da, x = C.x + Math.cos(a) * r * 1.2, z = C.z + Math.sin(a) * r;
      const c = map.get(map.ci(x), map.cj(z));
      if (c && Math.abs(c.h - want) < 0.01 && Math.abs(level(x + 1, z) - l) + Math.abs(level(x - 1, z) - l) + Math.abs(level(x, z + 1) - l) + Math.abs(level(x, z - 1) - l) === 0) return [x, want, z];
    }
    return [C.x, want, C.z];
  };
  return {
    map,
    anchors: { spawn: [2, 0, 21.5], goal: [C.x + 3.5, top, C.z + 3.5], landmarkTop: [C.x, lmTop - 0.5, C.z] },
    districts: [
      { id: 'gate', name: '村の入口', p: [2, 0, 21.5] },
      { id: 'pond', name: 'ふもとの池', p: groundNear(pond.x + 6.5, pond.z - 2) },
      { id: 't1', name: '1段目の田んぼ', p: ringPoint(1, 2.2) },
      { id: 't2', name: '2段目の田んぼ', p: ringPoint(2, 0.4) },
      { id: 't3', name: '3段目の茶畑', p: ringPoint(3, 2.6) },
      { id: 'top', name: '頂上', p: [C.x + 3.5, top, C.z + 3.5] },
    ],
    bridges: plan.map((s, i) => ({ id: `s${i}`, p: [(s.ex + s.foot[0]) / 2, s.k * STEP + STEP / 2, (s.ez + s.foot[1]) / 2] })),
    loopLabel: '石段',
    variant: { top: C.x, pond: pond.x, stairs: plan.map(s => s.k + s.ray).join('') },
    story: `山の斜面に段々畑が広がる山村。ふもとの村の入口から、田んぼの段を石段で一段ずつ登り、頂上の${lmWord(theme)}を目指します。` +
      `石段は段ごとに2か所、別々の方角にあるので、山をぐるりと回りながら登れます。上の段は茶畑、ふもとには池と水車、家々が並びます。`,
  };
}
