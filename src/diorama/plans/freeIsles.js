// Three more free-mode skeletons (2026-11-14), each read differently from above and walked differently:
//   islands — 島めぐり: small islands in an open sea, joined by bridges, stepped wooden bridges and one pontoon of
//             boats (舟橋); every island has its own role, the landmark stands on a mound on the middle island
//   forest  — 森の中の遺跡: the floor of a dense forest is a bank 2 m high; sunken paths wind between the trees to
//             clearings with ruins (a temple on a platform, a stone circle, a spring, a broken gate, a ruined tower)
//   stacked — 上下に重なる市場の路地: blocks of shops whose flat roofs are the upper streets; the market alleys run
//             below, the upper streets cross over them on bridges, and a lookout stands on top of one block
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { stairs, landmark, lamp, tree, bench, marketStall, archBridge, planter, railing, banner, shade, building } from '../kit.js';
import { envOf } from './fps.js';
import { island, helpers, gate } from './freeMore.js';
import { createTown, emitHouses, scatterProps } from './townFill.js';

const W = 72, D = 52;
const terrain = (stage, map, label) => stage.piece(label, 'terrain', k => { emitTerrain(k, map, stage.theme, { baseY: -2.4 }); emitSkirt(k, map, stage.theme, stage.rng, { baseY: -2.4 }); }, { label, env: envOf(stage.theme, 'free') });
const lmWord = theme => (theme.landmark === 'clocktower' ? '時計塔' : theme.landmark === 'pagoda' ? '五重塔' : theme.landmark === 'keep' ? '天守' : '主役');
const RUN = 0.4 / 0.3; // stair run per metre of rise

// a stair rising toward (ux, uz) whose top edge is at (tx, tz), from height h0 up by `rise`
function stairTo(k, theme, tx, tz, ux, uz, h0, rise, o = {}) {
  const run = rise * RUN;
  k.at(tx - ux * run, h0, tz - uz * run, Math.atan2(-ux, -uz), kk => stairs(kk, { width: o.width || 2.6, rise, run, color: o.color || theme.path, railColor: o.rail === false ? null : theme.trim, side: o.side || null }));
  return run;
}
// how far from (x, z) along (ux, uz) the cells stay at height h (the real edge of a raised circle on the 2 m grid)
function edgeAlong(map, x, z, ux, uz, h) {
  let d = 0;
  while (d < 30) { const c = map.get(map.ci(x + ux * (d + 0.05)), map.cj(z + uz * (d + 0.05))); if (!c || Math.abs(c.h - h) > 0.01) break; d += 0.05; }
  return d;
}
// a wooden bridge along local +z from height h0 (at -len/2) to h1 (at +len/2), walked as low steps, rails both sides
function stepBridge(k, theme, { len, width = 2.6, h0, h1, color }) {
  const c = color || theme.wood;
  const n = Math.max(6, Math.ceil(Math.abs(h1 - h0) / 0.22), Math.ceil(len / 1.2));
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, y = h0 + (h1 - h0) * Math.min(1, (i + 1) / n);
    const z = -len / 2 + len * t;
    k.floor([0, y - 0.15, z], [width, 0.3, len / n + 0.03], i % 2 ? c : shade(c, 0.92));
    for (const s of [-1, 1]) { k.box([s * (width / 2 + 0.08), y + 0.5, z], [0.12, 1.0, len / n + 0.02], shade(c, 0.8)); k.collider([s * (width / 2 + 0.08), y + 0.55, z], [0.16, 1.1, len / n], false); }
    if (i % 2 === 0) for (const s of [-1, 1]) k.box([s * (width / 2 + 0.08), y - 1.2, z], [0.22, 2.2, 0.22], shade(c, 0.6));
  }
}
// a pontoon of boats with a plank deck across them (舟橋)
function boatBridge(k, theme, rng, { len, width = 2.8, h = 0 }) {
  const n = Math.max(2, Math.round(len / 3.2));
  for (let i = 0; i < n; i++) {
    const z = -len / 2 + len * (i + 0.5) / n;
    const c = rng.pick(theme.accent);
    k.box([0, h - 0.75, z], [width + 1.8, 0.7, 2.2], theme.wood);
    k.box([0, h - 0.38, z], [width + 1.9, 0.12, 2.3], c);
    for (const s of [-1, 1]) k.part('wedge', [s * (width / 2 + 1.25), h - 0.75, z], [0.7, 0.7, 2.2], theme.wood, { ry: s > 0 ? -Math.PI / 2 : Math.PI / 2 });
  }
  for (let i = 0; i < Math.ceil(len / 0.9); i++) {
    const z = -len / 2 + 0.45 + i * 0.9;
    k.box([0, h - 0.12, Math.min(z, len / 2 - 0.45)], [width, 0.1, 0.8], i % 2 ? theme.wood : shade(theme.wood, 1.12));
  }
  k.collider([0, h - 0.15, 0], [width, 0.3, len], true);
  for (const s of [-1, 1]) k.at(s * (width / 2 + 0.05), h, 0, 0, kk => railing(kk, { length: len, axis: 'z', color: theme.wood, solid: true, height: 0.9 }));
}
function gazebo(k, theme, rng) {
  for (const [x, z] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) k.solid([x, 1.3, z], [0.3, 2.6, 0.3], theme.wood);
  k.part('pyr', [0, 3.2, 0], [5, 1.4, 5], rng.pick(theme.roof), { ry: Math.PI / 4 });
  k.at(0, 0, 0.4, 0, kk => bench(kk, theme));
}

// ---------------------------------------------------------------------------------------------------------------
// 島めぐり
const ISLE_TEMPLATES = [
  { isles: [[-25, 13, 7.5], [-24, -9, 6.5], [-3, -15, 6.5], [1, 3, 9], [23, -11, 6.5], [24, 12, 7]], links: [[0, 1], [1, 2], [2, 4], [4, 5], [5, 3], [3, 0], [2, 3]] },
  { isles: [[-26, 12, 7], [-26, -10, 6.5], [-5, -14, 7], [-3, 6, 9], [18, -9, 7], [25, 12, 6.5]], links: [[0, 1], [1, 2], [2, 4], [4, 5], [5, 3], [3, 0], [3, 4]] },
  { isles: [[-24, 14, 7], [-27, -8, 6], [-8, -15, 6.5], [0, 2, 9], [17, -14, 6.5], [26, 2, 6.5], [13, 16, 6]], links: [[0, 1], [1, 2], [2, 4], [4, 5], [5, 6], [6, 3], [3, 0], [2, 3]] },
];
const ISLE_ROLES = ['森の島', '市場の島', '花畑の島', '見晴らしの島', '家並みの島'];

export function planIslands(stage, { rng: layoutRng, text = '' } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = new TileMap(W, D);
  island(map, 9);
  const liquid = theme.hazardLiquid ? 'goo' : 'water';
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) if (map.get(i, j)) map.set(i, j, { h: -1.0, s: liquid, depth: 0.8 });
  const tIndex = lr.int(0, ISLE_TEMPLATES.length - 1);
  const T = ISLE_TEMPLATES[tIndex];
  const main = T.isles.findIndex(([x, z]) => Math.hypot(x, z) < 8); // the middle island carries the landmark
  const roles = lr.shuffle(ISLE_ROLES);
  let ri = 0;
  const isles = T.isles.map(([x, z, r], i) => {
    const jx = lr.int(-1, 1), jz = lr.int(-1, 1);
    return { i, x: x + jx, z: z + jz, r, h: i === 0 ? 0 : i === main ? 1.2 : lr.pick([0, 0.6, 1.2]), role: i === 0 ? '船着き場の島' : i === main ? `${lmWord(theme)}の島` : roles[ri++ % roles.length] };
  });
  for (const s of isles) {
    map.circle(s.x, s.z, s.r, { h: s.h, s: 'grass' }, c => !!c);
    map.circle(s.x, s.z, s.r - 2.6, { h: s.h, s: s.i === main ? 'plaza' : 'ground' }, c => !!c);
  }
  // the landmark island has a mound 1.8 m higher, climbed by two stairs on opposite sides
  const M = isles[main], TOP = M.h + 1.8, topR = 4.8;
  map.circle(M.x, M.z, topR, { h: TOP, s: 'plaza', wall: shade(theme.rock[0], 1.05) }, c => !!c);
  // the mound's stairs and the quiet spot on its ring face away from every bridge landing on this island
  const linkDirs = T.links.filter(([a, b]) => a === main || b === main).map(([a, b]) => { const o = isles[a === main ? b : a]; const d = Math.hypot(o.x - M.x, o.z - M.z); return [(o.x - M.x) / d, (o.z - M.z) / d]; });
  const clearOf = ([dx, dz]) => Math.min(...linkDirs.map(([lx, lz]) => Math.acos(Math.max(-1, Math.min(1, dx * lx + dz * lz)))));
  const AX = [[1, 0], [0, 1], [Math.SQRT1_2, Math.SQRT1_2], [Math.SQRT1_2, -Math.SQRT1_2]];
  const moundDir = AX.map(d => ({ d, c: Math.min(clearOf(d), clearOf([-d[0], -d[1]])) })).sort((p, q) => q.c - p.c)[0].d;
  const { place, open } = helpers(map);
  // links: same height -> an arch bridge (one of them a pontoon of boats when both are at sea level), else a
  // stepped wooden bridge
  let boatsLeft = 1;
  const links = T.links.map(([a, b], n) => {
    const A = isles[a], B = isles[b];
    const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz), ux = dx / d, uz = dz / d;
    const pa = [A.x + ux * (A.r - 1.2), A.z + uz * (A.r - 1.2)], pb = [B.x - ux * (B.r - 1.2), B.z - uz * (B.r - 1.2)];
    const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
    let kind = Math.abs(A.h - B.h) < 0.01 ? 'arch' : 'steps';
    if (kind === 'arch' && A.h === 0 && boatsLeft > 0 && n > 0) { kind = 'boats'; boatsLeft--; }
    open(pa[0], pa[1], 2.2); open(pb[0], pb[1], 2.2);
    return { a, b, A, B, ux, uz, pa, pb, len, kind, mid: [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2], ry: Math.atan2(ux, uz) };
  });
  // Reserve clear landing strips beside the permanent bridges. The switch
  // bridge is built later, from these code-owned points, with its own collision
  // states. Existing rails and props must not close every possible landing.
  const bridgeHints = [];
  if (/橋/.test(text) && /スイッチ|ボタン|レバー/.test(text)) for (const L of links) for (const sign of [-1, 1]) {
    const point = (S, u) => [S.x + L.ux * u * (S.r - 3) - L.uz * sign * 4, S.h, S.z + L.uz * u * (S.r - 3) + L.ux * sign * 4];
    const a = point(L.A, 1), b = point(L.B, -1);
    open(a[0], a[2], 2.4); open(b[0], b[2], 2.4);
    bridgeHints.push({ a, b });
  }
  // the mound's stairs face along moundDir, on both sides
  const moundStairs = [-1, 1].map(s => {
    const ux = -moundDir[0] * s, uz = -moundDir[1] * s; // rising toward the centre
    const e = edgeAlong(map, M.x, M.z, -ux, -uz, TOP) - 0.1;
    const tx = M.x - ux * e, tz = M.z - uz * e;
    open(tx, tz, 1.6);
    return { tx, tz, ux, uz };
  });
  // the landing at the start: a jetty into the sea
  const S = isles[0];
  // the jetty points to where the most open water is (it never reaches past the sea's edge), boats moored beside it
  const room = ([dx, dz]) => { let d = S.r; while (d < 30 && Math.abs(S.x + dx * d) < 33 && Math.abs(S.z + dz * d) < 23) d += 0.5; return d - S.r; };
  const jetDir = [[-1, 0], [1, 0], [0, 1], [0, -1]].map(d => ({ d, r: room(d) })).sort((p, q) => q.r - p.r)[0].d;
  const JL = Math.max(3, Math.min(5.5, room(jetDir) - 0.5));
  const jet = [S.x + jetDir[0] * (S.r - 1), S.z + jetDir[1] * (S.r - 1)];
  open(jet[0], jet[1], 1.8);
  terrain(stage, map, '海と島の地形');
  const spawnP = [S.x - jetDir[0] * 1.5 - jetDir[1] * 2.5, 0, S.z - jetDir[1] * 1.5 + jetDir[0] * 2.5];
  stage.piece('船着き場', 'entrance', k => {
    const ry = Math.atan2(jetDir[0], jetDir[1]);
    k.at(jet[0], 0, jet[1], ry, kk => {
      kk.floor([0, -0.15, JL / 2 + 0.5], [2.6, 0.3, JL + 1], theme.wood);
      for (let t = 1.2; t < JL + 0.6; t += 2.0) for (const sx of [-1.2, 1.2]) kk.box([sx, -0.9, t], [0.25, 1.6, 0.25], shade(theme.wood, 0.6));
      for (const sx of [-2.6, 2.6]) kk.at(sx, 0, JL / 2 + 0.9, 0, k3 => {
        k3.box([0, -0.55, 0], [1.7, 0.8, Math.min(4.4, JL + 0.4)], theme.wood); k3.box([0, -0.12, 0], [1.8, 0.12, Math.min(4.5, JL + 0.5)], rng.pick(theme.accent));
        k3.cyl([0, 1.4, -0.3], [0.12, 3.0, 0.12], shade(theme.wood, 0.7)); k3.part('wedge', [0, 1.5, 0.4], [0.08, 2.2, 1.4], '#f4efe2');
      });
    });
    k.at(S.x + jetDir[1] * 2.5, 0, S.z - jetDir[0] * 2.5, 0, kk => lamp(kk, theme));
    k.marker('spawn', spawnP, '船着き場');
  }, { label: '船着き場' });
  links.forEach((L, n) => stage.piece(L.kind === 'boats' ? '舟橋' : `島の橋${n + 1}`, 'bridge', k => k.at(L.mid[0], 0, L.mid[1], L.ry, kk => {
    if (L.kind === 'arch') archBridge(kk, theme, { len: L.len + 0.4, width: 3, deckY: L.A.h + 0.05 });
    else if (L.kind === 'boats') boatBridge(kk, theme, rng, { len: L.len + 0.4, h: 0.05 });
    else stepBridge(kk, theme, { len: L.len + 0.4, h0: L.A.h + 0.05, h1: L.B.h + 0.05 });
  }), { label: L.kind === 'boats' ? '舟橋（舟を並べた橋）' : L.kind === 'arch' ? `島の橋${n + 1}` : `島の橋${n + 1}（段のある木橋）` }));
  stage.piece('丘の石段', 'route', k => { for (const s of moundStairs) stairTo(k, theme, s.tx, s.tz, s.ux, s.uz, M.h, TOP - M.h, { side: theme.wallDark }); }, { label: '丘の石段' });
  let lmTop = 18;
  stage.piece(`${M.role}の主役`, 'landmark', k => k.at(M.x, TOP, M.z, Math.atan2(moundDir[0], moundDir[1]), kk => { lmTop = TOP + landmark(kk, theme, rng, theme.landmark, ['school', 'manor'].includes(theme.landmark) ? 4 : 5).top; }), { label: `${M.role}の主役` });
  // each other island gets its role
  const others = isles.filter(s => s.i !== 0 && s.i !== main);
  // a spot on the landmark island's lower ring, between the two stairs
  const shoreDir = [[moundDir[1], -moundDir[0]], [-moundDir[1], moundDir[0]]].sort((p, q) => clearOf(q) - clearOf(p))[0];
  const shoreP = [M.x + shoreDir[0] * (topR + 1.6), M.h, M.z + shoreDir[1] * (topR + 1.6)];
  const spot = (s, a, f = 0.5) => [s.x + Math.cos(a) * s.r * f, s.z + Math.sin(a) * s.r * f];
  for (const s of others) stage.piece(s.role, 'district', k => {
    const a0 = lr.range(0, Math.PI * 2);
    if (s.role === '森の島') for (let t = 0; t < 7; t++) { const [x, z] = spot(s, a0 + t * 0.9, 0.35 + (t % 3) * 0.17); place(k, x, s.h, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.9)); }
    else if (s.role === '市場の島') for (let t = 0; t < 4; t++) { const [x, z] = spot(s, a0 + t * 1.57, 0.42); place(k, x, s.h, z, a0 + t * 1.57 + Math.PI / 2, kk => marketStall(kk, theme, rng), 1.6); }
    else if (s.role === '花畑の島') for (let t = 0; t < 6; t++) { const [x, z] = spot(s, a0 + t * 1.05, 0.45); place(k, x, s.h, z, a0 + t * 1.05, kk => planter(kk, theme, rng, 1.8, 1.0), 1.2); }
    else if (s.role === '見晴らしの島') { place(k, s.x, s.h, s.z, a0, kk => gazebo(kk, theme, rng), 2.8); for (let t = 0; t < 3; t++) { const [x, z] = spot(s, a0 + t * 2.1, 0.62); place(k, x, s.h, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.8)); } }
    for (let t = 0; t < 2; t++) { const [x, z] = spot(s, a0 + 0.5 + t * Math.PI, 0.75); place(k, x, s.h, z, 0, kk => lamp(kk, theme)); }
  }, { label: s.role });
  // houses on the start island, the house island and round the mound; props on the shores
  {
    const keep = [[spawnP[0], spawnP[2], 4], [shoreP[0], shoreP[2], 2.4], ...isles.map(s => [s.x, s.z, s.i === main ? topR + 1.2 : 2.6]), ...links.flatMap(L => [[L.pa[0], L.pa[1], 3], [L.pb[0], L.pb[1], 3]]), ...moundStairs.map(s => [s.tx - s.ux * 3.2, s.tz - s.uz * 3.2, 3.2])];
    const town = createTown(stage, map, { keep, views: [{ ax: spawnP[0], az: spawnP[2], bx: M.x, bz: M.z, t: 0.7, r: 3 }] });
    const toward = s => (x, z) => Math.atan2(s.x - x, s.z - z);
    for (const s of isles) {
      const many = s.role === '家並みの島' ? 4 : s.i === 0 || s.i === main ? 2 : 0;
      if (many) town.fill(s.x - s.r, s.z - s.r, s.x + s.r, s.z + s.r, { h: s.h, max: many, face: toward(s), floors: [1, 2] });
    }
    emitHouses(stage, town);
    for (const s of isles.filter(q => q.i !== main)) scatterProps(stage, town, `${s.role}の小物`, { x0: s.x - s.r, z0: s.z - s.r, x1: s.x + s.r, z1: s.z + s.r, h: s.h, max: 3, gap: 2.2, kinds: ['bench', 'crates', 'planter'] });
  }
  const groundOn = s => { const a = lr.range(0, 6.28); for (let t = 0; t < 12; t++) { const [x, z] = spot(s, a + t * 0.52, 0.3); if (helpers(map).dry(x, z, s.h, 1)) return [x, s.h, z]; } return [s.x, s.h, s.z]; };
  const top0 = moundStairs[0], goalP = [top0.tx + top0.ux * 0.6, TOP, top0.tz + top0.uz * 0.6];
  const districts = isles.map(s => ({ id: `isle${s.i}`, name: s.role, p: s.i === 0 ? spawnP : s.i === main ? goalP : groundOn(s) }));
  return {
    map,
    anchors: { spawn: spawnP, goal: goalP, landmarkTop: [M.x, lmTop - 0.5, M.z] },
    ...(bridgeHints.length ? { bridgeHints } : {}),
    districts: [...districts, { id: 'shore', name: `${M.role}の岸`, p: shoreP }],
    bridges: links.map((L, n) => ({ id: `l${n}`, p: [L.mid[0], 0, L.mid[1]] })),
    variant: { template: tIndex, heights: isles.map(s => s.h).join(','), boats: links.findIndex(L => L.kind === 'boats') },
    story: `海に小さな島が${isles.length}つ浮かぶ島めぐりの町。船着き場の島から、橋・段のある木橋・舟を並べた舟橋で島から島へ渡ります。` +
      `${others.map(s => s.role).join('・')}を回り、真ん中の${M.role}では丘の石段を登ると${lmWord(theme)}があります。橋は輪になっているので、どの橋を渡らなくても全部の島を回れます。`,
    customChecks: ({ at, search }) => {
      // with every bridge closed, the start island reaches no other island: the islands really are apart
      const shut = search(at(spawnP), { blockedNodes: n => links.some(L => Math.hypot(n.x - L.mid[0], n.z - L.mid[1]) < Math.max(3.2, L.len / 2 - 0.4)) || bridgeHints.some(H => Math.hypot(n.x - (H.a[0] + H.b[0]) / 2, n.z - (H.a[2] + H.b[2]) / 2) < Math.hypot(H.a[0] - H.b[0], H.a[2] - H.b[2]) / 2 - 1) });
      const reached = districts.filter(d => d.id !== 'isle0' && shut.reached(at(d.p)));
      return {
        checks: [{ id: 'isles', ok: reached.length === 0, label: '島どうしは水で隔てられ、橋と舟橋でしか渡れない', detail: reached.length ? `橋なしで行ける島: ${reached.map(d => d.name).join('・')}` : `島${isles.length}つ・橋${links.filter(L => L.kind !== 'boats').length}本・舟橋${links.filter(L => L.kind === 'boats').length}本` }],
        metrics: { isles: isles.length, links: links.length },
      };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 森の中の遺跡
const BANK = 2.0; // the forest floor: a bank the sunken paths cut through
const FOREST_TEMPLATES = [
  { E: [0, 21], C: [[-20, 10], [-24, -11], [-2, -12], [21, -11], [20, 9], [1, -1]] },
  { E: [-4, 21], C: [[-23, 8], [-20, -13], [2, -12], [23, -8], [17, 11], [-2, 1]] },
  { E: [3, 21], C: [[-17, 12], [-25, -8], [-6, -12], [19, -13], [24, 6], [4, -2]] },
];
// clearings: 0 stone circle, 1 spring, 2 temple (landmark), 3 ruined tower, 4 broken gate, 5 heart of the forest
const FOREST_EDGES = [['E', 0], [0, 1], [1, 2], [2, 3], [3, 4], [4, 'E'], [0, 5], [5, 4], [5, 2]];

export function planForest(stage, { rng: layoutRng, contents = null } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = new TileMap(W, D);
  island(map, 7);
  const bankWall = shade(theme.rock[1] || theme.rock[0], 0.95);
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) if (map.get(i, j)) map.set(i, j, { h: BANK, s: 'grass', wall: bankWall, noRail: true });
  const tIndex = lr.int(0, FOREST_TEMPLATES.length - 1);
  const T = FOREST_TEMPLATES[tIndex];
  const R = [6, 7, 9.5, 7, 5.5, 5.5];
  const C = T.C.map(([x, z], i) => ({ i, x: x + lr.int(-1, 1), z: z + lr.int(-1, 1), r: R[i] }));
  const E = { x: T.E[0], z: T.E[1], r: 4.5 };
  const node = id => (id === 'E' ? E : C[id]);
  // winding paths: a sine wiggle across each edge (one or two bends, amplitude 2.5-4.5 m)
  const paths = FOREST_EDGES.map(([a, b]) => {
    const A = node(a), B = node(b);
    const dx = B.x - A.x, dz = B.z - A.z, d = Math.hypot(dx, dz), nx = -dz / d, nz = dx / d;
    const amp = lr.range(2.5, 4.5) * lr.pick([-1, 1]), bends = d > 22 ? lr.pick([1, 2]) : 1;
    const pts = [];
    for (let t = 0; t <= 12; t++) { const f = t / 12, w = Math.sin(Math.PI * bends * f) * amp * Math.sin(Math.PI * f); pts.push([A.x + dx * f + nx * w, A.z + dz * f + nz * w]); }
    return { a, b, pts, mid: pts[6] };
  });
  for (const p of paths) map.band(p.pts, 4, { h: 0, s: 'path' }, c => !!c);
  for (const c of [E, ...C]) map.circle(c.x, c.z, c.r, { h: 0, s: 'ground' }, x => !!x);
  // the temple stands on a platform 1.2 m up in the middle of its clearing (a ring of floor keeps it off the bank)
  const TP = C[2], TPH = 1.2, tpR = 7;
  map.circle(TP.x, TP.z, tpR, { h: TPH, s: 'plaza', wall: shade(theme.wall[0], 0.9) }, x => !!x);
  // the spring: a pool in its clearing
  const SP = C[1];
  map.circle(SP.x, SP.z, 2.0, { h: -0.8, s: theme.hazardLiquid ? 'goo' : 'water', depth: 0.8 }, x => !!x);
  const { place, open } = helpers(map);
  const tpStairs = lr.pick([[[0, 1], [0, -1]], [[1, 0], [-1, 0]]]).map(([ux, uz]) => { const e = edgeAlong(map, TP.x, TP.z, ux, uz, TPH) - 0.1; const tx = TP.x + ux * e, tz = TP.z + uz * e; open(tx, tz, 1.4); return { tx, tz, ux: -ux, uz: -uz }; });
  const TW = C[3], TWH = 3.0, twZ = TW.z - 1.5, twFront=2.5;
  map.band([[TW.x,twZ+twFront],[TW.x,twZ+twFront+TWH*RUN+1.5]],4,{h:0,s:'ground'},c=>!!c);
  terrain(stage, map, '森と小道の地形');
  stage.piece('森の入口', 'entrance', k => { gate(k, theme, E.x, E.z + 2.6, 0); k.marker('spawn', [E.x, 0, E.z - 0.5], '森の入口'); }, { label: '森の入口' });
  stage.piece('遺跡の基壇の階段', 'route', k => { for (const s of tpStairs) stairTo(k, theme, s.tx, s.tz, s.ux, s.uz, 0, TPH, { width: 3, color: shade(theme.wall[0], 0.95), rail: false }); }, { label: '遺跡の基壇の階段' });
  let lmTop = 18;
  const temple=theme.landmark==='temple';
  // Keep the temple's incense burner across the stairs, and leave a usable
  // ring around its broad stone base on the 5.8 m platform.
  const lmTurn=Math.abs(tpStairs[0].ux)>.5?(temple?0:Math.PI/2):(temple?Math.PI/2:0);
  stage.piece('森の遺跡の主役', 'landmark', k => k.at(TP.x, TPH, TP.z, lmTurn, kk => { lmTop = TPH + landmark(kk, theme, rng, theme.landmark, ['school', 'manor','temple'].includes(theme.landmark) ? 4 : 5.5).top; }), { label: '森の遺跡の主役' });
  const stone = shade(theme.wall[0], 0.82), moss = shade(theme.grass, 0.8);
  stage.piece('石の輪', 'district', k => {
    const c = C[0];
    for (let t = 0; t < 8; t++) { const a = t / 8 * Math.PI * 2; k.solid([c.x + Math.cos(a) * (c.r - 1.6), 1.3, c.z + Math.sin(a) * (c.r - 1.6)], [0.9, 2.6, 0.6], t % 3 === 1 ? moss : stone, { ry: -a }); }
    k.cyl([c.x, 0.2, c.z], [2.2, 0.4, 2.2], stone, { seg: 14 });
  }, { label: '石の輪' });
  stage.piece('森の泉', 'district', k => {
    for (let t = 0; t < 9; t++) { const a = t / 9 * Math.PI * 2; k.part('rock', [SP.x + Math.cos(a) * 2.9, 0.25, SP.z + Math.sin(a) * 2.9], [0.9, 0.5, 0.8], theme.rock[t % theme.rock.length], { m: 'rock' }); }
    place(k, SP.x - 3.4, 0, SP.z + 3.4, 0.8, kk => bench(kk, theme));
  }, { label: '森の泉' });
  // the ruined tower: a stone shell with a stair up to a deck 3.6 m high
  // the ruined tower: a stone shell open at the front, its deck 3 m up reached by a stair from the front
  stage.piece('崩れた見張り塔', 'district', k => {
    k.at(TW.x, 0, twZ, 0, kk => {
      for (const [x, z, w, d] of [[-2.7, -0.1, 0.5, 5.8], [2.7, -0.1, 0.5, 5.8], [0, -2.75, 5.9, 0.5]]) kk.solid([x, 2.2, z], [w, 4.4, d], stone);
      kk.part('rock', [-1.6, 4.6, -2.2], [1.4, 0.6, 0.7], moss, { m: 'rock' });
      kk.floor([0, TWH - 0.2, -0.1], [4.9, 0.4, 5.2], shade(stone, 1.1));
      kk.at(0, 0, twFront + TWH * RUN, 0, k3 => stairs(k3, { width: 2, rise: TWH, run: TWH * RUN, color: stone, railColor: theme.trim }));
    });
  }, { label: '崩れた見張り塔' });
  stage.piece('崩れた門', 'district', k => {
    const c = C[4], ry = lr.range(0, Math.PI);
    k.at(c.x, 0, c.z, ry, kk => {
      for (const s of [-1, 1]) kk.solid([s * 2.6, 2.1, 0], [1.1, 4.2, 1.1], stone);
      kk.box([-1.2, 4.4, 0], [3.4, 0.7, 1.2], stone, { rz: 0.12 });
      kk.part('rock', [2.2, 0.35, 2.4], [1.4, 0.7, 1.0], stone, { m: 'rock' });
      kk.part('rock', [-1.6, 0.3, -2.6], [1.2, 0.6, 1.2], moss, { m: 'rock' });
    });
  }, { label: '崩れた門' });
  stage.piece('森の中心', 'district', k => {
    const c = C[5];
    k.at(c.x, 0, c.z, 0, kk => tree(kk, theme, rng, theme.tree, 1.7));
    for (const a of [0.6, 2.7, 4.8]) place(k, c.x + Math.cos(a) * 3.4, 0, c.z + Math.sin(a) * 3.4, -a, kk => bench(kk, theme));
  }, { label: '森の中心' });
  stage.piece('小道の灯り', 'dressing', k => {
    for (const p of paths) for (const t of [3, 9]) { const [x, z] = p.pts[t], [x2, z2] = p.pts[t + 1]; const d = Math.hypot(x2 - x, z2 - z) || 1; place(k, x + (z2 - z) / d * 1.5, 0, z - (x2 - x) / d * 1.5, 0, kk => lamp(kk, theme), 0.5); }
  }, { label: '小道の灯り' });
  // the forest: trees on the bank on a jittered grid, thick away from the paths, in six pieces by area
  const onBank = (x, z, r = 1.2) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => { const c = map.get(map.ci(x + dx), map.cj(z + dz)); return c && c.h === BANK; });
  const spots = [];
  for (let z = -24; z <= 24; z += 3.6) for (let x = -34; x <= 34; x += 3.6) {
    const px = x + lr.range(-1.1, 1.1), pz = z + lr.range(-1.1, 1.1);
    if (onBank(px, pz)) spots.push([px, pz]);
  }
  // (2026-11-24, docs chapter 49) a forest that is also a village (「森、村」, contents.village from join.js): the houses
  // of the village on the bank round the entrance, where the trees would stand (the nearest roomy spots, 7 m apart)
  const homes = [];
  if (contents?.village) for (const p of [...spots].sort((a, b) => Math.hypot(a[0] - E.x, a[1] - E.z) - Math.hypot(b[0] - E.x, b[1] - E.z))) {
    if (homes.length >= 6) break;
    if (onBank(p[0], p[1], 3) && homes.every(h => Math.hypot(h[0] - p[0], h[1] - p[1]) >= 7)) homes.push(p);
  }
  if (homes.length) stage.piece('森の村の家並み', 'building', k => {
    for (const [x, z] of homes) k.at(x, BANK, z, Math.atan2(E.x - x, E.z - z), kk => building(kk, theme, rng, { w: 4.4, d: 4.2, floors: rng.pick([1, 2]) }));
  }, { label: '森の村の家並み' });
  for (let q = 0; q < 6; q++) stage.piece(`森の木立${q + 1}`, 'dressing', k => {
    for (const [x, z] of spots) {
      if (homes.some(h => Math.hypot(h[0] - x, h[1] - z) < 3.6)) continue;
      const col = Math.min(2, Math.floor((x + 36) / 24)), row = z < 0 ? 0 : 1;
      if (col + row * 3 !== q) continue;
      if (rng.chance(0.82)) k.at(x, BANK, z, rng.range(0, 6.28), kk => tree(kk, theme, rng, theme.tree, rng.range(0.9, 1.35)));
      else k.part('sphere', [x, BANK + 0.5, z], [rng.range(1.6, 2.4), 1.1, rng.range(1.4, 2.2)], rng.pick(theme.foliage), { m: 'leaf' });
    }
  }, { label: `森の木立${q + 1}` });
  {
    const keep = [[E.x, E.z, 4], ...C.map(c => [c.x, c.z, c.i === 2 ? c.r : 3]), ...tpStairs.map(s => [s.tx - s.ux * 2.2, s.tz - s.uz * 2.2, 2.6]), [TW.x, twZ + 3, 4.2]];
    const town = createTown(stage, map, { keep });
    for (const c of [C[0], C[3], C[4], C[5]]) scatterProps(stage, town, `${{ 0: '石の輪', 3: '見張り塔', 4: '崩れた門', 5: '森の中心' }[c.i]}のまわり`, { x0: c.x - c.r, z0: c.z - c.r, x1: c.x + c.r, z1: c.z + c.r, h: 0, max: 2, gap: 2.2, kinds: ['crates', 'planter'] });
  }
  const tpTarget = [tpStairs[0].tx + tpStairs[0].ux * 0.6, TPH, tpStairs[0].tz + tpStairs[0].uz * 0.6];
  // Close a real stretch of narrow path, outside every clearing. Where two
  // clearings overlap there is no independent passage to close; placing the
  // test's 3.2 m barrier in their middle instead closed the temple's stairs.
  const passages=paths.flatMap((p,n)=>{
    const spots=p.pts.filter(([x,z])=>[E,...C].every(c=>Math.hypot(x-c.x,z-c.z)>c.r+3.5));
    if(!spots.length)return [];
    const q=spots.reduce((a,b)=>Math.hypot(a[0]-p.mid[0],a[1]-p.mid[1])<Math.hypot(b[0]-p.mid[0],b[1]-p.mid[1])?a:b);
    return [{id:`p${n}`,p:[q[0],0,q[1]]}];
  });
  return {
    map,
    anchors: { spawn: [E.x, 0, E.z - 0.5], goal: tpTarget, landmarkTop: [TP.x, lmTop - 0.5, TP.z] },
    districts: [
      { id: 'gate', name: '森の入口', p: [E.x, 0, E.z - 0.5] },
      { id: 'circle', name: '石の輪', p: [C[0].x, 0, C[0].z - 2.6] },
      { id: 'spring', name: '森の泉', p: [SP.x - 4.2, 0, SP.z - 1] },
      { id: 'temple', name: '遺跡の基壇', p: tpTarget },
      { id: 'tower', name: '見張り塔の上', p: [TW.x, TWH, twZ - 0.8] },
      { id: 'gateRuin', name: '崩れた門', p: [C[4].x + 2.6, 0, C[4].z + 3] },
      { id: 'heart', name: '森の中心', p: [C[5].x + 2, 0, C[5].z - 2.4] },
    ],
    bridges: passages,
    loopLabel: '小道',
    variant: { template: tIndex, paths: paths.map(p => Math.round(p.pts[6][0])).join(',') },
    story: `深い森の中の遺跡${homes.length ? `と村（入口のまわりの土手に${homes.length}軒の家並み）` : ''}。森の床は高さ${BANK}mの土手で、木々の間を掘り下げた小道が曲がりくねって続きます。森の入口から小道をたどると、石の輪、森の泉、崩れた門、崩れた見張り塔、森の中心の大木、そして基壇の上の${lmWord(theme)}にたどり着きます。` +
      `小道は輪のようにつながっているので、来た道とは別の道で戻れます。見張り塔の上からは森の向こうの遺跡が見えます。`,
    customChecks: ({ path, at }) => {
      // the way from the entrance to the temple winds round the forest instead of running straight
      const len = path(at([E.x, 0, E.z - 0.5]), at(tpTarget));
      const straight = Math.hypot(E.x - tpTarget[0], E.z - tpTarget[2]);
      const ratio = len ? +(len / straight).toFixed(2) : 0;
      return {
        checks: [{ id: 'winding', ok: ratio >= 1.3, label: '森の小道は曲がりくねり、遺跡まで回り込んで進む', detail: len ? `道のり${Math.round(len)}m・直線${Math.round(straight)}m（${ratio}倍）` : '遺跡へ行けません' }],
        metrics: { winding: ratio },
      };
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 上下に重なる市場の路地
const UPH = 4.2; // the roof streets
export function planStacked(stage, { rng: layoutRng } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = new TileMap(W, D);
  island(map, 9);
  // alleys (on the 2 m grid): two running back to front, one across; the blocks between them are the shops
  const ax1 = lr.pick([-16, -14]), ax2 = lr.pick([6, 8]), az = lr.pick([-4, -2]);
  const AW = 6;
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) if (map.get(i, j)) map.set(i, j, { h: 0, s: 'path' });
  const xs = [[-34, ax1], [ax1 + AW, ax2], [ax2 + AW, 34]], zs = [[-24, az], [az + AW, 22]];
  const walls = lr.shuffle(theme.wall);
  const blocks = [];
  zs.forEach(([z0, z1], r) => xs.forEach(([x0, x1], c) => {
    const b = { id: `b${r}${c}`, r, c, x0, x1, z0, z1, x: (x0 + x1) / 2, z: (z0 + z1) / 2, wall: walls[(r * 3 + c) % walls.length] };
    blocks.push(b);
    map.rect(x0, z0, x1, z1, cell => cell && { h: UPH, s: 'plaza', wall: b.wall }, null);
  }));
  // the front edge stays a street at the bottom: a market square in front of the middle block
  const sq = { x: (ax1 + AW + ax2) / 2, z: 18 };
  map.rect(ax1 + AW, 14, ax2, 24, c => c && { h: 0, s: 'plaza' });
  for (const b of blocks) if (b.r === 1 && b.c === 1) { b.z1 = 14; b.z = (b.z0 + b.z1) / 2; }
  const B = (r, c) => blocks.find(b => b.r === r && b.c === c);
  const { place, open } = helpers(map);
  // upper bridges over the alleys (level), and the stairs from the alleys up onto each block
  const bridges = [];
  const across = (b1, b2, at) => { // b1 left/front of b2; at = position along the alley
    if (b1.r === b2.r) { const x0 = b1.x1, x1 = b2.x0; bridges.push({ a: b1, b: b2, x: (x0 + x1) / 2, z: at, len: x1 - x0 + 2, ry: Math.PI / 2, over: 'x' }); open(x0 - 1, at, 1.8); open(x1 + 1, at, 1.8); }
    else { const z0 = b1.z1, z1 = b2.z0; bridges.push({ a: b1, b: b2, x: at, z: (z0 + z1) / 2, len: z1 - z0 + 2, ry: 0, over: 'z' }); open(at, z0 - 1, 1.8); open(at, z1 + 1, 1.8); }
  };
  across(B(1, 0), B(1, 1), lr.pick([8, 12]));
  across(B(1, 1), B(1, 2), lr.pick([8, 10]));
  across(B(0, 0), B(0, 1), lr.pick([-12, -18]));
  across(B(0, 1), B(0, 2), lr.pick([-10, -16]));
  across(B(0, 0), B(1, 0), lr.pick([-28, -22]));
  across(B(0, 2), B(1, 2), lr.pick([22, 28]));
  // one stair per block, against one of its walls in an alley, rising along the wall to a landing beside the
  // block's edge (where the parapet is open); kept off the bridges, the alley crossings and the square
  const stairsUp = [];
  const run = UPH * RUN, LAND = 2.4;
  for (const b of blocks) {
    const opts = [];
    for (const side of lr.shuffle(['E', 'W'])) for (const dirZ of lr.shuffle([1, -1])) {
      if ((side === 'E' && b.c === 2) || (side === 'W' && b.c === 0)) continue;
      const x = side === 'E' ? b.x1 + 1.2 : b.x0 - 1.2;
      const topZ = dirZ > 0 ? b.z1 - 1 - LAND : b.z0 + 1 + LAND, footZ = topZ - dirZ * run;
      const lo = Math.min(footZ, topZ + dirZ * LAND), hi = Math.max(footZ, topZ + dirZ * LAND);
      if (lo < b.z0 + 0.5 || hi > b.z1 - 0.5) continue;
      if (bridges.some(br => br.over === 'x' && Math.abs(br.x - x) < 5 && br.z > lo - 2.5 && br.z < hi + 2.5)) continue;
      if (stairsUp.some(o => Math.abs(o.x - x) < 3 && o.hi > lo - 2 && o.lo < hi + 2)) continue;
      opts.push({ b, x, side, dirZ, topZ, lo, hi });
    }
    if (opts.length) stairsUp.push(opts[0]);
  }
  for (const s of stairsUp) open(s.side === 'E' ? s.b.x1 - 1 : s.b.x0 + 1, s.topZ + s.dirZ * LAND / 2, 1.8);
  // the lookout: a deck 4.2 m above one front block
  const LK = lr.pick([B(1, 0), B(1, 2)]);
  const lk = { x: LK.x + (LK.c === 0 ? -3 : 3), z: LK.z + 2, h: UPH * 2 };
  terrain(stage, map, '路地と屋根の通りの地形');
  stage.piece('市場の入口', 'entrance', k => { gate(k, theme, sq.x, 23.2, 0); k.marker('spawn', [sq.x, 0, 20.5], '市場の入口'); }, { label: '市場の入口' });
  bridges.forEach((br, n) => stage.piece(`屋根の通りの橋${n + 1}`, 'bridge', k => k.at(br.x, 0, br.z, br.ry, kk => {
    kk.floor([0, UPH - 0.2, 0], [3, 0.4, br.len], theme.wood);
    kk.box([0, UPH - 0.55, 0], [2.6, 0.3, br.len - 0.4], shade(theme.wood, 0.7));
    for (const s of [-1, 1]) kk.at(s * 1.55, UPH, 0, 0, k3 => railing(k3, { length: br.len - 0.2, axis: 'z', color: theme.trim, solid: true, height: 1.0 }));
    // hanging lanterns under the bridge, over the alley
    for (const t of [-1.2, 1.2]) kk.box([0, UPH - 1.1, t], [0.35, 0.5, 0.35], theme.glow, { m: 'glow' });
  }), { label: `屋根の通りの橋${n + 1}（路地の上を渡る）` }));
  stage.piece('屋根の通りへの階段', 'route', k => {
    for (const s of stairsUp) {
      k.at(s.x, 0, s.topZ - s.dirZ * run, s.dirZ > 0 ? Math.PI : 0, kk => stairs(kk, { width: 2.2, rise: UPH, run, color: theme.path, railColor: theme.trim, side: theme.wallDark }));
      // the landing reaches back to the block's wall, so the roof street is one step sideways
      const wx = s.side === 'E' ? s.b.x1 : s.b.x0, lx = (wx + s.x + (s.side === 'E' ? 1.1 : -1.1)) / 2;
      k.floor([lx, UPH - 0.2, s.topZ + s.dirZ * LAND / 2], [Math.abs(s.x - wx) + 1.1, 0.4, LAND], theme.path);
      k.solid([s.x + (s.side === 'E' ? 1.05 : -1.05), UPH / 2, s.topZ + s.dirZ * LAND / 2], [0.3, UPH, LAND], theme.wallDark);
      k.at(s.x + (s.side === 'E' ? 1.05 : -1.05), UPH, s.topZ + s.dirZ * LAND / 2, 0, kk => railing(kk, { length: LAND, axis: 'z', color: theme.trim, solid: true }));
      k.at(s.x, UPH, s.topZ + s.dirZ * (LAND - 0.05), 0, kk => railing(kk, { length: 2.2, axis: 'x', color: theme.trim, solid: true }));
    }
  }, { label: '屋根の通りへの階段' });
  const lkRun = UPH * RUN;
  stage.piece('見晴らし台', 'district', k => {
    k.at(lk.x, UPH, lk.z, 0, kk => {
      kk.floor([0, UPH - 0.2, -2.6], [5, 0.4, 5], theme.wood);
      for (const [x, z] of [[-2.3, -4.9], [2.3, -4.9], [-2.3, -0.3], [2.3, -0.3]]) kk.solid([x, (UPH - 0.4) / 2, z], [0.3, UPH - 0.4, 0.3], shade(theme.wood, 0.7));
      kk.at(0, UPH, -5.05, 0, k3 => railing(k3, { length: 5, axis: 'x', color: theme.trim, solid: true }));
      for (const sx of [-2.55, 2.55]) kk.at(sx, UPH, -2.6, 0, k3 => railing(k3, { length: 5, axis: 'z', color: theme.trim, solid: true }));
      kk.at(0, 0, -0.1 + lkRun, 0, k3 => stairs(k3, { width: 2.2, rise: UPH, run: lkRun, color: theme.wood, railColor: theme.trim }));
      kk.part('pyr', [0, UPH + 2.6, -2.6], [5.4, 1.4, 5.4], theme.roof[0], { ry: Math.PI / 4 });
      for (const [x, z] of [[-2.3, -4.9], [2.3, -4.9], [-2.3, -0.3], [2.3, -0.3]]) kk.box([x, UPH + 1, z], [0.2, 2, 0.2], shade(theme.wood, 0.7));
    });
  }, { label: '見晴らし台' });
  // the landmark on the back middle block
  const LM = B(0, 1);
  let lmTop = 20;
  const lmP = { x: LM.x, z: LM.z - 3 };
  // on a stone plinth, so it shows over the front blocks from the square
  stage.piece('屋根の上の主役', 'landmark', k => {
    k.solid([lmP.x, UPH + 0.8, lmP.z], [9.2, 1.6, 9.2], shade(theme.wall[0], 0.85));
    k.box([lmP.x, UPH + 1.62, lmP.z], [9.4, 0.08, 9.4], theme.trim);
    k.at(lmP.x, UPH + 1.6, lmP.z, 0, kk => { lmTop = UPH + 1.6 + landmark(kk, theme, rng, theme.landmark, 6.5).top; });
  }, { label: '屋根の上の主役' });
  // shop fronts along every block wall at the bottom: doors, windows, awnings and signs (looks only)
  stage.piece('路地の店構え', 'dressing', k => {
    const glass = theme.mood === 'night' ? theme.glow : '#3f5a6e', winM = theme.mood === 'night' ? { m: 'glow' } : undefined;
    for (const b of blocks) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const edge = dx ? (dx > 0 ? b.x1 : b.x0) : (dz > 0 ? b.z1 : b.z0);
      const len = dx ? b.z1 - b.z0 : b.x1 - b.x0;
      if ((dx > 0 && b.c === 2) || (dx < 0 && b.c === 0) || (dz < 0 && b.r === 0)) continue; // outer faces
      const n = Math.floor(len / 4.2);
      for (let t = 0; t < n; t++) {
        const u = -len / 2 + (t + 0.5) * len / n;
        const x = dx ? edge + dx * 0.04 : b.x + u, z = dz ? edge + dz * 0.04 : b.z + u, ry = Math.atan2(dx, dz);
        if (dx && stairsUp.some(s => s.b === b && Math.sign(dx) === (s.side === 'E' ? 1 : -1) && z > s.lo - 1 && z < s.hi + 1)) continue;
        k.at(x, 0, z, ry, kk => {
          const roll = (b.r * 7 + b.c * 3 + t) % 4;
          if (roll === 0 || roll === 2) { kk.box([0, 1.15, 0], [1.4, 2.3, 0.08], shade(theme.wood, 0.75)); kk.box([0, 2.7, 0.5], [2.6, 0.12, 1.1], rng.pick(theme.accent), { rx: 0.25 }); }
          else { kk.box([0, 1.6, 0], [2.2, 1.3, 0.08], glass, winM); kk.box([0, 2.55, 0.1], [2.6, 0.4, 0.12], rng.pick(theme.accent)); }
          kk.box([0, 3.6, 0], [1.2, 0.5, 0.08], shade(b.wall, 0.8));
        });
      }
    }
  }, { label: '路地の店構え' });
  // the market in the alleys: stalls along one side, kept off the stairs and the alley crossings
  stage.piece('路地の市場', 'district', k => {
    const inStair = (x, z) => stairsUp.some(s => Math.abs(x - s.x) < 2.6 && z > s.lo - 2 && z < s.hi + 2);
    for (const axx of [ax1, ax2]) for (let z = -20; z <= 18; z += 4.5) {
      if (Math.abs(z - (az + AW / 2)) < 5.5) continue;
      const x = axx + (z % 9 < 4 ? 1.3 : AW - 1.3);
      if (!inStair(x, z)) place(k, x, 0, z, Math.PI / 2 * (x < axx + AW / 2 ? 1 : -1), kk => marketStall(kk, theme, rng), 1.0);
    }
    for (let x = -30; x <= 30; x += 5) {
      if ([ax1, ax2].some(a => x > a - 3 && x < a + AW + 3)) continue;
      const z = az + (x % 10 < 5 ? 1.3 : AW - 1.3);
      if (!inStair(x, z)) place(k, x, 0, z, z < az + AW / 2 ? 0 : Math.PI, kk => marketStall(kk, theme, rng), 1.0);
    }
    // a string of banners across the cross alley
    for (let x = -30; x <= 30; x += 7) k.at(x, 3.2, az + AW / 2, 0, kk => banner(kk, rng.pick(theme.accent), 1.0));
  }, { label: '路地の市場' });
  // night: the upper street reads by its lit edges and lanterns, the alleys below a shade darker (looks only;
  // daytime scenes are left exactly as they were)
  if (theme.mood === 'night') stage.piece('夜の上の通りの灯り', 'dressing', k => {
    const glow = theme.glow;
    // lantern posts every ~4.5 m along each roof street's edge, just inside the parapet: the outline of every
    // block (and so where the upper street runs) shows from above at night
    const onTop = (x, z) => { for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = map.get(map.ci(x + dx), map.cj(z + dz)); if (!c || c.h !== UPH || c.noRail) return false; } return true; };
    for (const b of blocks) {
      const lines = [[b.x0 + 0.9, b.z0 + 0.9, b.x1 - 0.9, b.z0 + 0.9], [b.x0 + 0.9, b.z1 - 0.9, b.x1 - 0.9, b.z1 - 0.9], [b.x0 + 0.9, b.z0 + 0.9, b.x0 + 0.9, b.z1 - 0.9], [b.x1 - 0.9, b.z0 + 0.9, b.x1 - 0.9, b.z1 - 0.9]];
      for (const [ax, az, bx, bz] of lines) {
        const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 4.5));
        for (let t = 0; t <= n; t++) {
          const x = ax + (bx - ax) * t / n, z = az + (bz - az) * t / n;
          if (!onTop(x, z)) continue;
          k.cyl([x, UPH + 0.9, z], [0.1, 1.8, 0.1], theme.metal);
          k.box([x, UPH + 1.95, z], [0.5, 0.5, 0.5], glow, { m: 'glow' });
        }
      }
    }
    for (const br of bridges) {
      const along = br.over === 'x' ? [br.len - 0.4, 0.08, 0.1] : [0.1, 0.08, br.len - 0.4];
      for (const s2 of [-1, 1]) k.box([br.x + (br.over === 'z' ? s2 * 1.55 : 0), UPH + 1.1, br.z + (br.over === 'x' ? s2 * 1.55 : 0)], along.map(v => (v < 0.2 ? 0.25 : v)), glow, { m: 'glow', shadow: false });
    }
    for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) { const c = map.get(i, j); if (c && c.h === 0 && c.s === 'path') k.box([map.cx(i), 0.012, map.cz(j)], [2.02, 0.02, 2.02], shade(theme.path, 0.55), { shadow: false }); }
  }, { label: '夜の上の通りの灯り' });
  stage.piece('広場の噴水', 'plaza', k => k.at(sq.x, 0, sq.z - 1, 0, kk => { kk.cyl([0, 0.4, 0], [3.2, 0.8, 3.2], theme.trim, { seg: 20 }); kk.cyl([0, 0.72, 0], [2.8, 0.1, 2.8], theme.water, { m: 'water' }); kk.cyl([0, 1.3, 0], [0.5, 1.6, 0.5], theme.trim); kk.collider([0, 0.5, 0], [2.8, 1, 2.8], false); }), { label: '広場の噴水' });
  // houses and gardens on the roof streets (a walkway kept along every bridge and stair landing)
  {
    const keep = [[sq.x, 20.5, 4], [lmP.x, lmP.z, 6.5], [lk.x, lk.z - 2.6, 4.2], [lk.x, lk.z + lkRun / 2, 2.6],
      ...bridges.flatMap(br => br.over === 'x' ? [[br.x - br.len / 2 - 1.5, br.z, 3.2], [br.x + br.len / 2 + 1.5, br.z, 3.2]] : [[br.x, br.z - br.len / 2 - 1.5, 3.2], [br.x, br.z + br.len / 2 + 1.5, 3.2]]),
      ...stairsUp.map(s => [s.side === 'E' ? s.b.x1 - 2 : s.b.x0 + 2, s.topZ + s.dirZ * LAND / 2, 3.4]),
      ...blocks.map(b => [b.x, b.z, 2.6])];
    const town = createTown(stage, map, { keep, views: [{ ax: sq.x, az: 20.5, bx: lmP.x, bz: lmP.z, t: 1, r: 3 }] });
    for (const b of blocks) town.fill(b.x0 + 1, b.z0 + 1, b.x1 - 1, b.z1 - 1, { h: UPH, max: b === LM ? 1 : 3, face: (x, z) => Math.atan2(b.x - x, b.z - z), floors: [1, 2] });
    emitHouses(stage, town, { prefix: '屋根の上の家' });
    scatterProps(stage, town, '屋根の通りの庭', { x0: -32, z0: -22, x1: 32, z1: 20, h: UPH, max: 14, gap: 2.4, kinds: ['planter', 'bench', 'tree', 'crates'] });
  }
  const districts = [
    { id: 'square', name: '市場の入口の広場', p: [sq.x + 4, 0, 20] },
    { id: 'cross', name: '路地の交差点', p: [ax1 + AW / 2, 0, az + AW / 2] },
    ...blocks.map(b => ({ id: b.id, name: `${b.r ? '手前' : '奥'}${['西', '中', '東'][b.c]}の屋根の通り`, p: b === LM ? [lmP.x + 5.6, UPH, lmP.z + 5] : [b.x, UPH, b.z] })),
    { id: 'lookout', name: '見晴らし台', p: [lk.x, UPH * 2, lk.z - 2.6] },
  ];
  return {
    map,
    anchors: { spawn: [sq.x, 0, 20.5], goal: [lmP.x + 5.6, UPH, lmP.z + 5], landmarkTop: [lmP.x, lmTop - 0.5, lmP.z] },
    districts,
    bridges: [...bridges.map((br, n) => ({ id: `br${n}`, p: [br.x, UPH, br.z] })), ...stairsUp.map((s, n) => ({ id: `st${n}`, p: [s.x, UPH / 2, s.topZ - s.dirZ * run / 2] }))],
    loopLabel: '橋と階段',
    variant: { alleys: `${ax1},${ax2},${az}`, lookout: LK.id, stairs: stairsUp.map(s => s.side).join('') },
    story: `上下に重なる市場の路地。下の路地には屋台が並び、店の並ぶ建物の平らな屋根が「上の通り」になっています。上の通りは路地の上を${bridges.length}本の橋で渡り、路地から各ブロックへは階段で上がれます。` +
      `奥の屋根の上には${lmWord(theme)}、手前のブロックの上には見晴らし台があり、路地と屋根の通りを行き来しながら町を回れます。`,
    customChecks: ({ at, nav, search }) => {
      // the upper street really crosses over the alleys: at a bridge's middle there is a reachable spot on the
      // bridge and another one in the alley right below it
      const from = search(at([sq.x, 0, 20.5]));
      const over = bridges.filter(br => { const up = nav.nodeAt(br.x, br.z, UPH, 0.3), down = nav.nearest(br.x, br.z, 0, 1.2, 0.3); return from.reached(up) && from.reached(down); }).length;
      return {
        checks: [{ id: 'stacked', ok: over >= 3, label: '上の通りが下の路地の真上を渡る（重なる所が3か所以上）', detail: `路地の上を渡る橋 ${over}/${bridges.length}本` }],
        metrics: { overpasses: over },
      };
    },
  };
}
