// Two more athletic skeletons (2026-11-14):
//   sky   — 空に浮かぶ小島を跳んでいく: no walkway at all; small floating islands follow a winding line through the sky
//           and the way on is a jump from one to the next (gaps 1.0-1.9 m, at most 0.9 m up). A few bigger islands
//           carry an obstacle, rest islands carry the checkpoints, a side line of islands leads to a hidden star.
//   tiers — 落ちると下の段からやり直す多段コース: three decks stacked like trays (0 m, 5.4 m, 10.8 m); each deck has its
//           section of obstacles 3 m above it. Falling off a section lands on its own deck, never in a pit: walk
//           back to the section's stair and try again. Each section ends on the next deck up.
import { stairs, star, ring, coin, lamp, tree, shade, landmark, lowOnCameraSide } from '../kit.js';
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { envOf } from './fps.js';
import { MODULES } from './course.js';
import {EXTRA_MODULES} from './courseVariety.js';
import { createTown, scatterProps } from './townFill.js';

const RUN = 0.4 / 0.3;
// obstacles that end flush with their own length (the next island follows straight after them)
export const SKY_MODULES = ['spring', 'lift', 'blink', 'mover', 'beam', 'hammers', 'sweeper', 'wind', 'gears', 'conveyor', ...Object.keys(EXTRA_MODULES)];

// the goal: a podium with a big star and a beacon of light (as on the other courses)
function goalPodium(k, theme, gx, h, gz, { column = 0 } = {}) {
  k.floor([gx, h - 0.4, gz], [8, 0.8, 8], theme.plaza);
  if (column > 0) k.box([gx, h - 0.8 - column / 2, gz], [3, column, 3], theme.wall[0]);
  for (const [ox, oz] of [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]]) { k.cyl([gx + ox, h + 0.9, gz + oz], [0.5, 1.8, 0.5], theme.accent[0]); k.part('sphere', [gx + ox, h + 2, gz + oz], [0.7, 0.7, 0.7], theme.glow, { m: 'glow' }); }
  k.cyl([gx, h + 0.03, gz], [5, 0.05, 5], theme.glow, { m: 'glow' });
  k.at(gx, h + 3.2, gz, 0, kk => star(kk, theme.glow, 2.6));
  k.cyl([gx, h + 8.5, gz], [0.5, 11, 0.5], theme.glow, { m: 'glow', shadow: false });
  k.part('sphere', [gx, h + 14.2, gz], [1.8, 1.8, 1.8], theme.glow, { m: 'glow' });
  k.marker('goal', [gx, h, gz + 2.2], 'ゴール（大きなスター）');
}
// a floating block: grass top, a band of earth and a rock underneath; the top is the walkable square
function floatBlock(k, theme, rng, { x, z, h, size, ry, color }) {
  k.at(x, h, z, ry, kk => {
    kk.floor([0, -0.2, 0], [size, 0.4, size], color || theme.grass);
    kk.box([0, -0.55, 0], [size - 0.2, 0.3, size - 0.2], shade(theme.ground, 0.85));
    kk.part('rock', [0, -1.3 - size * 0.18, 0], [size * 0.85, 1.6 + size * 0.35, size * 0.85], rng.pick(theme.rock), { m: 'rock' });
  });
}
// a stair (or a flat plank) along local +x from height h0 at x=0 to h1 at x=len, 3 m wide
function connector(k, theme, { len, h0, h1 }) {
  const d = h1 - h0;
  if (Math.abs(d) < 0.05) { k.floor([len / 2, h0 - 0.2, 0], [len, 0.4, 3], theme.path); return; }
  const run = Math.abs(d) * RUN;
  if (d > 0) { k.at(0, h0, 0, -Math.PI / 2, kk => stairs(kk, { width: 3, rise: d, run, color: theme.path, railColor: theme.trim })); if (len > run + 0.05) k.floor([(run + len) / 2, h1 - 0.2, 0], [len - run, 0.4, 3], theme.path); }
  else { if (len > run + 0.05) k.floor([(len - run) / 2, h0 - 0.2, 0], [len - run, 0.4, 3], theme.path); k.at(len, h1, 0, Math.PI / 2, kk => stairs(kk, { width: 3, rise: -d, run, color: theme.path, railColor: theme.trim })); }
}
function moduleQueue(lr, wanted, allowed) {
  const w = (wanted || []).filter(id => MODULES[id] && allowed.includes(id));
  return [...w, ...lr.shuffle(allowed.filter(id => !w.includes(id)))];
}
function cloudsAround(k, rng, W, D, n = 12) {
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + rng.range(-0.2, 0.2), r = rng.range(0, 10), y = lowOnCameraSide(a, rng.range(-6, 12));
    for (let p = 0; p < 3; p++) k.part('sphere', [Math.cos(a) * (W / 2 + 10 + r) + rng.range(-3, 3), y + rng.range(-0.6, 0.6), Math.sin(a) * (D / 2 + 10 + r) + rng.range(-3, 3)], [rng.range(5, 9), rng.range(2.4, 4), rng.range(5, 8)], '#ffffff', { m: 'cloud', shadow: false });
  }
}
// the course drawn on the 2 m grid for the report
function drawGrid(W, D, marks) {
  const rows = [];
  for (let z = -D / 2 + 1; z < D / 2; z += 2) {
    let row = '';
    for (let x = -W / 2 + 1; x < W / 2; x += 2) { const m = [...marks].reverse().find(q => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1); row += m ? m.ch : ' '; }
    rows.push(row);
  }
  return rows.join(String.fromCharCode(10));
}
function countJumps(nav, path) {
  let jumps = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], d = Math.hypot(a.x - b.x, a.z - b.z);
    const mid = nav.nodeAt((a.x + b.x) / 2, (a.z + b.z) / 2, Math.max(a.h, b.h), 0.7);
    if ((d > 0.75 && mid < 0) || b.h - a.h > 0.65) jumps++;
  }
  return jumps;
}

// ---------------------------------------------------------------------------------------------------------------
// 空に浮かぶ小島を跳んでいく
const SKY_PATHS = [
  [[-30, 22], [-6, 24], [14, 18], [29, 21], [30, 4], [12, -1], [-10, 2], [-28, -3], [-30, -19], [-10, -23], [12, -18], [28, -22]],
  [[-31, 21], [-2, 24], [27, 20], [30, -3], [24, -22], [-4, -24], [-28, -20], [-27, 0], [-10, 9], [9, 8], [13, -8], [-3, -11]],
  [[-32, 22], [-8, 23], [16, 21], [30, 12], [30, -4], [18, -14], [-2, -8], [-20, -2], [-30, -12], [-22, -24], [2, -24], [24, -24]],
];
export function planSkyIslands(stage, { rng: layoutRng, course = {}, contents = null, text = '' } = {}) {
  const { theme, rng } = stage;
  // (round 2 of widening, 2026-11-17) 「岩から岩へ跳んで渡る」: rocks asked on a course with no ground are the islands
  // themselves — floating rocks with a rough rock top instead of grass (the walk on them is the same)
  const rocky = (contents?.scenery || []).some(s => s.item === 'rock');
  // (round 3) 「気球から気球へ」: every island is the basket of a hot-air balloon (the envelope high above it, looks only)
  const balloons = /気球/.test(String(text || ''));
  const lr = layoutRng || rng;
  const W = 76, D = 60;
  const tIndex = lr.int(0, SKY_PATHS.length - 1);
  const P = SKY_PATHS[tIndex].map(([x, z]) => [x + lr.int(-1, 1), z + lr.int(-1, 1)]);
  const segLen = []; let total = 0;
  for (let i = 0; i < P.length - 1; i++) { const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); segLen.push(l); total += l; }
  const at = s => { for (let i = 0; i < segLen.length; i++) { if (s <= segLen[i] || i === segLen.length - 1) { const t = Math.min(1, s / segLen[i]); return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t]; } s -= segLen[i]; } return P[P.length - 1]; };
  const queue = moduleQueue(lr, course.modules, SKY_MODULES);
  const moduleSlots=new Set();let slot=lr.int(3,5);
  for(let i=0,n=lr.int(3,5);i<n;i++){moduleSlots.add(slot);slot+=lr.int(4,7);}
  const els = [{ kind: 'start', x: P[0][0], z: P[0][1], h: 0, half: 4.5, size: 9, ry: 0, a: P[0], b: P[0], r: 6.4 }];
  let cur = { x: P[0][0], z: P[0][1], h: 0, half: 4.5 };
  let s = 0, sinceRest = 0, mi = 0;
  // footprints as a segment with a radius (islands: a point; obstacles: their line, 4.2 m either side)
  const segD = (px, pz, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz; const t = L ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L)) : 0; return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); };
  const gapTo = (e, a, b, r) => { let best = Infinity; for (let t = 0; t <= 1.0001; t += 0.125) { const px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t; best = Math.min(best, segD(px, pz, e.a, e.b)); } return best - r - e.r; };
  const far = (a, b, r, skip) => els.slice(0, Math.max(0, els.length - skip)).every(e => gapTo(e, a, b, r) > 3.0);
  for (let guard = 0; guard < 80; guard++) {
    const n = els.length;
    const kind = moduleSlots.has(n) && mi < queue.length ? 'module' : sinceRest >= 6 ? 'rest' : 'small';
    const id = kind === 'module' ? queue[mi] : null;
    const len = id ? MODULES[id].len : 0;
    const size = kind === 'rest' ? 6.5 : kind === 'small' ? lr.pick([3.0, 3.4, 3.8]) : 0;
    const g = kind === 'module' ? 1.3 : cur.half === 0 ? 0.6 : lr.range(1.3, 1.8);
    const T = cur.half + g + (kind === 'module' ? len / 2 : size / 2);
    let placed = null;
    for (let s1 = s + 0.5; s1 < total - 2; s1 += 0.25) {
      const [px, pz] = at(s1), d = Math.hypot(px - cur.x, pz - cur.z);
      if (d < T) continue;
      const ux = (px - cur.x) / d, uz = (pz - cur.z) / d;
      const cx = cur.x + ux * T, cz = cur.z + uz * T;
      const half = kind === 'module' ? len / 2 : size / 2, r = kind === 'module' ? 4.2 : half * 1.42;
      const a = kind === 'module' ? [cx - ux * half, cz - uz * half] : [cx, cz], b = kind === 'module' ? [cx + ux * half, cz + uz * half] : [cx, cz];
      if ([a, b].some(([x, z]) => Math.abs(x) + r > W / 2 - 1 || Math.abs(z) + r > D / 2 - 1)) continue;
      if (!far(a, b, r, 2)) continue;
      placed = { s1, ux, uz, cx, cz, half, r, a, b };
      break;
    }
    if (!placed) { if (kind === 'module') { mi++; moduleSlots.delete(n); continue; } break; }
    const ry = Math.atan2(-placed.uz, placed.ux);
    if (kind === 'module') {
      const ox = cur.x + placed.ux * (cur.half + g), oz = cur.z + placed.uz * (cur.half + g);
      const e = { kind, id, x: placed.cx, z: placed.cz, h: cur.h, ry, ox, oz, ux: placed.ux, uz: placed.uz, len, half: len / 2, a: placed.a, b: placed.b, r: placed.r };
      els.push(e);
      cur = { x: ox + placed.ux * len, z: oz + placed.uz * len, h: cur.h + MODULES[id].rise, half: 0 };
      mi++;
    } else {
      const rise = kind === 'rest' ? 0.3 : lr.pick([0.3, 0.5, 0.7, 0.9, 0.9, 0.6, 0, -0.6]);
      const h = Math.max(0.3, Math.min(18, Math.round((cur.h + rise) * 10) / 10));
      const e = { kind, x: placed.cx, z: placed.cz, h, ry, size, half: size / 2, a: placed.a, b: placed.b, r: placed.r };
      els.push(e);
      cur = { x: e.x, z: e.z, h, half: size / 2 };
      if (kind === 'rest') sinceRest = 0; else sinceRest++;
    }
    // continue from the point of the line nearest to where the next jump starts
    let bestS = placed.s1, bestD = Infinity;
    for (let s2 = placed.s1; s2 < Math.min(total, placed.s1 + 24); s2 += 0.25) { const [qx, qz] = at(s2), dd = Math.hypot(qx - cur.x, qz - cur.z); if (dd < bestD) { bestD = dd; bestS = s2; } }
    s = bestS;
  }
  // the goal island at the end of the line (a little beyond the last island)
  {
    const last = els[els.length - 1];
    const [px, pz] = at(Math.min(total, s + 9));
    let ux = px - cur.x, uz = pz - cur.z; const d = Math.hypot(ux, uz) || 1; ux /= d; uz /= d;
    const T = cur.half + (cur.half === 0 ? 0.6 : 1.5) + 4;
    let gx = cur.x + ux * T, gz = cur.z + uz * T;
    for (const da of [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5]) {
      const c = Math.cos(da), sn = Math.sin(da), vx = ux * c - uz * sn, vz = ux * sn + uz * c;
      const x = cur.x + vx * T, z = cur.z + vz * T;
      if (Math.abs(x) + 5 > W / 2 - 1 || Math.abs(z) + 5 > D / 2 - 1) continue;
      if (els.slice(0, -1).every(e => gapTo(e, [x, z], [x, z], 5.7) > 2.5)) { gx = x; gz = z; break; }
    }
    els.push({ kind: 'goal', x: gx, z: gz, h: Math.round((cur.h + 0.4) * 10) / 10, half: 4, ry: 0, after: last, a: [gx, gz], b: [gx, gz], r: 5.7 });
  }
  // a side line of three islands from the second rest island to a hidden star
  let secret = null;
  const rests = els.filter(e => e.kind === 'rest');
  const base = rests[1] || rests[0];
  if (base) for (const side of [1, -1]) {
    const dx = Math.cos(base.ry), dz = -Math.sin(base.ry); // the rest island's own direction
    const nx = -dz * side, nz = dx * side;
    const chain = [];
    let c = { x: base.x, z: base.z, h: base.h, half: base.half };
    let ok = true;
    for (let i = 0; i < 4; i++) {
      const size = i === 3 ? 4.2 : 3.0, T = c.half + 1.5 + size / 2;
      const x = c.x + nx * T, z = c.z + nz * T, h = c.h + 0.7;
      if (Math.abs(x) + size > W / 2 - 1 || Math.abs(z) + size > D / 2 - 1 || !els.every(e => e === base || gapTo(e, [x, z], [x, z], size * 0.71) > 3.0)) { ok = false; break; }
      chain.push({ kind: i === 3 ? 'secret' : 'side', x, z, h, size, half: size / 2, ry: base.ry, a: [x, z], b: [x, z], r: size * 0.71 });
      c = { x, z, h, half: size / 2 };
    }
    if (ok) { els.push(...chain); secret = chain[3]; break; }
  }
  // Gardens stand beside the large islands, beyond the whole jump corridor.
  // Both the bed and its short access deck stay >3 m from every other island
  // and obstacle, so the new floor cannot bridge a jump or skip a section.
  const gardens = [];
  const gardenWanted = theme.id === 'floating_gardens' || (contents?.scenery || []).some(s => ['flower_field', 'tree', 'sakura', 'maple', 'pine', 'palm'].includes(s.item));
  if (gardenWanted) for (const e of els.filter(e => ['start', 'rest', 'goal'].includes(e.kind))) {
    for (let direction = 0; direction < 8; direction++) {
      const angle = direction * Math.PI / 4, ux = Math.cos(angle), uz = Math.sin(angle);
      const distance = e.half + 11, x = e.x + ux * distance, z = e.z + uz * distance;
      const a = [e.x + ux * e.half, e.z + uz * e.half], b = [x, z];
      if (!els.every(other => other === e || gapTo(other, [x, z], [x, z], 8.5) > 3 && gapTo(other, a, b, 2.3) > 3)) continue;
      if (gardens.some(g => Math.hypot(g.x - x, g.z - z) < 20)) continue;
      // Access decks of different islands must not meet in the empty sky.
      if (gardens.some(g => g.source !== e && (
        gapTo({ a: g.a, b: g.b, r: 2.3 }, a, b, 2.3) <= 3 ||
        gapTo({ a: g.a, b: g.b, r: 2.3 }, [x, z], [x, z], 8.5) <= 3 ||
        gapTo({ a: [g.x, g.z], b: [g.x, g.z], r: 8.5 }, a, b, 2.3) <= 3
      ))) continue;
      gardens.push({ x, z, h: e.h, source: e, distance, ry: -angle, a, b });
    }
  }
  for (const [i, g] of gardens.entries()) stage.piece(`浮島の庭${i + 1}`, 'terrain', k => {
    floatBlock(k, theme, rng, { ...g, size: 12, ry: 0 });
    k.at(g.source.x, g.h, g.source.z, g.ry, kk => kk.floor([g.distance / 2, -.2, 0], [g.distance, .4, 3.2], theme.path));
  }, { label: '浮島の庭' });
  // build
  // the sky below: a few thin, small clouds round the edge of the scene (the islands stay the thing to look at);
  // the corner wisps also give the scene its footprint for the camera and the walk check
  stage.piece('雲の海', 'terrain', k => {
    const edge = [];
    for (let x = -W / 2 + 4; x <= W / 2 - 4; x += 12) edge.push([x, -D / 2 + 2], [x, D / 2 - 2]);
    for (let z = -D / 2 + 14; z <= D / 2 - 14; z += 14) edge.push([-W / 2 + 2, z], [W / 2 - 2, z]);
    for (const [x, z] of edge) k.part('sphere', [x + rng.range(-2, 2), -8 + rng.range(-1, 1), z + rng.range(-1, 1)], [rng.range(4, 6.5), rng.range(0.8, 1.3), rng.range(3, 4.5)], '#ffffff', { m: 'cloud', shadow: false });
    for (const [x, z] of [[-W / 2, -D / 2], [W / 2, D / 2]]) k.part('sphere', [x, -9, z], [1.2, 0.4, 1.2], '#ffffff', { m: 'cloud', shadow: false });
  }, { label: '雲の海', env: envOf(theme, 'athletic') });
  const cps = [];
  const marks = [];
  const mark = (e, ch) => { const r = e.kind === 'module' ? e.len / 2 : e.half; marks.push({ x0: e.x - r, x1: e.x + r, z0: e.z - r, z1: e.z + r, ch }); };
  let isle = 0;
  for (const e of els) {
    if (e.kind === 'start') {
      stage.piece('スタートの島', 'start', k => {
        floatBlock(k, theme, rng, { x: e.x, z: e.z, h: 0, size: 9, ry: 0, color: theme.plaza });
        k.cyl([e.x, 0.03, e.z], [6, 0.04, 6], theme.accent[0], { seg: 40 });
        k.part('star', [e.x, 0.08, e.z], [3.6, 0.05, 3.6], theme.glow);
        k.marker('spawn', [e.x - 2, 0, e.z], 'スタートの島');
        for (const sx of [-3.6, 3.6]) k.at(e.x + sx, 0, e.z - 3.6, 0, kk => lamp(kk, theme));
        k.at(e.x - 2.6, 0, e.z + 3, 0, kk => tree(kk, theme, rng, theme.tree, 0.8));
      }, { label: 'スタートの島' });
      mark(e, '@');
    } else if (e.kind === 'small' || e.kind === 'side') {
      isle++;
      stage.piece(`${e.kind === 'side' ? '寄り道の島' : rocky ? '浮かぶ岩' : '浮き島'}${isle}`, 'route', k => {
        floatBlock(k, theme, rng, { x: e.x, z: e.z, h: e.h, size: e.size, ry: e.ry, color: rocky ? rng.pick(theme.rock) : isle % 4 === 0 ? theme.accent[isle % theme.accent.length] : theme.grass });
        if (balloons) { const c = ['#e8483a', '#3a8ae8', '#5ac05a', '#c85ac8', '#ff7a3a'][isle % 5]; k.part('sphere', [e.x, e.h + 7.5, e.z], [e.size * 1.3, e.size * 1.5, e.size * 1.3], c, { shadow: false }); k.part('cone', [e.x, e.h + 5.2, e.z], [e.size * 0.6, 1.4, e.size * 0.6], c, { rx: Math.PI, shadow: false }); for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box([e.x + dx * e.size * 0.3, e.h + 2.4, e.z + dz * e.size * 0.3], [0.05, 4.8, 0.05], '#5a4a3a', { shadow: false }); k.tags?.add('hot_air_balloon'); }
        if (rocky) { for (const [dx, dz] of [[-0.32, -0.3], [0.3, 0.28]]) k.at(e.x, e.h, e.z, e.ry, kk => kk.part('rock', [dx * e.size, 0.12, dz * e.size], [e.size * 0.3, 0.28, e.size * 0.26], shade(theme.rock[0], 1.1), { m: 'rock' })); k.tags?.add('rock'); }
        if (isle % 3 === 0) k.at(e.x, e.h + 1.2, e.z, 0, kk => coin(kk));
      }, { label: e.kind === 'side' ? '寄り道の島' : rocky ? '浮かぶ岩' : '浮き島' });
      mark(e, e.kind === 'side' ? '$' : '#');
    } else if (e.kind === 'rest') {
      const n = cps.length + 1;
      stage.piece(`休憩の島${n}`, 'section', k => {
        floatBlock(k, theme, rng, { x: e.x, z: e.z, h: e.h, size: 6.5, ry: e.ry, color: theme.plaza });
        const cp = [e.x, e.h, e.z];
        k.marker('checkpoint', cp, `チェックポイント${n}（休憩の島）`);
        k.at(cp[0], e.h + 1.6, cp[2], e.ry + Math.PI / 2, kk => ring(kk, theme.glow, 2.6));
        k.at(e.x + Math.cos(e.ry + 0.8) * 2.4, e.h, e.z - Math.sin(e.ry + 0.8) * 2.4, 0, kk => lamp(kk, theme));
        k.at(e.x + Math.cos(e.ry + 2.4) * 2.2, e.h, e.z - Math.sin(e.ry + 2.4) * 2.2, 0, kk => tree(kk, theme, rng, theme.tree, 0.7));
        cps.push({ id: `cp${n}`, name: `チェックポイント${n}`, p: cp });
      }, { label: `休憩の島${n}` });
      mark(e, 'o');
    } else if (e.kind === 'module') {
      const m = MODULES[e.id];
      stage.piece(`${els.indexOf(e)}. ${m.name}の島`, 'section', k => {
        k.at(e.ox, e.h, e.oz, e.ry, kk => {
          m.build(kk, { theme, rng, base: 0.4, short: true });
          kk.floor([m.len-.4,m.rise-.2,0],[1,.4,4],theme.path);
          kk.part('rock', [m.len / 2, -2.2, 0], [m.len * 0.8, 3.2, 4.2], rng.pick(theme.rock), { m: 'rock' });
        });
      }, { label: `${m.name}の島` });
      mark(e, { spring: 'S', lift: 'L', blink: 'b', mover: 'm', rings: 'o', beam: '=', hammers: 'H', sweeper: 'w', wind: 'W', gears: 'g', conveyor: 'c', steps: 's' }[e.id] || '?');
    } else if (e.kind === 'secret') {
      stage.piece('隠しスターの島', 'section', k => {
        floatBlock(k, theme, rng, { x: e.x, z: e.z, h: e.h, size: e.size, ry: e.ry, color: theme.plaza });
        k.at(e.x, e.h + 1.4, e.z, 0, kk => star(kk, theme.glow, 1.2));
        for (let t = -1; t <= 1; t++) k.at(e.x + t * 1.1, e.h + 1.1, e.z + 1.4, 0, kk => coin(kk));
      }, { label: '隠しスターの島（寄り道）' });
      mark(e, '$');
    } else if (e.kind === 'goal') {
      stage.piece('ゴールの島', 'landmark', k => {
        k.part('rock', [e.x, e.h - 3.2, e.z], [7.5, 5, 7.5], theme.rock[0], { m: 'rock' });
        goalPodium(k, theme, e.x, e.h, e.z);
      }, { label: 'ゴールの島' });
      mark(e, '*');
    }
  }
  // the world's landmark on a far island at the back, and clouds round the scene
  stage.piece('遠くの景色', 'scenery', k => {
    k.part('rock', [0, -6, -D / 2 - 9], [14, 8, 10], theme.rock[0], { m: 'rock' });
    k.cyl([0, -2.2, -D / 2 - 9], [13, 0.6, 9], theme.grass, { seg: 16 });
    k.at(0, -1.9, -D / 2 - 9, 0, kk => landmark(kk, theme, rng, theme.landmark, 7));
    cloudsAround(k, rng, W, D, 12);
  }, { label: '遠くの景色' });
  const goal = els.find(e => e.kind === 'goal');
  const startE = els[0];
  const spawn = [startE.x - 2, 0, startE.z];
  const goalP = [goal.x, goal.h, goal.z + 2.2];
  const smallCount = els.filter(e => e.kind === 'small').length;
  const modules = els.filter(e => e.kind === 'module').map(e => e.id);
  const sectionLines=[];let prev=[startE.x,0,startE.z],sideLine=false;
  const hop=p=>{sectionLines.push({id:'island-hop',connect:true,p0:[prev[0],prev[2]],p1:[p[0],p[2]],h0:prev[1],h1:p[1]});prev=p;};
  for(const e of els.slice(1)){
    if((e.kind==='side'||e.kind==='secret')&&!sideLine){prev=[base.x,base.h,base.z];sideLine=true;}
    if(e.kind==='module'){
      hop([e.ox+e.ux*.75,e.h,e.oz+e.uz*.75]);
      sectionLines.push({id:e.id,p0:[e.ox,e.oz],p1:[e.ox+e.ux*e.len,e.oz+e.uz*e.len],h0:e.h,h1:e.h+MODULES[e.id].rise,native:true});
      prev=[e.ox+e.ux*(e.len-.4),e.h+MODULES[e.id].rise,e.oz+e.uz*(e.len-.4)];
    }else hop([e.x,e.h,e.z]);
  }
  return {
    grid: drawGrid(W, D, marks),
    anchors: { spawn, goal: goalP, landmarkTop: [goal.x, goal.h + 14.2, goal.z] },
    districts: [{ id: 'start', name: 'スタートの島', p: spawn }, ...cps, ...(secret ? [{ id: 'secret', name: '隠しスターの島', p: [secret.x, secret.h, secret.z] }] : []), { id: 'goal', name: 'ゴールの島', p: goalP }],
    sectionLines,
    course: { shape: 'sky', shapeName: '空に浮かぶ小島を跳んでいく', modules, escape: null, islands: smallCount },
    variant: { path: tIndex, islands: smallCount, modules: modules.join(',') },
    story: `空に浮かぶ小島を跳んでいくコース。スタートの島から先は通路がなく、${smallCount}個の小さな浮き島を1つずつ跳び移って進みます。` +
      `途中の大きな島には${modules.map(id => MODULES[id].name).join('・')}があり、休憩の島${cps.length}か所のチェックポイントで再開できます。${secret ? '休憩の島から横へ続く島をたどると、隠しスターがあります。' : ''}最後は高さ${goal.h}mのゴールの島で大きなスターを取ります。`,
    customChecks: ({ at: atNode, nav, search }) => {
      const s0 = search(atNode(spawn)), g = atNode(goalP);
      const jumps = s0.reached(g) ? countJumps(nav, nav.pathTo(s0.prev, g)) : 0;
      return {
        checks: [{ id: 'hops', ok: jumps >= 15 && smallCount >= 12, label: '島から島へ跳び移って進む（ジャンプ15回以上）', detail: `浮き島${smallCount}個・ゴールまでのジャンプ${jumps}回` }],
        metrics: { hops: jumps, islands: smallCount },
      };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 落ちると下の段からやり直す多段コース
export const TIER_MODULES = ['steps', 'conveyor', 'gears', 'spring', 'blink', 'mover', 'hammers', 'sweeper', 'beam', 'enemies', 'pistons', 'wind', 'rings', 'barrels', ...Object.keys(EXTRA_MODULES)];
export function planTiers(stage, { rng: layoutRng, course = {} } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const W = 76, D = 60, DH = 5.4, SH = 3.0; // deck step and the height of a section above its deck
  const map = new TileMap(W, D);
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const x = map.cx(i), z = map.cz(j);
    if (Math.abs(x / (W / 2)) ** 8 + Math.abs(z / (D / 2)) ** 8 < 0.97) map.set(i, j, { h: 0, s: 'grass' });
  }
  const z1 = lr.pick([-2, -4]), z2 = lr.pick([-16, -18]), x2 = lr.pick([8, 10]);
  map.rect(-W / 2, -D / 2, W / 2, z1, c => c && { h: DH, s: 'ground', wall: theme.wall[0] });
  map.rect(-W / 2, -D / 2, x2, z2, c => c && { h: DH * 2, s: 'plaza', wall: theme.wall[1] || theme.wall[0] });
  const open = (x, z, r) => map.circle(x, z, r, c => c && { ...c, noRail: true });
  // the three sections (polylines over their decks) and where each one hands over to the next deck
  const bz = Math.round((z1 + z2) / 2);
  const A = { deck: 0, pts: [[-28, 10], [-28, 21], [26, 21], [26, 8]], exit: [[26, 8], [26, z1 - 1.5]] };
  const B = { deck: DH, pts: [[20, bz], [-29, bz]], exit: [[-29, bz], [-29, z2 - 1.5]] };
  const C = { deck: DH * 2, pts: [[-22, z2 - 7], [x2 - 6, z2 - 7]] };
  const secs = [A, B, C];
  open(26, z1 - 1, 2.2); open(-29, z2 - 1, 2.2);
  const queue = moduleQueue(lr, course.modules, TIER_MODULES);
  const uses = {};
  const marks = [];
  const mk = (x0, z0, x1, z1_, ch, w = 2) => marks.push({ x0: Math.min(x0, x1) - w, z0: Math.min(z0, z1_) - w, x1: Math.max(x0, x1) + w, z1: Math.max(z0, z1_) + w, ch });
  const CH = { barrels: 'B', steps: 's', conveyor: 'c', gears: 'g', spring: 'S', blink: 'b', mover: 'm', hammers: 'H', sweeper: 'w', beam: '=', enemies: 'E', pistons: 'P', wind: 'W', rings: 'o' };
  const placed = [], cps = [], under = [];
  let h = 0;
  const pickModule = (room, riseLeft) => {
    for (let q = 0; q < queue.length; q++) {
      const id = queue[q], m = MODULES[id];
      if (m.len > room || (uses[id] || 0) >= 1 || m.rise > riseLeft) continue;
      queue.splice(q, 1); queue.push(id); uses[id] = 1;
      return id;
    }
    return null;
  };
  // the stair from each deck up to its section's first pad
  const startStairs = [];
  secs.forEach((sec, si) => {
    h = sec.deck + SH;
    const [p0, p1] = sec.pts;
    const ux = Math.sign(p1[0] - p0[0]), uz = Math.sign(p1[1] - p0[1]);
    // pad at p0 (6 x 6); the stair climbs toward it from behind
    const foot = [p0[0] - ux * (3 + SH * RUN), p0[1] - uz * (3 + SH * RUN)];
    startStairs.push({ foot, ux, uz, deck: sec.deck });
    stage.piece(`${si + 1}段目の上り口`, 'route', k => {
      k.at(foot[0], sec.deck, foot[1], Math.atan2(-ux, -uz), kk => stairs(kk, { width: 3, rise: SH, run: SH * RUN, color: theme.path, railColor: theme.trim, side: theme.wallDark }));
      k.floor([p0[0], h - 0.25, p0[1]], [6, 0.5, 6], theme.plaza);
      k.box([p0[0], sec.deck + (SH - 0.5) / 2, p0[1]], [1.2, SH - 0.5, 1.2], theme.metal);
      k.cyl([p0[0], h + 0.03, p0[1]], [3.4, 0.05, 3.4], theme.accent[si % theme.accent.length], { seg: 24 });
      const cp = [p0[0], h, p0[1]];
      if (si > 0) { k.marker('checkpoint', cp, `チェックポイント（${si + 1}段目の上り口）`); k.at(cp[0], h + 1.6, cp[2], 0, kk => ring(kk, theme.glow, 2.6)); cps.push({ id: `cp${si}`, name: `${si + 1}段目の上り口`, p: cp }); }
    }, { label: `${si + 1}段目の上り口` });
    mk(foot[0], foot[1], p0[0], p0[1], '/', 1.5);
    let riseLeft = 3.2;
    for (let g = 0; g < sec.pts.length - 1; g++) {
      const [ax, az] = sec.pts[g], [bx, bz] = sec.pts[g + 1];
      const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len, ry = Math.atan2(-dz, dx);
      const last = g === sec.pts.length - 2;
      const x0 = 3, x1 = len - (last && !sec.exit ? 0 : 3);
      const chosen = [];
      let room = x1 - x0;
      for (;;) { const id = pickModule(room - 1, riseLeft); if (!id) break; chosen.push(id); room -= MODULES[id].len; riseLeft -= MODULES[id].rise; }
      const filler = chosen.length ? Math.max(0, room) / (chosen.length + 1) : room;
      let x = x0;
      const bridge = (f, t) => { if (t - f < 0.2) return; const hh = h; stage.piece(`${si + 1}段目の通路${g}_${Math.round(f)}`, 'route', k => k.at(ax + dx * f, hh, az + dz * f, ry, kk => { kk.floor([(t - f) / 2, -0.25, 0], [t - f, 0.5, 3], theme.path); kk.box([(t - f) / 2, -0.25 - SH / 2, 0], [0.6, SH - 0.5, 0.6], theme.metal); for (let c = 1.5; c < t - f - 1; c += 2.5) kk.at(c, 1.2, 0, 0, k3 => coin(k3)); }), { label: `${si + 1}段目の通路` }); mk(ax + dx * f, az + dz * f, ax + dx * t, az + dz * t, '-', 1); };
      for (const id of chosen) {
        bridge(x, x + filler); x += filler;
        const m = MODULES[id], at0 = [ax + dx * x, az + dz * x], hh = h;
        stage.piece(`${placed.length + 1}. ${m.name}`, 'section', k => k.at(at0[0], hh, at0[1], ry, kk => {m.build(kk, { theme, rng, base: SH - 0.4 + (hh - sec.deck - SH), short: false });kk.floor([m.len-.4,m.rise-.2,0],[1,.4,4],theme.path);}), { label: `${placed.length + 1}. ${m.name}（${si + 1}段目）` });
        placed.push({ id, name: m.name, tier: si, at:at0, end:[at0[0]+dx*m.len,at0[1]+dz*m.len], h:hh });
        for (const f of [0.25, 0.5, 0.75]) under.push({ tier: si, x: at0[0] + dx * m.len * f, z: at0[1] + dz * m.len * f, deck: sec.deck });
        mk(at0[0], at0[1], at0[0] + dx * m.len, at0[1] + dz * m.len, CH[id] || '?');
        h += m.rise; x += m.len;
      }
      bridge(x, x1);
      if (!last || sec.exit) {
        const cx = bx, cz = bz, hh = h;
        stage.piece(`${si + 1}段目の曲がり角${g + 1}`, 'route', k => { k.floor([cx, hh - 0.25, cz], [6, 0.5, 6], theme.plaza); k.box([cx, sec.deck + (hh - sec.deck - 0.5) / 2, cz], [1.2, hh - sec.deck - 0.5, 1.2], theme.metal); k.cyl([cx, hh + 0.03, cz], [3.4, 0.05, 3.4], theme.accent[(si + g) % theme.accent.length], { seg: 24 }); k.at(cx + 2.4, hh, cz + 2.4, 0, kk => lamp(kk, theme)); }, { label: '曲がり角' });
        mk(cx, cz, cx, cz, '+', 3);
        under.push({ tier: si, x: cx, z: cz, deck: sec.deck });
      }
    }
    // hand over to the next deck: a stair (up or down) from the last pad onto the next deck's edge
    if (sec.exit) {
      const [[ex0, ez0], [ex1, ez1]] = sec.exit;
      const len = Math.hypot(ex1 - ex0, ez1 - ez0) - 3, ux2 = (ex1 - ex0) / (len + 3), uz2 = (ez1 - ez0) / (len + 3);
      const next = secs[si + 1].deck, hh = h;
      stage.piece(`${si + 2}段目への階段`, 'route', k => k.at(ex0 + ux2 * 3, 0, ez0 + uz2 * 3, Math.atan2(-uz2, ux2), kk => connector(kk, theme, { len: len + 1.6, h0: hh, h1: next })), { label: `${si + 2}段目への階段` });
      mk(ex0, ez0, ex1, ez1, '/', 1.5);
    }
  });
  // the goal at the end of the top section
  const lastPts = C.pts, [lx, lz] = lastPts[lastPts.length - 1], [px, pz] = lastPts[lastPts.length - 2];
  const gd = Math.hypot(lx - px, lz - pz), gdx = (lx - px) / gd, gdz = (lz - pz) / gd;
  const gx = lx + gdx * 4, gz = lz + gdz * 4;
  stage.piece('ゴールの台', 'landmark', k => goalPodium(k, theme, gx, h, gz, { column: h - DH * 2 + 0.4 }), { label: 'ゴールの台' });
  mk(gx, gz, gx, gz, '*', 4);
  open(gx, gz, 5);
  // the decks: terrain, retaining walls with a band of windows, and gardens kept away from the sections
  stage.piece('3段の甲板', 'terrain', k => {
    emitTerrain(k, map, theme, { baseY: -3 });
    emitSkirt(k, map, theme, rng, { baseY: -3 });
    const glass = theme.mood === 'night' ? theme.glow : '#3a4a5c', winM = theme.mood === 'night' ? { m: 'glow' } : undefined;
    for (let x = -W / 2 + 4; x < W / 2 - 3; x += 4) k.box([x, DH * 0.55, z1 + 0.04], [1.6, 1.2, 0.08], glass, winM);
    for (let x = -W / 2 + 4; x < x2 - 2; x += 4) k.box([x, DH * 1.55, z2 + 0.04], [1.6, 1.2, 0.08], glass, winM);
  }, { label: '3段の甲板', env: envOf(theme, 'athletic') });
  const spawn = [-32, 0, 12];
  stage.piece('スタート広場', 'start', k => {
    k.cyl([spawn[0], 0.03, spawn[2]], [6, 0.04, 6], theme.accent[0], { seg: 40 });
    k.part('star', [spawn[0], 0.08, spawn[2]], [3.6, 0.05, 3.6], theme.glow);
    k.marker('spawn', spawn, 'スタート広場');
    // a start gate on the open floor beside the spawn (its posts stand on the deck)
    k.at(spawn[0] + 4.5, 0, spawn[2], Math.PI / 2, kk => {
      for (const s of [-1, 1]) { kk.solid([s * 2.4, 1.6, 0], [0.6, 3.2, 0.6], theme.teamA); kk.part('sphere', [s * 2.4, 3.4, 0], [0.8, 0.8, 0.8], theme.glow, { m: 'glow' }); }
      kk.box([0, 3.0, 0], [5.4, 0.5, 0.5], theme.accent[0]);
      kk.box([0, 3.0, 0.27], [2.6, 0.4, 0.06], theme.glow, { m: 'glow' });
    });
  }, { label: 'スタート広場' });
  // the bottom deck's open middle: a little side challenge (stones rising to a star) and a garden round it,
  // all low (the section above is 3 m up, out of reach from anything here)
  const bonus = { x: lr.pick([-6, -2, 2]), z: lr.pick([8, 10]) };
  stage.piece('下の段の寄り道', 'section', k => {
    const stones = [[-6.5, 0, 0.5], [-4.2, 2.6, 0.9], [-1.4, 3.6, 1.3], [1.6, 3.2, 1.6]];
    stones.forEach(([dx, dz, h2], i) => { k.cyl([bonus.x + dx, h2 / 2, bonus.z + dz], [1.9, h2, 1.9], theme.accent[i % theme.accent.length], { seg: 12 }); k.collider([bonus.x + dx, h2 / 2, bonus.z + dz], [1.5, h2, 1.5], true); });
    k.cyl([bonus.x + 4.4, 1.0, bonus.z + 1.4], [2.6, 2.0, 2.6], theme.plaza, { seg: 16 }); k.collider([bonus.x + 4.4, 1.0, bonus.z + 1.4], [2.1, 2.0, 2.1], true);
    k.at(bonus.x + 4.4, 3.1, bonus.z + 1.4, 0, kk => star(kk, theme.glow, 1.1));
    for (let t = 0; t < 5; t++) k.at(bonus.x - 9 + t * 1.2, 1.1, bonus.z - 2, 0, kk => coin(kk));
  }, { label: '下の段の寄り道（小さなスター）' });
  stage.piece('下の段の庭', 'dressing', k => {
    const fx = bonus.x + 10, fz = bonus.z - 1;
    k.cyl([fx, 0.4, fz], [3.4, 0.8, 3.4], theme.trim, { seg: 20 }); k.cyl([fx, 0.72, fz], [3.0, 0.1, 3.0], theme.water, { m: 'water' }); k.cyl([fx, 1.3, fz], [0.5, 1.6, 0.5], theme.trim); k.collider([fx, 0.5, fz], [3, 1, 3], false);
    for (const [dx, dz] of [[-12, -5], [-13, 4], [14, -5], [15, 4], [-3, -6], [6, -6.5]]) k.at(bonus.x + dx, 0, bonus.z + dz, 0, kk => tree(kk, theme, rng, theme.tree, 0.9));
    for (const [dx, dz, ry] of [[-8, 5, 0], [8, 5.5, 0.4], [0, -7.5, Math.PI / 2]]) k.at(bonus.x + dx, 0, bonus.z + dz, ry, kk => { kk.box([0, 0.3, 0], [2.4, 0.6, 1.0], theme.trim); for (let i = 0; i < 6; i++) kk.part('sphere', [rng.range(-0.9, 0.9), 0.75, rng.range(-0.3, 0.3)], [0.4, 0.32, 0.4], rng.pick(theme.flowers || theme.accent), { m: 'leaf' }); kk.collider([0, 0.35, 0], [2.4, 0.7, 1.0], false); });
  }, { label: '下の段の庭' });
  // gardens and props on every deck, at least 4 m (sideways) from any part of a section and low
  {
    const sectionBoxes = marks.filter(m => m.ch !== '/').map(m => m);
    const clear = (x, z) => sectionBoxes.every(m => Math.hypot(Math.max(m.x0 - x, 0, x - m.x1), Math.max(m.z0 - z, 0, z - m.z1)) > 2.2);
    const town = createTown(stage, map, { keep: [[spawn[0], spawn[2], 5], ...startStairs.map(s => [s.foot[0] - s.ux * 1.5, s.foot[1] - s.uz * 1.5, 3])], allow: (x, z) => clear(x, z) });
    for (const deck of [0, DH, DH * 2]) scatterProps(stage, town, `${Math.round(deck / DH) + 1}段目の庭`, { x0: -W / 2 + 3, z0: -D / 2 + 3, x1: W / 2 - 3, z1: D / 2 - 3, h: deck, max: deck === 0 ? 16 : 10, gap: 2.4, kinds: ['planter', 'tree', 'crates', 'bench', 'planter', 'tree'] });
  }
  stage.piece('雲と飾り', 'dressing', k => cloudsAround(k, rng, W, D, 10), { label: '雲と飾り' });
  const goalP = [gx, h, gz + 2.2];
  const grid = drawGrid(W, D, [...marks, { x0: spawn[0] - 3, x1: spawn[0] + 3, z0: spawn[2] - 3, z1: spawn[2] + 3, ch: '@' }]);
  return {
    map,
    grid: grid.split(String.fromCharCode(10)).map((row, j) => [...row].map((ch, i) => (ch !== ' ' ? ch : (() => { const c = map.get(i, j); return !c ? ' ' : c.h > DH + 1 ? '2' : c.h > 1 ? '1' : '.'; })())).join('')).join(String.fromCharCode(10)),
    anchors: { spawn, goal: goalP, landmarkTop: [gx, h + 14.2, gz] },
    districts: [{ id: 'start', name: 'スタート広場', p: spawn }, ...cps, { id: 'goal', name: 'ゴールの台', p: goalP }],
    sectionLines:placed.map(p=>({id:p.id,p0:p.at,p1:p.end,h0:p.h,h1:p.h+MODULES[p.id].rise,native:true})),
    course: { shape: 'tiers', shapeName: '落ちると下の段からやり直す多段コース', modules: placed.map(p => p.id), escape: null, tiers: 3 },
    variant: { decks: `${z1},${z2},${x2}`, modules: placed.map(p => p.id).join(',') },
    story: `落ちると下の段からやり直す多段コース。高さ0m・${DH}m・${DH * 2}mの3段の甲板が重なり、それぞれの甲板の${SH}m上に仕掛けの区間があります。` +
      `1段目は${placed.filter(p => p.tier === 0).map(p => p.name).join('・')}、2段目は${placed.filter(p => p.tier === 1).map(p => p.name).join('・')}、3段目は${placed.filter(p => p.tier === 2).map(p => p.name).join('・')}。` +
      `区間から落ちても穴ではなくその段の甲板に着地するので、上り口の階段まで歩いて戻り、もう一度挑戦できます。最後は高さ${Math.round(h * 10) / 10}mのゴールの台で大きなスターを取ります。`,
    customChecks: ({ at, nav, search }) => {
      // a fall anywhere along a section lands on that section's deck, and from there the goal can still be reached
      // (a deck is flat floor: a spot reached from the deck's first landing walks back to it, so one search from
      // that landing per deck answers for all its spots)
      const g = at(goalP);
      const fromStart = search(at(spawn));
      const perDeck = new Map();
      let ok = 0;
      const lost = [];
      for (const u of under) {
        const n = nav.nearest(u.x, u.z, u.deck, 2.6, 0.4);
        if (!perDeck.has(u.tier) && n >= 0) { const sr = search(n); perDeck.set(u.tier, { sr, goal: sr.reached(g) }); }
        const d = perDeck.get(u.tier);
        if (n >= 0 && d && fromStart.reached(n) && d.sr.reached(n) && d.goal) ok++;
        else lost.push(`${u.tier + 1}段目`);
      }
      return {
        checks: [{ id: 'tiers', ok: ok === under.length && under.length >= 6, label: 'どこで落ちても下の段に着き、そこから登り直してゴールへ行ける', detail: `落ちる場所${under.length}か所のうち${ok}か所で登り直せる${lost.length ? `（${[...new Set(lost)].join('・')}で戻れない）` : ''}` }],
        metrics: { fallSpots: under.length },
      };
    },
  };
}
