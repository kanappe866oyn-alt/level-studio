// Athletic mode: an obstacle course in four readable sections around a central boardwalk, with the goal
// on top of the tower visible from the start, and a side branch to a hidden star.
// Jump limits used by the plan (and checked by the validator): rise <= 1.2 m, gap <= 2.0 m.
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { lowOnCameraSide, building, lamp, tree, conveyor, gearPlatform, springPad, liftPlatform, blinkPlatform, ring, star, coin, crate, barrel, shade, railing } from '../kit.js';
import { envOf } from './fps.js';
import { createTown, scatterProps, safeFloor } from './townFill.js';

export const ATHLETIC_SIZE = { width: 72, depth: 56 };

export function planAthletic(stage, { rng: layoutRng } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  // skeleton knob: how the gear section is laid out. Every variant keeps edge-to-edge gaps under 2 m and each
  // step up under 0.6 m, from the conveyor exit pad (x 7.5, top 1.6) to the checkpoint deck (x 32, top 2.6).
  const gearLayout = lr.pick(['three', 'four', 'twin']);
  const W = ATHLETIC_SIZE.width, D = ATHLETIC_SIZE.depth;
  const H = { walk: 2.6, deck: 8.6, roof: 17.6, pit: -1.2 };
  const map = new TileMap(W, D);
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const x = map.cx(i), z = map.cz(j);
    if (Math.abs(x / (W / 2)) ** 8 + Math.abs(z / (D / 2)) ** 8 < 0.97) map.set(i, j, { h: 0, s: 'ground' });
  }
  const on = c => !!c;
  const pit = { h: H.pit, s: 'goo', depth: 0.6 };
  map.rect(-36, 6, 36, 28, { h: 0, s: 'plaza' }, on);
  // the goo stays right under the belts and the gears: two framed pits with a floor walk around them (the
  // whole front half used to be one goo lake, which the goal image does not have)
  map.rect(-16, 12, 8, 26, pit, on);
  map.rect(8, 10, 32, 24, pit, on);
  map.rect(8, 6, 32, 9, { h: H.walk, s: 'path' }, on);
  map.rect(32, 6, 36, 14, { h: H.walk, s: 'plaza' }, on);
  map.rect(-10, -2, 36, 6, { h: H.walk, s: 'path' }, on);
  map.rect(-36, -28, -10, 6, { h: H.walk, s: 'grass' }, on);
  map.rect(-36, -28, -21, -14, { h: H.deck, s: 'grass', wall: theme.rock[3] }, on);
  const open = (x0, z0, x1, z1) => map.rect(x0, z0, x1, z1, c => c && { ...c, noRail: true });
  open(-26, -16, -22, -14); // spring B lands on the deck
  open(-23, -18, -21, -14); // from the hanging platform
  open(-35, -16, -31, -14); // hidden-star planks
  open(-23, -23, -21, -19); // high bridge
  open(-6, -2, -2, 0); // stairs back up to the boardwalk
  open(-18, 22, -16, 25); // start plaza -> first belt
  open(32, 6, 34, 14); open(32, 12, 36, 14); // last gear -> checkpoint

  stage.piece('土台と床', 'terrain', k => {
    emitTerrain(k, map, theme, { baseY: -3 });
    emitSkirt(k, map, theme, rng, { baseY: -3 });
  }, { label: '土台と床', env: envOf(theme, 'athletic') });
  // the stairs from the start side up to the boardwalk: their own piece (they used to be part of the ground)
  stage.piece('遊歩デッキへの階段', 'route', k => {
    k.at(-4, 0, -5.6, Math.PI, kk => stepsUp(kk, theme, H.walk, 3.6));
  }, { label: '遊歩デッキへの階段' });

  // --- start -------------------------------------------------------------------------------
  stage.piece('青い搬入口（スタート）', 'start', k => {
    k.at(-32.5, 0, 17, Math.PI / 2, kk => {
      building(kk, theme, rng, { w: 9, d: 5, floors: 2, style: 'toy', wall: theme.teamA, accent: theme.accent[0] });
      kk.part('arch', [0, 1.8, 2.6], [3.6, 3.6, 0.6], shade(theme.teamA, 1.2));
    });
    // gumball machines and a star emblem on the floor
    for (const [x, z] of [[-28, 24.5], [-28, 9.5]]) k.at(x, 0, z, 0, kk => {
      kk.cyl([0, 0.6, 0], [1.2, 1.2, 1.2], theme.accent[1]);
      kk.part('sphere', [0, 1.9, 0], [1.6, 1.6, 1.6], '#e8f6ff', { m: 'glass' });
      for (let i = 0; i < 7; i++) kk.part('sphere', [rng.range(-0.4, 0.4), rng.range(1.4, 2.2), rng.range(-0.4, 0.4)], [0.35, 0.35, 0.35], rng.pick(theme.accent));
      kk.cyl([0, 2.8, 0], [0.5, 0.3, 0.5], theme.accent[0]);
      kk.collider([0, 1.4, 0], [1.4, 2.8, 1.4], false);
    });
    k.cyl([-24, 0.03, 17], [7, 0.04, 7], theme.accent[0], { seg: 40 });
    k.cyl([-24, 0.05, 17], [6, 0.04, 6], theme.plaza, { seg: 40 });
    k.part('star', [-24, 0.08, 17], [4, 0.05, 4], theme.accent[0]);
    k.marker('spawn', [-23, 0, 17], 'スタート広場');
    for (const z of [9, 25]) k.at(-17.2, 0, z, 0, kk => lamp(kk, theme));
  }, { label: '青い搬入口（スタート）' });

  // --- section 1: conveyors -----------------------------------------------------------------------
  stage.piece('ベルトコンベア区間', 'section', k => {
    const belts = [
      { x: -8.5, z: 23.5, top: 0.6, len: 13, speed: -1.6 },
      { x: -6.5, z: 19.5, top: 1.1, len: 13, speed: 1.8 },
      { x: -4.5, z: 15.5, top: 1.6, len: 13, speed: -2.0 },
    ];
    for (const b of belts) k.at(b.x, H.pit, b.z, 0, kk => {
      conveyor(kk, theme, { len: b.len, width: 2.6, h: b.top - H.pit, speed: b.speed });
    });
    // exit pad
    k.at(5.5, H.pit, 15, 0, kk => padOnPillar(kk, theme, 4, 1.6 - H.pit, theme.accent[2] || theme.accent[0]));
    for (let i = 0; i < 4; i++) k.at(-12 + i * 3.5, 2.4, 23.5, 0, kk => coin(kk, theme));
  }, { label: '左手前・ベルトコンベア' });

  // --- section 2: gears ---------------------------------------------------------------------------
  stage.piece('歯車の実験場', 'section', k => {
    const c3 = theme.accent[3] || theme.accent[0];
    const layouts = {
      three: { gears: [{ x: 12.5, z: 15, r: 3.5, top: 1.8, speed: 0.35, c: c3 }, { x: 20, z: 19.5, r: 3.5, top: 2.2, speed: -0.3, c: theme.accent[1] }, { x: 27.5, z: 15, r: 3.5, top: 2.6, speed: 0.4, c: theme.accent[0] }], pads: [] },
      // four smaller gears in a zigzag: more, shorter hops
      four: { gears: [{ x: 10.8, z: 15, r: 2.8, top: 1.7, speed: 0.4, c: c3 }, { x: 16.4, z: 19, r: 2.8, top: 2.0, speed: -0.45, c: theme.accent[1] }, { x: 22, z: 15, r: 2.8, top: 2.3, speed: 0.4, c: theme.accent[0] }, { x: 27.8, z: 15.5, r: 2.8, top: 2.6, speed: -0.35, c: theme.accent[2] || theme.accent[1] }], pads: [] },
      // two large slow gears with fixed stepping pads between them: a calmer, wider ride
      twin: { gears: [{ x: 13.0, z: 16.5, r: 4.2, top: 1.8, speed: 0.25, c: c3 }, { x: 24.5, z: 16.5, r: 4.2, top: 2.4, speed: -0.25, c: theme.accent[1] }], pads: [{ x: 19, z: 16.5, top: 2.1 }, { x: 30.4, z: 13.6, top: 2.6 }] },
    };
    const { gears, pads } = layouts[gearLayout];
    for (const g of gears) k.at(g.x, H.pit, g.z, 0, kk => gearPlatform(kk, theme, { r: g.r, h: g.top - H.pit, speed: g.speed, color: g.c, plank: theme.wood }));
    for (const pd of pads) k.at(pd.x, H.pit, pd.z, 0, kk => padOnPillar(kk, theme, 2.2, pd.top - H.pit, theme.accent[2] || theme.accent[0]));
    // checkpoint ring
    k.at(34, H.walk + 1.7, 10, Math.PI / 2, kk => ring(kk, theme.glow, 2.8));
    k.cyl([34, H.walk + 0.03, 10], [2.6, 0.06, 2.6], theme.glow, { m: 'glow' });
    k.marker('checkpoint', [34, H.walk, 10], '歯車の先のチェックポイント');
    for (const g of gears) k.at(g.x, g.top + 1.2, g.z, 0, kk => coin(kk, theme));
  }, { label: '右手前・歯車の実験場' });

  // --- boardwalk --------------------------------------------------------------------------------
  stage.piece('中央の遊歩デッキ', 'route', k => {
    for (let x = 30; x > -8; x -= 4) k.at(x, H.walk + 1, 2, 0, kk => coin(kk, theme));
    for (const x of [-6, 10, 26]) k.at(x, H.walk, -1.4, 0, kk => lamp(kk, theme));
    for (const [x, z] of [[4, 5], [18, 5]]) k.at(x, H.walk, z, 0, kk => { crate(kk, theme, rng, 1); kk.at(1, 0, 0, 0.3, k3 => barrel(k3, theme, rng)); });
  }, { label: '中央の遊歩デッキ' });

  // --- section 3: springs ------------------------------------------------------------------------
  stage.piece('バネの工房', 'section', k => {
    k.at(-15, H.walk, -8, 0, kk => springPad(kk, theme, { power: 17 }));
    k.at(-24, H.walk, -11.6, 0, kk => springPad(kk, theme, { power: 19 }));
    hanging(k, theme, -15, 7.0, -13.5, 3);
    hanging(k, theme, -18.8, 7.8, -16, 3);
    // decorative spring stools and a claw machine
    for (const [x, z] of [[-30, 2], [-20, 2], [-33, -6]]) k.at(x, H.walk, z, 0, kk => { kk.cyl([0, 0.5, 0], [1.2, 1, 1.2], theme.metal); kk.cyl([0, 1.1, 0], [1.5, 0.3, 1.5], theme.accent[1]); kk.collider([0, 0.6, 0], [1.2, 1.2, 1.2], false); });
    k.at(-12.5, H.walk, 3, 0, kk => {
      kk.solid([0, 1.6, 0], [2.2, 3.2, 2.2], theme.accent[2] || theme.accent[0]);
      kk.box([0, 2.2, 1.12], [1.8, 1.4, 0.05], '#e8f6ff', { m: 'glass' });
      kk.box([0, 3.35, 0], [2.4, 0.3, 2.4], theme.accent[1]);
    });
    for (const [x, z] of [[-30, -20], [-25, -26]]) k.at(x, H.deck, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.8));
    // hidden star branch: planks off the deck, rings to follow, a small star at the end
    const planks = [[-33, 9.2, -11], [-33, 9.8, -8], [-33, 10.4, -5]];
    for (const [x, y, z] of planks) hanging(k, theme, x, y, z, 2.4);
    k.at(-33, 0, -1.6, 0, kk => padOnPillar(kk, theme, 2.6, 11, theme.accent[1]));
    for (const [x, y, z] of [[-33, 11.2, -9.5], [-33, 11.8, -6.5]]) k.at(x, y, z, 0, kk => ring(kk, theme.accent[3] || theme.accent[0], 2.2));
    k.at(-33, 12.4, -1.6, 0, kk => star(kk, theme.glow, 1.1));
    k.marker('checkpoint', [-33, 11, -1.6], '隠しスター');
  }, { label: '左奥・バネの工房' });

  // --- high bridge -------------------------------------------------------------------------------
  stage.piece('空中の橋', 'route', k => {
    const len = 33, x0 = -21, cx = x0 + len / 2;
    k.floor([cx, H.deck - 0.25, -21], [len, 0.5, 3], theme.path);
    for (const s of [-1, 1]) k.at(cx, H.deck, -21 + s * 1.45, 0, kk => railing(kk, { length: len, color: theme.trim, posts: 1.4 }));
    for (let x = x0 + 4; x < x0 + len - 2; x += 8) k.solid([x, H.deck / 2 - 0.25, -21], [1, H.deck - 0.5, 1], theme.accent[x % 3 === 0 ? 0 : 1]);
    for (let x = x0 + 3; x < x0 + len; x += 4) k.at(x, H.deck + 1, -21, 0, kk => coin(kk, theme));
  }, { label: '空中の橋' });

  // --- section 4: clock tower --------------------------------------------------------------------
  // A round tower with a spiral ramp around it: from the high bridge's landing the lower turn climbs past the
  // front to the east side, a lift carries the player up to the upper turn, and the upper turn (with two
  // blinking platforms to time) winds round the back to the roof.
  stage.piece('時計塔', 'landmark', k => {
    const tx = 23, tz = -17, R = 6.5, roofR = 7;
    const rIn = 7.2, rOut = 10.2, rMid = (rIn + rOut) / 2, width = rOut - rIn;
    const wallC = theme.wall[2] || theme.wall[0];
    const at = (r, th) => [tx + r * Math.cos(th), tz + r * Math.sin(th)];
    // body: a round drum with coloured bands; eight crossing boxes (not drawn) are what the walker collides with
    for (let i = 0; i < 8; i++) k.collider([tx, H.roof / 2, tz], [2 * R, H.roof, 2 * R * 0.4], false, { ry: i * Math.PI / 8 });
    k.cyl([tx, H.roof / 2, tz], [2 * R + 0.05, H.roof - 0.1, 2 * R + 0.05], wallC, { seg: 32 });
    for (let y = 3; y < H.roof; y += 3.5) k.cyl([tx, y, tz], [2 * R + 0.35, 0.35, 2 * R + 0.35], theme.accent[1], { seg: 32 });
    // roof floor: eight crossing boxes (not drawn) cover the round top and stay inside the ramp's inner edge
    for (let i = 0; i < 8; i++) k.collider([tx, H.roof - 0.2, tz], [2 * roofR, 0.4, 2 * roofR * 0.38], true, { ry: i * Math.PI / 8 });
    k.cyl([tx, H.roof - 0.2, tz], [2 * roofR + 0.1, 0.42, 2 * roofR + 0.1], theme.plaza, { seg: 32 });
    k.cyl([tx, H.roof - 0.45, tz], [2 * roofR + 0.5, 0.25, 2 * roofR + 0.5], theme.accent[0], { seg: 32 });
    for (let i = 0; i < 6; i++) {
      const [x, z] = at(roofR - 0.6, i / 6 * Math.PI * 2 + 0.3);
      k.cyl([x, H.roof + 1, z], [0.7, 2, 0.7], theme.accent[i % 2]);
      k.part('sphere', [x, H.roof + 2.25, z], [0.9, 0.9, 0.9], theme.glow, { m: 'glow' });
    }
    // clock faces (front and west) and spinning gears low on the wall
    for (const th of [Math.PI / 2, Math.PI]) {
      const [x, z] = at(R + 0.1, th);
      k.at(x, 14.4, z, Math.PI / 2 - th, kk => {
        kk.cyl([0, 0, 0.1], [4.6, 0.3, 4.6], '#fff6e0', { rx: Math.PI / 2 });
        kk.part('torus', [0, 0, 0.25], [4.8, 4.8, 0.5], theme.accent[0]);
        kk.box([0, 0.75, 0.32], [0.25, 1.7, 0.1], '#3a3a3a');
        kk.box([0.6, 0, 0.32], [1.3, 0.2, 0.1], '#3a3a3a');
      });
    }
    for (const th of [Math.PI * 0.75, Math.PI * 0.35]) {
      const [x, z] = at(R + 0.1, th);
      k.at(x, 4.6, z, Math.PI / 2 - th, kk => {
        const a = kk.anim({ type: 'spin', axis: 'z', speed: 0.5, center: [0, 0, 0.3] });
        kk.part('gear', [0, 0, 0.3], [3.2, 0.4, 3.2], theme.accent[1], { rx: Math.PI / 2, teeth: 10, a });
      });
    }
    // one step of the ramp: a floor box across the ramp, a rail on the outside, a bracket into the wall
    const STEP_A = 7.5 * Math.PI / 180;
    const rampStep = (th, h, i, rail = true) => {
      const [x, z] = at(rMid, th);
      k.floor([x, h - 0.2, z], [1.4, 0.4, width], i % 2 ? theme.path : shade(theme.path, 0.93), { ry: -th - Math.PI / 2 });
      const [ox, oz] = at(rOut - 0.1, th);
      if (rail) k.solid([ox, h + 0.5, oz], [1.4, 1.0, 0.16], theme.accent[2] || theme.accent[0], { ry: -th - Math.PI / 2 });
      if (rail) k.box([ox, h + 1.05, oz], [1.45, 0.14, 0.26], theme.trim, { ry: -th - Math.PI / 2 });
      if (i % 3 === 0) { const [bx, bz] = at((R + rIn) / 2 + 0.2, th); k.box([bx, h - 0.75, bz], [0.5, 0.7, rIn - R + 0.6], theme.metal, { ry: -th - Math.PI / 2 }); }
    };
    // landing at the end of the high bridge (x 12, z -21), joined to the ramp's first step
    const th0 = Math.PI + Math.asin(4 / rMid);
    k.floor([13.9, H.deck - 0.25, -21], [3.9, 0.5, 3], theme.path);
    k.solid([13.4, (H.deck - 0.5) / 2, -21], [1, H.deck - 0.5, 1], theme.accent[0]);
    // the lift sits a quarter turn past the front; the lower turn ends just before it, the upper turn starts just after it
    const thL = 5 * Math.PI / 180, liftHalf = 1.6, liftTop = 15;
    const reach = (liftHalf + 0.75) / rMid;
    const lowEnd = thL + reach, upStart = thL - reach;
    const lowN = Math.round((th0 - lowEnd) / STEP_A);
    for (let i = 0; i <= lowN; i++) {
      const th = th0 - (th0 - lowEnd) * i / lowN;
      // the first steps are entered from the landing over their outer edge: no rail there
      rampStep(th, +(H.deck + (12 - H.deck) * i / lowN).toFixed(3), i, i > 2);
      if (i % 4 === 2) { const [x, z] = at(rMid, th); k.at(x, H.deck + (12 - H.deck) * i / lowN + 1.1, z, 0, kk => coin(kk, theme)); }
    }
    const [lx, lz] = at(rMid, thL);
    k.at(lx, 0, lz, Math.PI / 2 - thL, kk => liftPlatform(kk, theme, { from: 12, to: liftTop, period: 7, size: 2 * liftHalf }));
    // upper turn: 30 steps round the back to the roof, two pairs of steps replaced by blinking platforms
    const upN = 30, blinkAt = [9, 19];
    let colour = 0;
    for (let i = 0; i <= upN; i++) {
      const th = upStart - i * STEP_A;
      const h = +(liftTop + (H.roof - liftTop) * Math.min(1, i / (upN - 2))).toFixed(3);
      if (blinkAt.includes(i)) {
        const thb = th - STEP_A / 2, [x, z] = at(rMid, thb);
        k.at(x, 0, z, -thb - Math.PI / 2, kk => blinkPlatform(kk, theme, { w: 1.9, d: width - 0.2, h, period: 3.2, phase: colour * 0.4, color: theme.accent[colour++ % theme.accent.length] }));
        continue;
      }
      if (blinkAt.includes(i - 1)) continue;
      rampStep(th, h, i);
      if (i % 5 === 3) { const [x, z] = at(rMid, th); k.at(x, h + 1.1, z, 0, kk => coin(kk, theme)); }
    }
    // goal star
    k.at(tx, H.roof + 2.4, tz, 0, kk => star(kk, theme.glow, 3));
    k.cyl([tx, H.roof + 0.02, tz], [4, 0.05, 4], theme.glow, { m: 'glow' });
    k.marker('goal', [tx, H.roof, tz + 2.6], '時計塔の屋上（大きなスター）');
  }, { label: '右奥・時計塔' });

  stage.piece('雲と飾り', 'dressing', k => {
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2 + rng.range(-0.2, 0.2);
      const r = 46 + rng.range(0, 12);
      // clouds on the camera's side (front and both sides in the overview) sit well below the island, so none covers
      // its rim or floor; the ones behind stay up in the sky
      const y = lowOnCameraSide(a, rng.range(-6, 14));
      for (let p = 0; p < 3; p++) k.part('sphere', [Math.cos(a) * r + rng.range(-3, 3), y + rng.range(-0.6, 0.6), Math.sin(a) * r * 0.8 + rng.range(-3, 3)], [rng.range(5, 9), rng.range(2.4, 4), rng.range(5, 8)], '#ffffff', { m: 'cloud', shadow: false });
    }
    for (const [x, z] of [[-6, -14], [4, -24], [-2, -26], [32, -4]]) k.at(x, 0, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.9));
  }, { label: '雲と飾り' });

  // the open floors (the central boardwalk, the start plaza, the lawn round the tower, the workshop floor): props,
  // toy blocks and coin rows, only where no higher floor or pit is within 4 m (nothing becomes a step that skips a
  // section), kept clear of the named places
  {
    const town = createTown(stage, map, {
      keep: [[-23, 17, 5], [5.5, 15, 4], [34, 10, 5], [-20, -2, 4], [-15, -8, 3.5], [-24, -11.6, 3.5], [-4, -5.6, 4], [14, -21, 5], [23, -17, 12]],
      allow: safeFloor(map, 4),
    });
    scatterProps(stage, town, '遊歩デッキの飾り', { x0: -8, z0: -1, x1: 34, z1: 5, h: H.walk, max: 14, gap: 2.2, kinds: ['planter', 'coins', 'blocks', 'bench', 'crates'] });
    scatterProps(stage, town, '工房の床の飾り', { x0: -34, z0: -12, x1: -12, z1: 5, h: H.walk, max: 6, gap: 2.6, kinds: ['blocks', 'coins', 'planter', 'crates'] });
    scatterProps(stage, town, '時計塔の前庭の飾り', { x0: -8, z0: -26, x1: 34, z1: -4, h: 0, max: 14, gap: 2.4, kinds: ['tree', 'coins', 'planter', 'blocks', 'bench'] });
    scatterProps(stage, town, '搬入口の広場の飾り', { x0: -34, z0: 7, x1: -18, z1: 27, h: 0, max: 5, gap: 2.4, kinds: ['planter', 'coins', 'blocks', 'crates'] });
  }
  return {
    map,
    anchors: { spawn: [-23, 0, 17], goal: [23, H.roof, -14.4], landmarkTop: [23, H.roof + 3, -17] },
    districts: [
      { id: 'start', name: 'スタート広場', p: [-23, 0, 17] },
      { id: 'conveyor', name: 'ベルトコンベア出口', p: [5.5, 1.6, 15] },
      { id: 'checkpoint', name: 'チェックポイント', p: [34, H.walk, 10] },
      { id: 'springs', name: 'バネの工房', p: [-20, H.walk, -2] },
      { id: 'deck', name: '工房の上段', p: [-28, H.deck, -20] },
      { id: 'star', name: '隠しスター', p: [-33, 11, -1.6] },
      { id: 'goal', name: '時計塔の屋上', p: [23, H.roof, -14.4] },
    ],
    jump: { rise: 1.2, gap: 2.0 },
    variant: { gears: gearLayout },
    story: '仕掛けを見て挑戦したくなる区間と、寄り道して発見できる広場を一つのステージに組み合わせました。' +
      '左手前の青い搬入口からベルトコンベアに乗り、流れてくるブロックをよけながら隣のベルトへ飛び移ります。' +
      ({ three: '右手前の歯車の実験場では回転する3つの歯車の足場を乗り継ぎ、光る輪がチェックポイント。', four: '右手前の歯車の実験場では小さめの4つの歯車をジグザグに跳び移り、光る輪がチェックポイント。', twin: '右手前の歯車の実験場では大きな2つの歯車を、間の固定足場で一息つきながら乗り継ぎ、光る輪がチェックポイント。' })[gearLayout] +
      '左奥のバネの工房ではバネで吊り足場へ跳ね、さらに上を目指すとリングをくぐって隠しスターへ。' +
      '右奥の丸い時計塔は、まわりを回るらせんの坂を登り、リフトで上の段へ。消えたり現れたりする足場をタイミングよく渡って屋上の大きなスターを目指します。' +
      '最初の広場から時計塔のゴールが見え、途中で左奥の小さなスターに気づけば寄り道して本線に戻れます。',
  };
}

function padOnPillar(k, theme, size, top, color) {
  k.solid([0, top / 2 - 0.4, 0], [size * 0.4, top - 0.8, size * 0.4], theme.metal);
  k.floor([0, top - 0.3, 0], [size, 0.6, size], color);
  k.box([0, top + 0.01, 0], [size - 0.5, 0.04, size - 0.5], shade(color, 1.2));
}

function hanging(k, theme, x, y, z, size) {
  k.floor([x, y - 0.2, z], [size, 0.4, size], theme.wood);
  k.box([x, y - 0.45, z], [size + 0.2, 0.1, size + 0.2], shade(theme.wood, 0.75));
  for (const [dx, dz] of [[-1, -1], [1, 1]]) k.cyl([x + dx * (size / 2 - 0.2), y + 1.8, z + dz * (size / 2 - 0.2)], [0.08, 3.6, 0.08], '#9aa0aa');
  k.box([x, y + 3.6, z], [size, 0.2, 0.2], theme.metal, { ry: Math.PI / 4 });
}

function stepsUp(k, theme, rise, run) {
  const n = Math.ceil(rise / 0.3);
  for (let i = 0; i < n; i++) k.floor([0, rise * (i + 1) / n / 2, -run * (i + 0.5) / n], [3, rise * (i + 1) / n, run / n + 0.02], i % 2 ? theme.path : shade(theme.path, 0.94));
}
