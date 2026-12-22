// More FPS skeletons, each a different way to fight (no enemies or shooting are built; the sightline overlay
// shows where the lines of fire are):
//   vertical — 縦の戦い: a building with two storeys and a roof round an atrium (吹き抜け); the point to hold is on
//              the atrium floor, overlooked from the galleries, a bridge across and the roof. Two stairs per storey
//              and side so no single stair is the only way up.
//   indoor   — 屋内中心: a floor plate of rooms and corridors with doorways (a cut-away block-out, no ceiling), split
//              from the seed, mirrored for the other team; a central hall with several doors is the place to hold.
//   push     — 押し引きの一本道: one long winding road from base to base; the cart starts in the middle and is pushed
//              toward the other base. Houses line the road with alleys between them, so every stretch of road can
//              be flanked from behind the houses; scaffolds give high ground over the road.
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { stairs, building, blockBuilding, lamp, crate, barrel, tree, shade, railing, planter, bench, banner } from '../kit.js';
import { envOf } from './fps.js';
import { createRng, hashString, pickVary } from '../rng.js';
import { createTown, scatterProps } from './townFill.js';
import { roomNames, ROOM_KINDS, HALL_KINDS, ROOM_FLOORS, INTERIORS } from '../contents.js';

const W = 72, D = 52;
const TEAMS = ['西チーム', '東チーム'];

export function flatIsland(exp = 8) {
  const map = new TileMap(W, D);
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const x = map.cx(i), z = map.cz(j);
    if (Math.abs(x / (W / 2)) ** exp + Math.abs(z / (D / 2)) ** exp < 0.96) map.set(i, j, { h: 0, s: 'ground' });
  }
  return map;
}
// (`baseY`: how deep the island's sides go; 2026-11-26, docs chapter 50: the manor 「丘の上」 stands on a tall base)
export function terrainPiece(stage, map, label, { baseY = -3, checker = true, lite = false, bedDrop = false } = {}) {
  const { theme, rng } = stage;
  stage.piece(label, 'terrain', k => { emitTerrain(k, map, theme, { baseY, checker, bedDrop }); emitSkirt(k, map, theme, rng, { baseY, lite }); }, { label, env: envOf(theme, 'fps') });
}
// a team's spawn: a glowing pad with a crate and a barrel; the west one carries the spawn marker
export function spawnPiece(stage, name, p, color, marker) {
  const { theme, rng } = stage;
  stage.piece(name, 'base', k => {
    k.cyl([p[0], 0.03, p[2]], [5, 0.05, 5], color, { m: 'glow', seg: 32 });
    const out = p[0] < 0 ? -1 : 1;
    k.at(p[0] + out * 1.8, 0, p[2] - 3.2, 0, kk => crate(kk, theme, rng, 1));
    k.at(p[0] + out * 1.8, 0, p[2] + 3.2, 0, kk => barrel(kk, theme, rng));
    k.cyl([p[0] + out * 2.6, 2.2, p[2]], [0.18, 4.4, 0.18], theme.metal);
    k.box([p[0] + out * 2.6 - out * 0.8, 4.0, p[2]], [1.5, 1.0, 0.06], color, { m: 'glow' });
    if (marker) k.marker('spawn', [p[0] - out, 0, p[2]], name);
  }, { label: name });
}
// the place both teams fight for: a glowing ring on the floor and a pole with a sign
export function objective(k, theme, x, y, z, color, r = 2.6) {
  k.cyl([x, y + 0.03, z], [r * 2, 0.05, r * 2], color, { m: 'glow', seg: 32 });
  k.cyl([x, y + 0.05, z], [r * 2 - 0.6, 0.04, r * 2 - 0.6], shade(theme.plaza, 0.9), { seg: 32 });
  k.cyl([x, y + 0.07, z], [1.2, 0.04, 1.2], color, { m: 'glow', seg: 20 });
}
// low cover a player can hide behind (chest height, shoots over when standing)
export function lowWall(k, theme, len, color) {
  k.solid([0, 0.55, 0], [len, 1.1, 0.6], color || theme.wall[1]);
  k.box([0, 1.13, 0], [len + 0.06, 0.06, 0.7], theme.trim);
}
// a straight wall along x (axis 'x') or z with door gaps (centres along the wall, width `door`)
// `ext` (2026-12-22, docs chapter 94): the wall's two ends reach this far past from / to (half its thickness closes the
// corner where two walls meet; without it the outer corner had a notch, a gap from outside)
export function wallLine(k, { axis, at, from, to, h, t = 0.4, doors = [], door = 2.0, color, y = 0, o = undefined, ext = 0 }) {
  const cuts = doors.map(d => [d - door / 2, d + door / 2]).sort((a, b) => a[0] - b[0]);
  from -= ext; to += ext;
  let a = from;
  for (const [c0, c1] of [...cuts, [to, to]]) {
    const b = Math.min(c0, to);
    if (b - a > 0.05) {
      const mid = (a + b) / 2, len = b - a;
      if (axis === 'x') k.solid([mid, y + h / 2, at], [len, h, t], color, o);
      else k.solid([at, y + h / 2, mid], [t, h, len], color, o);
    }
    a = Math.max(a, c1);
  }
}
// a railing along x or z with gaps ([from, to] ranges along the line)
export function railLine(k, theme, { axis, at, from, to, y, gaps = [], color }) {
  const cuts = [...gaps].sort((p, q) => p[0] - q[0]);
  let a = from;
  for (const [c0, c1] of [...cuts, [to, to]]) {
    const b = Math.min(c0, to);
    if (b - a > 0.3) k.at(axis === 'x' ? (a + b) / 2 : at, y, axis === 'x' ? at : (a + b) / 2, 0, kk => railing(kk, { length: b - a, axis, color: color || theme.trim, solid: true, height: 1.0 }));
    a = Math.max(a, c1);
  }
}

// ---------------------------------------------------------------------------------------------------------------
// 縦の戦い
export function planVertical(stage, { rng: layoutRng } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const F = 4.2, R = 8.4, T = 0.4, H = F - T;
  const X = 16, Z0 = -14, Z1 = 10, A0 = -6, A1 = 4;
  const ax = lr.pick([6, 7]); // atrium half-width
  const bz = lr.pick([-4, -3]); // the bridge across the atrium
  const outFront = lr.chance(0.5); // outdoor stairs on the front or the back of the side faces
  const tank = lr.chance(0.5);
  const wingC = (X + ax) / 2;
  const map = flatIsland();
  map.rect(-X, Z0, X, Z1, { h: 0, s: 'plaza' }, c => !!c);
  map.rect(-34, -5, -25, 5, { h: 0, s: 'team_a' }, c => !!c);
  map.rect(25, -5, 34, 5, { h: 0, s: 'team_b' }, c => !!c);
  map.rect(-6, 12, 6, 24, { h: 0, s: 'path' }, c => !!c);
  terrainPiece(stage, map, '地形と前庭');
  const wallC = theme.wall[0], slabC = shade(theme.wall[1] || theme.wall[0], 0.92);
  // outdoor stair (ground -> 2F) along each side face, and where its landing joins the gallery
  const out = outFront ? { foot: 9.6, top: 4, ry: 0, land: [2, 4] } : { foot: -13.6, top: -8, ry: Math.PI, land: [-8, -6] };
  const sideDoors = outFront ? [-10, -1] : [-2, 6];
  for (const s of [-1, 1]) {
    const side = s < 0 ? '西' : '東';
    stage.piece(`${side}棟の1階`, 'building', k => {
      wallLine(k, { axis: 'z', at: s * (X - 0.2), from: Z0, to: Z1, h: H, doors: sideDoors, color: wallC });
      wallLine(k, { axis: 'x', at: Z0 + 0.2, from: s < 0 ? -X : ax, to: s < 0 ? -ax : X, h: H, doors: [s * wingC], color: wallC });
      wallLine(k, { axis: 'x', at: Z1 - 0.2, from: s < 0 ? -X : ax, to: s < 0 ? -ax : X, h: H, doors: [s * wingC], color: wallC });
      // pillars on the atrium side carry the gallery
      for (const z of [A0 + 0.35, A1, Z1 - 0.6]) k.solid([s * (ax + 0.35), H / 2, z], [0.7, H, 0.7], shade(wallC, 0.9));
      // windows on the outer face (dressing only)
      for (let z = Z0 + 3; z < Z1 - 1; z += 4) if (sideDoors.every(d => Math.abs(d - z) > 2)) k.box([s * (X + 0.03), 2.2, z], [0.06, 1.1, 1.6], theme.mood === 'night' ? theme.glow : '#3a4a5c', theme.mood === 'night' ? { m: 'glow' } : undefined);
      // cover inside the ground floor of the wing
      k.at(s * (ax + 2.6), 0, -10, 0, kk => crate(kk, theme, rng, 1.2));
      k.at(s * (X - 2.4), 0, 2.5, 0, kk => { crate(kk, theme, rng, 1); kk.at(0, 0, 1.3, 0.3, k3 => crate(k3, theme, rng, 0.9)); });
      k.at(s * wingC, 0, 6.2, 0, kk => lowWall(kk, theme, 2.6));
      k.at(s * wingC, 0, -4.5, Math.PI / 2, kk => lowWall(kk, theme, 2.2));
    }, { label: `${side}棟の1階` });
    stage.piece(`${side}棟の2階`, 'building', k => {
      k.floor([s * wingC, F - T / 2, (Z0 + Z1) / 2], [X - ax, T, Z1 - Z0], slabC);
      k.box([s * wingC, F - T - 0.06, (Z0 + Z1) / 2], [X - ax - 0.4, 0.12, Z1 - Z0 - 0.4], shade(slabC, 0.7));
      // parapets: the outer face (open at the outdoor stair), the front, and the atrium / porch edge
      railLine(k, theme, { axis: 'z', at: s * (X - 0.15), from: Z0, to: Z1, y: F, gaps: [out.land] });
      railLine(k, theme, { axis: 'x', at: Z1 - 0.15, from: s < 0 ? -X : ax, to: s < 0 ? -ax : X, y: F });
      railLine(k, theme, { axis: 'z', at: s * (ax + 0.15), from: A0, to: Z1, y: F, gaps: [[-1.4, 1.0], [bz - 1.5, bz + 1.5]] });
      // pillars between the 2F and the roof at the back
      for (const x of [ax + 0.35, X - 0.35]) for (const z of [A0 - 0.35, Z0 + 0.35]) k.solid([s * x, F + (R - T - F) / 2, z], [0.7, R - T - F, 0.7], shade(wallC, 0.9));
      k.at(s * (X - 2), F, 6.5, 0, kk => crate(kk, theme, rng, 1.1));
      k.at(s * (ax + 2.2), F, -9.5, 0, kk => lowWall(kk, theme, 2.2));
      k.at(s * (X - 1.8), F, -3, Math.PI / 2, kk => lowWall(kk, theme, 2.0));
    }, { label: `${side}棟の2階（回廊）` });
    stage.piece(`${side}の外階段`, 'route', k => {
      k.at(s * (X + 1.6), 0, out.foot, out.ry, kk => stairs(kk, { width: 2.4, rise: F, run: 5.6, color: theme.path, side: theme.wallDark, railColor: theme.trim }));
      k.floor([s * (X + 1.5), F - T / 2, (out.land[0] + out.land[1]) / 2], [3.0, T, out.land[1] - out.land[0]], theme.path);
    }, { label: `${side}の外階段` });
    stage.piece(`${side}の吹き抜け階段`, 'route', k => {
      k.at(s * (ax - 1.4), 0, 5, 0, kk => stairs(kk, { width: 2.4, rise: F, run: 5.6, color: theme.path, railColor: theme.trim }));
    }, { label: `${side}の吹き抜け階段` });
    stage.piece(`${side}の屋上への階段`, 'route', k => {
      k.at(s * wingC, F, -0.4, 0, kk => stairs(kk, { width: 2.4, rise: R - F, run: 5.6, color: theme.path, railColor: theme.trim }));
    }, { label: `${side}の屋上への階段` });
  }
  stage.piece('奥の棟', 'building', k => {
    wallLine(k, { axis: 'x', at: Z0 + 0.2, from: -ax, to: ax, h: H, doors: [0], color: wallC });
    k.floor([0, F - T / 2, (Z0 + A0) / 2], [2 * ax, T, A0 - Z0], slabC);
    railLine(k, theme, { axis: 'x', at: A0 + 0.15, from: -ax, to: ax, y: F });
    railLine(k, theme, { axis: 'x', at: Z0 + 0.15, from: -X, to: X, y: F });
    k.solid([0, H / 2, A0 + 0.35], [0.7, H, 0.7], shade(wallC, 0.9));
    k.at(-2.5, 0, -10, 0, kk => crate(kk, theme, rng, 1.2));
    k.at(3, 0, -11, 0, kk => barrel(kk, theme, rng));
    k.at(0, F, -10, 0, kk => lowWall(kk, theme, 3));
  }, { label: '奥の棟（1・2階）' });
  stage.piece('吹き抜けの橋', 'bridge', k => {
    k.floor([0, F - T / 2, bz], [2 * ax, T, 3], theme.path);
    k.box([0, F - T - 0.1, bz], [2 * ax, 0.2, 2.2], shade(theme.metal, 0.9));
    for (const s of [-1, 1]) k.at(0, F, bz + s * 1.45, 0, kk => railing(kk, { length: 2 * ax - 0.2, axis: 'x', color: theme.trim }));
  }, { label: '吹き抜けを渡る橋（2階）' });
  stage.piece('屋上', 'building', k => {
    k.floor([0, R - T / 2, (Z0 + A0) / 2], [2 * X, T, A0 - Z0], shade(slabC, 1.05));
    k.box([0, R - T - 0.06, (Z0 + A0) / 2], [2 * X - 0.4, 0.12, A0 - Z0 - 0.4], shade(slabC, 0.7));
    railLine(k, theme, { axis: 'x', at: A0 - 0.15, from: -X, to: X, y: R, gaps: [[-wingC - 1.4, -wingC + 1.4], [wingC - 1.4, wingC + 1.4]] });
    railLine(k, theme, { axis: 'x', at: Z0 + 0.15, from: -X, to: X, y: R });
    for (const s of [-1, 1]) railLine(k, theme, { axis: 'z', at: s * (X - 0.15), from: Z0, to: A0, y: R });
    for (const x of [-6, 6]) k.at(x, R, -10, 0, kk => { kk.solid([0, 0.7, 0], [2.4, 1.4, 1.6], theme.metal); kk.box([0, 1.45, 0], [2.0, 0.1, 1.2], shade(theme.metal, 1.3)); });
    k.at(0, R, -8, 0, kk => crate(kk, theme, rng, 1.1));
    if (tank) k.at(-12, R, -11.5, 0, kk => { for (const [x, z] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) kk.box([x, 1.2, z], [0.2, 2.4, 0.2], theme.metal); kk.cyl([0, 3.4, 0], [2.6, 2.2, 2.6], theme.wall[1] || theme.metal, { seg: 16 }); kk.part('cone', [0, 4.9, 0], [2.8, 0.8, 2.8], theme.roof[0]); });
    else k.at(12, R, -12.6, 0, kk => { kk.cyl([0, 2.5, 0], [0.16, 5, 0.16], theme.metal); kk.box([0, 4.6, 0], [2.2, 1.2, 0.08], theme.accent[0], { m: 'glow' }); });
  }, { label: '屋上（3階）' });
  stage.piece('吹き抜けの中央', 'landmark', k => {
    objective(k, theme, 0, 0, (A0 + A1) / 2, theme.glow, 2.4);
    for (const x of [-3.6, 3.6]) k.at(x, 0, 2.2, 0, kk => planter(kk, theme, rng, 1.6, 0.9));
    k.at(0, 0, -4.6, 0, kk => lowWall(kk, theme, 2.4));
    k.marker('goal', [0, 0, (A0 + A1) / 2], '吹き抜けの中央');
  }, { label: '吹き抜けの中央（取り合う場所）' });
  spawnPiece(stage, '西チームの出撃地点', [-30, 0, 0], theme.teamA, true);
  spawnPiece(stage, '東チームの出撃地点', [30, 0, 0], theme.teamB, false);
  stage.piece('西と東の庭', 'cover', k => {
    for (const s of [-1, 1]) {
      k.at(s * 21, 0, -8, Math.PI / 2, kk => lowWall(kk, theme, 3));
      k.at(s * 22, 0, 9, 0, kk => lowWall(kk, theme, 3));
      k.at(s * 24, 0, 16, 0, kk => tree(kk, theme, rng, theme.tree, 0.9));
      k.at(s * 27, 0, -14, 0, kk => crate(kk, theme, rng, 1.3));
      k.at(s * 20.5, 0, 14, 0, kk => lamp(kk, theme));
      k.at(s * 30, 0, 12, 0, kk => tree(kk, theme, rng, theme.tree, 0.8));
    }
  }, { label: '西と東の庭' });
  stage.piece('裏庭', 'cover', k => {
    for (const x of [-10, 4]) k.at(x, 0, -19.5, 0, kk => { kk.solid([0, 1.3, 0], [5.8, 2.6, 2.4], theme.accent[x < 0 ? 0 : 1] || theme.metal); kk.box([0, 2.62, 0], [5.9, 0.06, 2.5], shade(theme.metal, 1.2)); });
    k.at(-1, 0, -21, 0, kk => crate(kk, theme, rng, 1.2));
    k.at(14, 0, -21, 0, kk => barrel(kk, theme, rng));
    k.at(-18, 0, -20, 0, kk => tree(kk, theme, rng, theme.tree, 0.9));
  }, { label: '裏庭' });
  stage.piece('前庭', 'plaza', k => {
    for (const x of [-9, 9]) k.at(x, 0, 15.5, 0, kk => planter(kk, theme, rng, 2.4, 1.2));
    for (const x of [-4.5, 4.5]) k.at(x, 0, 20, 0, kk => lamp(kk, theme));
    k.at(0, 0, 18, 0, kk => lowWall(kk, theme, 3.2));
    k.at(-14, 0, 20, 0, kk => bench(kk, theme));
    k.at(14, 0, 20, 0, kk => bench(kk, theme));
  }, { label: '前庭' });

  // the yards round the building: crates, low walls, trees and planters to move between (cover, and no bare field)
  {
    const yard = createTown(stage, map, { keep: [[-30, 0, 6], [30, 0, 6], [0, 22, 3], [8, -22, 3], [-X - 1.6, (out.foot + out.top) / 2, 5], [X + 1.6, (out.foot + out.top) / 2, 5]] });
    const kinds = ['crates', 'planter', 'tree', 'crates', 'bench'];
    scatterProps(stage, yard, '西の庭の遮蔽物', { x0: -34, z0: -22, x1: -X - 2, z1: 22, h: 0, max: 16, gap: 2.8, kinds });
    scatterProps(stage, yard, '東の庭の遮蔽物', { x0: X + 2, z0: -22, x1: 34, z1: 22, h: 0, max: 16, gap: 2.8, kinds });
    scatterProps(stage, yard, '前庭と裏庭の小物', { x0: -X, z0: -24, x1: X, z1: 24, h: 0, max: 16, gap: 2.8, kinds: ['planter', 'tree', 'crates', 'bench'] });
  }
  const atrium = [0, 0, (A0 + A1) / 2];
  const stairBox = (s, kind) => {
    if (kind === 'out') { const z0 = Math.min(out.foot, out.top) - 0.2, z1 = Math.max(out.foot, out.top) + 0.2; return s < 0 ? [-X - 3.2, z0, -X, z1] : [X, z0, X + 3.2, z1]; }
    if (kind === 'in') return s < 0 ? [-ax, -0.8, -ax + 2.8, 5.2] : [ax - 2.8, -0.8, ax, 5.2];
    return s < 0 ? [-wingC - 1.4, -6.2, -wingC + 1.4, -0.2] : [wingC - 1.4, -6.2, wingC + 1.4, -0.2];
  };
  const alternatives = [];
  for (const s of [-1, 1]) {
    const side = s < 0 ? '西' : '東';
    alternatives.push({ name: `${side}の外階段`, box: stairBox(s, 'out'), y0: -1, y1: F + 0.6 });
    alternatives.push({ name: `${side}の吹き抜け階段`, box: stairBox(s, 'in'), y0: -1, y1: F + 0.6 });
    alternatives.push({ name: `${side}の屋上への階段`, box: stairBox(s, 'up'), y0: F - 0.5, y1: R + 0.6 });
  }
  // the plan as text: the tile map with the building drawn in (# walls of the wings, A atrium, = bridge, / stairs, R roof)
  const rows = map.ascii().split('\n').map(r => [...r]);
  const paint = (x0, z0, x1, z1, ch) => { for (let j = map.cj(z0 + 0.01); j <= map.cj(z1 - 0.01); j++) for (let i = map.ci(x0 + 0.01); i <= map.ci(x1 - 0.01); i++) if (rows[j]?.[i] !== undefined) rows[j][i] = ch; };
  for (const s of [-1, 1]) paint(s < 0 ? -X : ax, Z0, s < 0 ? -ax : X, Z1, '#');
  paint(-X, Z0, X, A0, 'R');
  paint(-ax, A0, ax, A1, 'A');
  paint(-ax, bz - 1.5, ax, bz + 1.5, '=');
  for (const s of [-1, 1]) for (const kind of ['out', 'in', 'up']) { const b = stairBox(s, kind); paint(b[0], b[1], b[2], b[3], '/'); }
  return {
    map,
    grid: rows.map(r => r.join('')).join('\n'),
    anchors: { spawn: [-31, 0, 0], goal: atrium, defender: [30, 0, 0] },
    minLevels: 3,
    districts: [
      { id: 'west', name: '西チームの出撃地点', p: [-31, 0, 0] },
      { id: 'east', name: '東チームの出撃地点', p: [29, 0, 0] },
      { id: 'atrium', name: '吹き抜けの中央', p: atrium },
      { id: 'g2w', name: '西の回廊（2階）', p: [-wingC, F, 6] },
      { id: 'g2e', name: '東の回廊（2階）', p: [wingC, F, 6] },
      { id: 'bridge', name: '吹き抜けの橋', p: [0, F, bz] },
      { id: 'roof', name: '屋上', p: [0, R, -8] },
      { id: 'back', name: '裏庭', p: [8, 0, -22] },
      { id: 'front', name: '前庭', p: [0, 0, 22] },
    ],
    alternatives,
    altLabel: '階段を1つ使えなくても、全ての階と場所へ行ける',
    tactical: { type: 'vertical', typeName: '縦の戦い（上下階と吹き抜け）', teams: TEAMS, floors: [0, F, R] },
    variant: { atrium: 2 * ax, bridge: bz, outdoor: outFront ? 'front' : 'back', tank },
    story: `縦の戦い：西と東の出撃地点から、2階建てに屋上のある建物へ攻め込み、吹き抜けの床にある中央を取り合います。` +
      `吹き抜けは2階の回廊・橋と屋上から見下ろされ、下にいる側は柱と低い壁に隠れながら進みます。` +
      `1階から2階へは外階段と吹き抜けの階段、2階から屋上へは左右の階段があり、どれか1つを押さえられても別の道で上がれます。左右対称なので、どちらのチームも不利になりません。`,
    customChecks: ({ path, at, see }) => {
      const a = path(at([-31, 0, 0]), at(atrium)), b = path(at([29, 0, 0]), at(atrium));
      const balance = a && b ? +(Math.min(a, b) / Math.max(a, b)).toFixed(2) : 0;
      // a player standing on the point, seen from the gallery edges, the back gallery and the roof edge
      const target = [0, 1.2, (A0 + A1) / 2];
      const views = [...[-1, 1].flatMap(s => [[s * (ax + 0.7), F + 1.6, bz - 2.2], [s * (ax + 0.7), F + 1.6, 2.2], [s * (ax + 0.7), F + 1.6, 7]]), [-3, F + 1.6, A0 - 0.7], [3, F + 1.6, A0 - 0.7], [-4, R + 1.6, A0 - 0.7], [4, R + 1.6, A0 - 0.7]];
      const seen = views.filter(v => see(v, target)).length;
      return {
        checks: [
          { id: 'balance', ok: balance >= 0.85, label: '両チームから中央までの距離がつり合う', detail: `西${Math.round(a)}m・東${Math.round(b)}m` },
          { id: 'overlook', ok: seen >= 4, label: '上の階から吹き抜けの床が見える', detail: `見下ろせる位置 ${seen}/${views.length}` },
        ],
        metrics: { balance, overlook: seen },
      };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 屋内中心
const IG = 4, ICOLS = 16, IROWS = 11; // 4 m room grid, x -32..32, z -22..22
const icx = c => -ICOLS * IG / 2 + c * IG; // left edge of column c
const icz = r => -IROWS * IG / 2 + r * IG; // top edge of row r
const ROOM_NAMES = ['倉庫', '事務室', '会議室', '機械室', '資料室', '休憩室', '控え室', '研究室', '電気室', '更衣室'];
// the same names as room kinds (contents.js), for the rooms a request does not name
const ROOM_NAME_KINDS = ['storeroom', 'office', 'meeting_room', 'machine_room', 'archive', 'lounge', 'lounge', 'lab', 'electric_room', 'locker_room'];
// a free walk inside a house (mansion type): the same floor plan, its own names
const HOUSE_NAMES = [['居間', 'lounge'], ['寝室', 'bedroom'], ['台所', 'kitchen'], ['書斎', 'study'], ['客間', 'room'], ['納戸', 'storeroom'], ['子ども部屋', 'bedroom'], ['衣装部屋', 'room'], ['図書室', 'library'], ['食料庫', 'storeroom']];
const BOOK_COLOURS = ['#b5452e', '#2e6fb5', '#3d8a4a', '#c99a2e', '#7a4a8a'];
// furniture shapes along a wall, `depth` deep (the room kind picks which, contents.js ROOM_KINDS)
export function furnish(kk, kind, theme, rng, depth) {
  if (kind === 'desk') { kk.solid([0, 0.4, 0], [1.6, 0.8, depth], theme.wood); kk.box([0.3, 0.95, 0], [0.5, 0.3, 0.06], theme.mood === 'night' ? theme.glow : '#3a4a5c', theme.mood === 'night' ? { m: 'glow' } : undefined); }
  else if (kind === 'shelf') { kk.solid([0, 1.0, 0], [1.8, 2.0, depth * 0.7], shade(theme.wood, 0.8)); for (const y of [0.6, 1.2, 1.8]) kk.box([0, y, 0.02], [1.7, 0.05, depth * 0.72], shade(theme.wood, 1.15)); }
  else if (kind === 'locker') { kk.solid([0, 0.95, 0], [1.4, 1.9, depth * 0.7], theme.metal); kk.box([0, 1.0, depth * 0.36], [0.04, 1.6, 0.02], shade(theme.metal, 0.6)); }
  else if (kind === 'bookshelf') {
    kk.solid([0, 1.05, 0], [1.8, 2.1, depth * 0.7], shade(theme.wood, 0.7));
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) kk.box([-0.68 + j * 0.34, 0.35 + i * 0.5, depth * 0.1], [0.26, 0.38, depth * 0.5], BOOK_COLOURS[(i + j) % 5]);
    kk.tags?.add('bookshelf');
  }
  else if (kind === 'bed') { kk.solid([0, 0.3, 0], [1.9, 0.6, depth], shade(theme.wood, 0.85)); kk.box([0.1, 0.64, 0], [1.6, 0.1, depth - 0.1], '#ece6dc'); kk.box([-0.7, 0.72, 0], [0.4, 0.14, depth * 0.7], '#ffffff'); kk.tags?.add('bed'); }
  else if (kind === 'counter') { kk.solid([0, 0.45, 0], [1.8, 0.9, depth], theme.counter || shade(theme.wall[0], 0.9)); kk.box([0, 0.92, 0], [1.85, 0.06, depth + 0.05], theme.trim); kk.box([0.4, 0.97, 0], [0.5, 0.06, 0.4], theme.metal); }
  else if (kind === 'table') { kk.solid([0, 0.38, 0], [1.8, 0.76, depth], theme.wood); }
  else if (kind === 'sofa') { kk.solid([0, 0.3, 0], [1.9, 0.6, depth], theme.accent[0]); kk.box([0, 0.75, -depth / 2 + 0.12], [1.9, 0.5, 0.24], shade(theme.accent[0], 0.85)); }
  else if (kind === 'board') { kk.solid([0, 1.4, -depth / 2 + 0.08], [2.2, 1.1, 0.12], '#2f4a3a'); kk.box([0, 0.82, -depth / 2 + 0.16], [2.2, 0.06, 0.12], theme.wood); }
  // each room kind's own piece (contents.js ROOM_KINDS mark): shapes no other kind has, so the rooms read apart
  else if (kind === 'cabinet') { kk.solid([0, 0.7, 0], [0.9, 1.4, depth * 0.75], '#8f979e'); for (const y of [0.3, 0.75, 1.2]) kk.box([0, y, depth * 0.38], [0.7, 0.3, 0.03], shade('#8f979e', 0.8)); kk.solid([0.75, 0.55, 0], [0.5, 1.1, depth * 0.75], shade('#8f979e', 0.9)); }
  else if (kind === 'meeting') { kk.solid([0, 0.37, 0.2], [2.1, 0.74, 0.95], shade(theme.wood, 0.9)); for (const x of [-0.65, 0, 0.65]) kk.box([x, 0.24, -0.45], [0.42, 0.48, 0.42], theme.accent[0]); kk.box([0, 1.5, -depth / 2 + 0.06], [1.6, 0.95, 0.06], '#f2f2ee'); }
  else if (kind === 'medbed') { kk.solid([0, 0.35, 0], [2.0, 0.7, depth + 0.1], '#e4ebec'); kk.box([0.1, 0.74, 0], [1.7, 0.1, depth], '#ffffff'); kk.box([-0.9, 0.95, 0], [0.08, 0.6, depth + 0.1], '#b8c4cc'); kk.box([0, 2.25, 0.45], [2.2, 0.05, 0.05], '#b8c4cc'); kk.box([0.95, 1.4, 0.45], [0.05, 1.7, 0.9], '#a9cfe0'); }
  else if (kind === 'wardrobe') { kk.solid([0, 1.1, 0], [1.3, 2.2, depth * 0.75], shade(theme.wood, 0.75)); kk.box([0, 1.1, depth * 0.38], [0.04, 2.0, 0.03], shade(theme.wood, 0.5)); kk.box([0, 2.25, 0], [1.4, 0.1, depth * 0.8], shade(theme.wood, 0.6)); }
  else if (kind === 'stove') { kk.solid([0, 0.45, 0], [1.2, 0.9, depth], '#5a5f66'); for (const x of [-0.3, 0.3]) kk.cyl([x, 0.93, 0.05], [0.34, 0.04, 0.34], '#222428', { seg: 12 }); kk.box([0, 1.9, -depth / 2 + 0.25], [1.1, 0.5, 0.5], '#8c9298'); }
  else if (kind === 'armchair') { kk.solid([0, 0.25, 0.1], [0.95, 0.5, 0.9], theme.accent[0]); kk.box([0, 0.75, -0.3], [0.95, 0.6, 0.25], shade(theme.accent[0], 0.85)); for (const x of [-0.45, 0.45]) kk.box([x, 0.6, 0.1], [0.18, 0.3, 0.85], shade(theme.accent[0], 0.8)); kk.cyl([1.0, 0.3, 0.2], [0.5, 0.6, 0.5], theme.wood, { seg: 10 }); }
  else if (kind === 'readtable') { kk.solid([0, 0.38, 0.35], [2.4, 0.76, 0.9], shade(theme.wood, 0.95)); for (const x of [-0.7, 0.7]) { kk.cyl([x, 0.95, 0.35], [0.12, 0.35, 0.12], theme.metal, { seg: 6 }); kk.part('cone', [x, 1.15, 0.35], [0.36, 0.2, 0.36], '#5d7a4a'); } }
  else if (kind === 'labbench') { kk.solid([0, 0.46, 0], [2.0, 0.92, depth], '#dfe5e8'); kk.box([0, 0.94, 0], [2.05, 0.04, depth + 0.05], '#2f3a40'); for (const x of [-0.6, -0.3, 0.2]) kk.cyl([x, 1.08, 0.05], [0.12, 0.26, 0.12], '#9fd8e8', { seg: 8 }); }
  else if (kind === 'pallet') { kk.solid([0, 0.08, 0], [1.6, 0.16, 1.2], shade(theme.wood, 1.1)); kk.solid([0, 0.55, 0], [1.4, 0.8, 1.0], '#b89a6a'); kk.box([0, 0.97, 0], [1.42, 0.05, 1.02], '#d8d0b8'); }
  else if (kind === 'pipes') { kk.solid([0, 0.8, 0], [1.6, 1.6, depth * 0.8], '#6d7468'); for (const x of [-0.5, 0, 0.5]) kk.cyl([x, 2.2, -depth / 2 + 0.2], [0.22, 1.4, 0.22], '#b07a3a', { seg: 10 }); kk.cyl([0.4, 1.0, depth * 0.42], [0.36, 0.06, 0.36], '#c84a3a', { rx: Math.PI / 2, seg: 12 }); }
  else if (kind === 'drawers') { kk.solid([0, 0.65, 0], [1.6, 1.3, depth * 0.75], shade(theme.wood, 0.85)); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) kk.box([-0.6 + j * 0.4, 0.25 + i * 0.4, depth * 0.38], [0.3, 0.06, 0.03], '#c9b27a'); }
  else if (kind === 'bench') { kk.solid([0, 0.22, 0.3], [2.0, 0.44, 0.4], shade(theme.wood, 1.05)); for (const x of [-0.8, 0.8]) kk.box([x, 0.1, 0.3], [0.1, 0.2, 0.36], theme.metal); }
  else if (kind === 'panel') { kk.solid([0, 1.0, 0], [1.5, 2.0, depth * 0.6], '#9aa4ac'); for (const x of [-0.35, 0.35]) kk.box([x, 1.3, depth * 0.31], [0.5, 0.7, 0.03], '#3a4a58'); kk.box([0.5, 1.75, depth * 0.31], [0.12, 0.12, 0.03], '#e0c040', { m: 'glow' }); }
  // (round 3, 2026-11-17) an aquarium's wall tank: blue water behind glass, fish, weed and a frame
  else if (kind === 'tank') { kk.solid([0, 0.3, 0], [2.0, 0.6, depth], '#3a4a5a'); kk.box([0, 1.5, 0], [1.9, 1.8, depth * 0.85], '#3a9ad8', { m: 'water', shadow: false }); kk.collider([0, 1.5, 0], [1.9, 1.8, depth * 0.85], false); for (let i = 0; i < 4; i++) kk.part('sphere', [-0.6 + i * 0.4, 1.0 + (i % 2) * 0.7, 0.05], [0.3, 0.18, 0.1], ['#ff8a3a', '#ffd84a', '#5ad0ff', '#ff5a8a'][i], { m: 'glow' }); kk.box([0, 2.45, 0], [2.0, 0.1, depth], '#2a3440'); kk.tags?.add('aquarium'); kk.tags?.add('fish'); }
  else crate(kk, theme, rng, Math.min(0.9, depth + 0.1));
}

// `fine`: smaller rooms (at most 2 cells) when the request asks for more rooms than the usual split gives
function splitRooms(lr, rect, out, fine = false) {
  const [c0, r0, c1, r1] = rect;
  const w = c1 - c0 + 1, h = r1 - r0 + 1;
  if (fine ? w * h <= 2 : (w * h <= 6 && Math.max(w, h) <= 3) || (w * h <= 9 && Math.min(w, h) >= 2 && lr.chance(0.4))) { out.push({ c0, r0, c1, r1 }); return; }
  const alongCols = w > h || (w === h && lr.chance(0.5));
  if (alongCols) { const cut = c0 + lr.int(1, w - 1) - 1; splitRooms(lr, [c0, r0, cut, r1], out, fine); splitRooms(lr, [cut + 1, r0, c1, r1], out, fine); }
  else { const cut = r0 + lr.int(1, h - 1) - 1; splitRooms(lr, [c0, r0, c1, cut], out, fine); splitRooms(lr, [c0, cut + 1, c1, r1], out, fine); }
}

// `free`: the mansion type of the free mode (a walk through the rooms of one house: an entrance hall instead of the
// two spawn rooms, no objective or cover). `contents.rooms` / `contents.hall` (contents.js) name the rooms from the
// request and give them that kind's furniture; without them the names and furniture are as before.
// (2026-12-01, docs chapter 60) the plan of 0.1.90: a fixed grid, the west half mirrored. Kept for the catalog's two indoor
// maps (request.classic); every other indoor build is plans/indoorGraph.js
export function planIndoor(stage, { rng: layoutRng, contents = null, free = false, vary = 0, play = [] } = {}) {
  const { rng } = stage;
  // the inside's colours (contents.js INTERIORS: hospital, school, office ...) when the request names rooms
  const pal = contents?.interior && INTERIORS[contents.interior];
  const theme = pal ? { ...stage.theme, wall: [pal.wall, ...stage.theme.wall.slice(1)], wood: pal.wood, metal: pal.metal, trim: pal.trim, accent: pal.accent } : stage.theme;
  const lr = layoutRng || rng;
  // the west half (columns 0..7): spawn room, the west half of the central hall, and rooms split from the rest
  const spawnRows = pickVary(lr, [[4, 6], [3, 6], [4, 7]], vary);
  const hallRows = pickVary(lr, [[3, 7], [4, 6], [3, 6]], vary, vary + 1);
  const west = [{ c0: 0, r0: spawnRows[0], c1: 1, r1: spawnRows[1], kind: 'spawn' }, { c0: 6, r0: hallRows[0], c1: 7, r1: hallRows[1], kind: 'hall' }];
  // the request's room counts (「病室がたくさん」「教室が12個」): rooms come in mirrored pairs, so the west half needs
  // half of them; when the usual split gives fewer rooms than that, the floor is split again into smaller rooms
  const needWest = (contents?.rooms || []).reduce((n, r) => n + Math.ceil((r.count || 1) / 2), 0);
  const split = fine => {
    const out = [], r2 = fine ? createRng(hashString(`indoor|fine|${spawnRows}|${hallRows}`)) : lr;
    if (spawnRows[0] > 0) splitRooms(r2, [0, 0, 1, spawnRows[0] - 1], out, fine);
    if (spawnRows[1] < IROWS - 1) splitRooms(r2, [0, spawnRows[1] + 1, 1, IROWS - 1], out, fine);
    splitRooms(r2, [2, 0, 5, IROWS - 1], out, fine);
    if (hallRows[0] > 0) splitRooms(r2, [6, 0, 7, hallRows[0] - 1], out, fine);
    if (hallRows[1] < IROWS - 1) splitRooms(r2, [6, hallRows[1] + 1, 7, IROWS - 1], out, fine);
    return out;
  };
  // (stage 6) another press of 「別の配置で作る」 also splits the rooms afresh
  let rest = vary ? (() => { const r2 = createRng(hashString(`indoor|vary|${vary}|${spawnRows}|${hallRows}`)); const out = []; for (const rc of [spawnRows[0] > 0 && [0, 0, 1, spawnRows[0] - 1], spawnRows[1] < IROWS - 1 && [0, spawnRows[1] + 1, 1, IROWS - 1], [2, 0, 5, IROWS - 1], hallRows[0] > 0 && [6, 0, 7, hallRows[0] - 1], hallRows[1] < IROWS - 1 && [6, hallRows[1] + 1, 7, IROWS - 1]]) if (rc) splitRooms(r2, rc, out, false); split(false); return out; })() : split(false);
  if (needWest > rest.length) rest = split(true);
  west.push(...rest.map(r => ({ ...r, kind: 'room' })));
  // (2026-11-24, docs chapter 48) the house walk on a press of 「別の配置で作る」: one room of each half (mirrored) is an
  // open garden without walls, at a corner or the middle of the north or south side, so the house's outline in the
  // overview changes with the press, not only the rooms inside (the first build is as before)
  if (free && vary % 5) {
    const spots = [[0, 0], [0, IROWS - 1], [3, 0], [3, IROWS - 1], [2, 0]];
    for (let k = 0; k < spots.length; k++) {
      const [c, r] = spots[((vary % 5) - 1 + k) % spots.length];
      const m = west.find(q => c >= q.c0 && c <= q.c1 && r >= q.r0 && r <= q.r1);
      const roomsLeft = west.filter(q => q.kind === 'room').length - 1;
      if (m?.kind === 'room' && (m.c1 - m.c0 + 1) * (m.r1 - m.r0 + 1) <= 6 && roomsLeft >= Math.max(3, needWest)) { m.kind = 'garden'; break; }
    }
  }
  // shared walls between rooms of the west half, as lists of unit edges
  const owner = (c, r) => west.findIndex(m => c >= m.c0 && c <= m.c1 && r >= m.r0 && r <= m.r1);
  const pairs = new Map(); // "a|b" -> [{ c, r, dir }] edges: dir 'e' (between c and c+1), 's' (between r and r+1)
  for (let r = 0; r < IROWS; r++) for (let c = 0; c < 8; c++) {
    const a = owner(c, r);
    if (c < 7) { const b = owner(c + 1, r); if (a !== b) { const key = Math.min(a, b) + '|' + Math.max(a, b); (pairs.get(key) || pairs.set(key, []).get(key)).push({ c, r, dir: 'e' }); } }
    if (r < IROWS - 1) { const b = owner(c, r + 1); if (a !== b) { const key = Math.min(a, b) + '|' + Math.max(a, b); (pairs.get(key) || pairs.set(key, []).get(key)).push({ c, r, dir: 's' }); } }
  }
  // doors: every room next to the spawn or the hall opens to it; a random spanning tree joins the rest; a share
  // of the other walls get a door too (loops for flanking)
  const doors = [];
  const parent = west.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const addDoor = (key, edges) => { const e = edges[Math.floor(edges.length / 2) + (edges.length > 2 ? lr.int(-1, 1) : 0)] || edges[0]; doors.push(e); const [a, b] = key.split('|').map(Number); parent[find(a)] = find(b); };
  const keys = lr.shuffle([...pairs.keys()]);
  for (const key of keys) { const [a, b] = key.split('|').map(Number); if ((west[a].kind !== 'room' || west[b].kind !== 'room') && west[a].kind !== 'garden' && west[b].kind !== 'garden') addDoor(key, pairs.get(key)); }
  for (const key of keys) { const [a, b] = key.split('|').map(Number); if (find(a) !== find(b)) addDoor(key, pairs.get(key)); else if (west[a].kind === 'room' && west[b].kind === 'room' && !doors.some(d => pairs.get(key).includes(d)) && lr.chance(0.4)) addDoor(key, pairs.get(key)); }
  // across the middle (column 7 | 8): rooms above and below the hall meet their mirror image; some get a door
  const midDoors = [];
  for (let r = 0; r < IROWS; r++) if (west[owner(7, r)].kind === 'room') midDoors.push(r);
  const midRuns = [];
  for (const r of midDoors) { const last = midRuns[midRuns.length - 1]; if (last && owner(7, r) === owner(7, last[last.length - 1])) last.push(r); else midRuns.push([r]); }
  const midOpen = midRuns.filter(() => lr.chance(0.6)).map(run => run[Math.floor(run.length / 2)]);
  // the whole floor: west rooms and their mirror (column c -> 15 - c); the two hall halves are one room
  const rooms = [];
  west.forEach((m, i) => {
    rooms.push({ ...m, side: -1, id: i });
    if (m.kind !== 'hall') rooms.push({ c0: ICOLS - 1 - m.c1, r0: m.r0, c1: ICOLS - 1 - m.c0, r1: m.r1, kind: m.kind, side: 1, id: i });
  });
  const hall = rooms.find(m => m.kind === 'hall');
  hall.c1 = ICOLS - 1 - hall.c0;
  const allDoors = new Set();
  for (const d of doors) { allDoors.add(`${d.c},${d.r},${d.dir}`); allDoors.add(d.dir === 'e' ? `${ICOLS - 2 - d.c},${d.r},e` : `${ICOLS - 1 - d.c},${d.r},s`); }
  for (const r of midOpen) allDoors.add(`7,${r},e`);
  const roomAt = (c, r) => rooms.findIndex(m => c >= m.c0 && c <= m.c1 && r >= m.r0 && r <= m.r1);
  // tile map: the floor plate; spawn rooms in team colours, the hall paved
  const map = flatIsland();
  const floorS = ['scifi_station', 'canyon_dam', 'toy_factory'].includes(theme.id) ? 'metal' : 'plaza';
  map.rect(icx(0), icz(0), icx(ICOLS), icz(IROWS), { h: 0, s: floorS }, c => !!c);
  for (const m of rooms) if (m.kind === 'spawn') map.rect(icx(m.c0), icz(m.r0), icx(m.c1 + 1), icz(m.r1 + 1), { h: 0, s: free ? 'path' : m.side < 0 ? 'team_a' : 'team_b' }, c => !!c);
  map.rect(icx(hall.c0), icz(hall.r0), icx(hall.c1 + 1), icz(hall.r1 + 1), { h: 0, s: 'path' }, c => !!c);
  for (const m of rooms) if (m.kind === 'garden') map.rect(icx(m.c0), icz(m.r0), icx(m.c1 + 1), icz(m.r1 + 1), { h: 0, s: 'grass' }, c => !!c);
  terrainPiece(stage, map, '床と外構');
  const WH = 3.2, WT = 0.4, DOOR = 1.8;
  const wallCol = theme.wall[0];
  // walls: every unit edge between two rooms (or a room and the outside) that is not a door; each room owns its
  // east and south edges, and the outer edges on its west / north
  const hallName = contents?.hall && HALL_KINDS[contents.hall] ? HALL_KINDS[contents.hall] : free ? '大広間' : '中央ホール';
  const roomName = m => (m.kind === 'garden' ? `${m.side < 0 ? '西' : '東'}の中庭` : m.kind === 'spawn' ? (free ? (m.side < 0 ? '玄関ホール' : '奥の間') : m.side < 0 ? '西の出撃室' : '東の出撃室') : m.kind === 'hall' ? hallName : null);
  let named = 0;
  const names = new Map(), kinds = new Map();
  // rooms the request named (and every room of the house walk) get a piece of furniture at every free spot along the wall
  const full = new Set();
  // the request's rooms (and the type's own names after them), one per room of the west half
  const westRooms = west.filter(m => m.kind === 'room').length;
  const fallback = free ? HOUSE_NAMES.map(([name, kind]) => ({ name, kind })) : ROOM_NAMES.map((name, i) => ({ name, kind: ROOM_NAME_KINDS[i] }));
  const asked = contents?.rooms?.length || free ? roomNames(contents, westRooms, fallback).list : null;
  rooms.forEach((m, i) => {
    if (!roomName(m) && !names.has(m.id)) {
      if (asked) { const a = asked[named++]; names.set(m.id, a.name); kinds.set(m.id, a.kind); if (a.asked || free) full.add(m.id); }
      else names.set(m.id, ROOM_NAMES[named++ % ROOM_NAMES.length] + (named > ROOM_NAMES.length ? Math.ceil(named / ROOM_NAMES.length) : ''));
    }
    m.name = roomName(m) || `${m.side < 0 ? '西' : '東'}の${names.get(m.id)}`;
    m.roomKind = kinds.get(m.id) || null;
    m.index = i;
  });
  const doorCentres = rooms.map(() => []);
  const edgeDoor = (c, r, dir) => allDoors.has(`${c},${r},${dir}`);
  rooms.forEach(m => {
    // a garden has no walls of its own (its neighbours' walls and doors face it) and plants instead
    if (m.kind === 'garden') {
      stage.piece(m.name, 'dressing', k => {
        const x0 = icx(m.c0), x1 = icx(m.c1 + 1), z0 = icz(m.r0), z1 = icz(m.r1 + 1);
        k.at((x0 + x1) / 2, 0, (z0 + z1) / 2, 0, kk => tree(kk, theme, rng, theme.tree, 0.7));
        for (const [x, z] of [[x0 + 1.2, z0 + 1.2], [x1 - 1.2, z1 - 1.2]]) k.at(x, 0, z, 0, kk => planter(kk, theme, rng, 1.0, 1.0));
        k.tags?.add('garden');
      }, { label: m.name });
      return;
    }
    stage.piece(m.name, m.kind === 'hall' ? 'landmark' : 'building', k => {
      const x0 = icx(m.c0), x1 = icx(m.c1 + 1), z0 = icz(m.r0), z1 = icz(m.r1 + 1);
      const seg = (axis, at, from, to, doorsAt) => wallLine(k, { axis, at, from, to, h: WH, t: WT, doors: doorsAt, door: DOOR, color: wallCol });
      // east edge (x1): between column c1 and c1 + 1
      const eDoors = [], sDoors = [], wDoors = [], nDoors = [];
      for (let r = m.r0; r <= m.r1; r++) if (m.c1 < ICOLS - 1 && edgeDoor(m.c1, r, 'e')) eDoors.push(icz(r) + IG / 2);
      for (let c = m.c0; c <= m.c1; c++) if (m.r1 < IROWS - 1 && edgeDoor(c, m.r1, 's')) sDoors.push(icx(c) + IG / 2);
      for (let r = m.r0; r <= m.r1; r++) if (m.c0 > 0 && edgeDoor(m.c0 - 1, r, 'e')) wDoors.push(icz(r) + IG / 2);
      for (let c = m.c0; c <= m.c1; c++) if (m.r0 > 0 && edgeDoor(c, m.r0 - 1, 's')) nDoors.push(icx(c) + IG / 2);
      doorCentres[m.index].push(...eDoors.map(z => [x1, z]), ...sDoors.map(x => [x, z1]), ...wDoors.map(z => [x0, z]), ...nDoors.map(x => [x, z0]));
      seg('z', x1, z0, z1, eDoors);
      seg('x', z1, x0, x1, sDoors);
      if (m.c0 === 0) seg('z', x0, z0, z1, []);
      if (m.r0 === 0) seg('x', z0, x0, x1, []);
      // door frames (looks only)
      for (const z of eDoors) k.box([x1, WH - 0.35, z], [WT + 0.1, 0.5, DOOR + 0.3], shade(wallCol, 0.8));
      for (const x of sDoors) k.box([x, WH - 0.35, z1], [DOOR + 0.3, 0.5, WT + 0.1], shade(wallCol, 0.8));
      // a coloured strip along the top of the walls reads the plan from above
      k.box([x1, WH + 0.04, (z0 + z1) / 2], [WT + 0.04, 0.08, z1 - z0], theme.trim);
      k.box([(x0 + x1) / 2, WH + 0.04, z1], [x1 - x0, 0.08, WT + 0.04], theme.trim);
      // the room's kind as a tag (a room named by the request's own word, 「客室」, is still a bedroom)
      if (m.roomKind && m.roomKind !== 'room') k.tags?.add(m.roomKind);
    }, { label: m.name });
  });
  // floors: each room kind its own (ROOM_FLOORS), the rest in the inside's floor colour; looks only (no collider), for a
  // request that names rooms and for the house walk. The FPS spawn rooms keep their team colours.
  if (pal || contents?.rooms?.length || contents?.hall || free) rooms.forEach(m => {
    if (m.kind === 'garden' || (m.kind === 'spawn' && !free) || (m.kind === 'hall' && contents?.hall === 'gym')) return;
    const c = m.roomKind && ROOM_FLOORS[m.roomKind] ? ROOM_FLOORS[m.roomKind] : pal ? pal.floor : null;
    if (!c) return;
    const x0 = icx(m.c0), x1 = icx(m.c1 + 1), z0 = icz(m.r0), z1 = icz(m.r1 + 1);
    stage.piece(`${m.name}の床`, 'dressing', k => {
      k.box([(x0 + x1) / 2, 0.012, (z0 + z1) / 2], [x1 - x0 - 0.5, 0.02, z1 - z0 - 0.5], c).pat = 0;
      // a darker border reads the room's edge from above
      for (const [p, sz] of [[[(x0 + x1) / 2, 0.016, z0 + 0.45], [x1 - x0 - 0.5, 0.012, 0.3]], [[(x0 + x1) / 2, 0.016, z1 - 0.45], [x1 - x0 - 0.5, 0.012, 0.3]], [[x0 + 0.45, 0.016, (z0 + z1) / 2], [0.3, 0.012, z1 - z0 - 0.5]], [[x1 - 0.45, 0.016, (z0 + z1) / 2], [0.3, 0.012, z1 - z0 - 0.5]]]) k.box(p, sz, shade(c, 0.82)).pat = 0;
    }, { label: `${m.name}の床` });
  });
  // furniture along the walls (never within 2.2 m of a door), cover in the hall and the spawn rooms
  rooms.forEach(m => {
    if (m.kind === 'hall' || m.kind === 'garden') return;
    stage.piece(`${m.name}の家具`, free ? 'dressing' : 'cover', k => {
      const x0 = icx(m.c0) + 0.2, x1 = icx(m.c1 + 1) - 0.2, z0 = icz(m.r0) + 0.2, z1 = icz(m.r1 + 1) - 0.2;
      const doorsHere = doorCentres[m.index];
      const free = (x, z) => doorsHere.every(([dx, dz]) => Math.hypot(dx - x, dz - z) > 2.4);
      const narrow = Math.min(x1 - x0, z1 - z0) < 4.5;
      const depth = narrow ? 0.6 : 0.8;
      const sides = [
        { ax: 'x', at: z0 + depth / 2 + 0.05, from: x0, to: x1, ry: 0 },
        { ax: 'x', at: z1 - depth / 2 - 0.05, from: x0, to: x1, ry: Math.PI },
        { ax: 'z', at: x0 + depth / 2 + 0.05, from: z0, to: z1, ry: Math.PI / 2 },
        { ax: 'z', at: x1 - depth / 2 - 0.05, from: z0, to: z1, ry: -Math.PI / 2 },
      ];
      const use = narrow ? [sides[(m.c0 + m.r0) % 2 ? 0 : 2]] : sides;
      let marked = false;
      for (const sd of use) for (let t = sd.from + 1.4; t < sd.to - 1.2; t += 2.4) {
        const x = sd.ax === 'x' ? t : sd.at, z = sd.ax === 'x' ? sd.at : t;
        // (the chance is drawn either way, so the rest of the stage draws the same random numbers)
        if (!free(x, z) || (!rng.chance(m.kind === 'spawn' ? 0.35 : 0.55) && !full.has(m.id))) continue;
        // the room kind's furniture when the request named it (one pick from the list either way, so the rest of the
        // stage draws the same random numbers)
        let kind = rng.pick(m.roomKind && ROOM_KINDS[m.roomKind] ? ROOM_KINDS[m.roomKind].furniture : ['desk', 'shelf', 'crate', 'desk', 'locker']);
        // the kind's own piece first, in a room the request named or the house walk
        if (full.has(m.id) && !marked && ROOM_KINDS[m.roomKind]?.mark) { kind = ROOM_KINDS[m.roomKind].mark; marked = true; }
        k.at(x, 0, z, sd.ry, kk => furnish(kk, kind, theme, rng, depth));
      }
      // a lamp on the ceiling line (no ceiling: a hanging light reads as indoors)
      k.box([(x0 + x1) / 2, WH - 0.2, (z0 + z1) / 2], [0.9, 0.08, 0.9], theme.glow, { m: 'glow' });
    }, { label: `${m.name}の家具` });
  });
  const hz0 = icz(hall.r0), hz1 = icz(hall.r1 + 1), hzc = (hz0 + hz1) / 2;
  const hx1 = icx(hall.c1 + 1);
  // the big room's floor marks for the kind asked (looks only: no collider)
  if (contents?.hall === 'gym') stage.piece(`${hallName}の床`, 'dressing', k => {
    const line = '#f4f0e6', w = hx1 * 2 - 3, d = hz1 - hz0 - 3;
    k.box([0, 0.03, hzc], [w, 0.02, d], shade(theme.wood, 1.1));
    for (const s of [-1, 1]) { k.box([0, 0.045, hzc + s * d / 2], [w, 0.012, 0.12], line); k.box([s * w / 2, 0.045, hzc], [0.12, 0.012, d], line); }
    k.box([0, 0.045, hzc], [0.12, 0.012, d], line);
    k.part('torus', [0, 0.05, hzc], [3.6, 3.6, 0.12], line, { rx: Math.PI / 2, seg: 32 });
    k.tags?.add('gym');
  }, { label: `${hallName}の床` });
  if (free) {
    // the free walk: a rug, a long table and plants in the big room, nothing to hide behind
    stage.piece(`${hallName}の家具`, 'dressing', k => {
      const hallDoors = doorCentres[hall.index];
      const ok = (x, z) => hallDoors.every(([dx, dz]) => Math.hypot(dx - x, dz - z) > 2.6);
      if (contents?.hall !== 'gym') k.box([0, 0.03, hzc], [8, 0.02, Math.max(3, hz1 - hz0 - 5)], theme.accent[0]);
      if (contents?.hall === 'waiting_room') { for (const z of [hzc - 2, hzc + 2]) if (ok(0, z)) k.at(0, 0, z, 0, kk => { kk.solid([0, 0.25, 0], [5, 0.5, 0.6], theme.accent[1] || theme.accent[0]); kk.box([0, 0.7, -0.28], [5, 0.5, 0.1], shade(theme.accent[1] || theme.accent[0], 0.85)); }); }
      else if (contents?.hall !== 'gym' && ok(0, hzc)) { k.solid([0, 0.38, hzc], [3.2, 0.76, 1.2], theme.wood); for (const x of [-1, 0, 1]) for (const s of [-1, 1]) k.box([x * 1.05, 0.24, hzc + s * 0.95], [0.45, 0.48, 0.45], shade(theme.wood, 0.75)); }
      for (const [x, z] of [[-hx1 + 1.4, hz0 + 1.4], [hx1 - 1.4, hz0 + 1.4], [-hx1 + 1.4, hz1 - 1.4], [hx1 - 1.4, hz1 - 1.4]]) if (ok(x, z)) k.at(x, 0, z, 0, kk => planter(kk, theme, rng, 1.0, 1.0));
      k.box([0, WH - 0.2, hzc], [1.4, 0.08, 1.4], theme.glow, { m: 'glow' });
    }, { label: `${hallName}の家具` });
  } else stage.piece(hallName === '中央ホール' ? '中央ホールの遮蔽物' : `${hallName}の遮蔽物`, 'cover', k => {
    objective(k, theme, 0, 0, hzc, theme.glow, 2.2);
    const hallDoors = doorCentres[hall.index];
    const ok = (x, z) => hallDoors.every(([dx, dz]) => Math.hypot(dx - x, dz - z) > 2.6);
    for (const [x, z] of [[-4.5, hz0 + 3.5], [4.5, hz0 + 3.5], [-4.5, hz1 - 3.5], [4.5, hz1 - 3.5]]) if (ok(x, z)) k.solid([x, WH / 2, z], [1.0, WH, 1.0], shade(wallCol, 0.9));
    for (const [x, z, ry] of [[-3, hzc, Math.PI / 2], [3, hzc, Math.PI / 2], [0, hz0 + 2.4, 0], [0, hz1 - 2.4, 0]]) if (ok(x, z)) k.at(x, 0, z, ry, kk => lowWall(kk, theme, 2.4));
    for (const [x, z] of [[-6, hzc - 4], [6, hzc + 4]]) if (ok(x, z)) k.at(x, 0, z, 0, kk => crate(kk, theme, rng, 1.1));
    k.marker('goal', [0, 0, hzc], hallName);
  }, { label: hallName === '中央ホール' ? '中央ホールの遮蔽物' : `${hallName}の遮蔽物` });
  // (2026-11-16, docs chapter 41) hiding asked for (「物陰に隠れながら」「かくれんぼ」): in every room, a tall screen in the
  // corner farthest from its doors, 1.45 m out from the wall (a nook out of sight of the doorway, open at one end).
  // Drawn from their own random stream, so the rest of the stage is the same as without them.
  let hideNooks = 0;
  const hidePoints = [];
  if (play.includes('hide')) {
    const hr = createRng(hashString(`indoor|hide|${spawnRows}|${hallRows}|${vary}`));
    stage.piece('隠れ場所（ついたてと物陰）', free ? 'dressing' : 'cover', k => {
      for (const m of rooms) {
        if (m.kind === 'hall' || m.kind === 'garden' || (m.kind === 'spawn' && !free)) continue;
        const x0 = icx(m.c0), x1 = icx(m.c1 + 1), z0 = icz(m.r0), z1 = icz(m.r1 + 1);
        // a room two cells wide, or a long one-cell room (its far end only)
        const wide = Math.min(x1 - x0, z1 - z0) >= 7.9;
        if (!wide && Math.max(x1 - x0, z1 - z0) < 7.9) continue;
        const ds = doorCentres[m.index];
        const corners = [[x0, z0, 1, 1], [x1, z0, -1, 1], [x0, z1, 1, -1], [x1, z1, -1, -1]];
        const far = corners.map(c => ({ c, d: Math.min(...ds.map(([dx, dz]) => Math.hypot(dx - c[0], dz - c[1])), 99) })).sort((a, b) => b.d - a.d)[0];
        if (far.d < (wide ? 3.4 : 5)) continue;
        const [cx0, cz0, sx, sz] = far.c;
        // a screen 1.45 m out from one wall, from the corner along it: a nook behind it, open at its far end
        const len = 1.9, zS = cz0 + sz * 1.45, xS = cx0 + sx * (0.25 + len / 2);
        k.solid([xS, 1.15, zS], [len, 2.3, 0.16], hr.pick([shade(theme.wood, 0.75), theme.accent[0], shade(wallCol, 0.7)]));
        k.box([xS, 2.32, zS], [len + 0.1, 0.06, 0.22], theme.trim);
        // (2026-11-17) a coloured mat in the nook and a wide cap on the screen: from the overview a thin screen was a line
        k.box([cx0 + sx * 1.0, 0.025, cz0 + sz * 0.72], [1.8, 0.03, 1.2], theme.accent[1] || theme.accent[0]);
        k.box([xS, 2.4, zS], [len + 0.2, 0.1, 0.5], theme.accent[0]);
        hidePoints.push([cx0 + sx * 1.0, 0, cz0 + sz * 0.75]);
        hideNooks++;
      }
      k.tags?.add('hiding_spot');
    }, { label: '隠れ場所（ついたてと物陰）' });
  }
  // outside the floor plate: the walk round it is not reachable (no outer doors), so it is only dressing
  stage.piece('建物のまわり', 'dressing', k => {
    for (const x of [-26, -14, 14, 26]) k.at(x, 0, icz(IROWS) + 1.6, 0, kk => { kk.box([0, 0.6, 0], [1.6, 1.2, 0.9], theme.metal); kk.box([0, 0.62, 0.46], [1.1, 0.9, 0.04], shade(theme.metal, 0.6)); });
    for (const x of [-20, 0, 20]) k.at(x, 0, icz(IROWS) + 2.2, 0, kk => planter(kk, theme, rng, 2.2, 1));
    for (const s of [-1, 1]) k.at(s * 34, 0, 0, 0, kk => tree(kk, theme, rng, theme.tree, 0.8));
  }, { label: '建物のまわり' });
  const spawnW = rooms.find(m => m.kind === 'spawn' && m.side < 0), spawnE = rooms.find(m => m.kind === 'spawn' && m.side > 0);
  const centre = m => [(icx(m.c0) + icx(m.c1 + 1)) / 2, 0, (icz(m.r0) + icz(m.r1 + 1)) / 2];
  const sW = centre(spawnW), sE = centre(spawnE);
  if (!free) {
    spawnPiece(stage, '西チームの出撃地点', [sW[0] + 1, 0, sW[2]], theme.teamA, true);
    spawnPiece(stage, '東チームの出撃地点', [sE[0] - 1, 0, sE[2]], theme.teamB, false);
  }
  const hallDoorList = doorCentres[hall.index];
  const westHallDoors = hallDoorList.filter(([x]) => x <= 0.01);
  // the plan as text: one character per 4 m cell, rooms by letter, the hall H, spawns a / d
  const grid = [];
  for (let r = 0; r < IROWS; r++) {
    let row = '';
    for (let c = 0; c < ICOLS; c++) { const m = rooms[roomAt(c, r)]; row += m.kind === 'hall' ? 'H' : m.kind === 'garden' ? 'G' : m.kind === 'spawn' ? (m.side < 0 ? 'a' : 'd') : String.fromCharCode(97 + 3 + (m.index % 22)); }
    grid.push(row);
  }
  const roomKinds = [...new Set(rooms.filter(m => m.kind === 'room').map(m => m.name.replace(/^(西|東)の/, '')))];
  // (2026-11-24, docs chapter 49) the house walk starts facing an open door of the entrance hall (an east door first,
  // the way into the house, nearest the room's middle), standing in line with it: the first steps forward go through
  // the door, not into the wall towards the far hall
  // (the room beyond the door that is deepest in the walking direction first: a 4 m room put a wall just past the door)
  const beyond = ([x, z]) => {
    const side = [icx(spawnW.c0), icx(spawnW.c1 + 1)].some(v => Math.abs(x - v) < 0.01);
    const c = Math.floor((x - icx(0)) / IG + (side ? (x > sW[0] ? 0.5 : -0.5) : 0)), r = Math.floor((z - icz(0)) / IG + (side ? 0 : z > sW[2] ? 0.5 : -0.5));
    const m = rooms[roomAt(c, r)];
    if (!m) return 0;
    return side ? (x > sW[0] ? m.c1 - c + 1 : c - m.c0 + 1) * IG : (z > sW[2] ? m.r1 - r + 1 : r - m.r0 + 1) * IG;
  };
  const startDoor = free ? [...doorCentres[spawnW.index]].sort((a, b) => beyond(b) - beyond(a) || (a[0] > sW[0] + 0.5 ? 0 : 1) - (b[0] > sW[0] + 0.5 ? 0 : 1) || Math.abs(a[1] - sW[2]) + Math.abs(a[0] - sW[0]) - Math.abs(b[1] - sW[2]) - Math.abs(b[0] - sW[0]))[0] : null;
  // (a door in the east or west wall is met walking along x, one in the north or south wall along z)
  const sideDoor = !!startDoor && [icx(spawnW.c0), icx(spawnW.c1 + 1)].some(x => Math.abs(startDoor[0] - x) < 0.01);
  const startAt = !startDoor ? [sW[0], 0, sW[2]] : sideDoor
    ? [startDoor[0] - Math.sign(startDoor[0] - sW[0]) * 3.5, 0, startDoor[1]] : [startDoor[0], 0, startDoor[1] - Math.sign(startDoor[1] - sW[2]) * 3.5];
  const startLook = startDoor ? [startDoor[0] + (startDoor[0] - startAt[0]) * 2, 0, startDoor[1] + (startDoor[1] - startAt[2]) * 2] : null;
  if (free) return {
    map,
    grid: grid.join('\n'),
    anchors: { spawn: startAt, goal: [0, 0, hzc], ...(startLook ? { startLook } : {}) },
    minLevels: 1,
    districts: rooms.map(m => ({ id: `room${m.index}`, name: m.name, p: m.kind === 'hall' ? [0, 0, hzc] : centre(m) })),
    alternatives: westHallDoors.map(([x, z], i) => ({ name: `${hallName}の西の入口${i + 1}`, box: [x - 1.6, z - 1.6, x + 1.6, z + 1.6] })),
    altTargets: [{ id: 'hall', name: hallName, p: [0, 0, hzc] }],
    altLabel: `${hallName}の入口を1つ閉じても、別の入口から入れる`,
    variant: { spawnRows, hallRows, rooms: rooms.length, ...(rooms.some(m => m.kind === 'garden') ? { garden: rooms.filter(m => m.kind === 'garden').map(m => `${m.c0},${m.r0}`).join(' ') } : {}) },
    story: `建物の中を歩いて巡る：玄関ホールから、${rooms.filter(m => m.kind !== 'garden').length}の部屋（${roomKinds.slice(0, 5).join('・')}${roomKinds.length > 5 ? 'など' : ''}）が扉と廊下でつながります（天井を外した見取り図${rooms.some(m => m.kind === 'garden') ? '。左右に壁のない中庭があります' : ''}）。` +
      `真ん中の${hallName}には入口が${hallDoorList.length}か所あり、どの部屋からも戻ってこられます。左右は鏡写しの間取りです。`,
  };
  return {
    map,
    grid: grid.join('\n'),
    anchors: { spawn: [sW[0], 0, sW[2]], goal: [0, 0, hzc], defender: [sE[0] + 1, 0, sE[2]] },
    minLevels: 1,
    districts: rooms.map(m => ({ id: `room${m.index}`, name: m.name, p: m.kind === 'hall' ? [0, 0, hzc] : centre(m) })),
    alternatives: westHallDoors.map(([x, z], i) => ({ name: `ホールの西の入口${i + 1}`, box: [x - 1.6, z - 1.6, x + 1.6, z + 1.6] })),
    altTargets: [{ id: 'hall', name: '中央ホール', p: [0, 0, hzc] }],
    altLabel: 'ホールの入口を1つ閉じても、別の入口から入れる',
    tactical: { type: 'indoor', typeName: '屋内中心（部屋と廊下）', teams: TEAMS, rooms: rooms.length, hallDoors: hallDoorList.length },
    ...(hideNooks ? { hideSpots: hideNooks, hidePoints } : {}),
    variant: { spawnRows, hallRows, rooms: rooms.length },
    story: `屋内中心：${rooms.length}の部屋と廊下が扉でつながる建物（天井を外した見取り図）。西と東の出撃室から、${hallName}を取り合います。` +
      `${hallName === '中央ホール' ? 'ホール' : hallName}の入口は${hallDoorList.length}か所。部屋の扉をくぐるたびに角があり、見通しは短く、回り込みと待ち伏せが中心になります。左右は鏡写しなので、どちらのチームも不利になりません。`,
    customChecks: ({ path, at }) => {
      const a = path(at(sW), at([0, 0, hzc])), b = path(at(sE), at([0, 0, hzc]));
      const balance = a && b ? +(Math.min(a, b) / Math.max(a, b)).toFixed(2) : 0;
      return {
        checks: [
          { id: 'balance', ok: balance >= 0.85, label: '両チームからホールまでの距離がつり合う', detail: `西${Math.round(a)}m・東${Math.round(b)}m` },
          { id: 'hallDoors', ok: hallDoorList.length >= 4, label: '中央ホールに入口が4か所以上ある', detail: `入口${hallDoorList.length}か所（各チーム側${westHallDoors.length}）` },
        ],
        metrics: { balance, hallDoors: hallDoorList.length, rooms: rooms.length },
      };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 押し引きの一本道
const ROAD_HALVES = [
  [[-31, 14], [-19, 14], [-19, 2], [-6, 2]],
  [[-31, -12], [-21, -12], [-21, 8], [-8, 8], [-8, 2]],
  [[-31, 4], [-23, 4], [-23, 16], [-9, 16], [-9, 1]],
];
const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
};

export function planPush(stage, { rng: layoutRng } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const halfIndex = lr.int(0, ROAD_HALVES.length - 1);
  const half = ROAD_HALVES[halfIndex];
  // the whole road: the west half, then the same half turned half a turn about the centre (fair for both teams)
  const road = [...half, ...[...half].reverse().map(([x, z]) => [-x, -z])];
  const RW = 6;
  const near = (x, z, pad = 0) => { let best = Infinity; for (let s = 0; s < road.length - 1; s++) best = Math.min(best, segDist(x, z, road[s], road[s + 1])); return best <= RW / 2 + pad; };
  const map = flatIsland();
  map.band(road, RW, { h: 0, s: 'path' }, c => !!c);
  map.rect(-36, half[0][1] - 5, -27, half[0][1] + 5, { h: 0, s: 'team_a' }, c => !!c);
  map.rect(27, -half[0][1] - 5, 36, -half[0][1] + 5, { h: 0, s: 'team_b' }, c => !!c);
  terrainPiece(stage, map, '道と町の地面');
  // points along the road by distance
  const lens = []; let total = 0;
  for (let s = 0; s < road.length - 1; s++) { const l = Math.hypot(road[s + 1][0] - road[s][0], road[s + 1][1] - road[s][1]); lens.push(l); total += l; }
  const pointAt = d => {
    for (let s = 0; s < lens.length; s++) { if (d <= lens[s] || s === lens.length - 1) { const t = Math.min(1, d / lens[s]); return { x: road[s][0] + (road[s + 1][0] - road[s][0]) * t, z: road[s][1] + (road[s + 1][1] - road[s][1]) * t, seg: s, dir: [(road[s + 1][0] - road[s][0]) / lens[s], (road[s + 1][1] - road[s][1]) / lens[s]] }; } d -= lens[s]; }
    return null;
  };
  // checkpoints: a third and two thirds of the way from the middle to each base
  const gates = [];
  for (const f of [1 / 6, 2 / 6, 4 / 6, 5 / 6]) gates.push({ ...pointAt(total * f), f });
  const cart = pointAt(total / 2);
  // high ground: two scaffolds per side, set back from the road, reached by a stair from behind
  const towers = [];
  for (const f of [0.2, 0.38, 0.26, 0.32, 0.14]) {
    if (towers.length >= 2) break;
    const p = pointAt(total * f);
    for (const side of [1, -1]) {
      const nx = -p.dir[1] * side, nz = p.dir[0] * side;
      const x = p.x + nx * (RW / 2 + 4.2), z = p.z + nz * (RW / 2 + 4.2);
      const ok = x < -3 && x > -30 && Math.abs(z) < 20 && !near(x, z, 1.2) && towers.every(o => Math.hypot(o.x - x, o.z - z) > 10) && gates.every(g => Math.hypot(g.x - x, g.z - z) > 4.5);
      if (!ok) continue;
      // the stair runs away from the road, so the platform's front looks over the road
      towers.push({ x, z, ry: Math.atan2(nx, nz) });
      break;
    }
  }
  // houses along both sides of the road, with alleys between them and room left at the corners and the gates
  const lots = [];
  const keepClear = [...road.map(([x, z]) => [x, z, 4.6]), ...gates.map(g => [g.x, g.z, 4.5]), [cart.x, cart.z, 5], [-31, half[0][1], 7], [31, -half[0][1], 7]];
  const fitsLot = (x, z, w, d, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (const u of [-w / 2, 0, w / 2]) for (const v of [-d / 2, 0, d / 2]) {
      const px = x + u * c + v * s, pz = z - u * s + v * c;
      const cell = map.get(map.ci(px), map.cj(pz));
      if (!cell || Math.abs(px) > 32 || Math.abs(pz) > 22.5) return false;
      if (near(px, pz, 1.0)) return false;
      if (keepClear.some(([kx, kz, r]) => Math.hypot(px - kx, pz - kz) < r)) return false;
      if (towers.some(t => Math.hypot(px - t.x - Math.sin(t.ry) * 2.5, pz - t.z - Math.cos(t.ry) * 2.5) < 6.2)) return false;
    }
    return lots.every(o => Math.hypot(o.x - x, o.z - z) > Math.max(o.w, o.d, w, d) + 1.8);
  };
  for (let s = 0; s < road.length - 1; s++) {
    const [ax, az] = road[s], [bx, bz] = road[s + 1];
    const len = lens[s], ux = (bx - ax) / len, uz = (bz - az) / len;
    for (const side of [-1, 1]) {
      const nx = -uz * side, nz = ux * side;
      for (let t = 1.5; t < len - 3;) {
        const w = lr.pick([6, 7, 8]), d = lr.pick([5, 6]);
        const off = RW / 2 + 1.2 + d / 2;
        const x = ax + ux * (t + w / 2) + nx * off, z = az + uz * (t + w / 2) + nz * off;
        const ry = Math.atan2(-nx, -nz); // front (+z local) towards the road
        // the west half only (the east half is its copy turned about the centre)
        const westOnly = x + Math.max(w, d) / 2 + 1.2 < 0;
        if (t + w < len + 1 && westOnly && fitsLot(x, z, w, d, ry)) { lots.push({ x, z, w, d, ry, h: lr.pick([3.6, 4.2, 5.4]) }); t += w + lr.pick([2.6, 3.2, 4]); } else t += 1.5;
      }
    }
  }
  // then the open ground left between the bends: smaller houses facing the nearest stretch of road
  const facing = (x, z) => {
    let best = null;
    for (let s = 0; s < road.length - 1; s++) {
      const [ax, az] = road[s], [bx, bz] = road[s + 1], dx = bx - ax, dz = bz - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
      const px = ax + dx * t, pz = az + dz * t, dd = Math.hypot(x - px, z - pz);
      if (!best || dd < best.d) best = { d: dd, ry: Math.round(Math.atan2(px - x, pz - z) / (Math.PI / 2)) * (Math.PI / 2) };
    }
    return best.ry;
  };
  for (let z = -21; z <= 21; z += 2) for (let x = -31; x <= -2; x += 2) {
    const w = lr.pick([5, 6]), d = lr.pick([4.4, 5]), ry = facing(x, z);
    if (x + Math.max(w, d) / 2 + 1.2 < 0 && fitsLot(x, z, w, d, ry)) lots.push({ x, z, w, d, ry, h: lr.pick([3.6, 4.2, 4.8]) });
  }
  for (const L of [...lots]) lots.push({ ...L, x: -L.x, z: -L.z, ry: L.ry + Math.PI });
  lots.forEach((L, i) => stage.piece(`道沿いの建物${i + 1}`, 'building', k => {
    k.at(L.x, 0, L.z, L.ry, kk => {
      if (i % 3 === 2) building(kk, theme, rng, { w: L.w, d: L.d, floors: 2, awning: true });
      else blockBuilding(kk, theme, rng, { w: L.w, d: L.d, h: L.h, color: rng.pick(theme.wall), faces: [[0, 1], [1, 0], [-1, 0]] });
      if (rng.chance(0.4)) kk.at(0, 2.8, L.d / 2 + 0.06, 0, k3 => banner(k3, rng.pick([theme.teamA, theme.teamB]), 1.4));
    });
  }, { label: `道沿いの建物${i + 1}` }));
  const TH = 3.0;
  // the twin of each scaffold on the other side of the centre, so both teams have the same high ground
  const scaffolds = towers.flatMap(t => [t, { x: -t.x, z: -t.z, ry: t.ry + Math.PI }]);
  scaffolds.forEach((t, i) => stage.piece(`見張り台${i + 1}`, 'route', k => k.at(t.x, 0, t.z, t.ry, kk => {
    kk.floor([0, TH - 0.2, 0], [4, 0.4, 4], theme.wood);
    for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) kk.solid([x, (TH - 0.4) / 2, z], [0.3, TH - 0.4, 0.3], shade(theme.wood, 0.7));
    kk.at(0, TH, -1.9, 0, k3 => railing(k3, { length: 4, axis: 'x', color: theme.trim, solid: true, height: 1.0 }));
    for (const sx of [-1.9, 1.9]) kk.at(sx, TH, 0, 0, k3 => railing(k3, { length: 4, axis: 'z', color: theme.trim }));
    kk.at(0, 0, 2 + 4.0, 0, k3 => stairs(k3, { width: 2.2, rise: TH, run: 4.0, color: theme.wood, railColor: theme.trim }));
  }), { label: `見張り台${i + 1}（高所）` }));
  // the road reads from above: darker paving, curbs and the rails the cart runs on (looks only, flat)
  stage.piece('道の舗装と線路', 'dressing', k => {
    road.slice(0, -1).forEach(([ax, az], s) => {
      const [bx, bz] = road[s + 1], len = lens[s], ry = Math.atan2(bx - ax, bz - az);
      k.at((ax + bx) / 2, 0, (az + bz) / 2, ry, kk => {
        kk.box([0, 0.015, 0], [RW - 0.6, 0.03, len + RW - 0.6], shade(theme.path, 0.72), { shadow: false });
        for (const sx of [-1, 1]) { kk.box([sx * (RW / 2 - 0.15), 0.04, 0], [0.3, 0.08, len + 0.3], theme.trim, { shadow: false }); kk.box([sx * 0.7, 0.06, 0], [0.12, 0.1, len + 1.4], theme.metal, { shadow: false }); }
        for (let t = -len / 2; t <= len / 2; t += 1.2) kk.box([0, 0.035, t], [1.9, 0.05, 0.25], shade(theme.wood, 0.8), { shadow: false });
      });
    });
  }, { label: '道の舗装と線路' });
  // the cart and the checkpoint gates
  stage.piece('押して運ぶ貨車', 'landmark', k => {
    k.at(cart.x, 0, cart.z, Math.atan2(cart.dir[0], cart.dir[1]), kk => {
      kk.solid([0, 0.9, 0], [2.0, 1.1, 3.4], theme.accent[0]);
      kk.box([0, 1.5, 0], [1.8, 0.1, 3.2], shade(theme.accent[0], 1.25));
      for (const sx of [-1.05, 1.05]) for (const sz of [-1.1, 1.1]) kk.cyl([sx, 0.38, sz], [0.76, 0.2, 0.76], '#2b2b2b', { rz: Math.PI / 2, seg: 14 });
      kk.part('sphere', [0, 2.1, 0], [1.1, 1.1, 1.1], theme.glow, { m: 'glow' });
      kk.cyl([0, 0.03, 0], [7, 0.05, 7], theme.glow, { m: 'glow', seg: 32 });
    });
    k.marker('goal', [cart.x + cart.dir[1] * 2.6, 0, cart.z - cart.dir[0] * 2.6], '貨車（中央）');
  }, { label: '押して運ぶ貨車（中央から出発）' });
  gates.forEach((g, i) => stage.piece(`中継地点${i + 1}`, 'cover', k => {
    const color = g.f < 0.5 ? theme.teamA : theme.teamB;
    k.at(g.x, 0, g.z, Math.atan2(g.dir[0], g.dir[1]) + Math.PI / 2, kk => {
      for (const s of [-1, 1]) { kk.solid([s * (RW / 2 + 0.6), 2.2, 0], [0.7, 4.4, 0.7], theme.wall[1] || theme.metal); kk.box([s * (RW / 2 + 0.6), 4.5, 0], [0.9, 0.2, 0.9], theme.trim); }
      kk.box([0, 4.4, 0], [RW + 2.2, 0.5, 0.5], color);
      kk.box([0, 3.9, 0.27], [2.4, 0.6, 0.06], color, { m: 'glow' });
      kk.box([0, 0.03, 0], [RW, 0.04, 0.6], color, { m: 'glow' });
      // cover beside the road at each gate
      kk.at(-(RW / 2 + 1.9), 0, 2.2, 0, k3 => lowWall(k3, theme, 1.8));
      kk.at(RW / 2 + 1.9, 0, -2.2, 0, k3 => lowWall(k3, theme, 1.8));
    });
  }, { label: `中継地点${i + 1}` }));
  // obstacles on the road itself: low walls and crates the cart squeezes past (keeps the road from being one long open lane)
  stage.piece('道の上の遮蔽物', 'cover', k => {
    [[0.1, 1], [0.27, -1], [0.43, 1]].forEach(([f, sd], n) => {
      for (const [ff, side] of [[f, sd], [1 - f, -sd]]) {
        const p = pointAt(total * ff);
        if (gates.some(g => Math.hypot(g.x - p.x, g.z - p.z) < 4) || Math.hypot(p.x - cart.x, p.z - cart.z) < 5) continue;
        k.at(p.x - p.dir[1] * side * 1.7, 0, p.z + p.dir[0] * side * 1.7, Math.atan2(p.dir[0], p.dir[1]), kk => (n % 2 ? kk.at(0, 0, 0, 0, k3 => { k3.solid([0, 0.55, 0], [1.1, 1.1, 1.1], theme.wood); k3.box([0, 1.12, 0], [1.2, 0.06, 1.2], shade(theme.wood, 0.7)); }) : lowWall(kk, theme, 2.0)));
      }
    });
    for (const [x, z] of [[-33, half[0][1] + 7], [33, -half[0][1] - 7]]) k.at(x, 0, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.85));
  }, { label: '道の上の遮蔽物' });
  // open yards behind the houses: a few props so the flanks are not bare
  const yardSpots = [];
  for (let z = -20; z <= 20; z += 4) for (let x = -28; x <= 28; x += 4) {
    if (near(x, z, 3.2) || lots.some(o => Math.hypot(o.x - x, o.z - z) < Math.max(o.w, o.d) / 2 + 2.2) || scaffolds.some(t => Math.hypot(t.x - x, t.z - z) < 8) || keepClear.slice(road.length).some(([kx, kz, r]) => Math.hypot(kx - x, kz - z) < r + 1)) continue;
    yardSpots.push([x, z]);
  }
  stage.piece('裏の空き地', 'dressing', k => {
    for (const [x, z] of lr.shuffle(yardSpots).slice(0, 12)) k.at(x + lr.range(-0.8, 0.8), 0, z + lr.range(-0.8, 0.8), lr.pick([0, Math.PI / 2]), kk => {
      const kind = rng.pick(['tree', 'crates', 'planter', 'barrel']);
      if (kind === 'tree') tree(kk, theme, rng, theme.tree, 0.85);
      else if (kind === 'crates') { crate(kk, theme, rng, 1); kk.at(1.2, 0, 0.2, 0.3, k3 => crate(k3, theme, rng, 0.8)); }
      else if (kind === 'planter') planter(kk, theme, rng, 2, 1);
      else barrel(kk, theme, rng);
    });
  }, { label: '裏の空き地' });
  spawnPiece(stage, '西チームの出撃地点', [-31, 0, half[0][1]], theme.teamA, true);
  spawnPiece(stage, '東チームの出撃地点', [31, 0, -half[0][1]], theme.teamB, false);
  const sW = [-32, 0, half[0][1]], sE = [32, 0, -half[0][1]];
  const cartP = [cart.x + cart.dir[1] * 2.6, 0, cart.z - cart.dir[0] * 2.6];
  // stretches of road long enough to hold (10 m or more): with the middle 8 m of one closed, the flank still gets round
  const alternatives = [];
  road.slice(0, -1).forEach((a, s) => {
    if (lens[s] < 10) return;
    const mx = (a[0] + road[s + 1][0]) / 2, mz = (a[1] + road[s + 1][1]) / 2, along = Math.abs(road[s + 1][0] - a[0]) > Math.abs(road[s + 1][1] - a[1]);
    if (Math.hypot(mx - cart.x, mz - cart.z) < 7) return; // the stretch the cart starts on is the one both teams meet at
    alternatives.push({ name: `道の${alternatives.length + 1}区間目`, box: along ? [mx - 4, mz - RW / 2 - 1.2, mx + 4, mz + RW / 2 + 1.2] : [mx - RW / 2 - 1.2, mz - 4, mx + RW / 2 + 1.2, mz + 4] });
  });
  return {
    map,
    anchors: { spawn: sW, goal: cartP, defender: [sE[0] + 1, 0, sE[2]] },
    minLevels: 2,
    districts: [
      { id: 'west', name: '西チームの出撃地点', p: sW },
      { id: 'east', name: '東チームの出撃地点', p: sE },
      { id: 'cart', name: '貨車（中央）', p: cartP },
      ...gates.map((g, i) => ({ id: `gate${i}`, name: `中継地点${i + 1}`, p: [g.x, 0, g.z] })),
      ...scaffolds.map((t, i) => ({ id: `tower${i}`, name: `見張り台${i + 1}`, p: [t.x, TH, t.z] })),
    ],
    alternatives,
    altTargets: [{ id: 'west', name: '西チームの出撃地点', p: sW }, { id: 'east', name: '東チームの出撃地点', p: sE }, { id: 'cart', name: '貨車（中央）', p: cartP }],
    altLabel: '道のどの区間を押さえられても、建物の裏から回り込める',
    tactical: { type: 'push', typeName: '押し引きの一本道', teams: TEAMS, road: Math.round(total) },
    variant: { road: halfIndex, houses: lots.length, scaffolds: scaffolds.length },
    story: `押し引きの一本道：西と東の出撃地点を、長さ約${Math.round(total)}mの1本の道が曲がりながら結びます。貨車は道の真ん中から出発し、押した側が相手の出撃地点へ向けて運びます。` +
      `途中に中継地点が${gates.length}か所。道の両側には建物が並び、建物の間の路地から裏へ回り込めるので、道を正面から押さえられても脇から崩せます。見張り台${scaffolds.length}か所が道を見下ろす高所です。道の形は中心で点対称なので、どちらのチームも不利になりません。`,
    customChecks: ({ path, at, search }) => {
      const a = path(at(sW), at(cartP)), b = path(at(sE), at(cartP));
      const balance = a && b ? +(Math.min(a, b) / Math.max(a, b)).toFixed(2) : 0;
      const onRoad = search(at(sW), { allow: (x, y, z) => near(x, z, 1.2) || Math.hypot(x - sW[0], z - sW[2]) < 6 }).reached(at(sE));
      return {
        checks: [
          { id: 'balance', ok: balance >= 0.85, label: '両チームから貨車までの距離がつり合う', detail: `西${Math.round(a)}m・東${Math.round(b)}m` },
          { id: 'road', ok: onRoad, label: '道が出撃地点から出撃地点まで1本でつながる', detail: onRoad ? `道の長さ約${Math.round(total)}m` : '道の途中でふさがっています' },
        ],
        metrics: { balance, road: Math.round(total) },
      };
    },
  };
}
