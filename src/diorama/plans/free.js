// Free mode: a place to wander. From the entrance plaza the market (left), the landmark on its terrace (back)
// and the waterside (right) are all in view; a canal with two bridges turns the districts into a loop.
import { pickVary } from '../rng.js';
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { stairs, building, landmark, lamp, tree, bench, planter, marketStall, archBridge, crate, barrel, banner, shade } from '../kit.js';
import { envOf } from './fps.js';
import { CENTERPIECE_NAMES } from '../contents.js';

export const FREE_SIZE = { width: 72, depth: 52 };

// canal courses from the island's front edge to the harbour basin (the skeleton knob of this type)
const CANALS = [
  { id: 'bend', path: [[2, 27], [3, 14], [8, 6], [14, 1], [21, -5]] },
  { id: 'east', path: [[9, 27], [9, 17], [12, 9], [17, 3], [22, -5]] },
  { id: 'west', path: [[-1, 27], [0, 19], [5, 11], [11, 4], [19, -5]] },
  { id: 'meander', path: [[5, 27], [1, 19], [6, 10], [14, 6], [20, -5]] },
];
let CANAL = CANALS[0].path;
function canalSide(x, z) {
  let best = Infinity, side = 0;
  for (let i = 0; i < CANAL.length - 1; i++) {
    const [ax, az] = CANAL[i], [bx, bz] = CANAL[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const d = Math.hypot(x - ax - t * dx, z - az - t * dz);
    if (d < best) { best = d; side = Math.sign(dx * (z - az) - dz * (x - ax)); }
  }
  return side; // > 0 east/promenade side
}

// a point a fraction t along a polyline, with the direction of its segment
function along(path, t) {
  const lens = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  let d = t * lens.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i] || i === lens.length - 1) {
      const f = Math.min(1, d / lens[i]), [ax, az] = path[i], [bx, bz] = path[i + 1];
      return { x: ax + (bx - ax) * f, z: az + (bz - az) * f, dx: (bx - ax) / lens[i], dz: (bz - az) / lens[i] };
    }
    d -= lens[i];
  }
}

export function planFree(stage, spec) {
  const { theme, rng } = stage;
  const lr = spec.rng || rng;
  // skeleton knobs: the canal's course (and so where the park and the bridges are) and where the plaza sits
  const vary = spec.vary || 0;
  const canal = pickVary(lr, CANALS, vary);
  CANAL = canal.path;
  const plazas = canal.id === 'west' || canal.id === 'meander' ? [[-9, 12], [-12, 9]] : [[-8, 12], [-12, 9], [-6, 14]];
  const [pcx, pcz] = pickVary(lr, plazas, vary, (vary >> 1) + vary);
  const W = FREE_SIZE.width, D = FREE_SIZE.depth;
  const map = new TileMap(W, D);
  const H = { terrace: 3.0, lookout: 1.2, water: -1.0 };
  const liquid = theme.hazardLiquid ? 'goo' : 'water';
  const wantsWater = spec.features?.water !== false;
  // island outline: rounded superellipse with a ragged edge
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const x = map.cx(i), z = map.cz(j);
    const e = Math.abs(x / (W / 2)) ** 6 + Math.abs(z / (D / 2)) ** 6;
    const n = Math.sin(x * 0.7 + z * 0.3) * 0.06 + Math.sin(z * 0.9 - x * 0.2) * 0.05;
    if (e < 0.92 + n) map.set(i, j, { h: 0, s: 'ground' });
  }
  const on = c => !!c;
  // props are only placed on dry ground of the expected height (never in the canal or over the edge)
  const dry = (x, z, h = 0, r = 0.8) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => { const c = map.get(map.ci(x + dx), map.cj(z + dz)); return c && c.s !== 'water' && c.s !== 'goo' && Math.abs(c.h - h) < 0.01; });
  const place = (k, x, h, z, ry, fn) => { if (dry(x, z, h)) k.at(x, h, z, ry, fn); };
  // districts
  map.circle(pcx, pcz, 10, { h: 0, s: 'plaza' }, on);
  map.rect(-26, -24, -18, 6, { h: 0, s: 'path' }, on);
  map.rect(-22, -11, 18, -5, { h: 0, s: 'path' }, on);
  map.rect(-16, -26, 6, -12, { h: H.terrace, s: 'plaza', wall: theme.wallDark }, on);
  map.rect(-13, -24, 3, -14, { h: H.terrace, s: 'grass' }, on);
  map.circle(-5, -19, 4.2, { h: H.terrace, s: 'path' }, on);
  // promenade: everything on the far side of the canal is a park
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const c = map.get(i, j);
    if (c && canalSide(map.cx(i), map.cz(j)) > 0 && map.cz(j) > -6) map.set(i, j, { h: 0, s: 'grass' });
  }
  map.rect(26, 14, 36, 26, { h: H.lookout, s: 'plaza' }, on);
  // water: harbour basin and the canal
  if (wantsWater) {
    map.rect(18, -26, 36, -6, { h: H.water, s: liquid, depth: 0.8 }, on);
    map.band(CANAL, 5, { h: H.water, s: liquid, depth: 0.8 }, on);
  }
  // paths through the park
  const parkPath = [[7.5, 15], [15, 18], [22, 12], [17, 6.5], [13.5, 6]];
  map.band(parkPath, 3, c => c && c.h === 0 && c.s === 'grass' ? { h: 0, s: 'path' } : c);
  map.band([[-26, 20], [-17, 14]], 3.5, c => c && c.h === 0 ? { h: 0, s: 'path' } : c);
  // openings in the parapets for bridges and stairs
  const open = (x, z, r) => map.circle(x, z, r, c => c && { ...c, noRail: true });
  // two bridges across the canal, a third and two thirds of the way along it (kept north of the harbour)
  const bridges = wantsWater ? [lr.range(0.28, 0.36), lr.range(0.6, 0.68)].map(t => {
    const a = along(CANAL, t);
    return { x: +a.x.toFixed(2), z: +a.z.toFixed(2), ry: Math.atan2(a.dz, -a.dx), len: 9 };
  }) : [];
  for (const b of bridges) for (const s of [-1, 1]) open(b.x + Math.sin(b.ry) * s * (b.len / 2 - 0.6), b.z + Math.cos(b.ry) * s * (b.len / 2 - 0.6), 2.2);
  const terraceStairs = [{ x: -8, z: -8, ry: 0 }, { x: 10, z: -17, ry: Math.PI / 2 }];
  open(-8, -12.8, 1.8); open(5.2, -17, 1.8);
  open(29, 14.8, 1.6);
  open(17, -11, 1.8);

  // (2026-11-17) in the Japanese worlds the stone-walled channel through the town is its river (川沿いの町並み)
  const waterWord = ['japanese_town', 'onsen_town'].includes(theme.id) ? '川' : '運河';
  stage.piece(`地形と${waterWord}`, 'terrain', k => {
    emitTerrain(k, map, theme, { baseY: -2.4 });
    emitSkirt(k, map, theme, rng, { baseY: -2.4 });
    // waterfall where the canal leaves the island
    if (wantsWater) {
      const fx = CANAL[0][0] + (CANAL[1][0] - CANAL[0][0]) * 0.03 + 0.3;
      k.box([fx, -6, 26.6], [4.2, 9.6, 0.7], theme.water, { m: 'falls', shadow: false });
      k.part('sphere', [fx, -11, 27], [5, 1.4, 2.4], theme.foam, { m: 'foam', shadow: false });
    }
  }, { label: `地形と${waterWord}`, env: envOf(theme, 'free') });

  // --- entrance -----------------------------------------------------------------------------
  stage.piece('入口の門', 'entrance', k => {
    k.at(-27.5, 0, 21.5, -Math.PI / 4, kk => {
      for (const s of [-1, 1]) {
        kk.solid([s * 2.4, 2.2, 0], [1.2, 4.4, 1.2], theme.wall[0]);
        kk.box([s * 2.4, 4.6, 0], [1.5, 0.4, 1.5], shade(theme.wall[0], 0.85));
        kk.at(s * 2.4, 0, 0.9, 0, k3 => lamp(k3, theme));
      }
      kk.part('arch', [0, 4.3, 0], [6, 1.6, 1.2], shade(theme.wall[0], 0.95));
      kk.box([0, 5.4, 0], [6.4, 0.5, 1.4], theme.roof[0]);
      kk.box([0, 4.5, 0.62], [2.6, 0.6, 0.08], theme.accent[0]);
    });
    k.marker('spawn', [-25, 0, 19], '入口の広場');
  }, { label: '入口の門' });

  // --- plaza ----------------------------------------------------------------------------------
  stage.piece('中央広場と噴水', 'plaza', k => {
    k.cyl([pcx, 0.02, pcz], [7, 0.04, 7], theme.trim, { seg: 32 });
    k.cyl([pcx, 0.04, pcz], [6.2, 0.04, 6.2], theme.plaza, { seg: 32 });
    for (let i = 0; i < 8; i++) k.box([pcx, 0.06, pcz], [0.35, 0.03, i % 2 ? 4.4 : 6], i % 2 ? theme.accent[1] || theme.accent[0] : theme.accent[0], { ry: i * Math.PI / 4 });
    // fountain
    k.at(pcx, 0, pcz, 0, kk => {
      kk.cyl([0, 0.4, 0], [4.2, 0.8, 4.2], theme.trim, { seg: 24 });
      kk.cyl([0, 0.72, 0], [3.7, 0.12, 3.7], theme.water, { seg: 24, m: 'water' });
      kk.cyl([0, 1.4, 0], [0.7, 2, 0.7], theme.trim, { seg: 12 });
      kk.cyl([0, 2.4, 0], [1.8, 0.25, 1.8], theme.trim, { seg: 16 });
      kk.part('sphere', [0, 2.9, 0], [0.9, 0.9, 0.9], theme.water, { m: 'water' });
      kk.collider([0, 0.5, 0], [3.6, 1, 3.6], false);
    });
    // benches and lamps around the plaza
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.3;
      place(k, pcx + Math.cos(a) * 5.6, 0, pcz + Math.sin(a) * 5.6, -a - Math.PI / 2, kk => (i % 2 ? lamp(kk, theme) : planter(kk, theme, rng, 1.8, 0.9)));
    }
  }, { label: '中央広場と噴水' });

  // --- market ---------------------------------------------------------------------------------
  stage.piece('左の市場', 'district', k => {
    let z = -18;
    let n = 0;
    const walls = rng.shuffle(theme.wall);
    while (z < 4) {
      const w = rng.pick([3.8, 4.4, 5]);
      const floors = rng.pick([2, 3, 3, 4]);
      const depth = rng.pick([5.5, 6, 6.5]);
      k.at(-34 + depth / 2, 0, z + w / 2, Math.PI / 2, kk => {
        building(kk, theme, rng, { w, d: depth, floors, awning: rng.chance(0.75), wall: walls[n % walls.length] });
        if (rng.chance(0.6)) kk.at(0, 3.6, depth / 2 + 0.06, 0, k3 => banner(k3, rng.pick(theme.accent), 1.5));
        if (floors >= 3 && rng.chance(0.5)) { kk.box([0, 3.05, depth / 2 + 0.45], [w * 0.7, 0.12, 0.9], theme.trim); kk.box([0, 3.55, depth / 2 + 0.88], [w * 0.7, 0.5, 0.06], theme.metal); for (let f = 0; f < 3; f++) kk.part('sphere', [rng.range(-w * 0.3, w * 0.3), 3.3, depth / 2 + 0.6], [0.4, 0.35, 0.4], rng.pick(theme.flowers), { m: 'leaf' }); }
      });
      if (n % 2 === 0) k.at(-23.2, 0, z + w / 2, Math.PI / 2, kk => marketStall(kk, theme, rng));
      else k.at(-23.4, 0, z + w / 2 + 1, 0, kk => { crate(kk, theme, rng, 0.9); kk.at(1.1, 0, -0.4, 0.3, k3 => barrel(k3, theme, rng)); });
      z += w + 0.05;
      n++;
    }
    for (const zz of [-18, -6, 4]) k.at(-19, 0, zz, 0, kk => lamp(kk, theme));
  }, { label: '左の市場' });

  // --- terrace & landmark -----------------------------------------------------------------------
  // named after what stands there when the request asked for a centre piece (the checked maps keep their old name)
  stage.piece(spec.contents?.centerpiece ? `奥の${CENTERPIECE_NAMES[spec.contents.centerpiece]}` : '奥の時計塔', 'landmark', k => {
    k.at(-5, H.terrace, -19, 0, kk => landmark(kk, theme, rng, theme.landmark, 6));
  }, { label: '奥の主役（どこからでも見える目印）' });

  stage.piece('高台の庭園', 'district', k => {
    for (const s of terraceStairs) {
      k.at(s.x, 0, s.z, s.ry, kk => stairs(kk, { width: 3, rise: H.terrace, run: 4.2, color: theme.path, side: theme.wallDark }));
    }
    // arcade of arches along the back
    for (let x = -14; x <= 4; x += 3) {
      k.solid([x, H.terrace + 1.6, -25], [0.6, 3.2, 0.6], theme.trim);
    }
    for (let x = -12.5; x <= 2.5; x += 3) k.part('arch', [x, H.terrace + 3.1, -25], [3, 0.9, 0.6], theme.trim);
    k.box([-5, H.terrace + 3.7, -25], [19.2, 0.4, 0.8], shade(theme.trim, 0.9));
    // gardens with cypress and round trees, flowerbeds
    const spots = [[-13, -14.5], [-14, -22], [2, -14.5], [3, -22], [-10, -23], [0, -23.5]];
    for (const [x, z] of spots) k.at(x, H.terrace, z, 0, kk => tree(kk, theme, rng, theme.tree === 'round' ? rng.pick(['cypress', 'round']) : theme.tree, 0.8));
    for (const [x, z] of [[-11, -17], [1, -17], [-5, -13.6]]) k.at(x, H.terrace, z, 0, kk => planter(kk, theme, rng, 2.2, 1.1));
    k.marker('checkpoint', [-9, H.terrace, -13.4], '時計塔の高台');
  }, { label: '高台の庭園' });

  // --- harbour --------------------------------------------------------------------------------
  stage.piece('右の船着き場', 'district', k => {
    if (!wantsWater) return;
    // pier into the basin
    for (let i = 0; i < 6; i++) {
      const x = 19 + i * 1.8;
      k.floor([x, -0.15, -11], [1.8, 0.3, 2.6], i % 2 ? theme.wood : shade(theme.wood, 1.1));
      if (i % 2 === 0) for (const s of [-1, 1]) k.cyl([x, -0.9, -11 + s * 1.2], [0.3, 1.6, 0.3], shade(theme.wood, 0.7));
    }
    k.floor([29.5, -0.15, -11], [3.4, 0.3, 4], theme.wood);
    k.floor([18, -0.15, -11], [1.6, 0.3, 2.6], shade(theme.wood, 0.9)); // abutment on the quay
    // boat
    k.at(29, H.water, -16.5, 0.15, kk => {
      kk.part('wedge', [0, 0.5, 2.6], [2.6, 1.2, 1.4], theme.wood, { ry: Math.PI });
      kk.box([0, 0.5, -0.4], [2.6, 1.2, 4.6], theme.wood);
      kk.box([0, 1.15, -0.4], [2.2, 0.1, 4.2], shade(theme.wood, 1.25));
      kk.cyl([0, 4, -0.4], [0.16, 6, 0.16], shade(theme.wood, 0.7));
      kk.part('wedge', [0, 4.3, 0.3], [0.08, 4.4, 2.6], '#f4efe2', { ry: 0 });
      kk.collider([0, 0.6, 0], [2.6, 1.2, 6], false);
    });
    // crane, warehouse, cargo
    place(k, 25, 0, -4.4, 0, kk => {
      kk.solid([0, 2.5, 0], [0.6, 5, 0.6], theme.wood);
      kk.box([0, 5.1, -1.6], [0.4, 0.4, 4], theme.wood);
      kk.cyl([0, 4.2, -3.4], [0.05, 1.8, 0.05], '#333333');
      kk.box([0, 3.1, -3.4], [0.7, 0.5, 0.7], theme.wood);
    });
    k.at(12, 0, -22.5, Math.PI / 2, kk => building(kk, theme, rng, { w: 6, d: 6, floors: 1, awning: false }));
    for (const [x, z] of [[16.4, -8.4], [15, -8.8], [14.5, -13]]) place(k, x, 0, z, rng.range(0, 1), kk => crate(kk, theme, rng, 1));
    place(k, 16, 0, -14.6, 0, kk => barrel(kk, theme, rng));
    for (const [x, z] of [[16.6, -6.6], [16.6, -16], [28, -4.4]]) place(k, x, 0, z, 0, kk => lamp(kk, theme));
  }, { label: '右の船着き場' });

  // --- bridges --------------------------------------------------------------------------------
  bridges.forEach((b, i) => {
    stage.piece(`${waterWord}の橋${i + 1}`, 'bridge', k => {
      k.at(b.x, 0, b.z, b.ry, kk => archBridge(kk, theme, { len: b.len, width: 3.2, deckY: 0.05 }));
    }, { label: `${waterWord}の橋${i + 1}` });
  });

  // --- promenade ----------------------------------------------------------------------------------
  stage.piece('緑の遊歩道', 'district', k => {
    const parkSpots = [];
    for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
      const c = map.get(i, j);
      if (c && c.s === 'grass' && c.h === 0 && canalSide(map.cx(i), map.cz(j)) > 0) parkSpots.push([map.cx(i), map.cz(j)]);
    }
    const picked = rng.shuffle(parkSpots).filter(([x, z]) => {
      const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => { const n = map.get(map.ci(x) + dx, map.cj(z) + dz); return !n || n.s !== 'grass'; });
      return !edge;
    });
    const used = [];
    for (const [x, z] of picked) {
      if (used.length >= 11) break;
      if (used.some(([ux, uz]) => Math.hypot(ux - x, uz - z) < 5.5)) continue;
      used.push([x, z]);
      k.at(x + rng.range(-0.4, 0.4), 0, z + rng.range(-0.4, 0.4), 0, kk => tree(kk, theme, rng, rng.chance(0.25) && theme.tree === 'round' ? 'cypress' : theme.tree));
    }
    for (const [x, z, ry] of [[15, 15.6, 0.3], [20.5, 14.5, -0.6], [12, 9, 2.6]]) place(k, x, 0, z, ry, kk => bench(kk, theme));
    for (const [x, z] of [[19, 21], [11, 22], [24, 6]]) place(k, x, 0, z, rng.range(0, 1), kk => planter(kk, theme, rng, 2, 1.2));
    for (const [x, z] of [[9, 12], [18, 9.5], [16, 21]]) place(k, x, 0, z, 0, kk => lamp(kk, theme));
    // lookout terrace with stairs and a pergola
    k.at(29, 0, 12.1, Math.PI, kk => stairs(kk, { width: 2.6, rise: H.lookout, run: 1.9, color: theme.path }));
    k.at(31, H.lookout, 20, 0, kk => {
      for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) kk.solid([x, 1.4, z], [0.35, 2.8, 0.35], theme.trim);
      for (let i = -2; i <= 2; i++) kk.box([i, 2.9, 0], [0.18, 0.2, 4.8], theme.wood);
      kk.box([0, 2.75, -2], [4.8, 0.2, 0.2], theme.wood); kk.box([0, 2.75, 2], [4.8, 0.2, 0.2], theme.wood);
      for (let i = 0; i < 5; i++) kk.part('sphere', [rng.range(-2, 2), 3.05, rng.range(-2, 2)], [1.2, 0.5, 1.2], rng.pick(theme.foliage), { m: 'leaf' });
      kk.at(0, 0, 0, Math.PI / 2, k3 => bench(k3, theme));
    });
    k.marker('goal', [29, H.lookout, 16], '遊歩道の見晴らし台');
  }, { label: '緑の遊歩道' });

  // --- dense town fabric: houses on the canal bank, along the front edge, then filling the open quarter -----
  // Every house stands on dry ground of the town level only, keeps clear of the plaza's fountain ring, the bridge
  // landings, the entrance and the props placed above, keeps at least 1.5 m of alley to the next house (so nothing
  // walls a district off), and stays out of the view from the entrance to the landmark.
  const reserved = [[-16, -7.6], [-4, -4.6], [6, -7.6], [-14, -4.8], [0, -4.8], [-27.5, 21.5], [-25, 19]];
  const landings = bridges.flatMap(b => [-1, 1].map(s => [b.x + Math.sin(b.ry) * s * (b.len / 2), b.z + Math.cos(b.ry) * s * (b.len / 2)]));
  const view = { ax: -25, az: 19, bx: -5, bz: -19 };
  const inView = (px, pz) => {
    const dx = view.bx - view.ax, dz = view.bz - view.az;
    const t = ((px - view.ax) * dx + (pz - view.az) * dz) / (dx * dx + dz * dz);
    return t > -0.05 && t < 0.45 && Math.hypot(px - view.ax - t * dx, pz - view.az - t * dz) < 2.4;
  };
  // the market row with its stalls (x < -21.8 up to where it ends) and the entrance square are already spoken for
  const taken = [{ x: -29, z: -8.5, hw: 7.2, hd: 18 }, { x: -26, z: 20, hw: 5, hd: 4.5 }];
  // `next` = the house this one is built against (same row): only their walls may not overlap
  const fits = (x, z, w, d, ry, margin = 0.5, next = null, plazaR = 6.9) => {
    const c = Math.cos(ry), s = Math.sin(ry);
    const nu = Math.ceil(w + 2 * margin), nv = Math.ceil(d + 2 * margin);
    for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) {
      const u = -w / 2 - margin + a * (w + 2 * margin) / nu, v = -d / 2 - margin + b * (d + 2 * margin) / nv;
      const px = x + u * c + v * s, pz = z - u * s + v * c;
      const cell = map.get(map.ci(px), map.cj(pz));
      if (!cell || cell.h !== 0 || cell.s === 'water' || cell.s === 'goo' || cell.noRail) return false;
      if (canalSide(px, pz) > 0 && pz > -6) return false;
      if (Math.hypot(px - pcx, pz - pcz) < plazaR) return false;
      if (landings.some(([lx, lz]) => Math.hypot(px - lx, pz - lz) < 4)) return false;
      if (reserved.some(([rx, rz]) => Math.hypot(px - rx, pz - rz) < 1.6)) return false;
      if (inView(px, pz)) return false;
      if (taken.some(t => t === next ? Math.abs(u) <= w / 2 && Math.abs(v) <= d / 2 && Math.abs(px - t.x) < t.hw - 1.05 && Math.abs(pz - t.z) < t.hd - 1.05 : Math.abs(px - t.x) < t.hw && Math.abs(pz - t.z) < t.hd)) return false;
    }
    return true;
  };
  const claim = (x, z, w, d, ry) => { const c = Math.abs(Math.cos(ry)), s = Math.abs(Math.sin(ry)); taken.push({ x, z, hw: (w * c + d * s) / 2 + 1, hd: (w * s + d * c) / 2 + 1 }); };
  const houses = [];
  const MAX_HOUSES = 16;
  const rowRng = stage.streamFor('街の家並み');
  const walls = rowRng.shuffle(theme.wall);
  const add = (x, z, w, d, ry, floors, row) => { houses.push({ x, z, ry, w, d, floors, row }); claim(x, z, w, d, ry); return taken[taken.length - 1]; };
  // canal bank: backs to the water, fronts to the plaza and the streets
  if (wantsWater) {
    const total = CANAL.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - CANAL[i][0], p[1] - CANAL[i][1]), 0);
    let prev = null, run = 0;
    for (let dist = 1; dist < total - 1 && houses.length < MAX_HOUSES;) {
      const a = along(CANAL, dist / total);
      const w = rowRng.pick([3.6, 4.2, 4.8]), d = rowRng.pick([4.4, 5]);
      // the bank away from the promenade
      let nx = a.dz, nz = -a.dx;
      if (canalSide(a.x + nx * 4, a.z + nz * 4) > 0) { nx = -nx; nz = -nz; }
      const ry = Math.atan2(nx, nz);
      // the water cells reach a little past the band, so slide back from the bank until the house stands on dry ground
      let spot = null;
      for (let off = 3 + d / 2; off <= 6.5 + d / 2 && !spot; off += 0.5) {
        const x = a.x + nx * off, z = a.z + nz * off;
        if (z < 24 && z > -4 && fits(x, z, w, d, ry, 0.5, prev)) spot = [x, z];
      }
      // up to three houses wall to wall, then an alley
      if (spot) { prev = add(spot[0], spot[1], w, d, ry, rowRng.pick([2, 3, 3]), 'canal'); run++; if (run % 3 === 0) prev = null; dist += prev ? w / 2 + 0.3 : w + 1.6; } else { prev = null; run = 0; dist += 1; }
    }
  }
  // front edge: a row facing into the town (north)
  for (let x = -18, prev = null, run = 0; x < 20 && houses.length < MAX_HOUSES;) {
    const w = rowRng.pick([3.8, 4.4, 5]), d = rowRng.pick([4, 4.4]);
    const cx = x + w / 2;
    const z = (prev ? [prev.z] : [23, 22.4, 21.6, 20.8]).find(zz => fits(cx, zz, w, d, Math.PI, 0.5, prev));
    if (z !== undefined) { prev = add(cx, z, w, d, Math.PI, rowRng.pick([2, 2, 3]), 'front'); run++; if (run % 3 === 0) prev = null; x += w + (prev ? 0.05 : 1.6); } else { prev = null; run = 0; x += 1; }
  }
  // the avenue from the entrance towards the landmark: houses on both sides of the kept view, facing it
  {
    const len = Math.hypot(view.bx - view.ax, view.bz - view.az), ux = (view.bx - view.ax) / len, uz = (view.bz - view.az) / len;
    for (const side of [-1, 1]) {
      // normal pointing from this side's houses to the avenue
      const nx = -uz * side, nz = ux * side;
      const ry = Math.atan2(-nx, -nz) + Math.PI;
      for (let along = 6, prev = null, run = 0; along < len * 0.6 && houses.length < MAX_HOUSES;) {
        const w = rowRng.pick([3.8, 4.4]), d = 4.4;
        const off = 2.9 + d / 2;
        const x = view.ax + ux * (along + w / 2) - nx * off, z = view.az + uz * (along + w / 2) - nz * off;
        if (fits(x, z, w, d, ry, 0.5, prev)) { prev = add(x, z, w, d, ry, rowRng.pick([2, 2, 3]), 'avenue'); run++; if (run % 3 === 0) prev = null; along += w + (prev ? 0.05 : 1.6); } else { prev = null; run = 0; along += 1; }
      }
    }
  }
  // the open quarter between the market street, the plaza and the canal: houses facing the plaza
  for (let z = -1; z <= 21 && houses.length < MAX_HOUSES; z += 1) {
    // (the strip west of the market street by the entrance stays open: room to breathe at the start, and a lot
    // for pieces added by hand)
    for (let x = -21; x <= 16 && houses.length < MAX_HOUSES; x += 1) {
      const w = rowRng.pick([3.8, 4.4]), d = 4.4;
      const toPlaza = Math.atan2(pcx - x, pcz - z);
      const ry = Math.round(toPlaza / (Math.PI / 2)) * (Math.PI / 2);
      if (fits(x, z, w, d, ry)) add(x, z, w, d, ry, rowRng.pick([2, 3]), 'fill');
    }
  }
  houses.forEach((h, i) => {
    stage.piece(`街の家${i + 1}`, 'building', k => {
      k.at(h.x, 0, h.z, h.ry, kk => {
        building(kk, theme, rng, { w: h.w, d: h.d, floors: h.floors, awning: rng.chance(h.row === 'canal' ? 0.35 : 0.6), wall: walls[i % walls.length] });
        if (rng.chance(0.5)) kk.at(0, 3.4, h.d / 2 + 0.06, 0, k3 => banner(k3, rng.pick(theme.accent), 1.4));
        // window boxes of flowers on the upper floor
        if (h.floors >= 2 && rng.chance(0.6)) for (const sx of [-1, 1]) {
          kk.box([sx * h.w * 0.25, 3.55, h.d / 2 + 0.25], [1.1, 0.25, 0.4], theme.wood);
          kk.part('sphere', [sx * h.w * 0.25, 3.75, h.d / 2 + 0.3], [0.9, 0.35, 0.4], rng.pick(theme.flowers), { m: 'leaf' });
        }
      });
    }, { label: `街の家${i + 1}` });
  });
  // street lamps, planters and trees go where no house has been built
  const placeOpen = (k, x, h, z, ry, fn) => { if (!taken.some(t => Math.abs(x - t.x) < t.hw - 0.2 && Math.abs(z - t.z) < t.hd - 0.2)) place(k, x, h, z, ry, fn); };
  stage.piece('通りの街灯と花', 'dressing', k => {
    for (const [x, z] of [[-16, -7.6], [-4, -4.6], [6, -7.6], [-18, 16], [-20, 6]]) placeOpen(k, x, 0, z, 0, kk => lamp(kk, theme));
    for (const [x, z] of [[-14, -4.8], [0, -4.8]]) placeOpen(k, x, 0, z, 0, kk => planter(kk, theme, rng, 1.8, 0.9));
    for (const [x, z] of [[-3, 3], [-17, 2]]) placeOpen(k, x, 0, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.85));
  }, { label: '通りの街灯と花' });

  // stalls along the street between the market and the plaza
  stage.piece('通りの露店', 'district', k => {
    let n = 0;
    for (let x = -19; x <= 2 && n < 4; x += 0.5) {
      for (const z of [-2.6, -1.8]) {
        if (fits(x, z, 2.4, 1.9, Math.PI, 0.4)) {
          claim(x, z, 2.4, 1.9, Math.PI);
          k.at(x, 0, z, Math.PI, kk => marketStall(kk, theme, rng));
          if (rng.chance(0.6)) k.at(x + 1.8, 0, z + 0.2, rng.range(0, 1), kk => crate(kk, theme, rng, 0.8));
          n++; x += 4.5; break;
        }
      }
    }
    // stalls around the plaza's rim, facing the fountain
    for (let i = 0, m = 0; i < 12 && m < 4; i++) {
      const a = i / 12 * Math.PI * 2 + 0.55, x = pcx + Math.cos(a) * 8.3, z = pcz + Math.sin(a) * 8.3;
      const ry = Math.atan2(pcx - x, pcz - z);
      if (fits(x, z, 2.4, 1.9, ry, 0.5, null, 4.5)) { claim(x, z, 2.4, 1.9, ry); k.at(x, 0, z, ry, kk => marketStall(kk, theme, rng)); m++; i++; }
    }
  }, { label: '通りの露店' });

  return {
    map,
    anchors: { spawn: [-25, 0, 19], goal: [29, H.lookout, 16], landmarkTop: [-5, H.terrace + 18, -19] },
    districts: [
      { id: 'plaza', name: '手前の広場', p: [pcx - 4, 0, pcz] },
      { id: 'market', name: '左の市場', p: [-20, 0, -8] },
      { id: 'tower', name: '奥の時計塔の高台', p: [-9, H.terrace, -13.4] },
      { id: 'harbor', name: '右の船着き場', p: [24, 0, -11] },
      { id: 'park', name: '緑の遊歩道', p: [15, 0, 17] },
      { id: 'lookout', name: '見晴らし台', p: [29, H.lookout, 16] },
    ],
    bridges: bridges.map((b, i) => ({ id: `bridge${i + 1}`, p: [b.x, 0.5, b.z] })),
    story: `手前の広場から、左の市場、奥の${theme.landmark === 'clocktower' ? '時計塔' : '主役の建物'}、右の船着き場へ。運河に架かる2本の橋で、にぎやかな市場と緑の遊歩道を一周できます。` +
      `${theme.landmark === 'clocktower' ? '時計塔' : '高台の主役'}がどこからでも目印になり、次はどこに行ってみようかと自然に思える街です。` +
      ({ bend: '', east: '運河は東寄りを流れ、手前の広場が広く、遊歩道はこぢんまりしています。', west: '運河は西寄りを流れ、緑の遊歩道が広く取られています。', meander: '運河は大きく蛇行し、橋の位置がずれて回り道が生まれます。' })[canal.id],
    variant: { canal: canal.id, plaza: [pcx, pcz] },
  };
}
