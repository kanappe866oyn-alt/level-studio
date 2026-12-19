// Athletic course generator: a path shape (loop / serpentine / spiral) laid around the island, filled with
// obstacle modules from a library of 15 mechanisms. Every module is built in its own frame (the course runs
// along +x, entry floor at y = 0) and declares its length and how much it climbs, so any sequence chains up.
// Limits the modules respect (and the checker tests): a jump rises <= 1.2 m and clears <= 2.0 m.
import { TileMap, emitTerrain, emitSkirt } from '../terrain.js';
import { lowOnCameraSide, conveyor, gearPlatform, springPad, liftPlatform, blinkPlatform, ring, star, coin, lamp, tree, shade, building, stairs, landmark, crate, planter } from '../kit.js';
import { envOf } from './fps.js';
import { createTown, scatterProps } from './townFill.js';
import { EXTRA_MODULES } from './courseVariety.js';
import { EXTRA_COURSE_SHAPES } from './courseShapesVariety.js';
import { FINAL_MODULES } from './courseFinal.js';
import { DIVE_MODULE } from './courseWater.js';

export const COURSE_SIZE = { width: 76, depth: 60 };

// ---- helpers -------------------------------------------------------------------------------------------
function plat(k, ctx, x0, x1, y, w, color, o = {}) {
  const len = x1 - x0;
  k.floor([(x0 + x1) / 2, y - 0.25, o.z || 0], [len, 0.5, w], color);
  k.box([(x0 + x1) / 2, y - 0.53, o.z || 0], [len + 0.1, 0.08, w + 0.1], shade(color, 0.7));
  if (o.pillar !== false) {
    const depth = ctx.short ? 0.8 : ctx.base + y + 1.0;
    if (depth > 0.8) for (const x of len > 6 ? [x0 + 1, x1 - 1] : [(x0 + x1) / 2]) k.box([x, y - 0.5 - depth / 2, o.z || 0], [0.7, depth, 0.7], ctx.theme.metal);
  }
}
const pad = (k, ctx, color) => plat(k, ctx, 0, 2.5, 0, 4, color || ctx.theme.plaza);
// (round 2 of widening, 2026-11-17) the walkway between sections as a roller-coaster track: the walk is on the sleepers
// between two tubular rails, the supports are lattice towers (looks only; the floor is the same as plat's)
function coasterTrack(k, ctx, x0, x1, y) {
  const len = x1 - x0, mid = (x0 + x1) / 2, red = ctx.theme.accent?.[0] || '#d8382a';
  k.floor([mid, y - 0.25, 0], [len, 0.5, 3], '#3a3a42');
  for (let x = x0 + 0.3; x < x1; x += 0.8) k.box([x, y + 0.03, 0], [0.35, 0.06, 2.9], '#7a5a3a');
  for (const z of [-1.25, 1.25]) k.cyl([mid, y + 0.22, z], [0.22, len, 0.22], red, { rz: Math.PI / 2, seg: 8 });
  const depth = ctx.short ? 0.8 : ctx.base + y + 1.0;
  if (depth > 0.8) for (const x of len > 6 ? [x0 + 1, x1 - 1] : [mid]) { for (const z of [-1, 1]) k.box([x, y - 0.5 - depth / 2, z], [0.22, depth, 0.22], '#e8e8ee'); for (let d = 1.5; d < depth; d += 2.2) k.box([x, y - 0.5 - d, 0], [0.12, 0.12, 2.1], '#e8e8ee'); }
  k.tags?.add('coaster'); k.tags?.add('rail');
}

function enemy(k, theme, color) {
  k.part('sphere', [0, 0.55, 0], [1.1, 0.95, 1.1], color, {});
  k.part('sphere', [0.3, 0.75, 0.33], [0.3, 0.36, 0.2], '#ffffff');
  k.part('sphere', [-0.3, 0.75, 0.33], [0.3, 0.36, 0.2], '#ffffff');
  k.part('sphere', [0.3, 0.73, 0.42], [0.13, 0.18, 0.08], '#1a1a1a');
  k.part('sphere', [-0.3, 0.73, 0.42], [0.13, 0.18, 0.08], '#1a1a1a');
  k.box([0.3, 0.98, 0.38], [0.34, 0.07, 0.06], '#2a1a1a', { rz: -0.4 });
  k.box([-0.3, 0.98, 0.38], [0.34, 0.07, 0.06], '#2a1a1a', { rz: 0.4 });
  for (const x of [-0.3, 0.3]) k.part('sphere', [x, 0.1, 0.1], [0.42, 0.22, 0.55], shade(color, 0.55));
}

// ---- the module library ----------------------------------------------------------------------------------
export const MODULES = {
  ...FINAL_MODULES,
  ...EXTRA_MODULES,
  steps: { name: '踏み石', words: ['踏み石', '飛び石', 'ジャンプ'], len: 12, rise: 0.9, level: 1, build(k, ctx) {
    pad(k, ctx);
    for (let i = 0; i < 3; i++) {
      const x = 4.0 + i * 2.8, y = 0.3 * (i + 1), z = ctx.rng.range(-0.8, 0.8);
      k.cyl([x, y - 0.3, z], [1.9, 0.6, 1.9], ctx.theme.accent[i % ctx.theme.accent.length], { seg: 10 });
      k.collider([x, y - 0.3, z], [1.6, 0.6, 1.6], true);
      k.box([x, y - 0.6 - (ctx.base + y) / 2, z], [0.5, ctx.base + y, 0.5], ctx.theme.metal);
    }
  } },
  conveyor: { name: 'ベルトコンベア', words: ['ベルト', 'コンベア', '流れ', 'conveyor', 'belt'], len: 14, rise: 0, level: 2, build(k, ctx) {
    pad(k, ctx);
    k.at(7.9, -1.0, 0, 0, kk => conveyor(kk, ctx.theme, { len: 10.6, width: 2.6, h: 1.0, speed: -1.7 }));
  } },
  gears: { name: '回る歯車', words: ['歯車', 'ギア'], len: 15.4, rise: 0.6, level: 2, build(k, ctx) {
    pad(k, ctx);
    k.at(5.6, -1.5, 0, 0, kk => gearPlatform(kk, ctx.theme, { r: 2.6, h: 1.8, speed: 0.45, color: ctx.theme.accent[0], plank: ctx.theme.wood }));
    k.at(11.6, -1.5, 0, 0, kk => gearPlatform(kk, ctx.theme, { r: 2.6, h: 2.1, speed: -0.5, color: ctx.theme.accent[1] || ctx.theme.accent[0], plank: ctx.theme.wood }));
  } },
  spring: { name: 'バネ', words: ['バネ', 'ばね', 'スプリング', 'トランポリン', '跳ね', 'spring', 'trampoline', 'bounce'], len: 12, rise: 4, level: 2, build(k, ctx) {
    plat(k, ctx, 0, 5.6, 0, 4, ctx.theme.plaza);
    k.at(4.2, 0, 0, 0, kk => springPad(kk, ctx.theme, { power: 17 }));
    plat(k, ctx, 6.9, 12, 4, 4, ctx.theme.path);
    k.at(9.5, 5.2, 0, Math.PI / 2, kk => ring(kk, ctx.theme.glow, 2.2));
  } },
  lift: { name: 'リフト', words: ['リフト', 'エレベーター', '昇降'], len: 10.4, rise: 4.5, level: 1, build(k, ctx) {
    pad(k, ctx);
    k.at(4.1, 0, 0, 0, kk => liftPlatform(kk, ctx.theme, { from: 0, to: 4.5, period: 7, size: 3 }));
    plat(k, ctx, 6.0, 10.4, 4.5, 4, ctx.theme.path);
  } },
  blink: { name: '開閉する足場', words: ['開閉', '消える', '消えたり', 'タイミング', '点滅', 'vanishing', 'disappearing'], len: 13, rise: 0.8, level: 3, build(k, ctx) {
    pad(k, ctx);
    [3.6, 6.4, 9.2, 11.9].forEach((x, i) => k.at(x, 0, 0, 0, kk => blinkPlatform(kk, ctx.theme, { w: 2.0, d: 2.4, h: 0.2 * (i + 1), period: 5.6, phase: (3 - i) * 0.12, color: ctx.theme.accent[i % ctx.theme.accent.length] })));
  } },
  mover: { name: '動く足場', words: ['動く足場', '移動床', '往復', '動く家具', '動くタンス', '動く本棚', 'タンスが動く', '本棚が動く', '家具が動く', 'moving platform'], len: 14, rise: 0, level: 2, build(k, ctx) {
    pad(k, ctx);
    const a = k.anim({ type: 'slide', dir: [1, 0, 0], amp: 6.2, period: 5.2, phase: ctx.rng.next(), center: [3.9, 0, 0] });
    k.box([3.9, -0.2, 0], [2.6, 0.4, 2.6], ctx.theme.accent[0], { a });
    k.box([3.9, 0.02, 0], [2.2, 0.05, 2.2], ctx.theme.trim, { a, m: 'glow' });
    k.collider([3.9, -0.2, 0], [2.6, 0.4, 2.6], true, { a, tag: 'mover' });
    for (const z of [-1.6, 1.6]) k.box([7, -0.6, z], [6.2, 0.1, 0.1], ctx.theme.metal);
    plat(k, ctx, 11.5, 14, 0, 4, ctx.theme.plaza);
  } },
  hammers: { name: '振り子ハンマー', words: ['振り子', 'ハンマー', '鉄球', '鉄の玉', 'ペンデュラム', 'pendulum', 'hammer', 'wrecking ball'], len: 16, rise: 0, level: 3, build(k, ctx) {
    pad(k, ctx);
    plat(k, ctx, 2.5, 16, 0, 2.2, ctx.theme.path);
    [5.5, 9.5, 13.5].forEach((x, i) => {
      for (const z of [-2.4, 2.4]) k.solid([x, 3.0, z], [0.45, 6.0, 0.45], ctx.theme.metal);
      k.box([x, 6.05, 0], [0.5, 0.4, 5.3], ctx.theme.accent[0]);
      const a = k.anim({ type: 'swing', axis: 'x', amp: 1.05, period: 2.6, phase: i * 0.27, center: [x, 5.7, 0] });
      k.box([x, 3.5, 0], [0.16, 4.4, 0.16], '#c9ced6', { a });
      k.box([x, 1.0, 0], [1.0, 1.2, 1.7], ctx.theme.accent[1] || '#e04a5a', { a });
      k.cyl([x, 1.0, 0], [1.25, 0.5, 1.25], shade(ctx.theme.accent[1] || '#e04a5a', 0.7), { rz: Math.PI / 2, a });
      k.collider([x, 1.0, 0], [1.0, 1.2, 1.7], false, { a, hazard: true, tag: 'hammer' });
    });
  } },
  sweeper: { name: '回転バー', words: ['回転バー', 'バー', 'スイーパー', 'なぎ払い', '回る棒', '回転する棒', 'sweeper', 'spinning bar'], len: 12.6, rise: 0, level: 3, build(k, ctx) {
    pad(k, ctx);
    k.cyl([6.5, -0.25, 0], [7.8, 0.5, 7.8], ctx.theme.plaza, { seg: 8 });
    for (let i = 0; i < 4; i++) k.collider([6.5, -0.25, 0], [7.4, 0.5, 3.1], true, { ry: i * Math.PI / 4 });
    k.box([6.5, -0.5 - (ctx.base + 1) / 2, 0], [1.2, ctx.base + 1, 1.2], ctx.theme.metal);
    k.solid([6.5, 0.6, 0], [0.9, 1.2, 0.9], ctx.theme.metal);
    const a = k.anim({ type: 'spin', axis: 'y', speed: 1.3, center: [6.5, 0, 0] });
    k.box([6.5, 0.45, 0], [7.2, 0.4, 0.4], '#e0393e', { a });
    for (const x of [3.1, 9.9]) k.part('sphere', [x, 0.45, 0], [0.55, 0.55, 0.55], '#ffffff', { a });
    k.collider([6.5, 0.45, 0], [7.2, 0.4, 0.4], false, { a, hazard: true, tag: 'sweeper' });
    plat(k, ctx, 10.3, 12.6, 0, 2.4, ctx.theme.path, { pillar: false });
  } },
  beam: { name: '平均台', words: ['平均台', '細い道', '綱渡り', 'バランス'], len: 12, rise: 0, level: 2, build(k, ctx) {
    pad(k, ctx);
    k.floor([7.25, -0.2, 0], [9.5, 0.4, 0.75], ctx.theme.wood);
    for (const x of [4.5, 10]) k.box([x, -0.4 - (ctx.base + 1) / 2, 0], [0.4, ctx.base + 1, 0.4], ctx.theme.metal);
    for (let x = 3; x < 12; x += 1.5) k.at(x, 1.4, 0, 0, kk => coin(kk));
  } },
  enemies: { name: '敵のいる広場', words: ['敵', 'モンスター', 'エネミー', 'クリボー', 'パトロール', 'てき', '見張り', '兵士', '警備', 'enemy', 'enemies', 'guard'], len: 14, rise: 0, level: 3, build(k, ctx) {
    pad(k, ctx);
    plat(k, ctx, 2.5, 13.5, 0, 7, ctx.theme.grass);
    [5.2, 8.2, 11.2].forEach((x, i) => {
      const a = k.anim({ type: 'slide', dir: [0, 0, 1], amp: 5, period: 2.6 + i * 0.4, phase: i * 0.33, center: [x, 0, -2.5] });
      k.at(x, 0, -2.5, 0, kk => { const before = kk.parts.length; enemy(kk, ctx.theme, ctx.theme.accent[(i + 1) % ctx.theme.accent.length]); for (const p of kk.parts.slice(before)) p.a = a; });
      k.collider([x, 0.55, -2.5], [1.0, 1.1, 1.0], false, { a, hazard: true, tag: 'enemy' });
    });
  } },
  pistons: { name: 'ピストン', words: ['ピストン', '押し出し', '押し出して', 'プレス', 'piston', 'pusher'], len: 14, rise: 0, level: 3, build(k, ctx) {
    pad(k, ctx);
    plat(k, ctx, 2.5, 14, 0, 3, ctx.theme.path);
    [5, 8.5, 12].forEach((x, i) => {
      const s = i % 2 ? 1 : -1;
      k.solid([x, 0.9, s * 3.4], [2.2, 1.8, 1.6], ctx.theme.wallDark);
      const a = k.anim({ type: 'slide', dir: [0, 0, -s], amp: 2.7, period: 2.4, phase: i * 0.31, center: [x, 0.7, s * 2.3] });
      k.box([x, 0.7, s * 2.3], [1.6, 1.4, 1.6], ctx.theme.accent[0], { a });
      k.box([x, 0.7, s * 3.0], [0.4, 0.4, 1.6], '#c9ced6', { a });
      k.collider([x, 0.7, s * 2.3], [1.6, 1.4, 1.6], false, { a, tag: 'piston' });
    });
  } },
  wind: { name: '強風の通路', words: ['風', '強風', '扇風機', 'ファン', 'wind', 'fan'], len: 13, rise: 0, level: 2, build(k, ctx) {
    pad(k, ctx);
    k.box([7.75, -0.25, 0], [10.5, 0.5, 3.2], ctx.theme.path);
    k.collider([7.75, -0.25, 0], [10.5, 0.5, 3.2], true, { push: [0, 1.7], tag: 'wind' });
    for (let x = 4; x < 13; x += 2.2) k.box([x, 0.02, 0], [0.12, 0.03, 2.4], '#ffffff', { m: 'glow' });
    [4.5, 7.8, 11.1].forEach(x => {
      k.solid([x, 1.0, -2.6], [1.6, 2.0, 0.6], ctx.theme.wallDark);
      const a = k.anim({ type: 'spin', axis: 'z', speed: 9, center: [x, 1.1, -2.2] });
      for (let i = 0; i < 3; i++) k.box([x, 1.1, -2.2], [1.3, 0.25, 0.06], '#d8dce3', { rz: i * Math.PI / 3, a });
    });
  } },
  rings: { name: 'リングくぐり', words: ['リング', '輪', 'コイン', 'ring', 'hoop'], len: 14, rise: 0.6, level: 1, build(k, ctx) {
    pad(k, ctx);
    [4.2, 7.6, 11.0].forEach((x, i) => {
      const z = i % 2 ? 1 : -1;
      plat(k, ctx, x - 1.1, x + 1.1, 0.2 * (i + 1), 2.2, ctx.theme.accent[i % ctx.theme.accent.length], { z });
      k.at(x - 1.7, 1.9 + 0.2 * i, z * 0.5, Math.PI / 2, kk => ring(kk, ctx.theme.glow, 2.0));
      k.at(x, 1.4 + 0.2 * i, z, 0, kk => coin(kk));
    });
  } },
  barrels: { name: '転がってくる樽', words: ['樽', '転がる', '迫って', '迫る', '岩'], len: 14, rise: 0, level: 3, build(k, ctx) {
    pad(k, ctx);
    plat(k, ctx, 2.5, 14, 0, 3, ctx.theme.path);
    for (const z of [-1.65, 1.65]) k.solid([8.25, 0.3, z], [11.5, 0.6, 0.3], ctx.theme.wallDark);
    for (const z of [-1.5, 1.5]) k.solid([13.6, 1.0, z], [0.5, 2.0, 0.5], ctx.theme.wallDark); // the chute the barrels come out of
    k.box([13.6, 2.1, 0], [0.6, 0.3, 3.6], ctx.theme.wallDark);
    [0, 0.5].forEach((ph, i) => {
      const a = k.anim({ type: 'slide', dir: [-1, 0, 0], amp: 10.5, period: 3.0, phase: ph, loop: true, center: [13.4, 0.45, 0] });
      k.cyl([13.4, 0.45, 0], [0.9, 2.2, 0.9], i ? ctx.theme.wood : shade(ctx.theme.wood, 1.2), { rx: Math.PI / 2, a, seg: 12 });
      for (const z of [-0.7, 0.7]) k.cyl([13.4, 0.45, z], [0.95, 0.12, 0.95], ctx.theme.metal, { rx: Math.PI / 2, a, seg: 12 });
      k.collider([13.4, 0.45, 0], [0.8, 0.9, 2.2], false, { a, hazard: true, tag: 'barrel' });
    });
  } },
  climb: { name: '階段の登り', words: ['階段', '登り'], len: 8.2, rise: 2.4, level: 1, build(k, ctx) {
    pad(k, ctx);
    k.at(2.5, 0, 0, -Math.PI / 2, kk => stairs(kk, { width: 3, rise: 2.4, run: 5.2, color: ctx.theme.path, railColor: ctx.theme.trim }));
    plat(k, ctx, 7.6, 8.2, 2.4, 3, ctx.theme.path);
    k.box([5.1, (2.4 - ctx.base - 1) / 2 - 0.2, 0], [5, ctx.base + 1, 2.6], ctx.theme.metal);
  } },
  // ---- (2026-11-16, docs chapter 41) three sections only a request brings in (askOnly: never in the random mix, so
  // the courses built so far do not change) ----
  // 落ちてくるシャンデリア: chandeliers hang from two arches over a narrow walk; each drops to the floor, rests and is
  // pulled up again, in turn. Pass under one while it hangs (mechanics.js dodge: at least half the cycle up)
  chandelier: { name: '落ちてくるシャンデリア', askOnly: true, words: ['シャンデリア', '落ちてくる', '落ちて来る', '落下する', '降ってくる', '天井から', 'chandelier', 'falling'], len: 15, rise: 0, level: 3, build(k, ctx) {
    pad(k, ctx);
    plat(k, ctx, 2.5, 15, 0, 3, ctx.theme.path);
    for (const z of [-1.65, 1.65]) k.solid([8.75, 0.35, z], [12.5, 0.7, 0.3], ctx.theme.wallDark);
    const gold = '#d8b04a';
    [5.6, 11.0].forEach((x, i) => {
      // the arch it hangs from
      for (const z of [-1.9, 1.9]) k.solid([x, 3.6, z], [0.4, 7.2, 0.4], ctx.theme.wallDark);
      k.box([x, 7.3, 0], [0.5, 0.4, 4.3], ctx.theme.wallDark);
      // the shadow where it lands (a warning on the floor)
      k.cyl([x, 0.02, 0], [2.4, 0.03, 2.4], '#2a1a1a', { seg: 20 });
      const a = k.anim({ type: 'slide', ease: 'drop', dir: [0, -1, 0], amp: 5.3, period: 4.2, phase: i * 0.5, center: [x, 6.2, 0] });
      k.box([x, 6.95, 0], [0.08, 1.2, 0.08], '#5a5a5a', { a });
      k.part('torus', [x, 6.2, 0], [2.2, 0.16, 2.2], gold, { a, rx: Math.PI / 2, seg: 24 });
      k.part('sphere', [x, 6.15, 0], [0.7, 0.7, 0.7], gold, { a });
      for (let j = 0; j < 6; j++) {
        const t = j / 6 * Math.PI * 2, cx = x + Math.cos(t) * 1.05, cz = Math.sin(t) * 1.05;
        k.cyl([cx, 6.45, cz], [0.14, 0.4, 0.14], '#f4efe0', { a, seg: 6 });
        k.part('sphere', [cx, 6.72, cz], [0.18, 0.24, 0.18], ctx.theme.glow, { a, m: 'glow' });
      }
      k.collider([x, 6.2, 0], [2.0, 0.9, 3.2], false, { a, hazard: true, tag: 'falling', under: 0 });
    });
  } },
  // 滑る氷の床: two slabs of ice between low rails, poles to steer round, then snow to stop on (mechanics.js
  // slide_safe: sliding on at walking speed never runs off; dynamics.js keeps the player sliding while on ice)
  ice: { name: '滑る氷の床', askOnly: true, words: ['氷の床', '氷の上', 'つるつる', 'ツルツル', '滑る床', '滑りながら', '滑って進', 'すべる床', 'スケート', 'アイスバーン', '凍った床', '凍った湖', 'slippery', 'ice floor', 'skating'], len: 20, rise: 0, level: 2, build(k, ctx) {
    pad(k, ctx);
    // (2026-11-17) on a snow world the pale ice was lost in the white: a deeper blue there, and the rails in the accent
    const snowy = ctx.theme.base === 'snow';
    const iceC = snowy ? ['#6fb4e4', '#5aa2d8'] : ['#bfe6f5', '#a8daf0'];
    [[5, 10], [10, 15]].forEach(([x0, x1], i) => {
      const mid = (x0 + x1) / 2, len = x1 - x0;
      k.box([mid, -0.25, 0], [len, 0.5, 3.4], iceC[i]);
      k.collider([mid, -0.25, 0], [len, 0.5, 3.4], true, { slip: true, tag: 'ice' });
      k.box([mid, 0.01, 0], [len - 0.2, 0.02, 0.1], '#ffffff');
      k.box([mid, -0.6 - ctx.base / 2, 0], [0.7, ctx.base + 0.2, 0.7], ctx.theme.metal);
    });
    plat(k, ctx, 0, 5, 0, 3.4, ctx.theme.plaza);
    for (const z of [-1.85, 1.85]) k.solid([10, 0.3, z], [20, 0.6, 0.3], snowy ? ctx.theme.accent[0] : '#e8f4fa');
    for (const [x, z] of [[7.7, 0.7], [12.1, -0.7]]) { k.solid([x, 0.6, z], [0.35, 1.2, 0.35], ctx.theme.accent[0]); k.part('sphere', [x, 1.3, z], [0.45, 0.45, 0.45], '#ffffff'); }
    plat(k, ctx, 15, 20, 0, 3.4, '#f4f8fa');
  } },
  // 転がってくる雪玉: snowballs rolling down a walled lane toward the player (the barrels' section in snow)
  snowball: { name: '転がってくる雪玉', askOnly: true, words: ['雪玉', '雪だま', '雪の玉', '雪だるま', 'snowball'], len: 14, rise: 0, level: 3, build(k, ctx) {
    pad(k, ctx);
    plat(k, ctx, 2.5, 14, 0, 3, '#eef4f8');
    for (const z of [-1.65, 1.65]) k.solid([8.25, 0.3, z], [11.5, 0.6, 0.3], '#d8e8f0');
    for (const z of [-1.5, 1.5]) k.solid([13.6, 1.0, z], [0.5, 2.0, 0.5], ctx.theme.wallDark);
    k.box([13.6, 2.1, 0], [0.6, 0.3, 3.6], ctx.theme.wallDark);
    [0, 0.5].forEach(ph => {
      const a = k.anim({ type: 'slide', dir: [-1, 0, 0], amp: 10.5, period: 3.2, phase: ph, loop: true, center: [13.4, 0.55, 0] });
      k.part('sphere', [13.4, 0.55, 0], [1.1, 1.1, 1.1], '#ffffff', { a });
      k.part('sphere', [13.3, 0.75, 0.3], [0.3, 0.25, 0.3], '#e4eef5', { a });
      k.collider([13.4, 0.55, 0], [1.0, 1.1, 2.2], false, { a, hazard: true, tag: 'snowball' });
    });
  } },
};
MODULES.dive = DIVE_MODULE;
export const MODULE_IDS = Object.keys(MODULES);
// the sections a random mix may draw (the askOnly ones come only from a request)
export const RANDOM_MODULE_IDS = MODULE_IDS.filter(id => !MODULES[id].askOnly);
const MODULE_CHARS = { chandelier: 'C', ice: 'I', snowball: 'O', barrels: 'B', steps: 's', conveyor: 'c', gears: 'g', spring: 'S', lift: 'L', blink: 'b', mover: 'm', hammers: 'H', sweeper: 'w', beam: '=', enemies: 'E', pistons: 'P', wind: 'W', rings: 'o', climb: '/' };

// ---- path shapes (rectilinear waypoints in metres) -----------------------------------------------------------------
export const COURSE_SHAPES = {
  ...EXTRA_COURSE_SHAPES,
  loop: { name: '周回コース', words: ['周回', '一周', 'ぐるっと', 'ループ', 'loop', 'lap'], points: [[-27, 22], [27, 22], [27, -21], [-27, -21], [-27, 6]] },
  serpentine: { name: '蛇行コース', words: ['蛇行', 'ジグザグ', '折り返し', 'つづら'], points: [[-28, 21], [27, 21], [27, 0], [-27, 0], [-27, -21], [27, -21]] },
  // the inner turn keeps 18 m from the outer lines, so a band of floor runs between them and the goo reads as frames
  spiral: { name: '螺旋コース', words: ['螺旋', 'らせん', 'うずまき', '渦巻', '中心'], points: [[-28, 23], [27, 23], [27, -22], [-28, -22], [-28, 5], [9, 5], [9, -6]] },
  zigzag: { name: '斜行コース', words: ['往復', '三段', 'ジグザグ登り'], points: [[-28, 22], [20, 22], [20, 8], [-20, 8], [-20, -8], [20, -8], [20, -22], [-26, -22]] },
  // three laps around a central tower; every side climbs at least 2.2 m so the laps never collide
  tower: { name: '塔の周りを登るコース', words: ['ぐるぐる回りながら登', 'まわりを回りながら登', '塔の周り', '塔を登', '塔をぐるぐる', '巻きつく', 'タワー', '塔登り', '屋上を目指', '屋上まで登', 'ビルを登', '上へ上へと登', 'マストを登', 'マストや煙突', '煙突を登', 'tower climb', 'around a tower'], tower: true,
    points: [[-13, 13], [13, 13], [13, -13], [-13, -13], [-13, 13], [13, 13], [13, -13], [-13, -13], [-13, 13], [13, 13], [13, -13], [-13, -13], [-13, 0]] },
  // one long straight line seen from the side, on a long narrow island: the course climbs and drops back down
  // (a side-scroller's rhythm), with a backdrop of tall scenery along the back
  side: { name: '横に進む一本道', words: ['横スクロール', '横に進む', '横へ進む', '横移動', '一本道', 'まっすぐ', '真横', '2D', '横から見', 'side-scroll', 'sidescroller', 'side scrolling', 'side-on', 'straight line'],
    size: [116, 30], points: [[-46, 0], [48, 0]], backdrop: true, rhythm: true, count: 6, pitAll: true,
    drop: h => (h >= 2.2 ? Math.min(h - 0.2, h >= 4.5 ? 3 : 2.0) : 0) },
  // from the top of a 24 m rock in the middle, spiralling outward and down: each part starts on a ledge below the
  // last (drops of up to 3 m), the goal is near the ground at the outer edge. Rings are 12 m or more apart, so no
  // drop lands on an outer ring.
  descent: { name: '下っていくコース', words: ['スキー場', 'ゲレンデ', '斜面を下', 'スキー', '下る', '下って', '下りて', '降りて', '降りる', '下りる', '下山', '頂上から', '飛び降り', '下へ', '下に降', '落ちていく', 'descend', 'downhill', 'going down', 'down the mountain'],
    startH: 22, pitAll: true, points: [[6, 0], [12, 0], [12, -12], [-13, -12], [-13, 13], [25, 13], [25, -25], [-30, -25], [-30, 25], [20, 25]],
    drop: (h, t) => { const over = h - (22 * (1 - t) ** 1.2 + 0.4); return over > 0.5 ? Math.min(3, over) : 0; } },
  // the path splits after the start: a hard branch (moving hazards) and an easy branch (low climbs) meet again,
  // then one trunk goes on to the goal
  fork: { name: '分かれ道があって合流するコース', words: ['分かれ道', '分岐', '合流', '二手', 'ルートを選', '道を選', '選べる', '別ルート', 'branch', 'fork', 'split path', 'two routes', 'choose a path'],
    points: [[-30, 22], [-12, 22]],
    fork: { trunk: [[-30, 22], [-12, 22]], hard: [[-12, 22], [-12, 2], [26, 2]], easy: [[-12, 22], [26, 22], [26, 2]], tail: [[26, 2], [26, -22], [-28, -22], [-28, -6]], hardBox: [-17, 8, -7, 16], easyBox: [2, 17, 12, 27] } },
  // two lanes side by side with the same obstacles in the same order (race a friend), meeting before the goal
  race: { name: '2本の道で競争するコース', words: ['競争', '競走', 'レース', '対決', '並んで', '2本の道', '二本の道', '2つのコース', '二つのコース', '2レーン', '同じコース', 'どっちが速', 'どちらが速', '早い者勝ち', 'race', 'racing', 'two lanes', 'side by side', 'versus'],
    points: [[-30, 0], [-24, 0]], count: 99,
    race: { trunk: [[-30, 0], [-24, 0]], a: [[-24, 0], [-24, -12], [30, -12], [30, 0]], b: [[-24, 0], [-24, 12], [30, 12], [30, 0]], tail: [[30, 0], [12, 0]], boxA: [-4, -16.5, 4, -7.5], boxB: [-4, 7.5, 4, 16.5] } },
  // (round 2 of widening, 2026-11-17) ジェットコースターのレールの上を走る: the loop's round on a coaster track; asked only
  coaster: { name: 'ジェットコースターのレールを走るコース', words: ['ジェットコースターのレール', 'コースターのレール', 'レールの上を走', 'レールを伝', 'レールの上を進', 'roller coaster track'], askOnly: true, rails: true, points: [[-27, 22], [27, 22], [27, -21], [-27, -21], [-27, 6]] },
};

// ---- the course -----------------------------------------------------------------------------------------------------
export function planCourse(stage, { rng: layoutRng, course = {}, contents = null } = {}) {
  const { theme, rng } = stage;
  const lr = layoutRng || rng;
  // (a shape that is only asked for is never the random one; the list without them is the list it always was)
  const shapeId = course.shape && COURSE_SHAPES[course.shape] ? course.shape : lr.pick(Object.keys(COURSE_SHAPES).filter(id => !COURSE_SHAPES[id].askOnly));
  // (round 2, 2026-11-17) the walkways are a roller-coaster track: the coaster course, or a coaster asked on any course
  const rails = !!COURSE_SHAPES[shapeId].rails || (contents?.scenery || []).some(s => s.item === 'coaster');
  const recipe = COURSE_SHAPES[shapeId];
  // Change the silhouette without scaling an obstacle or its jump distance.
  // The five aspect ratios keep the island area virtually unchanged. Paths,
  // forks, merge points and their inspection boxes use the same transform.
  const [ax, az] = recipe.tower ? [1,1] : stage.streamFor('コースの輪郭').pick([[1,1],[1.15,.87],[.87,1.15],[1.08,.93],[.93,1.08]]);
  const point = p => [p[0]*ax,p[1]*az], bounds = b => b.map((v,i)=>v*(i%2?az:ax));
  const shape0 = { ...recipe, points:recipe.points.map(point),
    size:[(recipe.size?.[0]||COURSE_SIZE.width)*ax,(recipe.size?.[1]||COURSE_SIZE.depth)*az],
    ...(recipe.fork?{fork:{...recipe.fork,trunk:recipe.fork.trunk.map(point),hard:recipe.fork.hard.map(point),easy:recipe.fork.easy.map(point),tail:recipe.fork.tail.map(point),hardBox:bounds(recipe.fork.hardBox),easyBox:bounds(recipe.fork.easyBox)}}:{}),
    ...(recipe.race?{race:{...recipe.race,trunk:recipe.race.trunk.map(point),a:recipe.race.a.map(point),b:recipe.race.b.map(point),tail:recipe.race.tail.map(point),boxA:bounds(recipe.race.boxA),boxB:bounds(recipe.race.boxB)}}:{}),
  };
  // the island and the path can be made larger or smaller (course.scale, tuning.js): waypoints, island, pit and the
  // scenery bounds scale; the obstacle modules keep their real size (a jump stays a jump), so a longer path simply
  // carries more sections. The tower course's laps are tied to the tower and do not scale.
  // The new paths have many short legs. Leave enough room between their turn
  // pads for ten distinct obstacles when variety is requested.
  const varietyScale = shape0.backdrop || shape0.race ? 2 : EXTRA_COURSE_SHAPES[shapeId] ? 1.5 : 1.25;
  const S = shape0.tower ? 1 : Math.max(course.scale || 1, course.variety ? varietyScale : 0, course.modules?.includes('dive') ? 1.2 : 0);
  const sc = p => [p[0] * S, p[1] * S];
  const scBox = b => b.map(v => v * S);
  const shape = S === 1 ? shape0 : {
    ...shape0,
    points: shape0.points.map(sc),
    ...(shape0.size ? { size: [shape0.size[0] * S, shape0.size[1] * S] } : {}),
    ...(shape0.fork ? { fork: { trunk: shape0.fork.trunk.map(sc), hard: shape0.fork.hard.map(sc), easy: shape0.fork.easy.map(sc), tail: shape0.fork.tail.map(sc), hardBox: scBox(shape0.fork.hardBox), easyBox: scBox(shape0.fork.easyBox) } } : {}),
    ...(shape0.race ? { race: { trunk: shape0.race.trunk.map(sc), a: shape0.race.a.map(sc), b: shape0.race.b.map(sc), tail: shape0.race.tail.map(sc), boxA: scBox(shape0.race.boxA), boxB: scBox(shape0.race.boxB) } } : {}),
    // a long course would keep climbing (every module rises): from 7 m up it steps down again, at most 3 m at a time,
    // so it stays low over the pit instead of standing on ever taller pillars
    ...(S > 1 && !shape0.drop && !shape0.startH ? { drop: h => (h >= 7 ? Math.min(h - 3, 3) : 0) } : {}),
  };
  // shapes may bring their own island size (the side-on course is long and narrow)
  const W = shape.size?.[0] || COURSE_SIZE.width * S, D = shape.size?.[1] || COURSE_SIZE.depth * S;
  const sized = !!recipe.size;
  const map = new TileMap(W, D);
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
    const x = map.cx(i), z = map.cz(j);
    if (Math.abs(x / (W / 2)) ** 8 + Math.abs(z / (D / 2)) ** 8 < 0.97) map.set(i, j, { h: 0, s: 'ground' });
  }
  // the pit under the course; the start plaza and the goal garden are solid ground
  // (courses that end low cover the whole island: a ground rim would be a way round to the goal; the floor-freeing
  // rule below then gives back only floor that keeps its distance from the course)
  const pit = shape.pitAll ? [-W / 2, -D / 2, W / 2, D / 2] : sized ? [-W / 2 + 2, -D / 2 + 3, W / 2 - 2, D / 2 - 3] : [-34 * S * ax, -27 * S * az, 34 * S * ax, 27 * S * az];
  if (!shape.tower || stage.courseWater) map.rect(...pit, { h: -1.2, s: 'goo', depth: 0.6 }, c => !!c);
  else map.rect(...pit, { h: 0, s: 'grass' }, c => !!c);
  const pts = shape.points;
  const [sx, sz] = pts[0];
  const dir0 = Math.sign(pts[1][0] - sx) || 0, dirz0 = Math.sign(pts[1][1] - sz) || 0;
  // the descending course starts high on a rock: no plaza on the ground there
  if (!shape.startH) map.rect(sx - 9 * dir0 - 5 * Math.abs(dirz0), sz - 5 * Math.abs(dir0) - 9 * dirz0, sx + 5 * Math.abs(dirz0) + 0.1 * dir0, sz + 5 * Math.abs(dir0) + 0.1 * dirz0, { h: 0, s: 'plaza', noRail: true }, c => !!c);

  // module queue: words in the request first, then a varied mix with rising difficulty
  // (2026-11-17) a course that steps down ledges (descent) cannot keep a slide on ice from running off a ledge: no ice
  // there (the request's ice is then reported as not in this type)
  const wanted = course.modules?.length ? course.modules.filter(m => MODULES[m] && !(shape.drop && m === 'ice')) : [];
  // (2026-11-16) 「いろんな仕掛けが次々に」 (course.variety): the request-only sections join the mix, each used once
  // before any is used again; otherwise the random mix is drawn exactly as before
  const pool = lr.shuffle(RANDOM_MODULE_IDS.filter(id => !wanted.includes(id)));
  if (course.variety) pool.push(...MODULE_IDS.filter(id => MODULES[id].askOnly && !MODULES[id].explicitOnly && !wanted.includes(id)));
  // difficulty (course.difficulty): easy courses leave out the hardest mechanisms, hard ones take them first
  const queue = course.difficulty === 'easy' ? [...wanted, ...pool.filter(id => MODULES[id].level <= 2)]
    : course.difficulty === 'hard' ? [...wanted, ...pool.filter(id => MODULES[id].level >= 3), ...pool.filter(id => MODULES[id].level < 3)]
      : [...wanted, ...pool];

  // segments between waypoints; corners get turn pads
  const toSegs = list => {
    const out = [];
    for (let i = 0; i < list.length - 1; i++) {
      const [ax, az] = list[i], [bx, bz] = list[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      out.push({ ax, az, dx: (bx - ax) / len, dz: (bz - az) / len, len });
    }
    return out;
  };
  // a fork: the trunk to the fork, two branches (hard / easy) to the merge, then the trunk on to the goal
  const fork = shape.fork, race = shape.race;
  const segs = fork || race ? null : toSegs(pts);
  const totalLen = fork || race ? 0 : segs.reduce((n, sg) => n + sg.len, 0);
  let h = shape.startH || 0, checkpointEvery = course.checkpointEvery || lr.int(2,4), sinceCheck = 0;
  const placed = [], checkpoints = [], marks = [], connectorLines = [];
  const mark = (x0, z0, x1, z1, ch, w = 2) => marks.push({ x0: Math.min(x0, x1) - w, z0: Math.min(z0, z1) - w, x1: Math.max(x0, x1) + w, z1: Math.max(z0, z1) + w, ch });
  let ended = null;
  const uses = {};
  const restEvery=lr.int(3,5);
  let previousId = null;
  const tryNext = (room, filter) => {
    const chosen=Object.values(uses).reduce((a,b)=>a+b,0),progress=chosen/Math.max(1,maxModules-1);
    const target=course.difficulty==='hard'?2+progress:course.difficulty==='easy'?1+progress:1+2*progress;
    const options=queue.filter(id=>MODULES[id].len<=room&&(uses[id]||0)<maxUses&&id!==previousId&&(!filter||filter(id)));
    const pending=wanted.find(id=>!uses[id]&&options.includes(id));
    const rest=chosen>0&&chosen%restEvery===0&&options.includes('rest');
    const scored=options.filter(id=>(id!=='rest'||rest||wanted.includes(id))&&!(course.variety&&id==='rest'&&uses[id])).map(id=>({id,score:(id===pending?100:0)+(rest&&id==='rest'?80:0)+(course.variety&&!uses[id]?20:0)-Math.abs(MODULES[id].level-target)*3-(uses[id]||0)*2+lr.next()*3})).sort((a,b)=>b.score-a.score);
    for (const {id} of scored) {
      const q=queue.indexOf(id);
      queue.splice(q, 1); queue.push(id); uses[id] = (uses[id] || 0) + 1; previousId = id;
      if (filter?.took) filter.took(id);
      return id;
    }
    return null;
  };
  // a section count asked for (tuning.js) is per lane on the race: both lanes carry the same obstacles
  const maxModules0 = (course.count && race ? course.count * 2 : course.count) || (shape.count ? shape.count===99?99:lr.int(Math.max(4,shape.count-2),shape.count+2) : shape.tower ? lr.int(8,14) : fork ? lr.int(9,15) : lr.int(6,14));
  // many different sections asked for: at least twelve (the island's length still limits them)
  const maxModules = course.variety ? Math.max(maxModules0, 12) : maxModules0;
  // each mechanism twice at most; a long course (many sections) may use each one a few more times
  const maxUses = course.maxUses || 2;
  // (2026-11-24, docs chapter 49) a climb asked for (「頂上を目指す」): every side of the spiral and the zigzag gains at
  // least course.minRise too, so the goal is not a step above the start (it was 3.3-4.5 m on some seeds)
  // Flat module mixes still need the course's three walkable heights. Small
  // connecting stairs provide them without forcing a particular obstacle.
  const minRise = shape.tower ? 2.2 : shape.minRise || course.minRise || (shape.drop ? 0 : .6);
  const short = !!shape.tower;
  let walked = 0; // metres of course laid so far (the descending course drops toward its height profile)
  const pending = []; // the end of each branch, kept free for the stair that meets the merge height
  const lay = (list, { first = true, last = 'goal', siBase = 0, filter = null, reserveEnd = 0, padName = null } = {}) => list.forEach((seg, si0) => {
    const si = siBase + si0;
    const isLast = si0 === list.length - 1;
    const startOff = si0 === 0 && first ? 0 : 3; // past the corner pad
    const endOff = isLast && last === 'goal' ? 0 : 3;
    let x = startOff;
    const hStart = h;
    const reserve = minRise ? minRise / 0.3 * 0.4 + 0.3 : 0;
    const endRes = isLast ? reserveEnd : 0;
    const avail = seg.len - startOff - endOff - reserve - endRes;
    const ry = Math.atan2(-seg.dz, seg.dx);
    // choose modules for this segment
    const chosen = [];
    let rest = avail;
    while (placed.length + chosen.length < maxModules) {
      const last = chosen.length ? chosen[chosen.length - 1] : placed.length ? placed[placed.length - 1].id : null;
      const rhythm = shape.rhythm && !filter && last && MODULES[last].rise < 0.5 ? id => MODULES[id].rise >= 0.5 : null;
      const id = (rhythm && tryNext(rest - 1, rhythm)) || tryNext(rest - 1, filter);
      if (!id) break;
      chosen.push(id);
      rest -= MODULES[id].len;
    }
    const filler = chosen.length ? Math.max(0, rest) / (chosen.length + 1) : rest;
    const bridgeFlat = (from, to) => {
      if (to - from < 0.2) return;
      const inset=Math.min(.6,(to-from)/3);
      if(to-from>=1.5)connectorLines.push({id:'walkway',connect:true,p0:[seg.ax+seg.dx*(from+inset),seg.az+seg.dz*(from+inset)],p1:[seg.ax+seg.dx*(to-inset),seg.az+seg.dz*(to-inset)],h0:h,h1:h});
      mark(seg.ax + seg.dx * from, seg.az + seg.dz * from, seg.ax + seg.dx * to, seg.az + seg.dz * to, '-', 1);
      stage.piece(rails ? `コースターのレール${placed.length}_${si}_${Math.round(from)}` : `通路${placed.length}_${si}_${Math.round(from)}`, 'route', k => {
        k.at(seg.ax + seg.dx * from, h, seg.az + seg.dz * from, ry, kk => {
          if (rails) coasterTrack(kk, { theme, base: h, short }, 0, to - from, 0);
          else plat(kk, { theme, base: h, short }, 0, to - from, 0, 3, theme.path);
          if (to - from > 3) for (let c = 1.5; c < to - from - 1; c += 2.5) kk.at(c, 1.2, 0, 0, k3 => coin(k3));
        });
      }, { label: rails ? 'コースターのレール（上を走る）' : '通路' });
    };
    // courses that go down: step off a ledge onto the next part (never more than 3 m)
    let dropNo = 0;
    const dropHere = (at = x) => {
      if (!shape.drop || !placed.length) return;
      const d = shape.drop(h, totalLen ? (walked + at) / totalLen : 0);
      if (d <= 0.05) return;
      const from = [seg.ax + seg.dx * at, seg.az + seg.dz * at];
      h = Math.round((h - d) * 10) / 10;
      // a glowing arrow on the lower floor shows the way down
      stage.piece(`下りの段差${si + 1}_${++dropNo}`, 'dressing', k => k.at(from[0], h, from[1], ry, kk => { kk.box([0.9, 0.04, 0], [1.2, 0.05, 0.3], theme.glow, { m: 'glow' }); kk.box([1.4, 0.04, 0], [0.5, 0.05, 1.0], theme.glow, { m: 'glow', ry: Math.PI / 4 }); }), { label: '下りの段差' });
    };
    // Modules may run out well before the descending route ends. Keep long
    // connecting floors on its height profile too, with at least 6 m of
    // landing between drops and the same 3 m drop limit as the sections.
    const bridge = (from, to) => {
      if (shapeId !== 'descent') return bridgeFlat(from, to);
      const count = Math.max(1, Math.floor((to - from) / 6));
      for (let i = 0; i < count; i++) {
        const a = from + (to - from) * i / count;
        if (i) dropHere(a);
        bridgeFlat(a, from + (to - from) * (i + 1) / count);
      }
    };
    for (const id of chosen) {
      dropHere();
      bridge(x, x + filler);
      x += filler;
      const m = MODULES[id];
      const at = [seg.ax + seg.dx * x, seg.az + seg.dz * x];
      const index = placed.length;
      stage.piece(`${index + 1}. ${m.name}`, 'section', k => {
        k.at(at[0], h, at[1], ry, kk => {
          m.build(kk, { theme, rng, base: short ? 0.4 : h + 1.2, short, difficulty: course.difficulty });
          // A permanent exit landing before any subsequent drop or turn.
          plat(kk, { theme, base: h + 1.2, short }, m.len-.9, m.len+.1, m.rise, 4, theme.path);
        });
        sinceCheck++;
        if (sinceCheck >= checkpointEvery && index > 0) {
          sinceCheck = 0;
          const cp = [at[0] + seg.dx * 1.25, h, at[1] + seg.dz * 1.25];
          k.marker('checkpoint', cp, `チェックポイント（${m.name}の前）`);
          k.at(cp[0], h + 1.6, cp[2], ry + Math.PI / 2, kk => ring(kk, theme.glow, 2.6));
          checkpoints.push({ id: `cp${checkpoints.length}`, name: `チェックポイント${checkpoints.length + 1}`, p: cp });
        }
      }, { label: `${index + 1}. ${m.name}` });
      placed.push({ id, name: m.name, h, at, end:[at[0]+seg.dx*m.len,at[1]+seg.dz*m.len], branch: filter ? filter.branch : null });
      mark(at[0], at[1], at[0] + seg.dx * m.len, at[1] + seg.dz * m.len, MODULE_CHARS[id] || '?');
      h += m.rise;
      x += m.len;
    }
    if (avail - (x - startOff) > 2.5) dropHere();
    bridge(x, x + Math.max(0, avail - (x - startOff)) );
    x = startOff + avail;
    // climbing stairs so every side gains at least minRise (tower laps stay clear of each other)
    if (reserve) {
      const need = Math.max(0, minRise - (h - hStart));
      if (need > 0.05) {
        const run = need / 0.3 * 0.4;
        const sx0 = seg.ax + seg.dx * x, sz0 = seg.az + seg.dz * x;
        mark(sx0, sz0, sx0 + seg.dx * reserve, sz0 + seg.dz * reserve, '/', 1.5);
        stage.piece(`登り階段${si + 1}`, 'route', k => k.at(sx0, h, sz0, ry, kk => {
          kk.at(0, 0, 0, -Math.PI / 2, k3 => stairs(k3, { width: 3, rise: need, run, color: theme.path, railColor: theme.trim }));
          plat(kk, { theme, base: h, short }, run, reserve, need, 3, theme.path);
        }), { label: '登り階段' });
        h += need;
      } else bridge(x, x + reserve);
      x += reserve;
    }
    if (endRes) { pending.push({ seg, x, h, ry, si, len: endRes }); x += endRes; }
    walked += seg.len;
    if (!isLast || last === 'pad') {
      const cx = seg.ax + seg.dx * seg.len, cz = seg.az + seg.dz * seg.len;
      mark(cx, cz, cx, cz, '+', 3);
      stage.piece(isLast && padName ? padName : `曲がり角${si + 1}`, 'route', k => {
        k.at(cx, h, cz, 0, kk => {
          plat(kk, { theme, base: h, short }, -3, 3, 0, 6, theme.plaza);
          kk.cyl([0, 0.03, 0], [3.4, 0.05, 3.4], theme.accent[si % theme.accent.length], { seg: 24 });
          kk.at(2.4, 0, 2.4, 0, k3 => lamp(k3, theme));
        });
      }, { label: isLast && padName ? padName : '曲がり角' });
    } else if (last === 'goal') ended = { x: seg.ax + seg.dx * seg.len, z: seg.az + seg.dz * seg.len, dx: seg.dx, dz: seg.dz };
  });
  let branches = null, lanes = null;
  if (!fork && !race) lay(segs);
  else if (race) {
    // the start line, lane A (it picks its obstacles; its second one climbs if the first did not), lane B (the same obstacles in the same order, from the same
    // counters), stairs at the lane ends if their heights differ, the meeting point, the last stretch to the goal
    lay(toSegs(race.trunk), { last: 'pad', padName: 'スタートライン' });
    const h0 = h, RES = 5.2;
    const usesBefore = { ...uses }, prevBefore = previousId, cpBefore = sinceCheck;
    const pickedA = [];
    lay(toSegs(race.a), { first: false, last: 'open', siBase: 10, filter: Object.assign(id => (pickedA.length === 1 && !pickedA.some(q => MODULES[q].rise >= 2) ? MODULES[id].rise >= 2 : true), { branch: 'a', took: id => pickedA.push(id) }), reserveEnd: RES });
    const hA = h;
    h = h0; previousId = prevBefore; sinceCheck = cpBefore;
    for (const key of Object.keys(uses)) delete uses[key];
    Object.assign(uses, usesBefore);
    let nB = 0;
    lay(toSegs(race.b), { first: false, last: 'open', siBase: 20, filter: Object.assign(id => id === pickedA[nB], { branch: 'b', took: () => { nB++; } }), reserveEnd: RES });
    // a race whose lanes climb less than 5 m climbs 2.4 m more at both lane ends, so the course has three heights
    const H = Math.max(hA, h) + (Math.max(hA, h) - h0 < 5 ? 2.4 : 0);
    for (const pd of pending) {
      const need = H - pd.h;
      const sx0 = pd.seg.ax + pd.seg.dx * pd.x, sz0 = pd.seg.az + pd.seg.dz * pd.x;
      mark(sx0, sz0, sx0 + pd.seg.dx * pd.len, sz0 + pd.seg.dz * pd.len, need > 0.05 ? '/' : '-', 1.5);
      stage.piece(`合流への道${pd.si}`, 'route', k => k.at(sx0, pd.h, sz0, pd.ry, kk => {
        if (need > 0.05) {
          const run = need / 0.3 * 0.4;
          kk.at(0, 0, 0, -Math.PI / 2, k3 => stairs(k3, { width: 3, rise: need, run, color: theme.path, railColor: theme.trim }));
          plat(kk, { theme, base: pd.h, short }, run, pd.len, need, 3, theme.path);
        } else plat(kk, { theme, base: pd.h, short }, 0, pd.len, 0, 3, theme.path);
      }), { label: need > 0.05 ? '合流への階段' : '合流への通路' });
    }
    h = H;
    const [mx, mz] = race.tail[0];
    mark(mx, mz, mx, mz, '+', 3);
    stage.piece('合流点', 'route', k => k.at(mx, h, mz, 0, kk => {
      plat(kk, { theme, base: h, short }, -3, 3, 0, 6, theme.plaza);
      kk.cyl([0, 0.03, 0], [3.4, 0.05, 3.4], theme.glow, { seg: 24, m: 'glow' });
      kk.at(2.4, 0, 2.4, 0, k3 => lamp(k3, theme));
    }), { label: '合流点' });
    lay(toSegs(race.tail), { first: false, last: 'goal', siBase: 30 });
    lanes = { a: placed.filter(p => p.branch === 'a').map(p => p.id), b: placed.filter(p => p.branch === 'b').map(p => p.id) };
  } else {
    // trunk -> the fork pad; the hard branch (moving hazards) and the easy branch (low climbs), each ending in a
    // reserve that becomes a stair up to the higher branch's height; the merge pad; the trunk to the goal
    lay(toSegs(fork.trunk), { last: 'pad', padName: '分かれ道' });
    const hFork = h;
    const RES = 5.2, MAXRISE = 2.8;
    const hard = Object.assign(id => MODULES[id].level >= 3, { branch: 'hard' });
    let easyRise = 0;
    const easy = Object.assign(id => MODULES[id].level <= 2 && easyRise + MODULES[id].rise <= MAXRISE, { branch: 'easy', took: id => { easyRise += MODULES[id].rise; } });
    let hardRise = 0;
    hard.took = id => { hardRise += MODULES[id].rise; };
    const hardFilter = Object.assign(id => MODULES[id].level >= 3 && hardRise + MODULES[id].rise <= MAXRISE, { branch: 'hard', took: hard.took });
    lay(toSegs(fork.hard), { first: false, last: 'open', siBase: 10, filter: hardFilter, reserveEnd: RES });
    const hHard = h;
    h = hFork;
    lay(toSegs(fork.easy), { first: false, last: 'open', siBase: 20, filter: easy, reserveEnd: RES });
    const hEasy = h;
    const H = Math.max(hHard, hEasy);
    for (const pd of pending) {
      const need = H - pd.h;
      const sx0 = pd.seg.ax + pd.seg.dx * pd.x, sz0 = pd.seg.az + pd.seg.dz * pd.x;
      mark(sx0, sz0, sx0 + pd.seg.dx * pd.len, sz0 + pd.seg.dz * pd.len, need > 0.05 ? '/' : '-', 1.5);
      stage.piece(`合流への道${pd.si}`, 'route', k => k.at(sx0, pd.h, sz0, pd.ry, kk => {
        if (need > 0.05) {
          const run = need / 0.3 * 0.4;
          kk.at(0, 0, 0, -Math.PI / 2, k3 => stairs(k3, { width: 3, rise: need, run, color: theme.path, railColor: theme.trim }));
          plat(kk, { theme, base: pd.h, short }, run, pd.len, need, 3, theme.path);
        } else plat(kk, { theme, base: pd.h, short }, 0, pd.len, 0, 3, theme.path);
      }), { label: need > 0.05 ? '合流への階段' : '合流への通路' });
    }
    h = H;
    const [mx, mz] = fork.tail[0];
    mark(mx, mz, mx, mz, '+', 3);
    stage.piece('合流点', 'route', k => k.at(mx, h, mz, 0, kk => {
      plat(kk, { theme, base: h, short }, -3, 3, 0, 6, theme.plaza);
      kk.cyl([0, 0.03, 0], [3.4, 0.05, 3.4], theme.glow, { seg: 24, m: 'glow' });
      kk.at(2.4, 0, 2.4, 0, k3 => lamp(k3, theme));
    }), { label: '合流点' });
    lay(toSegs(fork.tail), { first: false, last: 'goal', siBase: 30 });
    branches = { hard: placed.filter(p => p.branch === 'hard').map(p => p.id), easy: placed.filter(p => p.branch === 'easy').map(p => p.id) };
  }

  // goal: a podium at the end with a big star
  const gx = ended.x + ended.dx * 4, gz = ended.z + ended.dz * 4;
  // A wider course needs a taller real beacon: the old fixed 14 m light
  // disappeared behind the central scenery on the new long paths. Keep the
  // stacked tower's calibrated sight angle, where a higher light hits a lap.
  const beaconHeight = shape.tower ? (shapeId === 'stack_run' ? 22 : 14.2) + (wanted.some(id=>MODULES[id]?.final)?12:0)
    : 14.2 * Math.max(1,Math.sqrt(W*D/(COURSE_SIZE.width*COURSE_SIZE.depth)));
  stage.piece('ゴールの台', 'landmark', k => {
    k.floor([gx, h - 0.4, gz], [8, 0.8, 8], theme.plaza);
    // on the tower course the podium hangs from the tower (a column would stand in the lower laps)
    if (shape.tower) k.box([(gx + Math.sign(gx) * 6.5) / 2, h - 0.6, gz], [Math.abs(gx) - 6.5 + 1, 0.4, 2], theme.metal);
    else k.box([gx, h - 0.8 - (h + 1.2) / 2, gz], [3, h + 1.2, 3], theme.wall[0]);
    for (const [ox, oz] of [[-3.6, -3.6], [3.6, -3.6], [-3.6, 3.6], [3.6, 3.6]]) { k.cyl([gx + ox, h + 0.9, gz + oz], [0.5, 1.8, 0.5], theme.accent[0]); k.part('sphere', [gx + ox, h + 2, gz + oz], [0.7, 0.7, 0.7], theme.glow, { m: 'glow' }); }
    k.cyl([gx, h + 0.03, gz], [5, 0.05, 5], theme.glow, { m: 'glow' });
    k.at(gx, h + 3.2, gz, 0, kk => star(kk, theme.glow, 2.6));
    // a beacon of light so the goal reads from anywhere on the course
    k.cyl([gx, h + (3 + beaconHeight) / 2, gz], [0.5, beaconHeight - 3, 0.5], theme.glow, { m: 'glow', shadow: false });
    k.part('sphere', [gx, h + beaconHeight, gz], [1.8, 1.8, 1.8], theme.glow, { m: 'glow' });
    k.cyl([gx + 2.6, h + 3, gz - 2.6], [0.14, 6, 0.14], theme.metal);
    k.box([gx + 3.4, h + 5.4, gz - 2.6], [1.6, 1.0, 0.06], theme.accent[1] || theme.accent[0]);
    k.marker('goal', [gx, h, gz + 2.2], 'ゴール（大きなスター）');
  }, { label: 'ゴールの台' });

  // The pit stays only round the course (framed pits under and beside the sections, as in the factory). A pit
  // cell becomes floor at the start's level when its whole 2 m square is
  //   - more than 1.5 m from every part of the course (moving parts counted over their whole sweep), and
  //   - more than 3.4 m from every surface of the course a player could step or jump onto from the floor (tops up to
  //     1.8 m; a jump climbs 1.25 m and reaches 2.7 m),
  // so the floor never lets a player walk round a section. Higher parts may stand over floor-level frames only
  // through the goo kept under them. The floor is a place for gardens, props and coins.
  const freed = [];
  if (!shape.tower) {
    const parts = [], low = [];
    const sweep = (an, p, s) => {
      if (an && an.center) {
        const r = Math.hypot(p[0] - an.center[0], p[1] - an.center[1], p[2] - an.center[2]) + Math.max(...s) / 2 + (an.type === 'slide' ? an.amp || 0 : 0);
        return { x0: an.center[0] - r, x1: an.center[0] + r, z0: an.center[2] - r, z1: an.center[2] + r };
      }
      return null;
    };
    const box = (p, s, a, slide = 0) => {
      const hx = (Math.abs(s[0] * Math.cos(a)) + Math.abs(s[2] * Math.sin(a))) / 2, hz = (Math.abs(s[0] * Math.sin(a)) + Math.abs(s[2] * Math.cos(a))) / 2;
      return { x0: p[0] - hx - slide, x1: p[0] + hx + slide, z0: p[2] - hz - slide, z1: p[2] + hz + slide };
    };
    for (const piece of stage.pieces) {
      if (!['route', 'section', 'landmark'].includes(piece.kind)) continue;
      for (const p of piece.parts) {
        const an = p.a !== undefined ? piece.anims[p.a] : null;
        parts.push(sweep(an, p.p, p.s) || box(p.p, p.s, p.r?.[1] || 0, an && an.type === 'slide' ? an.amp || 0 : 0));
      }
      for (const c of piece.colliders) {
        if (!c.walk) continue;
        const an = c.a !== undefined ? piece.anims[c.a] : null;
        const top = c.p[1] + c.s[1] / 2 + (an && an.type === 'lift' ? 0 : 0);
        if (top > 1.8 && !(an && an.type === 'lift')) continue;
        low.push(sweep(an && an.type !== 'lift' ? an : null, c.p, c.s) || box(c.p, c.s, c.ry || 0, an && an.type === 'slide' ? an.amp || 0 : 0));
      }
    }
    const gap = (x0, x1, z0, z1, b) => Math.hypot(Math.max(b.x0 - x1, 0, x0 - b.x1), Math.max(b.z0 - z1, 0, z0 - b.z1));
    for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) {
      const c = map.get(i, j);
      if (!c || c.s !== 'goo') continue;
      const x = map.cx(i), z = map.cz(j);
      if (parts.every(b => gap(x - 1, x + 1, z - 1, z + 1, b) > 1.5) && low.every(b => gap(x - 1, x + 1, z - 1, z + 1, b) > 3.4)) freed.push([i, j]);
    }
    for (const [i, j] of freed) map.set(i, j, { h: 0, s: (i + j) % 7 === 0 ? 'path' : 'ground' });
  }
  stage.piece('土台と床', 'terrain', k => {
    emitTerrain(k, map, theme, { baseY: -3 });
    emitSkirt(k, map, theme, rng, { baseY: -3 });
  }, { label: '土台と床', env: envOf(theme, 'athletic') });

  const startH = shape.startH || 0;
  if (startH) stage.piece('スタートの岩山', 'start', k => {
    const back = [sx - dir0 * 6, sz - dirz0 * 6];
    // the platform runs from behind the spawn to where the course starts; a rock column holds it up
    const len = 11, mid = [back[0] + dir0 * 0.5, back[1] + dirz0 * 0.5];
    const size = dir0 ? [len, 0.6, 10] : [10, 0.6, len];
    k.floor([mid[0], startH - 0.3, mid[1]], size, theme.plaza);
    k.box([mid[0], startH - 0.05, mid[1]], [size[0] - 0.4, 0.06, size[2] - 0.4], shade(theme.plaza, 1.08));
    k.part('rock', [back[0], startH / 2 - 0.6, back[1]], [8.5, startH + 1.2, 8.5], theme.rock[0], { m: 'rock' });
    k.part('rock', [back[0] - 1.5, startH * 0.3, back[1] + 1.8], [7, startH * 0.6, 6], theme.rock[1] || theme.rock[0], { m: 'rock' });
    k.collider([back[0], (startH - 0.6) / 2, back[1]], [7, startH - 0.6, 7], false);
    k.cyl([back[0], startH + 0.03, back[1]], [6, 0.04, 6], theme.accent[0], { seg: 40 });
    k.part('star', [back[0], startH + 0.08, back[1]], [3.6, 0.05, 3.6], theme.glow);
    k.marker('spawn', [back[0], startH, back[1]], 'スタート（岩山の上）');
    for (const s of [-1, 1]) k.at(sx - dir0 * 1.5 + s * 3.5 * Math.abs(dirz0), startH, sz - dirz0 * 1.5 + s * 3.5 * Math.abs(dir0), 0, kk => lamp(kk, theme));
    k.at(back[0] - dir0 * 3.5, startH, back[1] - dirz0 * 3.5 + 3, 0, kk => { kk.cyl([0, 2, 0], [0.14, 4, 0.14], theme.metal); kk.box([0.7, 3.5, 0], [1.4, 0.9, 0.06], theme.accent[1] || theme.accent[0]); });
  }, { label: 'スタートの岩山' });
  else stage.piece('スタート広場', 'start', k => {
    const back = [sx - dir0 * 6, sz - dirz0 * 6];
    k.cyl([back[0], 0.03, back[1]], [6, 0.04, 6], theme.accent[0], { seg: 40 });
    k.part('star', [back[0], 0.08, back[1]], [3.6, 0.05, 3.6], theme.glow);
    k.marker('spawn', [back[0], 0, back[1]], 'スタート広場');
    k.at(back[0] - dir0 * 3.5 - dirz0 * 3.5, 0, back[1] - dirz0 * 3.5 + dir0 * 3.5, Math.atan2(dir0, dirz0), kk => building(kk, theme, rng, { w: 7, d: 4.5, floors: 2, style: 'toy', wall: theme.teamA, accent: theme.accent[0] }));
    for (const s of [-1, 1]) k.at(sx - dir0 * 1.5 + s * 3 * Math.abs(dirz0), 0, sz - dirz0 * 1.5 + s * 3 * Math.abs(dir0), 0, kk => lamp(kk, theme));
  }, { label: 'スタート広場' });

  stage.piece('雲と飾り', 'dressing', k => {
    for (let i = 0; i < 10; i++) {
      // clouds on the camera's side (front and both sides in the overview) sit well below the island, so none covers
      // its rim or floor; the ones behind stay up in the sky
      const a = i / 10 * Math.PI * 2 + rng.range(-0.2, 0.2), r = 48 + rng.range(0, 12), y = lowOnCameraSide(a, rng.range(-6, 14));
      const rx = sized ? r - 48 + W / 2 + 12 : r * S, rz = sized ? r - 48 + D / 2 + 12 : r * 0.8 * S;
      for (let p = 0; p < 3; p++) k.part('sphere', [Math.cos(a) * rx + rng.range(-3, 3), y + rng.range(-0.6, 0.6), Math.sin(a) * rz + rng.range(-3, 3)], [rng.range(5, 9), rng.range(2.4, 4), rng.range(5, 8)], '#ffffff', { m: 'cloud', shadow: false });
    }
    for (const [x, z] of sized ? [[-W / 2 + 5, -D / 2 + 3], [W / 2 - 5, D / 2 - 3], [W / 2 - 5, -D / 2 + 3]] : [[-33 * S, -26 * S], [33 * S, 26 * S], [33 * S, -26 * S]]) k.at(x, 0, z, 0, kk => tree(kk, theme, rng, theme.tree, 0.8));
  }, { label: '雲と飾り' });

  // rising lava (or water): starts when test play starts, climbs toward the goal; a respawn resets it
  let escape = null;
  if (course.escape && !shape.startH) {
    const pathLen = fork ? [fork.trunk, fork.hard, fork.tail].reduce((n, l) => n + toSegs(l).reduce((m, sg) => m + sg.len, 0), 0) : race ? [race.trunk, race.a, race.tail].reduce((n, l) => n + toSegs(l).reduce((m, sg) => m + sg.len, 0), 0) : totalLen;
    const watery = ['canal_city', 'japanese_town', 'snow_fortress', 'forest_village', 'jungle_ruins'].includes(theme.id);
    const amp = Math.max(4, h - 1.6);
    const delay = 6;
    const speed = +(amp / (pathLen / 1.5 + 20)).toFixed(3);
    escape = { name: watery ? '水' : 'マグマ', speed, delay, seconds: Math.round(delay + amp / speed) };
    stage.piece(watery ? 'せり上がる水' : 'せり上がるマグマ', 'hazard', k => {
      const a = k.anim({ type: 'rise', amp, speed, delay, relative: true });
      const color = watery ? theme.water : '#ff5a1a';
      k.box([0, -1.0 - 20, 0], [W - 2, 40, D - 2], color, { a, m: watery ? 'water' : 'glow', shadow: false });
      for (let i = 0; i < 18; i++) k.part('sphere', [rng.range(-32, 32) * (W - 12) / 64, -0.95, rng.range(-26, 26) * (D - 8) / 52], [rng.range(1, 3), 0.3, rng.range(1, 3)], watery ? theme.foam : '#ffd060', { a, m: 'glow', shadow: false });
      k.collider([0, -1.0 - 20, 0], [W - 2, 40, D - 2], false, { a, hazard: true, tag: 'rising' });
    }, { label: watery ? 'せり上がる水' : 'せり上がるマグマ' });
  }
  // the central tower the course winds around
  if (shape.tower) stage.piece('中央の塔', 'landmark', k => {
    const top = h + 1;
    if (['volcano_forge', 'red_mesa', 'mining_settlement'].includes(theme.id)) {
      k.part('rock', [0, top / 2, 0], [13, top, 13], theme.rock[0], { m: 'rock' });
      k.collider([0, top / 2, 0], [13, top, 13], false);
      k.tags.add('rock_mountain');
      if (theme.id === 'volcano_forge') k.tags.add('volcano');
    } else k.solid([0, top / 2, 0], [13, top, 13], theme.wall[0]);
    for (let y = 2.2; y < top; y += 2.2) k.box([0, y, 0], [13.3, 0.25, 13.3], (y / 2.2) % 2 ? theme.accent[0] : shade(theme.wall[0], 0.85));
    for (let y = 3.3; y < top - 1; y += 4.4) for (const [x, z, ry] of [[0, 6.56, 0], [0, -6.56, Math.PI], [6.56, 0, Math.PI / 2], [-6.56, 0, -Math.PI / 2]]) k.at(x, y, z, ry, kk => { kk.box([-3, 0, 0], [1.1, 1.5, 0.08], theme.mood === 'night' ? theme.glow : '#3f5a6e', theme.mood === 'night' ? { m: 'glow' } : undefined); kk.box([3, 0, 0], [1.1, 1.5, 0.08], '#3f5a6e'); });
    k.at(0, top * 0.62, 6.6, 0, kk => { kk.cyl([0, 0, 0.15], [5, 0.3, 5], '#fff6e0', { rx: Math.PI / 2 }); kk.part('torus', [0, 0, 0.3], [5.2, 5.2, 0.5], theme.accent[0]); kk.box([0, 0.8, 0.35], [0.25, 1.8, 0.1], '#3a3a3a'); kk.box([0.6, 0, 0.35], [1.4, 0.2, 0.1], '#3a3a3a'); });
    // the asked centre piece (contents.js) is the tower itself: the course climbs it (「風車の塔を登る」). A windmill gets
    // a cap and sails on the front, a clock tower keeps its clock, anything else stands on the roof as its crown.
    const cp = contents?.centerpiece;
    if (cp === 'windmill') {
      k.part('dome', [0, top, 0], [13.6, 6, 13.6], theme.roof[0]);
      const hub = [0, top - 1.5, 7.4];
      k.cyl(hub, [1.4, 1.6, 1.4], theme.wood, { rx: Math.PI / 2 });
      const a = k.anim({ type: 'spin', axis: 'z', speed: 0.35, center: hub });
      for (let i = 0; i < 4; i++) {
        const t = i * Math.PI / 2 + Math.PI / 4;
        k.box([Math.cos(t) * 6.2, hub[1] + Math.sin(t) * 6.2, hub[2] + 0.5], [12.4, 0.4, 0.25], shade(theme.wood, 0.8), { rz: t, a });
        k.box([Math.cos(t) * 7 - Math.sin(t) * 1.3, hub[1] + Math.sin(t) * 7 + Math.cos(t) * 1.3, hub[2] + 0.55], [9.6, 2.4, 0.08], i % 2 ? '#f2ece0' : shade('#f2ece0', 0.92), { rz: t, a });
      }
      k.tags?.add('windmill');
    } else if (cp && cp !== 'clocktower') {
      k.box([0, top + 0.3, 0], [13.8, 0.6, 13.8], shade(theme.wall[0], 0.85));
      k.at(0, top + 0.6, 0, 0, kk => landmark(kk, { ...theme, landmarkScale: null }, rng, cp, 6));
    } else {
      k.part('pyr', [0, top + 2.5, 0], [14, 5, 14], theme.roof[0], { ry: Math.PI / 4 });
      k.cyl([0, top + 6, 0], [0.2, 3, 0.2], theme.metal);
      if (cp === 'clocktower') k.tags?.add('clocktower');
    }
  }, { label: contents?.centerpiece ? '中央の塔（依頼の主役）' : '中央の塔' });
  // scenery in the open parts of the pit: the world's landmark on a rock island where there is most room,
  // and small floating islands with trees and props elsewhere (decor only, never on the course)
  const clearance = (x, z) => Math.min(...marks.map(mk => Math.hypot(Math.max(mk.x0 - x, 0, x - mk.x1), Math.max(mk.z0 - z, 0, z - mk.z1))), 99);
  const spots = [];
  const spotX = sized ? W / 2 - 8 : 30 * S, spotZ = sized ? D / 2 - 5 : 24 * S;
  for (let x = -spotX; x <= spotX; x += 3) for (let z = -spotZ; z <= spotZ; z += 3) { const c = clearance(x, z); if (c > 5.5) spots.push({ x, z, c }); }
  spots.sort((a, b) => b.c - a.c);
  // an asked centre piece (the landmark island is the first one) goes to a roomy spot nearer the middle, where the
  // overview looks, rather than the roomiest one (often an end of a long island)
  if (contents?.centerpiece && spots.length) {
    const roomy = spots.filter(sp => sp.c >= Math.min(9, spots[0].c * 0.75));
    const mid = roomy.reduce((b, sp) => (!b || Math.hypot(sp.x, sp.z) < Math.hypot(b.x, b.z) ? sp : b), null);
    spots.splice(spots.indexOf(mid), 1);
    spots.unshift(mid);
  }
  const chosen = [];
  for (const sp of spots) { if (chosen.length >= 5) break; if (chosen.every(o => Math.hypot(o.x - sp.x, o.z - sp.z) > 11)) chosen.push(sp); }
  // more, smaller islands in the rest of the pit (the goal images have gardens between the sections, not one
  // lake); every island stays out of jumping reach of the course, as the first five do
  if (!shape.tower) for (const sp of spots) { if (chosen.length >= Math.round(11 * S * S)) break; if (chosen.every(o => Math.hypot(o.x - sp.x, o.z - sp.z) > 8.5)) chosen.push(sp); }
  // on the floor the pit gave back, an island becomes a garden bed standing on the floor
  const onFloor = (x, z) => map.get(map.ci(x), map.cj(z))?.s !== 'goo';
  if (!shape.tower) chosen.forEach((sp, i) => stage.piece(i === 0 ? '中央の景色' : `浮き島${i}`, i === 0 ? 'scenery' : 'dressing', k => {
    const r = Math.min(sp.c - 1.5, i === 0 ? 9 : i < 5 ? 4.5 : 3.6);
    const floor = onFloor(sp.x, sp.z), y = floor ? 0.25 : -0.1;
    if (floor) { k.cyl([sp.x, 0.12, sp.z], [r * 1.9, 0.24, r * 1.9], theme.grass, { seg: 16 }); k.cyl([sp.x, 0.1, sp.z], [r * 1.9 + 0.3, 0.2, r * 1.9 + 0.3], theme.trim, { seg: 16 }); }
    else { k.part('rock', [sp.x, -2.2, sp.z], [r * 2, 3.4, r * 2], theme.rock[i % theme.rock.length], { m: 'rock' }); k.cyl([sp.x, -0.4, sp.z], [r * 1.9, 0.6, r * 1.9], theme.grass, { seg: 12 }); }
    if (i === 0 && r > 5) k.at(sp.x, y, sp.z, rng.range(0, Math.PI * 2), kk => landmark(kk, theme, rng, theme.landmark, Math.min(7, r * 1.1)));
    else for (let t = 0; t < 3; t++) k.at(sp.x + rng.range(-r * 0.5, r * 0.5), y, sp.z + rng.range(-r * 0.5, r * 0.5), 0, kk => (t === 2 && rng.chance(0.5) ? crate(kk, theme, rng, 1) : tree(kk, theme, rng, theme.tree, 0.8)));
  }, { label: i === 0 ? '中央の景色' : '浮き島' }));
  // props, toy blocks and coin rows on the floor (low things only, nothing higher within 2 m)
  if (!shape.tower && freed.length) {
    const lower = (px, pz, cell) => { for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const c = map.get(map.ci(px) + di, map.cj(pz) + dj); if (c && c.h > cell.h + 0.01) return false; } return true; };
    // floor a player can walk to from the start (the inner floors ringed by frames are scenery: no coins there)
    const walk = new Set(), si = map.ci(sx - dir0 * 6), sj = map.cj(sz - dirz0 * 6), q = startH ? [] : [[si, sj]];
    walk.add(`${si},${sj}`);
    while (q.length) {
      const [i, j] = q.pop();
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = map.get(i + di, j + dj), key = `${i + di},${j + dj}`;
        if (c && c.s !== 'goo' && Math.abs(c.h) < 0.01 && !walk.has(key)) { walk.add(key); q.push([i + di, j + dj]); }
      }
    }
    const keep = [[sx - dir0 * 6, sz - dirz0 * 6, 5]];
    scatterProps(stage, createTown(stage, map, { keep, allow: lower }), '広場の飾り', { x0: sized ? -W / 2 : -36 * S, z0: sized ? -D / 2 : -28 * S, x1: sized ? W / 2 : 36 * S, z1: sized ? D / 2 : 28 * S, h: 0, max: Math.round(30 * S * S), gap: 2.2, kinds: ['planter', 'blocks', 'tree', 'crates', 'bench'] });
    scatterProps(stage, createTown(stage, map, { keep, allow: (px, pz, cell) => lower(px, pz, cell) && walk.has(`${map.ci(px)},${map.cj(pz)}`) }), '床のコイン', { x0: sized ? -W / 2 : -36 * S, z0: sized ? -D / 2 : -28 * S, x1: sized ? W / 2 : 36 * S, z1: sized ? D / 2 : 28 * S, h: 0, max: Math.round(12 * S * S), gap: 2.2, kinds: ['coins'] });
  }
  // tower course: gardens on the open lawn round the tower (low things only, 7.5 m or more from the course,
  // so none of them is a step onto a lap)
  if (shape.tower) {
    const gardens = [];
    for (const sp of spots) { if (gardens.length >= 16) break; if (Math.hypot(sp.x, sp.z) > 11 && gardens.every(o => Math.hypot(o.x - sp.x, o.z - sp.z) > 6)) gardens.push(sp); }
    gardens.forEach((sp, i) => stage.piece(`芝生の庭${i + 1}`, 'dressing', k => {
      const r = Math.min(sp.c - 2, 3.2);
      k.cyl([sp.x, 0.05, sp.z], [r * 2, 0.1, r * 2], shade(theme.grass, 1.12), { seg: 20 });
      k.cyl([sp.x, 0.12, sp.z], [r * 2 + 0.3, 0.12, r * 2 + 0.3], theme.trim, { seg: 20 });
      const things = ['tree', 'planter', 'crates', 'blocks'];
      things.forEach((t, j) => {
        const a = j / things.length * Math.PI * 2 + i, d = r * 0.5;
        k.at(sp.x + Math.cos(a) * d, 0.1, sp.z + Math.sin(a) * d, a, kk => {
          if (t === 'tree') tree(kk, theme, rng, theme.tree, 0.75);
          else if (t === 'planter') planter(kk, theme, rng, 1.6, 0.9);
          else if (t === 'crates') crate(kk, theme, rng, 0.9);
          else [[-0.35, 0.3], [0.35, 0.3], [0, 0.9]].forEach(([bx, by], b) => kk.solid([bx, by, 0], [0.6, 0.6, 0.6], theme.accent[(i + b) % theme.accent.length]));
        });
      });
    }, { label: `芝生の庭${i + 1}` }));
  }
  if (shape.backdrop) stage.piece('奥の背景', 'scenery', k => {
    for (let x = -W / 2 + 8, n = 0; x < W / 2 - 6; x += rng.range(6.5, 9), n++) {
      const z = -D / 2 + 2.2 + rng.range(-0.4, 0.4);
      if (n % 3 === 1) k.at(x, 0, z, 0, kk => tree(kk, theme, rng, theme.tree, rng.range(1.3, 1.8)));
      else {
        const hh = rng.range(7, 15), w = rng.range(4, 6.5);
        k.part('rock', [x, hh / 2 - 0.5, z], [w, hh, 3], rng.pick(theme.rock), { m: 'rock' });
        if (rng.chance(0.5)) k.part('sphere', [x, hh - 0.2, z], [w * 0.8, 1.4, 2.6], rng.pick(theme.foliage), { m: 'leaf' });
      }
    }
  }, { label: '奥の背景' });
  const names = placed.map(p => p.name);
  // the course drawn on the 2 m grid: island '.', pit '~', obstacles by letter, start '@', goal '*'
  mark(gx, gz, gx, gz, '*', 4);
  mark(sx - dir0 * 6, sz - dirz0 * 6, sx - dir0 * 6, sz - dirz0 * 6, '@', 3);
  const rows = [];
  for (let j = 0; j < map.D; j++) {
    let row = '';
    for (let i = 0; i < map.W; i++) {
      const x = map.cx(i), z = map.cz(j), c = map.get(i, j);
      const m = [...marks].reverse().find(mk => x >= mk.x0 && x <= mk.x1 && z >= mk.z0 && z <= mk.z1);
      row += m ? m.ch : !c ? ' ' : c.s === 'goo' ? '~' : '.';
    }
    rows.push(row);
  }
  const startP = [sx - dir0 * 6, startH, sz - dirz0 * 6];
  return {
    map,
    grid: rows.join(String.fromCharCode(10)),
    anchors: { spawn: [sx - dir0 * 6, startH, sz - dirz0 * 6], goal: [gx, h, gz + 2.2], landmarkTop: [gx, h + beaconHeight, gz] },
    ...(h > startH + 3 ? { returnPaths: [...[-1,1].flatMap(side => [-1,1].map(end => [
      [gx,h,gz+2.2], [side*(W/2+8),h,gz+2.2],
      [side*(W/2+8),(h+startH)/2,end*(D/2+8)], startP,
    ])), ...[-1,1].flatMap(side => [-1,1].map(end => [
      [gx,h,gz+2.2], [gx,h,side*(D/2+8)],
      [end*(W/2+8),(h+startH)/2,side*(D/2+8)], startP,
    ]))] } : {}),
    districts: [
      { id: 'start', name: startH ? 'スタート（岩山の上）' : 'スタート広場', p: [sx - dir0 * 6, startH, sz - dirz0 * 6] },
      ...checkpoints,
      { id: 'goal', name: 'ゴールの台', p: [gx, h, gz + 2.2] },
    ],
    sectionLines:[...placed.map(p=>({id:p.id,p0:p.at,p1:p.end,h0:p.h,h1:p.h+MODULES[p.id].rise,native:true})),...connectorLines],
    ...(fork ? {
      // either branch alone leads to the goal: closing the middle of one still leaves the other
      alternatives: [{ name: '難しい道', box: fork.hardBox }, { name: 'やさしい道', box: fork.easyBox }],
      altTargets: [{ id: 'goal', name: 'ゴールの台', p: [gx, h, gz + 2.2] }],
      altLabel: '分かれ道のどちらを通ってもゴールへ行ける',
    } : {}),
    ...(race ? {
      alternatives: [{ name: '北の道', box: race.boxA }, { name: '南の道', box: race.boxB }],
      altTargets: [{ id: 'goal', name: 'ゴールの台', p: [gx, h, gz + 2.2] }],
      altLabel: '2本の道のどちらを通ってもゴールへ行ける',
      // the two lanes are the same race: the same obstacles in the same order, and about the same length
      customChecks: ({ at, nav, search }) => {
        const inBox = (b, n) => n.x >= b[0] && n.x <= b[2] && n.z >= b[1] && n.z <= b[3];
        const lenVia = shut => { const s = search(at(startP), { blockedNodes: n => inBox(shut, n) }); const g = at([gx, h, gz + 2.2]); if (!s.reached(g)) return 0; const pts = nav.pathTo(s.prev, g); let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); return L; };
        const la = lenVia(race.boxB), lb = lenVia(race.boxA);
        const ratio = la && lb ? +(Math.min(la, lb) / Math.max(la, lb)).toFixed(2) : 0;
        const same = lanes.a.join() === lanes.b.join();
        return {
          checks: [{ id: 'race', ok: same && ratio >= 0.9 && lanes.a.length >= 2, label: '2本の道は同じ仕掛けが同じ順に並び、長さの差は1割以内', detail: `北${Math.round(la)}m・南${Math.round(lb)}m（比${ratio}）・仕掛け ${lanes.a.map(id => MODULES[id].name).join('→')}${same ? '' : ' ／ 南の道と違う'}` }],
          metrics: { laneRatio: ratio, laneModules: lanes.a.length },
        };
      },
    } : {}),
    course: { shape: shapeId, shapeName: shape.name, aspect:[ax,az], modules: placed.map(p => p.id), escape, ...(course.variety ? { variety: true, kindsAvailable: MODULE_IDS.filter(id=>!MODULES[id].explicitOnly||wanted.includes(id)).length } : {}), ...(branches ? { branches } : {}), ...(lanes ? { lanes } : {}), ...(startH ? { startHeight: startH } : {}) },
    story: (lanes ? `${shape.name}（1本の道に${lanes.a.length}区間）。スタートラインの先で、同じ仕掛けが同じ順に並ぶ2本の道に分かれます（${lanes.a.map(id => MODULES[id].name).join(' → ')}）。友だちと1本ずつ並んで走って、どちらが先に合流点を抜けてゴールの台の大きなスターを取るか競争できます。`
      : startH ? `${shape.name}（${names.length}区間）。高さ${startH}mの岩山の上から、段差を飛び降りながら${names.join(' → ')} と下っていき、高さ${Math.round(h * 10) / 10}mのゴールの台で大きなスターを取ります。`
      : branches ? `${shape.name}（${names.length}区間）。スタート広場の先で道が2つに分かれます。難しい道は${branches.hard.map(id => MODULES[id].name).join('・')}、やさしい道は${branches.easy.map(id => MODULES[id].name).join('・')}。合流点の後は ${placed.filter(p => !p.branch).slice(-4).map(p => p.name).join(' → ')} と進み、高さ${Math.round(h * 10) / 10}mのゴールの台で大きなスターを取ります。`
      : `${shape.name}（${names.length}区間）。スタート広場から ${names.join(' → ')} と進み、最後は高さ${Math.round(h * 10) / 10}mのゴールの台で大きなスターを取ります。`) +
      `${checkpoints.length}か所のチェックポイントで再開でき、落ちても最初からやり直しにはなりません。動く敵・振り子・回転バーに触れると直前のチェックポイントに戻ります。` +
      (names.includes(DIVE_MODULE.name) ? '水中区間は青い入口から飛びこみ、光る輪と矢印に沿って低いトンネルを潜ります。逆向きの流れを泳ぎ、出口の泡に乗って金色の岸へ上がります。Spaceで上、ShiftまたはCで下、向いた方へ泳げます。両脇の陸の道も通れます。' : '') +
      (escape ? `歩き出して${escape.delay}秒後から、下から${escape.name}がせり上がってきます（毎秒${escape.speed}m、約${escape.seconds}秒でゴールの手前まで）。追いつかれないように進みましょう。` : ''),
  };
}
