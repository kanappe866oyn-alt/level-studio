// Round 3 of widening (2026-11-17, docs chapter 42): 客船の甲板と船室の撃ち合い — an FPS map on a liner at sea.
// The ship lies along x in deep water; the two teams start on the open decks at the bow and the stern. Between them the
// superstructure (cabins) splits the way four ways: the north promenade deck, the south promenade deck, the corridor
// through the cabins (closed, short sightlines) and the sun deck on the cabin roof (high, open, reached by a stair on
// each promenade). Point-symmetric about the centre (the west half is built and turned half a turn), so neither team is
// favoured. Funnels on the sun deck, lifeboats and deck chairs along the promenades are the cover.
import { TileMap } from '../terrain.js';
import { stairs, crate, barrel, shade, lamp } from '../kit.js';
import { terrainPiece, spawnPiece, lowWall } from './fpsMore.js';

const W = 72, D = 52, TEAMS = ['西チーム', '東チーム'];
const RUN = 0.4 / 0.3;
const SX = 13, SZ = 4.4, CZ = 1.3, ROOF = 3.2; // superstructure half-length / half-width, corridor half-width, roof top
const sW = [-29, 0, 0], sE = [29, 0, 0];
// the deck's half-width at x: 10 m amidships, narrowing to a rounded bow / stern from |x| = 22
const halfW = x => (Math.abs(x) <= 22 ? 10 : Math.max(3.6, 10 * Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - 22) / 13) ** 2))));

function pair(stage, name, kind, fn, label = name) {
  stage.piece(`${name}（西）`, kind, k => k.at(0, 0, 0, 0, fn), { label: `${label}（西）` });
  stage.piece(`${name}（東）`, kind, k => k.at(0, 0, 0, Math.PI, fn), { label: `${label}（東）` });
}

export function planLiner(stage, { rng: layoutRng } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  const map = new TileMap(W, D);
  const liquid = theme.hazardLiquid ? 'goo' : 'water';
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const x = map.cx(i), z = map.cz(j);
    map.set(i, j, Math.abs(x) <= 34 && Math.abs(z) <= halfW(x) ? { h: 0, s: Math.abs(x) <= SX + 1 && Math.abs(z) <= SZ + 1 ? 'plaza' : 'path', railColor: '#f4f4f0' } : { h: -1.0, s: liquid, depth: 0.8 });
  }
  const white = '#f2f2ee', hull = theme.id === 'haunted' ? '#2a2a34' : '#1f3a5e', red = theme.accent?.[0] || '#c8382a';
  const chairX = lr.pick([-23, -24]), boatX = lr.pick([-16.5, -17.5]);
  terrainPiece(stage, map, '客船の甲板と海の地形');
  spawnPiece(stage, '西チームの出撃地点', sW, theme.teamA, true);
  spawnPiece(stage, '東チームの出撃地点', sE, theme.teamB, false);
  // the hull: a dark band with a white line along the deck edge, down to the sea (looks only)
  stage.piece('客船の船体', 'dressing', k => {
    for (let x = -34; x < 34; x += 2) for (const s of [-1, 1]) {
      const z = s * (halfW(x + 1) + 0.35);
      k.box([x + 1, -0.6, z], [2.05, 1.3, 0.5], hull, { shadow: false });
      k.box([x + 1, 0.12, z], [2.05, 0.18, 0.55], white, { shadow: false });
    }
    for (const s of [-1, 1]) k.box([s * 34.6, -0.6, 0], [0.6, 1.3, 7.4], hull, { shadow: false });
    k.tags?.add('liner'); k.tags?.add('ship');
  }, { label: '客船の船体' });
  // the superstructure: cabins on both sides of the corridor, the roof is the sun deck
  pair(stage, '船室', 'building', k => {
    // the west half's cabins on both sides of the corridor (the east half is the same turned)
    for (const s of [1, -1]) {
      k.solid([-SX / 2, 1.5, s * (CZ + SZ) / 2], [SX, 3.0, SZ - CZ], white);
      for (let i = 0; i < 5; i++) k.box([-SX + 1.3 + i * 2.6, 1.8, s * (SZ + 0.02)], [1.2, 0.9, 0.06], theme.mood === 'night' ? theme.glow : '#2f4a6a', theme.mood === 'night' ? { m: 'glow' } : undefined);
      for (let i = 0; i < 5; i++) k.box([-SX + 1.3 + i * 2.6, 1.1, s * (CZ - 0.02)], [0.9, 2.1, 0.06], shade(theme.wood || '#7a5034', 0.8));
      k.box([-SX / 2, 3.0 - 0.15, s * (SZ + 0.1)], [SX, 0.3, 0.2], red);
    }
  }, '船室（廊下の両側）');
  pair(stage, '日光甲板', 'route-high', k => {
    // the roof of the cabins and the corridor (the corridor's ceiling), and the stair up from the north promenade
    k.floor([-SX / 2, ROOF - 0.2, 0], [SX, 0.4, 2 * SZ], shade(theme.wood || '#b08a5a', 1.15));
    const run = ROOF * RUN, x0 = -SX + 1.2;
    k.at(x0, 0, SZ + 1.15, -Math.PI / 2, kk => stairs(kk, { width: 2.2, rise: ROOF, run, color: shade(theme.metal, 1.3), railColor: theme.trim }));
    // a landing at the top that overlaps the stair's last step and the roof's edge (the step onto the roof is level)
    k.floor([x0 + run + 0.7, ROOF - 0.2, SZ + 0.9], [1.6, 0.4, 2.6], shade(theme.metal, 1.3));
    // a funnel on the sun deck (cover up there)
    k.cyl([-6, ROOF + 2.6, 0], [2.4, 5.2, 2.4], red, { seg: 14 });
    k.cyl([-6, ROOF + 5.0, 0], [2.5, 0.6, 2.5], '#1a1a1a', { seg: 14 });
    k.collider([-6, ROOF + 2.6, 0], [2.0, 5.2, 2.0], false);
    k.box([-10.5, ROOF + 0.5, -2.6], [2.2, 1.0, 0.6], theme.wall[1] || white);
    k.collider([-10.5, ROOF + 0.5, -2.6], [2.2, 1.0, 0.6], false);
  }, '日光甲板（船室の屋上）');
  pair(stage, '遊歩甲板の物陰', 'cover', k => {
    // lifeboats on the rail side of each promenade, deck chairs, a low wall at the corridor door
    for (const s of [1, -1]) {
      k.at(boatX, 0, s * 8.4, 0, kk => { kk.box([0, 0.9, 0], [4.4, 1.0, 1.6], '#f4a030'); kk.box([0, 1.45, 0], [4.0, 0.12, 1.3], white); kk.collider([0, 0.75, 0], [4.4, 1.5, 1.6], false); kk.box([0, 0.2, 0], [0.3, 0.4, 0.3], theme.metal); });
      k.at(chairX, 0, s * 5.0, 0, kk => { for (let i = 0; i < 3; i++) kk.solid([i * 1.4, 0.3, 0], [0.8, 0.6, 1.8], '#e8d8b0'); });
    }
    k.at(-SX - 2.6, 0, 3.0, Math.PI / 2, kk => lowWall(kk, theme, 2.0, white));
    k.at(-24, 0, -3.5, 0, kk => { crate(kk, theme, rng, 1.1); kk.at(1.2, 0, 0.3, 0.3, k3 => crate(k3, theme, rng, 0.9)); });
    k.at(-24, 0, 4.2, 0, kk => barrel(kk, theme, rng));
  }, '遊歩甲板の物陰（救命ボート・デッキチェア）');
  pair(stage, '船首と船尾の飾り', 'dressing', k => {
    k.cyl([-31, 4.5, 0], [0.3, 9, 0.3], white, { seg: 8 });
    k.box([-31, 8.6, 0], [0.12, 0.12, 6], white);
    k.box([-30.4, 8.4, 0], [1.2, 0.8, 0.04], red);
    for (const s of [1, -1]) k.at(-SX - 1.2, 0, s * 9.2, 0, kk => lamp(kk, theme));
  }, '船首と船尾（マスト）');
  const inX = x => Math.abs(x) < SX;
  // the stair up to the sun deck from each promenade (the west one on the north side, the east one turned to the south)
  const stairZone = (x, z) => (x < -5 && z > SZ - 1.5 && z < SZ + 3) || (x > 5 && z < -SZ + 1.5 && z > -SZ - 3);
  return {
    map,
    anchors: { spawn: sW, goal: sE, defender: [sE[0] + 1, 0, sE[2]] },
    districts: [
      { id: 'west', name: '西チームの出撃地点', p: sW },
      { id: 'east', name: '東チームの出撃地点', p: sE },
      { id: 'center', name: '船室の廊下（中央）', p: [0, 0, 0] },
      { id: 'north', name: '北の遊歩甲板', p: [0, 0, 7] },
      { id: 'south', name: '南の遊歩甲板', p: [0, 0, -7] },
      { id: 'sun', name: '日光甲板', p: [-2, ROOF, 2] },
    ],
    routes: [
      { id: 'north', name: '北の遊歩甲板', test: (x, y, z) => inX(x) && z > SZ && y < 2 },
      { id: 'corridor', name: '船室の廊下', test: (x, y, z) => inX(x) && Math.abs(z) < CZ + 0.3 && y < 2.5 },
      { id: 'south', name: '南の遊歩甲板', test: (x, y, z) => inX(x) && z < -SZ && y < 2 },
      { id: 'sun', name: '日光甲板', test: (x, y, z) => inX(x) && (y > 2.5 || stairZone(x, z)) },
    ],
    neutral: x => Math.abs(x) > SX - 0.5,
    minLevels: 2,
    tactical: { type: 'liner', typeName: '客船の甲板と船室', teams: TEAMS, crossings: 4 },
    variant: { chairs: chairX, boats: boatX },
    story: '客船の甲板と船室の撃ち合い：海に浮かぶ大きな客船の、船首と船尾の甲板から2チームが出撃します。船の真ん中の船室で道は4本に分かれます。' +
      '北と南の遊歩甲板（救命ボートとデッキチェアの陰）、船室の間のまっすぐな廊下（狭く近距離）、そして階段で上がる船室の屋上の日光甲板（煙突の陰、見晴らしがよい）です。',
    customChecks: ({ at, search }) => {
      const shut = search(at(sW), { blockedNodes: n => Math.abs(n.x) < SX && (n.y > 2.5 || Math.abs(n.z) < CZ + 0.3 || Math.abs(n.z) > SZ) });
      const cut = !shut.reached(at(sE));
      // the sun deck is a way of its own (a cover wall on its stair would leave three: the automatic cover keeps it open)
      const sunOnly = search(at(sW), { allow: (x, y, z) => Math.abs(x) > SX - 0.5 || (inX(x) && (y > 2.5 || stairZone(x, z))) }).reached(at(sE));
      return {
        checks: [
          { id: 'liner', ok: cut, label: '船の真ん中は4本の道（両側の遊歩甲板・船室の廊下・日光甲板）でしか抜けられない', detail: cut ? '4本を閉じると向こうの甲板へ行けない' : 'ほかにも抜けられる所があります' },
          { id: 'sun_deck', ok: sunOnly, label: '日光甲板（船室の屋上）だけを通って向こうの甲板へ行ける', detail: sunOnly ? '階段で上がって屋上を渡り、反対側の階段で下りられる' : '日光甲板への階段か屋上がふさがれています' },
        ],
        metrics: { crossings: 4 },
      };
    },
  };
}
