// Map types for ways of playing (2026-11-16, docs chapter 41, mechanics.js). Both are askOnly: only a request (its
// words, the AI's layout or its requirements of kind play) chooses them, so random picks never change.
//   rally — 乗り物で走り回る撃ち合い (FPS): a wide field with a ring road and a middle road between the two spawns,
//           dunes between the roads (walkable, too rough for a car), buggies parked by each spawn. Point-symmetric.
//   maze  — かくれんぼの迷路の庭 (free): a hedge maze (head-high hedges) round a garden in the middle, with nooks at
//           the dead ends to hide in; a few walls are left open so the maze has loops (more ways to run).
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { crate, barrel, tree, shade, mix, rockLump, lamp, bench, landmark, planter, building } from '../kit.js';
import { envOf } from './fps.js';
import { flatIsland, terrainPiece, spawnPiece, objective, lowWall } from './fpsMore.js';
import { createRng, hashString } from '../rng.js';
import { flowerField, pond } from '../kitMore.js';

// a buggy: open frame, four big wheels, roll bar; solid (it blocks like a parked car)
export function buggy(k, theme, color) {
  k.collider([0, 0.75, 0], [3.0, 1.5, 1.9], false);
  k.box([0, 0.75, 0], [2.6, 0.45, 1.5], color);
  k.box([0.95, 0.95, 0], [0.7, 0.25, 1.4], shade(color, 0.8));
  k.box([-0.2, 1.05, 0], [0.7, 0.5, 0.6], '#2a2a2e');
  for (const z of [-0.65, 0.65]) k.box([-0.55, 1.55, z], [0.1, 1.1, 0.1], theme.metal);
  k.box([-0.55, 2.08, 0], [0.12, 0.1, 1.4], theme.metal);
  for (const x of [-1.0, 1.0]) for (const z of [-0.9, 0.9]) {
    k.cyl([x, 0.48, z], [0.96, 0.42, 0.96], '#1e1e22', { rx: Math.PI / 2, seg: 14 });
    k.cyl([x, 0.48, z + Math.sign(z) * 0.05], [0.42, 0.36, 0.42], theme.metal, { rx: Math.PI / 2, seg: 8 });
  }
  k.box([1.35, 0.85, 0.5], [0.06, 0.16, 0.3], '#fff4c0', { m: 'glow' });
  k.box([1.35, 0.85, -0.5], [0.06, 0.16, 0.3], '#fff4c0', { m: 'glow' });
  k.tags?.add('vehicle'); k.tags?.add('car');
}

function island(W, D) {
  const map = new TileMap(W, D);
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const x = map.cx(i), z = map.cz(j);
    if (Math.abs(x / (W / 2)) ** 8 + Math.abs(z / (D / 2)) ** 8 < 0.96) map.set(i, j, { h: 0, s: 'ground' });
  }
  return map;
}
const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
};

// ---------------------------------------------------------------------------------------------------------------
// 乗り物で走り回る撃ち合い
export const RALLY_SIZE = { width: 108, depth: 76 };
export function planRally(stage, { rng: layoutRng } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const { width: W, depth: D } = RALLY_SIZE;
  const map = island(W, D);
  const RW = 7; // road width: two buggies side by side
  const SX = 44; // spawns at x = -SX / +SX
  const ringZ = lr.pick([24, 26]), bend = lr.pick([10, 14]);
  // the west half of the roads (the east half is the same turned half a turn about the centre)
  const north = [[-SX, 0], [-SX + 6, -ringZ + 6], [-bend, -ringZ], [bend, -ringZ], [SX - 6, -ringZ + 6], [SX, 0]];
  const middle = [[-SX, 0], [-20, lr.pick([-3, 3])], [0, 0]];
  const roadLines = [north, north.map(([x, z]) => [-x, -z]), middle, middle.map(([x, z]) => [-x, -z])];
  const roadDist = (x, z) => Math.min(...roadLines.map(line => Math.min(...line.slice(0, -1).map((p, i) => segDist(x, z, p, line[i + 1]))))) - RW / 2;
  // dunes: sand mounds between the roads (west half; each has its point-symmetric twin). A player climbs their half-
  // metre steps; a car needs flat ground and stays on the roads. They fall away toward every road (half a metre per cell)
  const dunes = [[-30, -13], [-13, -14], [-29, 13], [-12, 14]].map(([x, z]) => ({ x: x + lr.range(-2, 2), z: z + lr.range(-1.5, 1.5), h: lr.pick([2.0, 2.5, 3.0]) })).map(d => ({ ...d, r: d.h * 4.4 }));
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const c = map.get(i, j);
    if (!c) continue;
    const x = map.cx(i), z = map.cz(j), rd = roadDist(x, z);
    if (rd <= 0) { map.set(i, j, { h: 0, s: 'path' }); continue; }
    let h = 0;
    for (const d of dunes) for (const [dx, dz] of [[d.x, d.z], [-d.x, -d.z]]) {
      const r = Math.hypot(x - dx, z - dz);
      if (r < d.r) h = Math.max(h, d.h * (1 - r / d.r));
    }
    h = Math.min(h, Math.max(0, rd - 2) * 0.25);
    map.set(i, j, { h: Math.round(h * 2) / 2, s: 'ground' });
  }
  for (const s of [-1, 1]) map.rect(s * SX - 5, -6, s * SX + 5, 6, { h: 0, s: s < 0 ? 'team_a' : 'team_b' }, c => !!c);
  map.circle(0, 0, 8, { h: 0, s: 'plaza' }, c => !!c);
  stage.piece('砂丘と道', 'terrain', k => {
    emitTerrain(k, map, theme, { baseY: -3 });
    emitSkirt(k, map, theme, rng, { baseY: -3 });
    // the road surface (packed dark earth, so the roads read from above) and its markings; looks only
    const roadC = mix(theme.path, '#4a3a2e', 0.45);
    for (const line of roadLines) for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      k.box([(a[0] + b[0]) / 2, 0.012, (a[1] + b[1]) / 2], [len + RW * 0.6, 0.02, RW - 0.6], roadC, { ry }).pat = 0;
    }
    for (const line of roadLines) for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      for (let t = 2; t < len - 1; t += 4) k.box([a[0] + (b[0] - a[0]) * t / len, 0.02, a[1] + (b[1] - a[1]) * t / len], [1.6, 0.02, 0.18], '#f4ecd8', { ry });
    }
  }, { label: '砂丘と道', env: envOf(theme, 'fps') });
  spawnPiece(stage, '西チームの出撃地点', [-SX, 0, 0], theme.teamA, true);
  spawnPiece(stage, '東チームの出撃地点', [SX, 0, 0], theme.teamB, false);
  // buggies: two per team, parked by the spawn facing the roads
  const pads = [];
  for (const s of [-1, 1]) for (const dz of [-4.2, 4.2]) {
    const p = [s * (SX - 7), 0, dz * s];
    const name = `バギーの乗り場（${s < 0 ? '西' : '東'}${dz * s < 0 ? '北' : '南'}）`;
    stage.piece(name, 'base', k => {
      k.at(p[0], 0, p[2], s < 0 ? 0 : Math.PI, kk => buggy(kk, theme, s < 0 ? theme.teamA : theme.teamB));
      k.box([p[0], 0.02, p[2]], [4.2, 0.02, 3.2], '#f4ecd8');
    }, { label: name });
    pads.push({ name, p: [p[0] + s * 2.6, 0, p[2]] });
  }
  // the centre: an oasis ring the roads meet at, with low walls to fight over
  stage.piece('中央のオアシス', 'landmark', k => {
    objective(k, theme, 0, 0, 0, theme.glow, 3.2);
    for (const a of [0.6, 2.2, 3.8, 5.4]) k.at(Math.cos(a) * 6, 0, Math.sin(a) * 6, -a, kk => lowWall(kk, theme, 3.2, shade(theme.wall[0], 0.95)));
    for (const a of [1.4, 4.6]) k.at(Math.cos(a) * 9.5, 0, Math.sin(a) * 9.5, 0, kk => tree(kk, theme, rng, theme.tree === 'palm' ? 'palm' : theme.tree, 1.1));
  }, { label: '中央のオアシス（取り合う場所）' });
  // cover along the roads: rocks, drums, crates, a wrecked car (both halves alike)
  const spots = [];
  for (const line of [north, middle]) for (let i = 0; i < line.length - 1; i++) {
    const [a, b] = [line[i], line[i + 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / len, nz = (b[0] - a[0]) / len;
    for (let t = 6; t < len - 4; t += lr.pick([9, 11])) {
      const side = lr.pick([-1, 1]), x = a[0] + (b[0] - a[0]) * t / len + nx * side * (RW / 2 + 2.2), z = a[1] + (b[1] - a[1]) * t / len + nz * side * (RW / 2 + 2.2);
      if (Math.abs(x) > SX - 8 || Math.hypot(x, z) < 11 || Math.abs(z) > D / 2 - 4) continue;
      spots.push({ x, z, kind: lr.pick(['rock', 'rock', 'drums', 'crates']) });
    }
  }
  for (const [half, sgn] of [['西', 1], ['東', -1]]) stage.piece(`道ばたの遮蔽物（${half}）`, 'cover', k => {
    for (const sp of spots) k.at(sgn * sp.x, 0, sgn * sp.z, sgn > 0 ? 0 : Math.PI, kk => {
      if (sp.kind === 'rock') rockLump(kk, theme, rng, 2.6, 1.6, 2.2);
      else if (sp.kind === 'drums') { for (const dx of [-0.5, 0.5]) kk.at(dx, 0, 0, 0, k3 => barrel(k3, theme, rng)); }
      else { crate(kk, theme, rng, 1.4); kk.at(0.2, 1.4, 0, 0.3, k3 => crate(k3, theme, rng, 1.0)); }
    });
  }, { label: `道ばたの遮蔽物（${half}）` });
  const sW = [-SX, 0, 0], sE = [SX, 0, 0];
  const inZ = (z, z0, z1) => z > z0 && z < z1;
  return {
    map,
    anchors: { spawn: sW, goal: sE, defender: [SX + 1, 0, 0] },
    districts: [
      { id: 'west', name: '西チームの出撃地点', p: sW },
      { id: 'east', name: '東チームの出撃地点', p: sE },
      { id: 'center', name: '中央のオアシス', p: [0, 0, 4.5] },
      { id: 'north', name: '北の道', p: [0, 0, -ringZ] },
      { id: 'south', name: '南の道', p: [0, 0, ringZ] },
    ],
    // three ways across: the north road, the middle road through the oasis, the south road
    routes: [
      { id: 'north', name: '北の道', test: (x, y, z) => z < -ringZ + RW },
      { id: 'middle', name: '中央の道', test: (x, y, z) => inZ(z, -10, 10) },
      { id: 'south', name: '南の道', test: (x, y, z) => z > ringZ - RW },
    ],
    neutral: x => Math.abs(x) > SX - 10,
    minLevels: 2,
    noAutoCover: true,
    vehiclePads: pads,
    driveTargets: [{ name: '西の陣地', p: [-SX + 6, 0, 0] }, { name: '東の陣地', p: [SX - 6, 0, 0] }, { name: '中央', p: [0, 0, 0] }],
    roads: [
      { name: '北の道', test: (x, y, z) => Math.abs(x) < 12 && z < -ringZ + RW },
      { name: '中央の道', test: (x, y, z) => Math.abs(x) < 12 && inZ(z, -10, 10) },
      { name: '南の道', test: (x, y, z) => Math.abs(x) < 12 && z > ringZ - RW },
    ],
    tactical: { type: 'rally', typeName: '乗り物で走り回る撃ち合い', vehicles: pads.length },
    variant: { ring: ringZ, bend },
    story: `乗り物で走り回る撃ち合い：西と東の出撃地点の脇にバギーが2台ずつ。幅${RW}mの道が、北と南の大回りと、中央のオアシスを抜ける近道の3本で陣地どうしを結びます。` +
      '道の間は砂丘で、歩いては越えられますが車では入れません。道ばたの岩と木箱が遮蔽物。点対称なので、どちらのチームも不利になりません。',
  };
}

// ---------------------------------------------------------------------------------------------------------------
// かくれんぼの迷路の庭
const MC = 13, MR = 9, G = 4; // maze cells (4 m), the middle 3 x 3 is the garden
export function planMaze(stage, { rng: layoutRng, vary = 0 } = {}) {
  const { theme, rng } = stage;
  const lr = vary ? createRng(hashString(`maze|vary|${vary}`)) : layoutRng || rng;
  const map = flatIsland();
  const x0 = -MC * G / 2, z0 = -MR * G / 2;
  const ccx = c => x0 + G * c + G / 2, ccz = r => z0 + G * r + G / 2;
  const mid = (c, r) => c >= 5 && c <= 7 && r >= 3 && r <= 5;
  // walls between cells: east of (c, r) and south of (c, r); all standing at first
  const east = Array.from({ length: MR }, () => Array(MC).fill(true));
  const south = Array.from({ length: MR }, () => Array(MC).fill(true));
  // the garden in the middle is one open square
  for (let r = 3; r <= 5; r++) for (let c = 5; c <= 7; c++) { if (c < 7) east[r][c] = false; if (r < 5) south[r][c] = false; }
  // a random depth-first maze over the rest (the garden counts as one cell already joined)
  const seen = Array.from({ length: MR }, () => Array(MC).fill(false));
  const stack = [[0, 4]];
  seen[4][0] = true;
  while (stack.length) {
    const [c, r] = stack[stack.length - 1];
    const next = lr.shuffle([[1, 0], [-1, 0], [0, 1], [0, -1]]).map(([dc, dr]) => [c + dc, r + dr, dc, dr]).filter(([nc, nr]) => nc >= 0 && nr >= 0 && nc < MC && nr < MR && !seen[nr][nc]);
    if (!next.length) { stack.pop(); continue; }
    const [nc, nr, dc, dr] = next[0];
    if (dc === 1) east[r][c] = false; else if (dc === -1) east[r][nc] = false; else if (dr === 1) south[r][c] = false; else south[nr][c] = false;
    if (mid(nc, nr)) for (let rr = 3; rr <= 5; rr++) for (let cc = 5; cc <= 7; cc++) seen[rr][cc] = true;
    else seen[nr][nc] = true;
    stack.push(mid(nc, nr) ? [nc, nr] : [nc, nr]);
  }
  // dead ends (three walls standing), not in the garden: the hiding nooks
  const wallsOf = (c, r) => (c === 0 || east[r][c - 1] ? 1 : 0) + (c === MC - 1 || east[r][c] ? 1 : 0) + (r === 0 || south[r - 1][c] ? 1 : 0) + (r === MR - 1 || south[r][c] ? 1 : 0);
  // a few more openings so the maze has loops (one hedge in ten), never into a dead end (the nooks stay closed)
  const closed = (c, r) => wallsOf(c, r) >= 3;
  for (let r = 0; r < MR; r++) for (let c = 0; c < MC; c++) {
    if (c < MC - 1 && east[r][c] && !closed(c, r) && !closed(c + 1, r) && lr.chance(0.1)) east[r][c] = false;
    if (r < MR - 1 && south[r][c] && !closed(c, r) && !closed(c, r + 1) && lr.chance(0.1)) south[r][c] = false;
  }
  const deadEnds = [];
  for (let r = 0; r < MR; r++) for (let c = 0; c < MC; c++) if (!mid(c, r) && !(c === 0 && r === 4) && wallsOf(c, r) >= 3) deadEnds.push([c, r]);
  // the tile map: lawn round the maze, gravel walks inside
  map.rect(x0, z0, x0 + MC * G, z0 + MR * G, { h: 0, s: 'path' }, c => !!c);
  map.rect(ccx(5) - G / 2, ccz(3) - G / 2, ccx(7) + G / 2, ccz(5) + G / 2, { h: 0, s: 'plaza' }, c => !!c);
  map.rect(x0 - 9, -5, x0, 5, { h: 0, s: 'plaza' }, c => !!c);
  terrainPiece(stage, map, '庭と小道');
  const HH = 2.5, HT = 0.9; // hedge height (above the eyes) and thickness
  const leaf = shade(theme.foliage?.[0] || '#3f7a3a', 0.85), leaf2 = shade(theme.foliage?.[1] || theme.foliage?.[0] || '#4f8a3e', 0.8);
  stage.piece('生け垣の迷路', 'route', k => {
    const hedge = (x, z, w, d, n) => { k.solid([x, HH / 2, z], [w, HH, d], n % 3 ? leaf : leaf2, { m: 'leaf' }); k.box([x, HH + 0.05, z], [w - 0.1, 0.12, d - 0.1], shade(leaf, 1.15), { m: 'leaf' }); };
    let n = 0;
    // the outer hedge, with the way in on the west (row 4)
    for (let c = 0; c < MC; c++) { hedge(ccx(c), z0, G + HT, HT, n++); hedge(ccx(c), z0 + MR * G, G + HT, HT, n++); }
    for (let r = 0; r < MR; r++) { if (r !== 4) hedge(x0, ccz(r), HT, G + HT, n++); hedge(x0 + MC * G, ccz(r), HT, G + HT, n++); }
    for (let r = 0; r < MR; r++) for (let c = 0; c < MC; c++) {
      if (c < MC - 1 && east[r][c]) hedge(ccx(c) + G / 2, ccz(r), HT, G + HT, n++);
      if (r < MR - 1 && south[r][c]) hedge(ccx(c), ccz(r) + G / 2, G + HT, HT, n++);
    }
    // flowers along the hedge feet at the way in
    for (const s of [-1, 1]) k.box([x0 - 0.8, 0.25, ccz(4) + s * 3.2], [1.2, 0.5, 2.2], theme.flowers?.[0] || '#ff8fa8', { m: 'leaf' });
    k.tags?.add('hedge_maze'); k.tags?.add('garden');
  }, { label: '生け垣の迷路（目の高さより高い）' });
  // the nooks: a bench, a statue or a topiary in each dead end (places to crouch and hide)
  const nooks = lr.shuffle(deadEnds).slice(0, 12);
  stage.piece('迷路の隠れ場所', 'dressing', k => {
    nooks.forEach(([c, r], i) => {
      // push it to the closed end of the dead end
      const open = [[1, 0, c < MC - 1 && !east[r][c]], [-1, 0, c > 0 && !east[r][c - 1]], [0, 1, r < MR - 1 && !south[r][c]], [0, -1, r > 0 && !south[r - 1][c]]].find(o => o[2]);
      const [dx, dz] = open ? [-open[0], -open[1]] : [0, 0];
      const x = ccx(c) + dx * 1.1, z = ccz(r) + dz * 1.1, ry = Math.atan2(dx, dz);
      k.at(x, 0, z, ry, kk => {
        if (i % 3 === 0) bench(kk, theme);
        else if (i % 3 === 1) { kk.solid([0, 0.45, 0], [0.8, 0.9, 0.8], theme.rock?.[0] || '#9a9a9a'); kk.part('sphere', [0, 1.3, 0], [0.7, 0.9, 0.7], theme.rock?.[1] || '#b0b0b0'); }
        else { kk.part('sphere', [0, 0.7, 0], [1.3, 1.4, 1.3], leaf2, { m: 'leaf' }); kk.collider([0, 0.7, 0], [1.0, 1.4, 1.0], false); }
      });
    });
    k.tags?.add('hiding_spot');
  }, { label: '迷路の隠れ場所（行き止まり）' });
  // the garden in the middle: the world's landmark small, flower beds and lamps
  const gx = ccx(6), gz = ccz(4);
  stage.piece('迷路の真ん中の庭', 'landmark', k => {
    k.at(gx, 0, gz, 0, kk => landmark(kk, theme, rng, theme.landmark, 3.2));
    for (const [dx, dz] of [[-4.2, -4.2], [4.2, -4.2], [-4.2, 4.2], [4.2, 4.2]]) k.at(gx + dx, 0, gz + dz, 0, kk => planter(kk, theme, rng, 1.6, 1.0));
  }, { label: '迷路の真ん中の庭' });
  stage.piece('入口の広場', 'entrance', k => {
    k.marker('spawn', [x0 - 5, 0, 0], '迷路の入口');
    for (const s of [-1, 1]) k.at(x0 - 3, 0, s * 4, 0, kk => lamp(kk, theme));
    for (const s of [-1, 1]) k.at(x0 - 7, 0, s * 3.5, 0, kk => tree(kk, theme, rng, theme.tree, 0.9));
  }, { label: '迷路の入口の広場' });
  // the lawn outside the hedges: trees round the edge
  stage.piece('庭のまわりの木', 'dressing', k => {
    for (let x = x0 + 2; x < -x0 - 1; x += 6.5) for (const z of [z0 - 3.2, -z0 + 3.2]) k.at(x, 0, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.85));
  }, { label: '庭のまわりの木' });
  const spawn = [x0 - 5, 0, 0], goal = [gx, 0, gz - 2.5];
  // the far nooks in each quarter are places on the walk (reach and come back)
  const quarter = (c, r) => (c < MC / 2 ? 0 : 1) + (r < MR / 2 ? 0 : 2);
  const far = [0, 1, 2, 3].map(q => nooks.filter(([c, r]) => quarter(c, r) === q).sort((a, b) => Math.hypot(ccx(b[0]) - spawn[0], ccz(b[1])) - Math.hypot(ccx(a[0]) - spawn[0], ccz(a[1])))[0]).filter(Boolean);
  const grid = [];
  for (let r = 0; r <= MR * 2; r++) {
    let row = '';
    for (let c = 0; c <= MC * 2; c++) {
      const cr = (r - 1) / 2, cc = (c - 1) / 2;
      if (r % 2 === 1 && c % 2 === 1) row += mid(cc, cr) ? '*' : nooks.some(([a, b]) => a === cc && b === cr) ? 'h' : '.';
      else if (r % 2 === 1) { const cl = c / 2 - 1; row += c === 0 ? (cr === 4 ? '@' : '#') : c === MC * 2 ? '#' : east[cr][cl] ? '#' : '.'; }
      else if (c % 2 === 1) { const rr = r / 2 - 1; row += r === 0 || r === MR * 2 ? '#' : south[rr][cc] ? '#' : '.'; }
      else row += '#';
    }
    grid.push(row);
  }
  return {
    map,
    grid: grid.join(String.fromCharCode(10)),
    minLevels: 1,
    anchors: { spawn, goal },
    districts: [{ id: 'gate', name: '迷路の入口', p: spawn }, { id: 'garden', name: '迷路の真ん中の庭', p: goal }, ...far.map(([c, r], i) => ({ id: `nook${i}`, name: `隠れ場所${i + 1}`, p: [ccx(c), 0, ccz(r)] }))],
    hideSpots: nooks.length,
    hidePoints: nooks.map(([c, r]) => [ccx(c), 0, ccz(r)]),
    variant: { deadEnds: deadEnds.length, nooks: nooks.length },
    story: `生け垣の迷路の庭：目の高さより高い生け垣（${HH}m）の迷路が、真ん中の庭を囲みます。行き止まりの${nooks.length}か所にベンチや像があり、しゃがんで隠れられます。ところどころ生け垣が切れていて、追いかけっこの抜け道になります。`,
    customChecks: ({ at, search }) => {
      const s0 = search(at(spawn));
      const ok = s0.reached(at(goal));
      return { checks: [{ id: 'maze', ok: ok && deadEnds.length >= 8, label: '入口から迷路の真ん中の庭へ行け、行き止まりが8か所以上ある', detail: `${ok ? '行ける' : '行けない'}・行き止まり${deadEnds.length}か所` }], metrics: { deadEnds: deadEnds.length } };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 広い草原を歩く (free, askOnly; the grassland world's type): rolling knolls of grass in half-metre steps, a dirt
// path winding past a lone big tree, a field of flowers, a pond and a ring of stones to a castle on the far knoll.
// Sheep, a few trees and rocks; nothing else stands in the way, so the far castle shows from most of the field.
function sheep(k) {
  k.part('sphere', [0, 0.62, 0], [1.1, 0.75, 0.75], '#f4f2ea');
  k.part('sphere', [0.62, 0.72, 0], [0.38, 0.36, 0.32], '#3a3530');
  for (const [x, z] of [[-0.3, -0.2], [-0.3, 0.2], [0.3, -0.2], [0.3, 0.2]]) k.box([x, 0.18, z], [0.1, 0.36, 0.1], '#3a3530');
  k.collider([0, 0.5, 0], [1.1, 1.0, 0.75], false);
}
export const MEADOW_SIZE = { width: 96, depth: 72 };
export function planMeadow(stage, { rng: layoutRng, vary = 0, text = '' } = {}) {
  const { theme, rng } = stage;
  const lr = vary ? createRng(hashString(`meadow|vary|${vary}`)) : layoutRng || rng;
  const { width: W, depth: D } = MEADOW_SIZE;
  const map = island(W, D);
  const jit = () => lr.range(-3, 3);
  const P = {
    start: [-42, 0], tree: [-26 + jit(), -12 + jit()], flowers: [-8 + jit(), 6 + jit()], pond: [10 + jit(), 18 + jit()],
    stones: [14 + jit(), -12 + jit()], castle: [32, lr.pick([-10, -12, -14])],
  };
  // knolls: smooth (half a metre per 2 m cell), the castle's the highest
  const knolls = [{ p: P.tree, h: 2 }, { p: P.castle, h: 3 }, { p: [-2 + jit(), -22], h: 2.5 }, { p: [-30, 18 + jit()], h: 1.5 }, { p: [22, 24], h: 1.5 }, { p: [-4, 26], h: 1 }];
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const c = map.get(i, j);
    if (!c) continue;
    const x = map.cx(i), z = map.cz(j);
    let h = 0;
    // (the castle's knoll has a flat top 5 m across for the castle; the slope runs on smoothly to it)
    for (const n of knolls) { const top = n.p === P.castle ? 5 : 0, r = Math.hypot(x - n.p[0], z - n.p[1]), R = top + n.h * 4.6; if (r < R) h = Math.max(h, n.h * Math.min(1, (R - r) / (R - top))); }
    map.set(i, j, { h: Math.round(h * 2) / 2, s: 'grass' });
  }
  map.rect(-46, -4, -38, 4, { h: 0, s: 'plaza' }, c => !!c);
  // the path: a band of dirt over the knolls (keeps their heights)
  const way = [P.start, [-34, -6], P.tree, [-16, 2], P.flowers, [2, 14], P.pond, [16, 6], P.stones, [26, -2], [P.castle[0] - 4, P.castle[1]]];
  map.band(way, 2.6, c => c && { ...c, s: 'path' });
  stage.piece('草原', 'terrain', k => {
    emitTerrain(k, map, theme, { baseY: -3 });
    emitSkirt(k, map, theme, rng, { baseY: -3 });
    // tufts of tall grass and wild flowers over the field (looks only)
    for (let n = 0; n < 160; n++) {
      const x = rng.range(-W / 2 + 4, W / 2 - 4), z = rng.range(-D / 2 + 4, D / 2 - 4), cell = map.get(map.ci(x), map.cj(z));
      if (!cell || cell.s !== 'grass') continue;
      if (n % 4) k.part('cone', [x, cell.h + 0.25, z], [0.35, 0.5, 0.35], shade(theme.grass, rng.range(0.8, 1.15)), { m: 'leaf' });
      else k.part('sphere', [x, cell.h + 0.12, z], [0.22, 0.18, 0.22], rng.pick(theme.flowers));
    }
    k.tags?.add('grassland');
  }, { label: '草原（なだらかな丘）', env: envOf(theme, 'free') });
  const hAt = ([x, z]) => map.heightAt(x, z) ?? 0;
  let lmTop = 12;
  // (2026-11-17) the hilltop is the world's castle unless the request asked for its own centre piece (a windmill ...)
  const lmName = theme.landmark === 'keep' ? '丘の上の古城' : '丘の上の主役';
  stage.piece(lmName, 'landmark', k => k.at(P.castle[0], 3, P.castle[1], -Math.PI / 2, kk => { lmTop = 3 + landmark(kk, theme, rng, theme.landmark, 6).top; }), { label: `${lmName}（遠くに見える）` });
  stage.piece('一本の大きな木', 'landmark', k => k.at(P.tree[0] + 2.2, hAt(P.tree), P.tree[1] + 2.2, 0, kk => tree(kk, theme, rng, theme.tree, 2.4)), { label: '丘の上の一本の大きな木' });
  stage.piece('花の野原', 'dressing', k => {
    for (const [dx, dz, w, d] of [[-3, 2.5, 6, 4], [3.5, 2.8, 5, 3.6], [0, -3.4, 7, 3]]) k.at(P.flowers[0] + dx, hAt(P.flowers), P.flowers[1] + dz, 0.3, kk => flowerField(kk, theme, rng, w, d));
  }, { label: '花の野原' });
  stage.piece('野原の池', 'dressing', k => k.at(P.pond[0] + 3.5, hAt(P.pond), P.pond[1] + 3, 0, kk => pond(kk, theme, rng, 3)), { label: '野原の池' });
  stage.piece('石の輪', 'dressing', k => {
    for (let i = 0; i < 9; i++) { const t = i / 9 * Math.PI * 2; k.at(P.stones[0] + Math.cos(t) * 4.2, hAt(P.stones), P.stones[1] - 3.2 + Math.sin(t) * 4.2, t, kk => { kk.solid([0, 1.0, 0], [0.8, 2.0, 0.6], rng.pick(theme.rock)); }); }
  }, { label: '石の輪' });
  stage.piece('牧場の羊', 'dressing', k => {
    for (let i = 0; i < 9; i++) {
      const x = lr.range(-30, 24), z = lr.range(-28, 28), cell = map.get(map.ci(x), map.cj(z));
      if (!cell || cell.s !== 'grass') continue;
      k.at(x, cell.h, z, lr.range(0, Math.PI * 2), kk => sheep(kk));
    }
  }, { label: '牧場の羊' });
  stage.piece('草原の木と岩', 'dressing', k => {
    for (let i = 0; i < 14; i++) {
      const x = lr.range(-W / 2 + 6, W / 2 - 8), z = lr.range(-D / 2 + 6, D / 2 - 6), cell = map.get(map.ci(x), map.cj(z));
      if (!cell || cell.s !== 'grass' || Math.hypot(x - P.castle[0], z - P.castle[1]) < 9) continue;
      k.at(x, cell.h, z, 0, kk => (i % 3 ? tree(kk, theme, rng, theme.tree, lr.range(0.8, 1.2)) : rockLump(kk, theme, rng, 1.8, 1.0, 1.5)));
    }
  }, { label: '草原の木と岩' });
  // (2026-11-17) a village or town asked for (「花畑と風車の村」): a hamlet of a few cottages by the first stretch of the
  // path, its own random stream (the field is the same with or without it)
  const hamlet = /村|集落|里|町/.test(text);
  if (hamlet) {
    const hr = createRng(hashString(`meadow|hamlet|${vary}`));
    stage.piece('草原の村', 'building', k => {
      for (const [x, z, ry] of [[-34, 10, 0], [-26, 13, 0.3], [-37, 17, -0.2], [-20, 18, 0.15]]) {
        const cell = map.get(map.ci(x), map.cj(z));
        k.at(x, cell ? cell.h : 0, z, ry, kk => building(kk, theme, hr, { w: hr.pick([4.4, 5]), d: 4.4, floors: hr.pick([1, 1, 2]) }));
      }
      k.tags?.add('village');
    }, { label: '草原の村（家が数軒）' });
  }
  stage.piece('道の入口', 'entrance', k => {
    k.marker('spawn', [-42, 0, 0], '草原の入口');
    for (const z of [-3.5, 3.5]) k.box([-39, 0.5, z], [0.15, 1.0, 0.15], theme.wood);
    k.at(-44, 0, -2.6, 0, kk => bench(kk, theme));
  }, { label: '草原の入口' });
  const at3 = (p, dx = 0, dz = 0) => [p[0] + dx, hAt([p[0] + dx, p[1] + dz]), p[1] + dz];
  return {
    map,
    minLevels: 2,
    anchors: { spawn: [-42, 0, 0], goal: at3(P.castle, -4, 0), landmarkTop: [P.castle[0], lmTop, P.castle[1]] },
    districts: [
      { id: 'start', name: '草原の入口', p: [-42, 0, 0] },
      { id: 'tree', name: '一本の大きな木', p: at3(P.tree) },
      { id: 'flowers', name: '花の野原', p: at3(P.flowers) },
      { id: 'pond', name: '野原の池', p: at3(P.pond) },
      { id: 'stones', name: '石の輪', p: at3(P.stones) },
      { id: 'castle', name: lmName, p: at3(P.castle, -4, 0) },
    ],
    variant: { castle: P.castle.join(','), tree: P.tree.map(Math.round).join(',') },
    story: '広い草原：入口から土の小道が、なだらかな丘を越えて丘の上の一本の大きな木、花の野原、池、石の輪へと続き、遠くの丘の上に古城が見えます。羊が草を食べ、所々に木と岩。道を外れて草の上を歩いても、どこへでも行けます。',
  };
}
