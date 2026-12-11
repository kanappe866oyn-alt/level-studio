// Three more FPS skeletons (2026-11-14). All are point-symmetric about the centre (the west half is built and
// turned half a turn for the east team), so neither team is favoured:
//   river    — 川を挟んだ撃ち合い: a river runs across the middle; it can be crossed only on the north bridge, the
//              south bridge or the shallow ford in the middle (open and slow to cross). Banks with low walls,
//              houses with roof decks and watchtowers look over the crossings.
//   sniper   — 狙撃の谷: a long open valley between two ridges; a sniper nest on each team's ridge sees down the
//              whole valley. Rock ledges half way up the slopes (one stretch covered by a roof) are the way round.
//   crossing — 十字路の市街戦: two avenues cross in the middle of a town; the crossroads is reached from four
//              streets, and alleys between the blocks lead round it; roof decks look down on the square.
import { pickVary } from '../rng.js';
import { TileMap } from '../terrain.js';
import { stairs, archBridge, lamp, crate, barrel, tree, shade, blockBuilding, railing, banner } from '../kit.js';
import { flatIsland, terrainPiece, spawnPiece, objective, lowWall } from './fpsMore.js';

const TEAMS = ['西チーム', '東チーム'];
const RUN = 0.4 / 0.3;
const sW = [-31, 0, 0], sE = [31, 0, 0];

function openSym(map, x, z, r) { for (const [px, pz] of [[x, z], [-x, -z]]) map.circle(px, pz, r, c => c && { ...c, noRail: true }); }
// a piece for the west half and its twin turned half a turn about the centre
function pair(stage, name, kind, fn, label = name) {
  stage.piece(`${name}（西）`, kind, k => k.at(0, 0, 0, 0, fn), { label: `${label}（西）` });
  stage.piece(`${name}（東）`, kind, k => k.at(0, 0, 0, Math.PI, fn), { label: `${label}（東）` });
}
// a small flat-roofed house (w along x, d along z, front +z) whose roof is a deck with a parapet; an outside stair
// on the stairSide (+1: +x, -1: -x) rises toward the back to a landing beside the roof
function roofHouse(k, theme, rng, { w, d, h, color, stairSide = 1 }) {
  k.solid([0, (h - 0.2) / 2, 0], [w, h - 0.2, d], color);
  k.box([0, 0.3, 0], [w + 0.12, 0.6, d + 0.12], shade(color, 0.82));
  k.floor([0, h - 0.2, 0], [w + 0.2, 0.4, d + 0.2], shade(color, 0.9));
  const glass = theme.mood === 'night' ? theme.glow : '#3a4a5c', winM = theme.mood === 'night' ? { m: 'glow' } : undefined;
  for (const sx of [-1, 1]) for (const t of [-0.25, 0.25]) k.box([sx * (w / 2 + 0.03), 1.9, t * d], [0.06, 1.0, 1.2], glass, winM);
  for (const t of [-0.25, 0.25]) k.box([t * w, 1.9, d / 2 + 0.03], [1.2, 1.0, 0.06], glass, winM);
  k.box([0, 1.1, d / 2 + 0.03], [1.3, 2.2, 0.06], shade(theme.wood, 0.7));
  const run = h * RUN, zTop = -d / 2 + 1.8, LAND = 1.6, sx = stairSide * (w / 2 + 1.25);
  // parapets: back, front and the far side full length; on the stair side only beside the landing gap
  const par = (x, z, len, axis) => k.at(x, h, z, 0, kk => railing(kk, { length: len, axis, color: theme.trim, solid: true, height: 1.0 }));
  par(0, -d / 2 - 0.05, w + 0.2, 'x');
  par(0, d / 2 + 0.05, w + 0.2, 'x');
  par(-stairSide * (w / 2 + 0.05), 0, d + 0.2, 'z');
  const gap0 = zTop - LAND, gap1 = zTop;
  if (gap1 + 0.1 < d / 2) par(stairSide * (w / 2 + 0.05), (gap1 + d / 2) / 2, d / 2 - gap1, 'z');
  if (gap0 - 0.1 > -d / 2) par(stairSide * (w / 2 + 0.05), (gap0 - d / 2) / 2, gap0 + d / 2, 'z');
  k.at(sx, 0, zTop + run, 0, kk => stairs(kk, { width: 2.2, rise: h, run, color: theme.path, railColor: theme.trim, side: theme.wallDark }));
  k.floor([stairSide * (w / 2 + 1.2), h - 0.2, zTop - LAND / 2], [2.4, 0.4, LAND], theme.path);
  k.solid([stairSide * (w / 2 + 1.25), (h - 0.4) / 2, zTop - LAND / 2], [0.3, h - 0.4, 0.3], theme.wallDark);
  k.at(stairSide * (w / 2 + 2.45), h, zTop - LAND / 2, 0, kk => railing(kk, { length: LAND, axis: 'z', color: theme.trim, solid: true, height: 1.0 }));
  k.at(stairSide * (w / 2 + 1.25), h, zTop - LAND - 0.05, 0, kk => railing(kk, { length: 2.4, axis: 'x', color: theme.trim, solid: true, height: 1.0 }));
}
// a lookout on four posts; the stair comes up to its open front (+z)
function watchtower(k, theme, h = 3.0) {
  k.floor([0, h - 0.2, 0], [4, 0.4, 4], theme.wood);
  for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) k.solid([x, (h - 0.4) / 2, z], [0.3, h - 0.4, 0.3], shade(theme.wood, 0.7));
  k.at(0, h, -1.9, 0, kk => railing(kk, { length: 4, axis: 'x', color: theme.trim, solid: true, height: 1.0 }));
  for (const sx of [-1.9, 1.9]) k.at(sx, h, 0, 0, kk => railing(kk, { length: 4, axis: 'z', color: theme.trim }));
  k.at(0, 0, 2 + h * RUN, 0, kk => stairs(kk, { width: 2.2, rise: h, run: h * RUN, color: theme.wood, railColor: theme.trim }));
  k.part('pyr', [0, h + 2.6, 0], [4.6, 1.2, 4.6], theme.roof[0], { ry: Math.PI / 4 });
  for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) k.box([x, h + 1.0, z], [0.2, 2.0, 0.2], shade(theme.wood, 0.7));
}
const liquidOf = theme => (theme.hazardLiquid ? 'goo' : 'water');
// the map for the report: the terrain's letters with what stands on it drawn over (both halves): '#' buildings,
// '/' stairs, '=' bridges, 'T' lookouts, 'N' sniper nests, 'R' the covered ledge
function gridOf(map, marks) {
  const rows = map.ascii().split(String.fromCharCode(10)).map(r => [...r]);
  for (const [x0, z0, x1, z1, ch] of marks) for (const [a0, b0, a1, b1] of [[x0, z0, x1, z1], [-x1, -z1, -x0, -z0]]) {
    for (let j = map.cj(Math.min(b0, b1) + 0.01); j <= map.cj(Math.max(b0, b1) - 0.01); j++) for (let i = map.ci(Math.min(a0, a1) + 0.01); i <= map.ci(Math.max(a0, a1) - 0.01); i++) if (rows[j]?.[i] !== undefined && rows[j][i] !== ' ') rows[j][i] = ch;
  }
  return rows.map(r => r.join('')).join(String.fromCharCode(10));
}

// (2026-11-17) a container yard: two single containers side by side whose tops are one walkable deck, a stair up at the
// west end, and a second container across the far half (cover on the deck)
function dockContainers(k, theme, rng) {
  const colors = ['#b5452e', '#2e6fb5', '#3d8a4a', '#c99a2e', '#6a6f78'];
  const H = 2.6;
  for (const z of [-1.25, 1.25]) {
    const c = rng.pick(colors);
    k.floor([0, H / 2, z], [6, H, 2.4], c);
    for (let i = 0; i < 9; i++) k.box([-2.6 + i * 0.65, H / 2, z + Math.sign(z) * 1.21], [0.12, H - 0.3, 0.04], shade(c, 0.82));
  }
  k.solid([1.6, H + 1.2, 0], [2.4, 2.4, 4.8], rng.pick(colors));
  k.at(-3 - H * RUN / 2 - 0.05, 0, 0, Math.PI / 2, kk => stairs(kk, { width: 2.2, rise: H, run: H * RUN, color: theme.metal, railColor: theme.trim }));
  k.tags?.add('container');
}
// a harbour crane: a gantry on four legs with a long jib over the water and a hook
export function dockCrane(k, theme) {
  const y = theme.accent[2] || '#e0b030', red = theme.accent[0];
  for (const [x, z] of [[-1.8, -1.6], [1.8, -1.6], [-1.8, 1.6], [1.8, 1.6]]) k.solid([x, 4.5, z], [0.4, 9, 0.4], y);
  k.box([0, 9.2, 0], [4.2, 0.5, 3.8], y);
  k.box([0, 10.4, 0], [2.4, 2, 2.4], red);
  k.box([0, 11.6, 5], [0.7, 0.7, 13], y);
  k.box([0, 11.6, -3.2], [0.7, 0.7, 4], y);
  k.box([0, 10.6, -4.8], [1.6, 1.6, 1.6], '#4a4a50');
  k.box([0, 8.4, 10], [0.06, 6.4, 0.06], '#333333');
  k.box([0, 5.2, 10], [1.4, 0.6, 1.4], theme.metal);
  k.tags?.add('crane');
}

// ---------------------------------------------------------------------------------------------------------------
// 川を挟んだ撃ち合い
// (round 1 of widening, 2026-11-17) `docks`: the same skeleton as a harbour's warehouse district - a straight dock
// basin instead of the river, swing bridges, a floating pontoon instead of the ford, warehouses with roof decks, yards
// of containers to climb (a stair up to their top) and a crane (港の倉庫街: 「コンテナが積まれていて、上に登ったり
// 間を抜けたり」)
export function planRiver(stage, { rng: layoutRng, vary = 0, docks = false } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = flatIsland();
  // the river: one stream from the north edge to the south edge, meandering and changing width, point-symmetric
  // about the centre (x(z) is odd, the width even) so neither team is favoured
  // two-way choices on different bits of the press number, so no two of five presses share them all
  const A = pickVary(lr, [4, 4.8], vary, vary - 1, [6.4, 2.4, 5.6, 3.2]), L = pickVary(lr, [20, 24], vary, (vary >> 1) & 1, [16, 26]), W0 = pickVary(lr, [7.6, 8.4], vary, (vary >> 2) & 1);
  const riverX = z => (docks ? 0 : A * Math.sin(Math.PI * z / L));
  const halfW = z => (docks ? W0 + 0.8 : W0 + 1.6 * Math.cos(Math.PI * z / 13)) / 2;
  const liquid = liquidOf(theme);
  for (let z = -30; z <= 30; z += 0.5) map.circle(riverX(z), z, halfW(z), c => c && { h: -1.0, s: liquid, depth: 0.8 });
  // the ford in the middle: a shallow bar of gravel just under the surface
  const FZ = 3;
  map.rect(-12, -FZ, 12, FZ, c => c && (c.s === liquid ? { h: -0.3, s: 'ford' } : c));
  const FZE = map.cellBounds(0, -FZ, 0, FZ).z1; // the ford's real edge on the 2 m grid
  // the banks: a strip of grass along the water, its edge a stone kerb (the parapet on the drop is stone too)
  const stone = shade(theme.rock[0], 1.08);
  const wet = c => c && (c.s === liquid || c.s === 'ford');
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const c = map.get(i, j);
    if (!c || wet(c) || c.h !== 0) continue;
    let near = 99;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) if (wet(map.get(i + di, j + dj))) near = Math.min(near, Math.max(Math.abs(di), Math.abs(dj)));
    if (near <= 2) map.set(i, j, { ...c, s: near === 1 ? 'path' : 'grass', railColor: stone });
  }
  // where the water is at a row (the real cells), for bridges and the ford
  const span = z => { const j = map.cj(z); let lo = null, hi = null; for (let i = 0; i < map.W; i++) if (wet(map.get(i, j))) { lo = lo ?? map.cx(i) - 1; hi = map.cx(i) + 1; } return [lo, hi]; };
  const zN = pickVary(lr, [-16, -14], vary, ((vary >> 2) ^ vary) & 1);
  const [w0, w1] = span(zN), xN = (w0 + w1) / 2, BL = Math.ceil(w1 - w0 + 4.4);
  // bridge landings: no parapet where a bridge meets the bank
  openSym(map, w0 - 1.2, zN, 2.2); openSym(map, w1 + 1.2, zN, 2.2);
  map.rect(-36, -5, -27, 5, { h: 0, s: 'team_a' }, c => !!c);
  map.rect(27, -5, 36, 5, { h: 0, s: 'team_b' }, c => !!c);
  // the west bank (the east bank is the same turned): three lanes lead from the spawn to the north bridge, the ford
  // and the south bridge; between them stand blocks of houses with walled yards, groves fill the corners
  const hx = pickVary(lr, [-17, -16], vary, vary & 1), hz = pickVary(lr, [8, 9], vary, (vary >> 1) & 1);
  const house = { x: hx, z: hz, w: 7, d: 6, h: 3.2 };
  const tower = { x: w0 - 5, z: zN + lr.pick([6, 7]) };
  const blockN = { x0: -27, x1: -15, z0: zN + 4.5, z1: -4.5 }; // between the north lane and the ford lane
  terrainPiece(stage, map, docks ? '港の岸壁と船だまりの地形' : '川と岸の地形');
  spawnPiece(stage, '西チームの出撃地点', [-31, 0, 0], theme.teamA, true);
  spawnPiece(stage, '東チームの出撃地点', [31, 0, 0], theme.teamB, false);
  pair(stage, docks ? '港の跳ね橋' : '石の橋', 'bridge', k => k.at(xN, 0, zN, Math.PI / 2, kk => archBridge(kk, theme, { len: BL, width: 3.4, deckY: 0.05 })), docks ? '港の跳ね橋' : '石の橋');
  stage.piece(docks ? '浮き桟橋' : '浅瀬', 'route', k => {
    // a sheet of shallow water over the gravel bar, stepping stones and posts marking its edges (looks only)
    for (let j = map.cj(-FZE + 0.01); j <= map.cj(FZE - 0.01); j++) for (let i = 0; i < map.W; i++) if (map.get(i, j)?.s === 'ford') k.box([map.cx(i), -0.2, map.cz(j)], [2.02, 0.04, 2.02], theme.water, { m: 'water', shadow: false });
    for (let i = 0; i < 7; i++) { const z = -FZ + 0.8 + (i % 3) * 2.2, x = riverX(z) - halfW(z) + 1.2 + i * 1.1; k.part('rock', [x, -0.2, z], [0.9, 0.3, 0.8], theme.rock[i % theme.rock.length], { m: 'rock' }); }
    for (const s of [-1, 1]) { const [a0, a1] = span(s * (FZ - 1)); for (const x of [a0 + 0.4, (a0 + a1) / 2, a1 - 0.4]) k.box([x, 0.1, s * (FZE + 0.3)], [0.2, 0.9, 0.2], theme.wood); }
    if (docks) for (let z = -FZ; z <= FZ; z += 2) k.box([0, -0.12, z], [W0 + 2, 0.16, 1.7], shade(theme.wood, 0.9));
  }, { label: docks ? '浮き桟橋（船だまりの真ん中）' : '浅瀬（川の真ん中）' });
  pair(stage, docks ? '岸の倉庫' : '岸の家', 'building', k => k.at(house.x, 0, house.z, 0, kk => roofHouse(kk, theme, rng, { w: house.w, d: house.d, h: house.h, color: docks ? shade(theme.metal, 1.25) : theme.wall[0], stairSide: -1 })), docks ? '岸の倉庫（屋上に上がれる）' : '岸の家（屋上に上がれる）');
  pair(stage, '橋の見張り台', 'route', k => k.at(tower.x, 0, tower.z, Math.PI, kk => watchtower(kk, theme)), '橋の見張り台（高所）');
  pair(stage, docks ? '倉庫の並び' : '岸の家並み', 'building', k => {
    // the block between the north lane and the ford lane: two houses wall to wall and a walled yard
    k.at(-23, 0, (blockN.z0 + blockN.z1) / 2 - 0.5, 0, kk => blockBuilding(kk, theme, rng, { w: 7, d: blockN.z1 - blockN.z0 - 1.6, h: 4.2, color: theme.wall[1] || theme.wall[0] }));
    k.at(-17.6, 0, blockN.z1 - 2.4, 0, kk => blockBuilding(kk, theme, rng, { w: 3.6, d: 3.6, h: 3.4, color: theme.wall[0] }));
    // the house's neighbour south of the ford lane
    k.at(-24.5, 0, hz + 0.5, 0, kk => blockBuilding(kk, theme, rng, { w: 4.6, d: 6, h: 4.2, color: theme.wall[2] || theme.wall[0] }));
  }, docks ? '倉庫の並び' : '岸の家並み');
  pair(stage, '塀と生け垣', 'cover', k => {
    // garden walls (head-high) that close the blocks toward the lanes and leave gaps to run through
    const wall = (x, z, len, ry, hh = 2.0) => k.at(x, 0, z, ry, kk => { kk.solid([0, hh / 2, 0], [len, hh, 0.5], shade(theme.wall[0], 0.92)); kk.box([0, hh + 0.06, 0], [len + 0.1, 0.12, 0.62], theme.trim); });
    wall(-21, blockN.z0 + 0.3, 8, 0);
    wall(-15.2, (blockN.z0 + blockN.z1) / 2 - 2, 4.2, Math.PI / 2);
    wall(-21, hz + 4.6, 9, 0);
    wall(-27.6, hz - 1, 5, Math.PI / 2);
    // low walls along the bank as cover over the water
    for (const z of [-22, -9, 12, 20]) { const x = riverX(z) - halfW(z) - 2.6; k.at(x, 0, z, Math.PI / 2, kk => lowWall(kk, theme, 3)); }
    k.at(riverX(-6) - halfW(-6) - 3.2, 0, -6, 0, kk => { crate(kk, theme, rng, 1.1); kk.at(1.2, 0, 0.4, 0.3, k3 => crate(k3, theme, rng, 0.9)); });
    k.at(riverX(6) - halfW(6) - 3.4, 0, 6, 0, kk => { barrel(kk, theme, rng); kk.at(0.9, 0, 0.3, 0, k3 => barrel(k3, theme, rng)); });
  }, '塀と生け垣');
  if (docks) {
    // the container yards in the corners: single containers whose tops are walkable with a stair up at one end and a
    // second tier across the far half (cover on the deck); a crane over the south yard
    pair(stage, 'コンテナの山', 'route', k => {
      for (const [cx, cz] of [[-24, -23.5], [-27, 21.5], [-15, 24]]) k.at(cx, 0, cz, 0, kk => dockContainers(kk, theme, rng));
    }, 'コンテナの山（上に登れる）');
    pair(stage, '港のクレーン', 'dressing', k => k.at(-14, 0, -25.5, 0, kk => dockCrane(kk, theme)), '港のクレーン');
  }
  pair(stage, docks ? '岸壁の街灯と係船柱' : '岸の木立', 'dressing', k => {
    // groves in the corners beyond the bridge lanes and a line of trees along the bank
    if (!docks) for (const [cx, cz] of [[-24, -23], [-14, -24.5], [-28, 21], [-21, 23]]) for (const [dx, dz] of [[0, 0], [2.2, 0.8], [-1.6, 1.6], [0.6, -2]]) k.at(cx + dx, 0, cz + dz, 0, kk => tree(kk, theme, rng, theme.tree, 0.85));
    if (!docks) for (const z of [-26, 25]) { const x = riverX(z) - halfW(z) - 2.4; k.at(x, 0, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.8)); }
    if (docks) for (let z = -24; z <= 24; z += 4) { if (Math.abs(z - zN) < 3 || Math.abs(z + zN) < 3 || Math.abs(z) < FZ + 1) continue; k.cyl([riverX(z) - halfW(z) - 0.7, 0.35, z], [0.45, 0.7, 0.45], '#2a2a2e', { seg: 10 }); }
    for (const [x, z] of [[w0 - 2.2, zN - 2.6], [-26, 6.5]]) k.at(x, 0, z, 0, kk => lamp(kk, theme));
    // reeds and stones along the water's edge (looks only)
    if (!docks) for (let z = -24; z <= 24; z += 3.5) { if (Math.abs(z - zN) < 3 || Math.abs(z + zN) < 3 || Math.abs(z) < FZ + 1) continue; const x = riverX(z) - halfW(z) - 0.9; k.part('cone', [x, 0.5, z], [0.5, 1.0, 0.5], shade(theme.grass, 0.85), { m: 'leaf' }); k.part('rock', [x - 0.6, 0.15, z + 1.2], [0.7, 0.3, 0.6], theme.rock[0], { m: 'rock' }); }
  }, docks ? '岸壁の街灯と係船柱' : '岸の木立');
  const center = [0, -0.3, 0];
  const zone = 9.2; // the crossing zones reach the banks the routes call neutral (|x| > 8.6)
  const crossing = { north: [zN - 3.6, zN + 3.6], ford: [-FZE - 0.6, FZE + 0.6], south: [-zN - 3.6, -zN + 3.6] };
  const inCross = (key, x, z) => Math.abs(x) < zone && z > crossing[key][0] && z < crossing[key][1];
  return {
    map,
    grid: gridOf(map, [[house.x - house.w / 2, house.z - house.d / 2, house.x + house.w / 2, house.z + house.d / 2, '#'], [-26.5, blockN.z0 + 0.8, -19.5, blockN.z1 - 1.8, '#'], [-19.4, blockN.z1 - 4.2, -15.8, blockN.z1 - 0.6, '#'], [-26.8, hz - 2.5, -22.2, hz + 3.5, '#'], [tower.x - 2, tower.z - 2, tower.x + 2, tower.z + 2, 'T'], [xN - BL / 2, zN - 1.7, xN + BL / 2, zN + 1.7, '=']]),
    anchors: { spawn: sW, goal: sE, defender: [sE[0] + 1, 0, sE[2]] },
    districts: [
      { id: 'west', name: '西チームの出撃地点', p: sW },
      { id: 'east', name: '東チームの出撃地点', p: sE },
      { id: 'center', name: '浅瀬（中央）', p: center },
      { id: 'bridgeN', name: '北の橋', p: [xN - BL / 2 + 0.6, 0, zN] },
      { id: 'bridgeS', name: '南の橋', p: [-xN + BL / 2 - 0.6, 0, -zN] },
      { id: 'roofW', name: '西の家の屋上', p: [house.x, house.h, house.z] },
      { id: 'roofE', name: '東の家の屋上', p: [-house.x, house.h, -house.z] },
      { id: 'towerW', name: '西の見張り台', p: [tower.x, 3.0, tower.z] },
      { id: 'towerE', name: '東の見張り台', p: [-tower.x, 3.0, -tower.z] },
    ],
    // three crossings, each one alone joins the banks: the north bridge, the ford and the south bridge
    routes: [
      { id: 'north', name: '北の橋', test: (x, y, z) => inCross('north', x, z) },
      { id: 'ford', name: '浅瀬', test: (x, y, z) => inCross('ford', x, z) },
      { id: 'south', name: '南の橋', test: (x, y, z) => inCross('south', x, z) },
    ],
    neutral: x => Math.abs(x) > 8.6,
    tactical: docks ? { type: 'docks', typeName: '港の倉庫街の撃ち合い', teams: TEAMS, crossings: 3 } : { type: 'river', typeName: '川を挟んだ撃ち合い', teams: TEAMS, crossings: 3 },
    variant: { bend: `${A},${L},${W0}`, bridge: zN, house: `${hx},${hz}` },
    story: docks ? `港の倉庫街の撃ち合い：西と東の出撃地点の間を、幅${Math.round(W0 + 0.8)}mほどのまっすぐな船だまりが島の端から端まで通ります。渡れるのは北と南の跳ね橋と、真ん中の浮き桟橋の3か所だけです。` +
      `浮き桟橋はいちばん近道ですが、身を隠す物がありません。両岸には屋上に上がれる倉庫と倉庫の並び、階段で上に登れるコンテナの山があり、上から橋と桟橋を見張れます。奥にはクレーンが立っています。` : `川を挟んだ撃ち合い：西と東の出撃地点の間を、幅${Math.round(W0 - 0.8)}〜${Math.round(W0 + 0.8)}mの川が島の端から端まで曲がりながら流れます。渡れるのは北の石の橋・南の石の橋と、真ん中の浅瀬の3か所だけ。` +
      `浅瀬はいちばん近道ですが、膝まで水に浸かって身を隠す物がありません。橋は少し遠回りで、岸の見張り台から見張られています。両岸の家並み・塀・木立の間に、2本の橋と浅瀬へ向かう3本の通り道があり、岸の低い壁と屋上に上がれる家から川越しに撃ち合います。点対称なので、どちらのチームも不利になりません。`,
    customChecks: ({ at, search }) => {
      // with all three crossings closed the banks are cut apart: the river cannot be crossed anywhere else
      const shut = search(at(sW), { blockedNodes: n => ['north', 'ford', 'south'].some(key => inCross(key, n.x, n.z)) });
      const cut = !shut.reached(at(sE));
      return {
        checks: [{ id: 'river', ok: cut, label: '川は橋2本と浅瀬の3か所でしか渡れない', detail: cut ? '3か所を閉じると向こう岸へ行けない' : '橋と浅瀬のほかにも渡れる所があります' }],
        metrics: { crossings: 3 },
      };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 狙撃の谷
export function planSniper(stage, { rng: layoutRng } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = flatIsland();
  const VZ = 6, LZ = 12, LH = 2.4, RH = 4.8, YX = 26; // valley half-width, ledge outer z, heights, yard edge
  const ledge = c => c && { h: LH, s: 'ground', wall: theme.rock[0] };
  const ridge = c => c && { h: RH, s: 'grass', wall: theme.rock[1] || theme.rock[0] };
  map.rect(-YX, -26, YX, -LZ, ridge); map.rect(-YX, LZ, YX, 26, ridge);
  map.rect(-YX, -LZ, YX, -VZ, ledge); map.rect(-YX, VZ, YX, LZ, ledge);
  map.rect(-YX, -VZ, YX, VZ, c => c && { h: 0, s: 'path' });
  map.rect(-36, -5, -29, 5, { h: 0, s: 'team_a' }, c => !!c);
  map.rect(29, -5, 36, 5, { h: 0, s: 'team_b' }, c => !!c);
  // stairs (west half; turned for the east): yard -> both ledges, ledge -> ridge, and valley -> ledge mid-way
  const midX = lr.pick([-12, -10]), upX = lr.pick([-20, -18]);
  const st = [
    { x: -YX - LH * RUN, z: -(VZ + LZ) / 2, ux: 1, uz: 0, h0: 0, rise: LH }, // west yard up onto the north ledge
    { x: -YX - LH * RUN, z: (VZ + LZ) / 2, ux: 1, uz: 0, h0: 0, rise: LH }, // and onto the south ledge
    { x: upX, z: -LZ + (RH - LH) * RUN, ux: 0, uz: -1, h0: LH, rise: RH - LH, onLedge: true }, // north ledge up to the ridge
    { x: upX + 3, z: LZ - (RH - LH) * RUN, ux: 0, uz: 1, h0: LH, rise: RH - LH, onLedge: true }, // south ledge up to the ridge
    { x: midX, z: -VZ + LH * RUN, ux: 0, uz: -1, h0: 0, rise: LH }, // valley floor up to the north ledge
  ];
  for (const s of st) { const tx = s.x + s.ux * s.rise * RUN, tz = s.z + s.uz * s.rise * RUN; openSym(map, tx + s.ux * 0.8, tz + s.uz * 0.8, 1.7); if (!s.onLedge) openSym(map, s.x - s.ux * 0.5, s.z - s.uz * 0.5, 1.2); }
  // (2026-12-08, docs chapter 65) not at x -20: the stair's foot was then 0.75 m from the ridge's edge wall, and the way on
  // was a 0.3 m strip beside the stair (the walker's check found it)
  const nest = { x: lr.pick([-19, -17]), z: -18, h: RH + 2.4 };
  terrainPiece(stage, map, '谷と尾根の地形');
  spawnPiece(stage, '西チームの出撃地点', [-31, 0, 0], theme.teamA, true);
  spawnPiece(stage, '東チームの出撃地点', [31, 0, 0], theme.teamB, false);
  pair(stage, '谷と尾根の階段', 'route', k => {
    for (const s of st) k.at(s.x, s.h0, s.z, Math.atan2(-s.ux, -s.uz), kk => stairs(kk, { width: 2.6, rise: s.rise, run: s.rise * RUN, color: theme.path, railColor: theme.trim, side: theme.wallDark }));
  }, '谷と尾根の階段');
  pair(stage, '狙撃台', 'route', k => k.at(nest.x, RH, nest.z, 0, kk => {
    // a sandbagged deck on the ridge, its open side looking east down the valley
    kk.floor([0, 2.2, 0], [4.4, 0.4, 4.4], theme.wood);
    for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) kk.solid([x, 1.0, z], [0.35, 2.0, 0.35], shade(theme.wood, 0.7));
    for (const [x, z, w, d] of [[2.05, 0, 0.5, 4.4], [0, 2.05, 4.4, 0.5]]) kk.solid([x, 2.4 + 0.45, z], [w, 0.9, d], theme.wall[1] || theme.wall[0]);
    kk.at(0, 2.4, -2.1, 0, k3 => railing(k3, { length: 4.4, axis: 'x', color: theme.trim }));
    kk.at(-2.2 - 2.4 * RUN, 0, 0, -Math.PI / 2, k3 => stairs(k3, { width: 2, rise: 2.4, run: 2.4 * RUN, color: theme.wood, railColor: theme.trim }));
    kk.box([0, 4.6, 0], [4.8, 0.2, 4.8], rng.pick(theme.accent));
    for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) kk.box([x, 3.5, z], [0.2, 2.2, 0.2], shade(theme.wood, 0.7));
  }), '狙撃台（尾根の高所）');
  // the covered way: a roof over the south ledge on the west half (and the north ledge on the east half), kept
  // clear of the lines the nests look down
  const cov = { x0: lr.pick([-24, -22]), x1: lr.pick([-8, -6]) };
  pair(stage, '屋根つきの岩棚', 'cover', k => {
    const z = (VZ + LZ) / 2, len = cov.x1 - cov.x0;
    k.floor([(cov.x0 + cov.x1) / 2, LH + 3.4, z + 0.4], [len, 0.4, LZ - VZ + 0.8], shade(theme.wall[1] || theme.wall[0], 0.9));
    for (let x = cov.x0 + 1; x <= cov.x1 - 0.5; x += 4.5) k.solid([x, LH + 1.6, VZ + 0.45], [0.5, 3.2, 0.5], theme.wall[0]);
    for (let x = cov.x0 + 2; x < cov.x1; x += 6) k.at(x, LH, z, 0, kk => { crate(kk, theme, rng, 1.0); });
  }, '屋根つきの岩棚');
  pair(stage, '谷の岩と遮蔽物', 'cover', k => {
    // the valley stays open: a few low rocks and a broken cart; walls along the ledge edges
    for (const [x, z, s] of [[-18, 2.5, 1.0], [-8, -3, 0.9]]) k.part('rock', [x, s / 2, z], [1.8, s, 1.4], theme.rock[0], { m: 'rock' });
    for (const [x, z] of [[-18, 2.5], [-8, -3]]) k.collider([x, 0.45, z], [1.5, 0.9, 1.1], false);
    k.at(-14, 0, -2, 0.4, kk => { kk.solid([0, 0.6, 0], [2.6, 1.2, 1.4], theme.wood); kk.cyl([1.0, 0.4, 0.8], [0.8, 0.15, 0.8], '#2b2b2b', { rx: Math.PI / 2 }); });
    for (const [x, z] of [[-24, -9], [-6, 9], [-15, -9]]) k.at(x, LH, z, Math.PI / 2, kk => lowWall(kk, theme, 2.2));
    for (const [x, z] of [[-10, -20], [-4, -16], [-24, 19], [-12, 22]]) k.part('rock', [x, RH + 0.6, z], [2.2, 1.2, 1.8], theme.rock[1] || theme.rock[0], { m: 'rock' });
    for (const [x, z] of [[-10, -20], [-4, -16], [-24, 19], [-12, 22]]) k.collider([x, RH + 0.55, z], [1.8, 1.1, 1.4], false);
    for (const [x, z] of [[-28, -12], [-31, 14], [-6, 23]]) k.at(x, x < -26 ? 0 : RH, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.9));
  }, '谷の岩と遮蔽物');
  pair(stage, '尾根の岩と小屋', 'cover', k => {
    // the ridges are rough ground: rock outcrops, a ruined hut and trees to move between (none on the nest's line)
    k.at(8, RH, -22, 0, kk => blockBuilding(kk, theme, rng, { w: 5, d: 3.6, h: 2.8, color: theme.wall[1] || theme.wall[0] }));
    for (const [x, z] of [[-14, -15], [4, -15], [16, -16], [22, -23], [-8, -24], [-2, -14.5]]) { k.part('rock', [x, RH + 0.6, z], [2.0, 1.2, 1.6], theme.rock[0], { m: 'rock' }); k.collider([x, RH + 0.55, z], [1.6, 1.1, 1.2], false); }
    for (const [x, z] of [[12, -25], [-12, -25], [24, -15]]) k.at(x, RH, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.85));
    for (const [x, z] of [[-30, -10], [-30, 10]]) k.at(x, 0, z, 0, kk => { crate(kk, theme, rng, 1.0); kk.at(1.1, 0, 0.3, 0.2, k3 => barrel(k3, theme, rng)); });
  }, '尾根の岩と小屋');
  stage.piece('谷の真ん中', 'cover', k => {
    objective(k, theme, 0, 0, 0, theme.glow, 2.4);
    k.part('rock', [0, 0.45, 2.6], [1.6, 0.9, 1.0], theme.rock[0], { m: 'rock' }); k.collider([0, 0.45, 2.6], [1.4, 0.9, 0.8], false);
    k.part('rock', [0, 0.45, -2.6], [1.6, 0.9, 1.0], theme.rock[0], { m: 'rock' }); k.collider([0, 0.45, -2.6], [1.4, 0.9, 0.8], false);
  }, { label: '谷の真ん中' });
  const nestEye = [nest.x + 1, RH + 2.4 + 1.6, nest.z + 1];
  return {
    map,
    grid: gridOf(map, [...st.map(q => { const ex = q.x + q.ux * q.rise * RUN, ez = q.z + q.uz * q.rise * RUN; return [Math.min(q.x, ex) - 1.3 * Math.abs(q.uz), Math.min(q.z, ez) - 1.3 * Math.abs(q.ux), Math.max(q.x, ex) + 1.3 * Math.abs(q.uz), Math.max(q.z, ez) + 1.3 * Math.abs(q.ux), '/']; }), [cov.x0, VZ, cov.x1, LZ, 'R'], [nest.x - 2.2, nest.z - 2.2, nest.x + 2.2, nest.z + 2.2, 'N'], [5.5, -23.8, 10.5, -20.2, '#']]),
    anchors: { spawn: sW, goal: sE, defender: [sE[0] + 1, 0, sE[2]] },
    districts: [
      { id: 'west', name: '西チームの出撃地点', p: sW },
      { id: 'east', name: '東チームの出撃地点', p: sE },
      { id: 'center', name: '谷の真ん中', p: [0, 0, 4] },
      { id: 'ledgeN', name: '北の岩棚', p: [-2, LH, -(VZ + LZ) / 2] },
      { id: 'ledgeS', name: '南の岩棚', p: [2, LH, (VZ + LZ) / 2] },
      { id: 'ridgeN', name: '北の尾根', p: [0, RH, -20] },
      { id: 'ridgeS', name: '南の尾根', p: [0, RH, 20] },
      { id: 'nestW', name: '西の狙撃台', p: [nest.x, RH + 2.4, nest.z] },
      { id: 'nestE', name: '東の狙撃台', p: [-nest.x, RH + 2.4, -nest.z] },
    ],
    routes: [
      { id: 'valley', name: '谷底', test: (x, y, z) => Math.abs(z) <= VZ + 0.4 && y < 1 },
      { id: 'north', name: '北の岩棚と尾根', test: (x, y, z) => z < -VZ + 0.4 },
      { id: 'south', name: '南の岩棚と尾根', test: (x, y, z) => z > VZ - 0.4 },
    ],
    neutral: x => Math.abs(x) > YX + 0.5,
    tactical: { type: 'sniper', typeName: '狙撃の谷', teams: TEAMS, valley: YX * 2 },
    variant: { nest: nest.x, stairs: `${midX},${upX}`, cover: `${cov.x0},${cov.x1}` },
    story: `狙撃の谷：西と東の出撃地点を、長さ${YX * 2}mのまっすぐな谷が結びます。谷底は開けていて、尾根の上の狙撃台から端まで見通せます。` +
      `谷の両側には一段上の岩棚と、さらに上の尾根があり、片側の岩棚には屋根がかかっているので、狙撃を避けて回り込めます。谷底・北・南のどの道でも相手の陣地へ行けます。点対称なので、どちらのチームも不利になりません。`,
    customChecks: ({ see }) => {
      // from the nest, a player standing on the valley floor is seen far down the valley (the distance balance
      // is the shared three-route check's)
      const targets = [0, 5, 10, 15, 20, 25].map(x => [x, 1.2, 1.5]);
      const seen = targets.filter(t => see(nestEye, t));
      const far = seen.length ? Math.round(Math.max(...seen.map(t => Math.hypot(t[0] - nestEye[0], t[2] - nestEye[2])))) : 0;
      return {
        checks: [
          { id: 'longsight', ok: seen.length >= 4 && far >= 40, label: '狙撃台から谷底を40m以上見通せる', detail: `谷底の${seen.length}/${targets.length}か所が見える・最も遠い${far}m` },
        ],
        metrics: { longsight: far },
      };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 十字路の市街戦
export function planCrossing(stage, { rng: layoutRng, vary = 0 } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = flatIsland();
  const SW = 4, PR = 6.5, PH = 0.45; // half street width, plaza radius and its step
  map.rect(-36, -SW, 36, SW, c => c && { h: 0, s: 'path' });
  map.rect(-SW, -26, SW, 26, c => c && { h: 0, s: 'path' });
  map.circle(0, 0, PR, c => c && { h: PH, s: 'plaza' });
  map.rect(-36, -6, -28, 6, { h: 0, s: 'team_a' }, c => !!c);
  map.rect(28, -6, 36, 6, { h: 0, s: 'team_b' }, c => !!c);
  // the two west quadrants (north z<0 and south z>0), each split by an alley along x and one along z into lots;
  // the east quadrants are the same turned half a turn
  const xa = pickVary(lr, [-17, -15], vary, vary & 1), zaN = pickVary(lr, [-15, -13], vary, (vary >> 1) & 1), zaS = pickVary(lr, [13, 15], vary, (vary >> 2) & 1);
  const AW = 3;
  const lotsOf = (zIn, zOut, za) => {
    const zs = zIn < 0 ? [[zOut, za - AW / 2], [za + AW / 2, zIn]] : [[zIn, za - AW / 2], [za + AW / 2, zOut]];
    return [[-27, xa - AW / 2], [xa + AW / 2, -SW - 1.2]].flatMap(([x0, x1]) => zs.map(([z0, z1]) => ({ x0, x1, z0, z1 })));
  };
  const lots = [...lotsOf(-SW - 1.2, -22, zaN), ...lotsOf(SW + 1.2, 22, zaS)];
  // the lot at the corner of the crossroads in each quadrant holds a house with a roof deck
  const corner = l => l.x1 > -SW - 2 && (Math.abs(l.z0) < SW + 2 || Math.abs(l.z1) < SW + 2);
  const deckLot = pickVary(lr, lots.filter(corner), vary);
  terrainPiece(stage, map, '十字路と街区の地面');
  spawnPiece(stage, '西チームの出撃地点', [-31, 0, 0], theme.teamA, true);
  spawnPiece(stage, '東チームの出撃地点', [31, 0, 0], theme.teamB, false);
  const DH = 3.6;
  const deck = { x: (deckLot.x0 + deckLot.x1) / 2, z: (deckLot.z0 + deckLot.z1) / 2, w: Math.min(8, deckLot.x1 - deckLot.x0 - 4.6), d: Math.min(7, deckLot.z1 - deckLot.z0 - 2) };
  lots.forEach((l, i) => {
    if (l === deckLot) return;
    const w = l.x1 - l.x0 - 1.2, d = l.z1 - l.z0 - 1.2, h = lr.pick([3.4, 4.2, 4.8]), col = theme.wall[i % theme.wall.length];
    // a narrow gap through the bigger blocks so the alleys are not all long straight runs
    pair(stage, `街区の建物${i + 1}`, 'building', k => k.at((l.x0 + l.x1) / 2, 0, (l.z0 + l.z1) / 2, 0, kk => blockBuilding(kk, theme, rng, { w, d, h, color: col })), `街区の建物${i + 1}`);
  });
  pair(stage, '屋上に上がれる角の家', 'building', k => k.at(deck.x, 0, deck.z, deckLot.z0 < 0 ? 0 : Math.PI, kk => roofHouse(kk, theme, rng, { w: deck.w, d: deck.d, h: DH, color: theme.wall[0], stairSide: -1 })), '屋上に上がれる角の家');
  pair(stage, '十字路の遮蔽物', 'cover', k => {
    // on the avenue: a broken-down truck, low walls and crates; in the alleys: bins and barrels
    k.at(-15, 0, 1.6, 0, kk => { kk.solid([0, 1.1, 0], [5, 2.2, 2.2], theme.accent[0]); kk.box([2.8, 0.9, 0], [1.4, 1.8, 2.1], shade(theme.accent[0], 0.8)); for (const sx of [-1.6, 1.6]) for (const sz of [-1.15, 1.15]) kk.cyl([sx, 0.45, sz], [0.9, 0.3, 0.9], '#2b2b2b', { rx: Math.PI / 2 }); });
    k.at(-8, 0, -2.6, 0, kk => lowWall(kk, theme, 2.4));
    k.at(-22, 0, -2.2, 0, kk => lowWall(kk, theme, 2.2));
    k.at(-2.4, 0, -14, Math.PI / 2, kk => lowWall(kk, theme, 2.6));
    k.at(2.2, 0, -20, 0.2, kk => { crate(kk, theme, rng, 1.1); kk.at(1.2, 0, 0.3, 0.3, k3 => crate(k3, theme, rng, 0.9)); });
    k.at(-1.8, 0, 19, 0, kk => { barrel(kk, theme, rng); kk.at(0.9, 0, 0.2, 0, k3 => barrel(k3, theme, rng)); });
    k.at(xa, 0, zaN - 4.5, 0, kk => crate(kk, theme, rng, 0.9));
    k.at(xa, 0, zaS + 4.5, 0, kk => barrel(kk, theme, rng));
  }, '十字路の遮蔽物');
  pair(stage, '通りの灯りと旗', 'dressing', k => {
    for (const [x, z] of [[-SW - 0.6, -10], [-SW - 0.6, 10], [-12, -SW - 0.6], [-24, SW + 0.6]]) k.at(x, 0, z, 0, kk => lamp(kk, theme));
    for (const [x, z] of [[-26, -24], [-30, 20]]) k.at(x, 0, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.85));
    k.at(-SW - 0.4, 3.2, -SW - 0.4, 0, kk => banner(kk, theme.teamA, 1.6));
  }, '通りの灯りと旗');
  // the avenues read from above: darker paving, curbs, a dashed centre line and zebra crossings at the square
  stage.piece('大通りの舗装と線', 'dressing', k => {
    const dark = shade(theme.path, 0.72);
    for (const [axis, len] of [['x', 72], ['z', 52]]) {
      const box = (c, a, b, sz, col) => k.box(axis === 'x' ? [c, a, b] : [b, a, c], axis === 'x' ? sz : [sz[2], sz[1], sz[0]], col, { shadow: false });
      box(0, 0.012, 0, [len - 4, 0.02, SW * 2 - 0.6], dark);
      for (const s2 of [-1, 1]) box(0, 0.05, s2 * (SW - 0.15), [len - 4, 0.1, 0.3], theme.trim);
      for (let t = -len / 2 + 4; t < len / 2 - 4; t += 3) if (Math.abs(t) > PR + 1.5) box(t, 0.03, 0, [1.6, 0.03, 0.18], '#f2f0e6');
    }
    for (const [x, z, ry] of [[-PR - 1.6, 0, 0], [PR + 1.6, 0, 0], [0, -PR - 1.6, Math.PI / 2], [0, PR + 1.6, Math.PI / 2]]) k.at(x, 0, z, ry, kk => { for (let t = -SW + 0.8; t < SW - 0.5; t += 1.1) kk.box([0, 0.035, t], [1.6, 0.03, 0.55], '#f2f0e6', { shadow: false }); });
  }, { label: '大通りの舗装と線' });
  stage.piece('十字路の広場', 'cover', k => {
    objective(k, theme, 0, PH, 0, theme.glow, 2.6);
    // a monument in the middle: cover from every street
    k.solid([0, PH + 0.6, 0], [2.4, 1.2, 2.4], shade(theme.wall[0], 0.85));
    k.solid([0, PH + 2.2, 0], [1.0, 2.0, 1.0], theme.trim);
    k.part('sphere', [0, PH + 3.6, 0], [1.1, 1.1, 1.1], theme.glow, { m: 'glow' });
  }, { label: '十字路の広場（中央）' });
  const C = [0, PH, 3.2];
  const arms = { W: [-13, -SW - 0.6, -PR - 0.2, SW + 0.6], E: [PR + 0.2, -SW - 0.6, 13, SW + 0.6], N: [-SW - 0.6, -13, SW + 0.6, -PR - 0.2], S: [-SW - 0.6, PR + 0.2, SW + 0.6, 13] };
  const inBox = (b, n) => n.x >= b[0] && n.x <= b[2] && n.z >= b[1] && n.z <= b[3];
  return {
    map,
    grid: gridOf(map, lots.map(l => (l === deckLot ? [deck.x - deck.w / 2, deck.z - deck.d / 2, deck.x + deck.w / 2, deck.z + deck.d / 2, 'D'] : [l.x0 + 0.6, l.z0 + 0.6, l.x1 - 0.6, l.z1 - 0.6, '#']))),
    anchors: { spawn: sW, goal: C, defender: [sE[0] + 1, 0, sE[2]] },
    districts: [
      { id: 'west', name: '西チームの出撃地点', p: sW },
      { id: 'east', name: '東チームの出撃地点', p: sE },
      { id: 'center', name: '十字路の広場', p: C },
      { id: 'north', name: '北の通りの端', p: [0, 0, -22] },
      { id: 'south', name: '南の通りの端', p: [0, 0, 22] },
      { id: 'alleyW', name: '西の路地', p: [xa, 0, zaN] },
      { id: 'alleyE', name: '東の路地', p: [-xa, 0, -zaN] },
      { id: 'roofW', name: '西の角の家の屋上', p: [deck.x, DH, deck.z] },
      { id: 'roofE', name: '東の角の家の屋上', p: [-deck.x, DH, -deck.z] },
    ],
    alternatives: [{ name: '十字路の広場', box: [-PR - 0.5, -PR - 0.5, PR + 0.5, PR + 0.5] }],
    altTargets: [{ id: 'east', name: '東チームの出撃地点', p: sE }, { id: 'north', name: '北の通りの端', p: [0, 0, -22] }, { id: 'south', name: '南の通りの端', p: [0, 0, 22] }],
    altLabel: '十字路を通らずに、路地と通りで相手の陣地へ回り込める',
    tactical: { type: 'crossing', typeName: '十字路の市街戦', teams: TEAMS, arms: 4 },
    variant: { alleys: `${xa},${zaN},${zaS}`, deck: lots.indexOf(deckLot) },
    story: `十字路の市街戦：東西の大通りと南北の大通りが町の真ん中で交わり、十字路の広場を取り合います。広場には西・東・北・南の4本の通りから入れます。` +
      `通りの間の街区には路地が通っていて、十字路を通らずに回り込めます。角の家の屋上からは広場を見下ろせ、大通りの壊れたトラックや低い壁が身を隠す場所になります。点対称なので、どちらのチームも不利になりません。`,
    customChecks: ({ path, at, search }) => {
      const a = path(at(sW), at(C)), b = path(at(sE), at([0, PH, -3.2]));
      const balance = a && b ? +(Math.min(a, b) / Math.max(a, b)).toFixed(2) : 0;
      // each street on its own leads into the crossroads (the other three closed near the square)
      const ok = Object.entries(arms).filter(([id]) => search(at(sW), { blockedNodes: n => Object.entries(arms).some(([o, box]) => o !== id && inBox(box, n)) }).reached(at(C))).map(([id]) => id);
      const names = { W: '西', E: '東', N: '北', S: '南' };
      return {
        checks: [
          { id: 'balance', ok: balance >= 0.9, label: '両チームから十字路までの距離がつり合う', detail: `西${Math.round(a)}m・東${Math.round(b)}m` },
          { id: 'arms', ok: ok.length === 4, label: '十字路へ4方向の通りのどれからでも入れる', detail: `入れる通り: ${ok.map(id => names[id]).join('・') || 'なし'}` },
        ],
        metrics: { balance, arms: ok.length },
      };
    },
  };
}
