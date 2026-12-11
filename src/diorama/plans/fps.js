// FPS mode: two bases joined by three readable routes — a fast exposed centre around the landmark,
// a high catwalk that sees everything, and a sunken service channel that hides you. Mirror-symmetric
// across x = 0 so neither side is favoured.
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { pickVary } from '../rng.js';
import { stairs, catwalk, building, landmark, lamp, crate, barrel, tree, rockLump, railing, shade, mix, blockBuilding } from '../kit.js';

export const FPS_SIZE = { width: 72, depth: 48 };

export function planFps(stage, { rng: layoutRng, vary = 0 } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  // layout knobs: catwalk height, where the catwalk and the channel connect to the centre, how much cover
  const catH = pickVary(lr, [3.6, 4.2, 4.8], vary);
  const conX = pickVary(lr, [8, 10, 12], vary);
  const exitX = pickVary(lr, [5.5, 9, 13], vary);
  const coverCount = lr.int(5, 7);
  // skeleton knobs (change the tile map itself): how long the sunken channel runs, and which buildings stand in
  // the middle field to make chokepoints between the lanes (mirrored, so both teams meet the same shapes)
  const chanX = pickVary(lr, [22, 22, 18], vary, (vary >> 2) & 1);
  const midfield = pickVary(lr, ['open', 'front', 'back', 'both'], vary);
  const blocks = [];
  if (midfield === 'front' || midfield === 'both') blocks.push({ x0: 14, z0: 3.5, x1: 18, z1: 7, h: 3.2 });
  if (midfield === 'back' || midfield === 'both') blocks.push({ x0: 15, z0: -8, x1: 19, z1: -4.5, h: 3.2 });
  // the catwalk and the channel swap front and back on the 2nd and 3rd press of 「別の配置で作る」 (stage 6); the first build
  // keeps them as before (the backdrop river stays at the back)
  const flip = ((vary >> 1) & 1) === 1;
  const Zc = z => (flip ? -z : z); // mirror the catwalk/channel bands, the backdrop stays at the back
  const catZ = flip ? 13.5 : -13.5, chanZ0 = flip ? -12 : 12, chanZ1 = flip ? -18 : 18;
  const H = { base: 1.2, cat: catH, chan: -1.8, river: -1.6 };
  const map = new TileMap(FPS_SIZE.width, FPS_SIZE.depth);
  const ground = { h: 0, s: 'ground' };
  map.rect(-36, -24, 36, 24, ground);
  // river / liquid strip along the back
  map.rect(-36, -22, 36, -17, { h: H.river, s: theme.hazardLiquid ? 'goo' : 'water', depth: 0.9 });
  // painted centre lanes
  map.rect(-22, -3, 22, 3, { h: 0, s: 'path' });
  map.rect(-22, -9, 22, -7, { h: 0, s: 'path' }, c => c && c.h === 0);
  map.rect(-22, 7, 22, 9, { h: 0, s: 'path' }, c => c && c.h === 0);
  // bases (team coloured floors)
  map.rect(-36, -16, -26, 10, { h: H.base, s: 'team_a' });
  map.rect(26, -16, 36, 10, { h: H.base, s: 'team_b' });
  if (flip) { map.rect(-36, -10, -26, 16, { h: H.base, s: 'team_a' }); map.rect(26, -10, 36, 16, { h: H.base, s: 'team_b' }); map.rect(-36, -16, -26, -10, ground); map.rect(26, -16, 36, -10, ground); }
  // sunken service channel
  map.rect(-chanX, Math.min(chanZ0, chanZ1), chanX, Math.max(chanZ0, chanZ1), { h: H.chan, s: 'metal' });
  // the floor stays floor under the midfield buildings (marked for the text map); each building is its own piece
  for (const b of blocks) for (const s of [-1, 1]) map.rect(Math.min(s * b.x0, s * b.x1), b.z0, Math.max(s * b.x0, s * b.x1), b.z1, c => c && { ...c, h: 0, bld: true });
  const free = (x0, z0, x1, z1) => map.rect(x0, z0, x1, z1, c => c && { ...c, noRail: true });
  // openings where stairs meet a higher edge
  const baseFront = flip ? -10 : 10; // base edge that faces the channel side
  for (const s of [-1, 1]) {
    free(s * 26 - 0.1 * s, -2, s * 24, 2); // base -> centre
    free(s * 26, -2, s * 27.9, 2);
    free(s * chanX, Math.min(chanZ0, chanZ1), s * (chanX + 2), Math.max(chanZ0, chanZ1)); // channel ends
    free(s * exitX - 1.2, Zc(10), s * exitX + 1.2, Zc(12)); // channel mid exits (ground side)
    free(s * 30 - 1.2, baseFront - 2, s * 30 + 1.2, baseFront + 2); // base front stair
    free(s * 26, catZ - 1.6, s * 28, catZ + 1.6); // base -> catwalk stair
  }

  stage.piece('地形と通路', 'terrain', k => {
    emitTerrain(k, map, theme, { baseY: -3.2 });
    emitSkirt(k, map, theme, rng, { baseY: -3.2 });
  }, { label: '地形と3本の通路', env: envOf(theme, 'fps'),
    // the midfield buildings were terrain blocks: keep the terrain's bounds as they were (see stageToObjects)
    keepBounds: blocks.flatMap(b => [-1, 1].map(s => { const c = map.cellBounds(Math.min(s * b.x0, s * b.x1), b.z0, Math.max(s * b.x0, s * b.x1), b.z1); const top = b.h + 0.11; /* the coping strip the wall cells carried */ return { p: [(c.x0 + c.x1) / 2, (top - 3.2) / 2, (c.z0 + c.z1) / 2], s: [c.x1 - c.x0, top + 3.2, c.z1 - c.z0] }; })) });

  // --- backdrop: dam / wall behind the river --------------------------------------------
  const damFalls = isIndustrial(theme) && !theme.hazardLiquid;
  const damMeta = { streamName: '奥の水門' };
  // (2026-11-23, docs chapter 47) a dam with gates only in an industrial world; elsewhere it is a fortress wall with arches
  stage.piece(isIndustrial(theme) ? '奥の水門' : '奥の城壁', 'backdrop', k => backdrop(k, theme, rng, damMeta, damFalls), damMeta);
  if (damFalls) stage.piece('水門の滝と川', 'backdrop', k => damWater(k, theme), { label: '水門の滝と川' });

  // --- bases ---------------------------------------------------------------------------
  const teams = [
    { s: -1, name: '青の拠点', color: theme.teamA, role: 'spawn' },
    { s: 1, name: '黄の拠点', color: theme.teamB, role: 'goal' },
  ];
  for (const t of teams) {
    stage.piece(t.name, 'base', k => {
      const bx = t.s * 32, bz = flip ? 4 : -4;
      k.at(bx, H.base, bz, t.s < 0 ? Math.PI / 2 : -Math.PI / 2, kk => {
        building(kk, theme, rng, { w: 9, d: 6, floors: 2, style: theme.building === 'mediterranean' ? 'stone' : theme.building, accent: t.color, wall: mix(theme.wall[0], t.color, 0.12) });
        kk.box([0, 3.2, 3.05], [8.6, 0.5, 0.1], t.color);
        kk.box([0, 6.2, 3.05], [8.6, 0.25, 0.1], t.color);
        kk.cyl([2.8, 8.4, -1.5], [0.12, 3, 0.12], theme.metal);
        kk.box([3.4, 9.3, -1.5], [1.2, 0.8, 0.05], t.color);
      });
      // spawn / capture pad: coloured outline on the floor
      const px = t.s * 29, pz = flip ? -6 : 6;
      for (const [dx, dz, w, d] of [[0, -2, 5, 0.25], [0, 2, 5, 0.25], [-2.5, 0, 0.25, 4], [2.5, 0, 0.25, 4]]) k.box([px + dx, H.base + 0.02, pz + dz], [w, 0.04, d], t.color, { m: 'glow' });
      k.marker(t.role, [px, H.base, pz], t.role === 'spawn' ? '青の拠点（スタート）' : '黄の拠点（制圧地点）');
      // supply crates and a lamp
      k.at(t.s * 34.5, H.base, flip ? -8 : 8, 0, kk => crate(kk, theme, rng, 1.2));
      k.at(t.s * 34.5, H.base + 1.2, flip ? -8 : 8, 0.3, kk => crate(kk, theme, rng, 0.9));
      k.at(t.s * 33, H.base, flip ? -8.5 : 8.5, 0, kk => barrel(kk, theme, rng));
      k.at(t.s * 27.2, H.base, flip ? 9 : -9, 0, kk => lamp(kk, theme, theme.lamp === 'wall' ? 'post' : theme.lamp));
      // stairs: base -> centre lane, base -> channel side ground, base -> catwalk
      k.at(t.s * 26, 0, 0, t.s < 0 ? Math.PI / 2 : -Math.PI / 2, kk => { kk.push(0, 0, 1.9); stairs(kk, { width: 4, rise: H.base, run: 1.9, color: theme.path, nosing: theme.trim }); kk.pop(); });
      k.at(t.s * 30, 0, baseFront + (flip ? -1.9 : 1.9), flip ? Math.PI : 0, kk => stairs(kk, { width: 2.4, rise: H.base, run: 1.9, color: theme.path, nosing: theme.trim }));
      // catwalk access: rises from base level toward the centre
      k.at(t.s * 26, H.base, catZ, t.s < 0 ? -Math.PI / 2 : Math.PI / 2, kk => { stairs(kk, { width: 2.8, rise: H.cat - H.base, run: 4.4, color: shade(theme.metal, 1.3), railColor: theme.trim, nosing: theme.trim }); kk.solid([0, -H.base / 2, -2.2], [2.8, H.base, 4.4], theme.wall[1]); });
    }, { label: t.name });
  }

  // --- high route: catwalk --------------------------------------------------------------
  stage.piece('高架通路', 'route-high', k => {
    k.at(0, 0, catZ, 0, kk => catwalk(kk, theme, { len: 43.6, width: 3, h: H.cat, color: shade(theme.metal, 1.3), rail: theme.trim, gaps: [{ side: flip ? -1 : 1, x: -conX, w: 2.8 }, { side: flip ? -1 : 1, x: conX, w: 2.8 }] }));
    // connectors down to the centre (create loops between routes)
    const conRun = H.cat * 1.4;
    for (const s of [-1, 1]) k.at(s * conX, 0, catZ + (flip ? -1.5 - conRun : 1.5 + conRun), flip ? Math.PI : 0, kk => stairs(kk, { width: 2.4, rise: H.cat, run: conRun, color: shade(theme.metal, 1.3), railColor: theme.trim, nosing: theme.trim }));
    // lookout boxes on the catwalk
    for (const s of [-1, 1]) k.at(s * (conX > 9 ? 4 : 15), H.cat, catZ + (flip ? 1.1 : -1.1), 0, kk => kk.solid([0, 0.5, 0], [1.6, 1, 0.5], theme.wall[0]));
  }, { label: '高架通路（見渡しやすい）' });
  // (round 2 of widening, 2026-11-17) on the sea floor the catwalk runs through a glass tunnel between the domes (looks
  // only: no colliders, the walk and the sightlines are those of the catwalk)
  if (theme.id === 'undersea') stage.piece('ガラスのトンネル', 'dressing', k => {
    // glass walls and roof on a metal frame every 3 m (a box section reads clearly from above and from the deck)
    const y0 = H.cat, Hh = 2.6, half = 1.75, frame = shade(theme.metal, 1.2);
    for (let x = -21; x <= 21; x += 3) { for (const z of [-half, half]) k.box([x, y0 + Hh / 2, catZ + z], [0.18, Hh, 0.18], frame, { shadow: false }); k.box([x, y0 + Hh, catZ], [0.18, 0.18, 2 * half + 0.2], frame, { shadow: false }); }
    for (const z of [-half, half]) k.box([0, y0 + 0.4 + (Hh - 0.4) / 2, catZ + z], [42, Hh - 0.4, 0.06], '#9fe4ff', { m: 'glass', shadow: false });
    k.box([0, y0 + Hh + 0.02, catZ], [42, 0.06, 2 * half], '#9fe4ff', { m: 'glass', shadow: false });
    k.tags?.add('glass_tunnel'); k.tags?.add('corridor');
  }, { label: 'ガラスのトンネル（高架通路）' });

  // --- low route: service channel -----------------------------------------------------------
  stage.piece('整備通路', 'route-low', k => {
    const cz = (chanZ0 + chanZ1) / 2;
    for (const s of [-1, 1]) {
      // end stairs up to the ground near the bases
      k.at(s * (chanX - 2.7), H.chan, cz, s < 0 ? Math.PI / 2 : -Math.PI / 2, kk => stairs(kk, { width: 4, rise: -H.chan, run: 2.7, color: theme.path, nosing: theme.trim }));
      // mid exits up to the centre lane
      k.at(s * exitX, H.chan, Zc(14.7), flip ? Math.PI : 0, kk => stairs(kk, { width: 2.4, rise: -H.chan, run: 2.7, color: theme.path, nosing: theme.trim }));
    }
    // staggered half-walls inside the channel: cover while moving
    for (const [x, dz] of [[-(chanX - 6), -1.2], [-exitX - 3.6, 1.2], [exitX + 3.6, -1.2], [chanX - 6, 1.2]].filter(([x]) => Math.abs(Math.abs(x) - exitX) > 2.6 && Math.abs(x) < chanX - 5)) {
      k.solid([x, H.chan + 0.55, cz + dz * (flip ? -1 : 1)], [3.2, 1.1, 0.7], theme.wall[1]);
      k.box([x, H.chan + 1.13, cz + dz * (flip ? -1 : 1)], [3.3, 0.08, 0.8], theme.trim);
    }
    // pipes along the outer wall and lamps
    const wallZ = flip ? -17.6 : 17.6;
    k.cyl([0, H.chan + 1.2, wallZ], [0.7, chanX * 2, 0.7], theme.metal, { rz: Math.PI / 2 });
    for (let x = -(chanX - 2); x <= chanX - 2; x += 8) k.at(x, H.chan + 1.6, wallZ - (flip ? -0.2 : 0.2), 0, kk => lamp(kk, theme, 'wall'));
  }, { label: '整備通路（身を隠しやすい）' });

  // --- centre: landmark and cover -------------------------------------------------------------
  stage.piece('中央の主役', 'landmark', k => {
    k.at(0, 0, flip ? 1 : -1, 0, kk => landmark(kk, theme, rng, theme.landmark === 'clocktower' ? 'turbine' : theme.landmark, 8));
  }, { label: '中央の主役（目印）' });

  // cover: candidate spots kept clear of stairs, the landmark, pipes and lamps; mirrored to both halves. Each
  // block is its own piece, so it can be picked, moved, duplicated or rebuilt on its own.
  const reserved = [
    [conX - 2, -12.5, conX + 2, -4.2], [exitX - 2, 9, exitX + 2, 12], [-7, -5.5, 7, 3], [4.8, -18, 7.2, -9.6], [22.5, -3, 26.5, 3], [20.5, -7, 22.5, 7],
    ...blocks.map(b => [b.x0, b.z0, b.x1, b.z1]),
  ];
  const clear = (x, z) => reserved.every(([x0, z0, x1, z1]) => !(Math.abs(x) > x0 - 1.4 && Math.abs(x) < x1 + 1.4 && z > z0 - 1.4 && z < z1 + 1.4));
  const coverSpots = lr.shuffle([[17, -4.8], [12, 4.8], [3, -9.5], [15.5, 0.2], [8, 9.6], [19, 7.5], [6, 5.5], [13, -9], [9, -4.5], [18.5, -9.5]]).filter(([x, z]) => clear(x, z)).slice(0, coverCount);
  coverSpots.forEach(([x, z], i) => {
    // both halves share one kind and turn (fairness); the pair is drawn from the stage stream once
    const kind = lr.int(0, 2), turn = lr.chance(0.5) ? Math.PI / 2 : 0;
    for (const s of [-1, 1]) stage.piece(`遮蔽物 ${s < 0 ? '西' : '東'}${i + 1}`, 'cover', k => {
      k.at(s * x, 0, Zc(z), turn, kk => coverBlock(kk, theme, stage.rng, kind));
    }, { label: `遮蔽物（${s < 0 ? '西' : '東'}${i + 1}）` });
  });

  stage.piece('中央の路面と植栽', 'dressing', k => {
    // lane edging around the centre landmark and drain grates in the lanes
    for (const [x, z, w, d] of [[0, -6.2, 16, 0.18], [0, 4.2, 16, 0.18], [-8, -1, 0.18, 10.4], [8, -1, 0.18, 10.4]]) k.box([x, 0.02, Zc(z)], [w, 0.03, d], theme.trim, { m: 'glow' });
    for (const s of [-1, 1]) for (const x of [6, 14]) k.box([s * x, 0.015, Zc(8)], [1.6, 0.02, 0.9], shade(theme.metal, 0.8));
    // lane paint
    for (const s of [-1, 1]) for (let x = 4; x < 21; x += 3) {
      k.box([s * x, 0.02, 0], [1.6, 0.03, 0.22], theme.trim, { m: 'glow' });
    }
    // shrubs and small rocks along the outer margins
    for (let i = 0; i < 6; i++) {
      const s = i % 2 ? -1 : 1;
      k.at(s * rng.range(23, 25), 0, Zc(rng.range(19, 22)), 0, kk => tree(kk, theme, rng, 'shrub', 0.8));
    }
  }, { label: '中央の路面と植栽' });

  // midfield buildings, one piece each: body (its flat top is walkable like the block it replaces), windows, roof
  blocks.forEach((b, i) => {
    for (const s of [-1, 1]) stage.piece(`中間の建物 ${s < 0 ? '西' : '東'}${i + 1}`, 'building', k => {
      const c = map.cellBounds(Math.min(s * b.x0, s * b.x1), b.z0, Math.max(s * b.x0, s * b.x1), b.z1);
      k.at((c.x0 + c.x1) / 2, 0, (c.z0 + c.z1) / 2, 0, kk => blockBuilding(kk, theme, stage.rng, { w: c.x1 - c.x0, d: c.z1 - c.z0, h: b.h, color: theme.wall[1] }));
    }, { label: `中間の建物（${s < 0 ? '西' : '東'}${i + 1}・回り込みの角）`, snapCenter: 0.25 });
  });

  stage.piece('照明と装飾', 'dressing', k => {
    for (const s of [-1, 1]) for (const z of [-6, 6]) k.at(s * 21.5, 0, Zc(z), 0, kk => lamp(kk, theme, theme.lamp === 'wall' ? 'post' : theme.lamp));
    for (const s of [-1, 1]) k.at(s * 12, 0, Zc(-17.6 + (flip ? 0 : 0)), 0, kk => crate(kk, theme, rng, 1));
    // pipes from backdrop to the landmark (industrial look; others get banners)
    if (theme.building === 'bunker' || theme.building === 'scifi') {
      for (const s of [-1, 1]) {
        k.cyl([s * 6, 1.4, -16], [1.1, 11.6, 1.1], theme.metal, { rx: Math.PI / 2 });
        k.collider([s * 6, 1.4, -16], [1.1, 1.1, 11.6], false);
        k.cyl([s * 6, 1.4, -10.2], [1.4, 0.3, 1.4], shade(theme.metal, 0.7), { rx: Math.PI / 2 });
      }
    }
  }, { label: '照明と装飾' });

  return {
    map,
    anchors: {
      spawn: [-29, H.base, flip ? -6 : 6],
      goal: [29, H.base, flip ? -6 : 6],
      landmarkTop: [0, 10, flip ? 1 : -1],
    },
    routes: [
      { id: 'high', name: '高架通路', test: (x, y, z) => Math.abs(z - catZ) < 2.2 && y > 3 },
      { id: 'center', name: '中央（タービン脇）', test: (x, y, z) => y > -0.5 && y < 3 && Math.abs(z) < 11 },
      { id: 'low', name: '一段低い整備通路', test: (x, y, z) => y < 0.1 && Math.abs(z - (chanZ0 + chanZ1) / 2) < 3.1 },
    ],
    neutral: (x) => Math.abs(x) >= 22,
    story: fpsStory(theme, flip) + (blocks.length ? `中間には${midfield === 'both' ? '前後2組' : midfield === 'front' ? '手前寄りに1組' : '奥寄りに1組'}の建物があり、角で待ち伏せや回り込みが生まれます。` : '') + (chanX < 22 ? '整備通路は短めで、拠点の手前で地上に上がります。' : ''),
    variant: { chanX, midfield },
    districts: [
      { id: 'base_a', name: '青の拠点', p: [-29, H.base, flip ? -6 : 6] },
      { id: 'base_b', name: '黄の拠点', p: [29, H.base, flip ? -6 : 6] },
      { id: 'center', name: '中央', p: [0, 0, flip ? -6 : 6] },
      { id: 'high', name: '高架通路', p: [0, H.cat, catZ] },
      { id: 'low', name: '整備通路', p: [0, H.chan, (chanZ0 + chanZ1) / 2] },
    ],
  };
}

function coverBlock(k, theme, rng, kind = rng.int(0, 2)) {
  if (kind === 0) { // jersey barrier
    k.solid([0, 0.55, 0], [2.4, 1.1, 0.8], theme.wall[0]);
    k.box([0, 0.6, 0.41], [2.2, 0.25, 0.04], theme.trim);
    k.box([0, 1.12, 0], [2.4, 0.06, 0.6], shade(theme.wall[0], 1.1));
  } else if (kind === 1) { // crate stack
    k.at(0, 0, 0, 0, kk => crate(kk, theme, rng, 1.3));
    k.at(1.2, 0, 0.2, 0.2, kk => crate(kk, theme, rng, 1.1));
    k.at(0.3, 1.3, 0, 0.4, kk => crate(kk, theme, rng, 0.9));
  } else { // concrete block with stripes
    k.solid([0, 0.75, 0], [1.6, 1.5, 1.6], theme.wall[1]);
    for (const y of [0.4, 1.1]) k.box([0, y, 0], [1.64, 0.18, 1.64], theme.trim);
  }
}

// centres of the dam's three gates
const GATES = [-15, -3, 9];
const isIndustrial = theme => theme.building === 'bunker' || theme.landmark === 'turbine';

// Water from the dam: a cascade out of each gate down to the river (sheet, white streaks, foam and spray), the
// current on the river, and the river pouring off the island's left end. Looks only: no colliders, so routes
// and sightlines are exactly those of the stage without it.
function damWater(k, theme) {
  const water = theme.water, foam = theme.foam, o = { shadow: false };
  // the upper stage of the dam behind the wall (off the island's floor): a body with piers between the bays and
  // gate housings on top, holding back the reservoir; the water pours over its face into each gate's cascade
  const wallC = theme.wall[1];
  k.box([-3, 7.0, -25.7], [38, 3.6, 3.4], shade(wallC, 0.95));
  k.box([-3, 8.75, -27.2], [38, 0.25, 2.6], water, { ...o, m: 'water' });
  for (const x of [-20, ...GATES.flatMap(g => [g - 2.6, g + 2.6]).filter((v, i, a) => a.indexOf(v) === i), 14]) {
    k.box([x, 7.6, -24.2], [1.2, 4.8, 4.4], shade(wallC, 1.08));
    k.box([x, 10.1, -24.2], [1.5, 0.3, 4.7], theme.trim);
  }
  for (const cx of GATES) {
    // gate housing raised above the bay, with stripes
    k.box([cx, 10.6, -24.6], [4.2, 1.6, 2.2], theme.trim);
    for (const y of [10.1, 10.6, 11.1]) k.box([cx, y, -23.45], [4.2, 0.12, 0.1], shade(theme.trim, 0.7));
    // water over the crest and down the sloping face to the gate below
    k.box([cx, 8.85, -24.2], [3.9, 0.2, 1.4], water, { ...o, m: 'falls' });
    k.box([cx, 6.9, -22.75], [3.9, 0.3, 4.6], water, { ...o, m: 'falls', rx: -0.95 });
    for (let i = 0; i < 5; i++) k.box([cx - 1.4 + i * 0.7, 6.95, -22.6], [0.16, 0.06, 4.2], foam, { ...o, m: 'foam', rx: -0.95 });
    k.box([cx, 8.95, -23.55], [3.95, 0.14, 0.26], foam, { ...o, m: 'foam' });
  }
  for (const cx of GATES) {
    k.box([cx, 2.75, -20.65], [3.8, 0.3, 1.1], water, { ...o, m: 'falls', rx: 0.45 });
    k.box([cx, 0.6, -19.95], [3.8, 4.3, 0.45], water, { ...o, m: 'falls', rx: -0.1 });
    for (let i = 0; i < 6; i++) {
      const len = i % 2 ? 3.2 : 4.1;
      k.box([cx - 1.6 + i * 0.64, 0.75 - (4.1 - len) / 2, -19.68], [0.16, len, 0.06], foam, { ...o, m: 'foam', rx: -0.1 });
    }
    k.box([cx, 2.62, -20.25], [3.9, 0.18, 0.3], foam, { ...o, m: 'foam' });
    k.part('sphere', [cx, -1.3, -19.1], [5.4, 1.4, 2.8], foam, { ...o, m: 'foam' });
    for (const [dx, dy, dz, r] of [[-1.7, -0.6, -18.4, 1.3], [1.6, -0.7, -18.5, 1.1], [0.2, -0.3, -18.0, 0.9]]) k.part('sphere', [cx + dx, dy, dz], [r * 1.3, r, r], foam, { ...o, m: 'foam' });
  }
  // current: thin white lines drifting along the river towards the left end
  for (let i = 0; i < 14; i++) {
    const x = -33 + i * 5 + (i % 3) * 0.9, z = -18.2 - ((i * 7) % 4) * 0.85;
    if (GATES.some(g => Math.abs(g - x) < 3.2)) continue;
    k.box([x, -1.56, z], [2.6 - (i % 3) * 0.6, 0.04, 0.14], foam, { ...o, m: 'foam' });
  }
  // the river leaves the island at the left end: it runs out over the lip and falls far into the clouds
  k.box([-36.9, -1.55, -19.5], [2.2, 0.3, 5], water, { ...o, m: 'water' });
  k.box([-38.0, -1.75, -19.5], [0.5, 0.5, 5.2], foam, { ...o, m: 'foam' });
  k.box([-38.4, -9.4, -19.5], [0.6, 15.4, 5], water, { ...o, m: 'falls', rz: -0.05 });
  for (let i = 0; i < 7; i++) k.box([-38.75, -8.6 - (i % 2) * 1.4, -21.9 + i * 0.8], [0.08, 13.5 - (i % 3) * 2.2, 0.2], foam, { ...o, m: 'foam', rz: -0.05 });
  for (const [dx, dy, dz, r] of [[0, -17.2, 0, 3.4], [-1.8, -16.6, -2.2, 2.2], [-1.2, -16.4, 2.4, 2.0], [1.4, -16.8, 1.5, 1.8]]) k.part('sphere', [-38.8 + dx, dy, -19.5 + dz], [r * 1.5, r * 0.7, r * 1.5], foam, { ...o, m: 'foam' });
}

function backdrop(k, theme, rng, meta = {}, openMouth = false) {
  const industrial = isIndustrial(theme);
  const wallC = industrial ? theme.wall[1] : theme.wallDark;
  // footing and the wall itself
  k.solid([0, 2.6, -23], [72, 5.2, 2], wallC);
  k.box([0, 5.4, -23], [72.4, 0.4, 2.4], shade(wallC, 0.85));
  for (let x = -33; x <= 33; x += 6) k.solid([x, 3.4, -21.6], [1.6, 6.8, 1.4], shade(wallC, 1.05));
  if (industrial) {
    // three gates; the water spilling from them is its own piece ('水門の滝と川')
    for (const gx of GATES) {
      k.box([gx, 3.7, -21.4], [4.2, 2.2, 0.5], theme.trim);
      for (let i = 0; i < 3; i++) k.box([gx, 3.0 + i * 0.55, -21.1], [4.2, 0.1, 0.2], shade(theme.trim, 0.7));
    }
    // railing walkway on top and big pipes
    k.at(0, 5.6, -23, 0, kk => railing(kk, { length: 72, color: theme.trim }));
    for (const s of [-1, 1]) {
      k.cyl([22 * s, 4, -21], [2, 8, 2], theme.metal, { rz: 0 });
      k.cyl([22 * s, 7.8, -19.4], [2, 3.4, 2], theme.metal, { rx: Math.PI / 2 });
    }
  } else {
    // arches and banners on a fortress-like wall
    for (let x = -30; x <= 30; x += 6) {
      k.part('arch', [x + 3, 2.2, -21.9], [4.4, 4.4, 0.4], shade(wallC, 0.75));
      k.box([x + 3, 4.4, -21.85], [1, 1.4, 0.06], rng.pick(theme.accent));
    }
    for (let x = -35; x <= 35; x += 2.5) k.box([x, 6.0, -23.5], [1.2, 0.9, 1], wallC);
  }
  // rocks at both ends of the river
  // canyon walls rise behind both ends of the dam and frame it (stepped strata, outside the play space)
  for (const s of [-1, 1]) {
    if (s < 0 && openMouth) {
      // the river leaves the island here ('水門の滝と川'): no rock over its mouth. The same random draws are used,
      // and the piece keeps the bounds the rock gave it, so every stored position stays as it was.
      rng.pick(theme.rock);
      const ry = rng.range(0, Math.PI), c = Math.abs(Math.cos(ry)), sn = Math.abs(Math.sin(ry));
      meta.keepBounds = [{ p: [s * 35.5, -3.2 + 3.5, -19.5], s: [3 * c + 5 * sn, 7, 3 * sn + 5 * c] }];
    } else k.at(s * 35.5, -3.2, -19.5, 0, kk => rockLump(kk, theme, rng, 3, 7, 5, { collide: false }));
    let y = -3.2, w = 6.5;
    for (let i = 0; i < 4; i++) {
      const h = rng.range(2.6, 3.6);
      k.at(s * (36.5 + i * 0.4), y, -24 - i * 0.5, 0, kk => rockLump(kk, theme, rng, w, h, 5.5, { collide: false }));
      y += h - 0.3; w *= rng.range(0.78, 0.92);
    }
  }
}

function envOf(theme, mode) {
  return { mode, theme: theme.id, sky: theme.sky, light: theme.light, lampBoost: theme.lampBoost, glow: theme.glow };
}
export { envOf };

function fpsStory(theme, flip) {
  const highSide = flip ? '手前' : '奥';
  const lowSide = flip ? '奥' : '手前';
  return `左の青い拠点と右の黄色い拠点を、中央の主役脇・${highSide}側の高架通路・${lowSide}側の一段低い整備通路の3ルートで結びます。` +
    '中央は早く進める一方で接敵しやすく、高架は見渡しやすく、低い通路は身を隠して進みやすい。' +
    '高架と中央、整備通路と中央は途中の階段でつながり、ルートを切り替えて回り込めます。左右対称なので、どちらの拠点も不利になりません。';
}
