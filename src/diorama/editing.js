// Editing a generated diorama by hand: pieces added from a list (built with the same kit in the stage's world),
// duplicates placed on a free spot, and "another variation" for added and duplicated pieces too. Everything is
// plain data so the editor, tests and saved projects use the same code; the checks run on the result.
import { createStage, stageToObjects } from './stage.js';
import { torii, stoneLantern, tieredFountain, slide, swing, jungleGym, parkedCar, treasureChest } from './kitParts.js';
import { SCENERY } from './contents.js';
import { createRng, hashString } from './rng.js';
import { generateDiorama } from './generate.js';
import { createSpatialWorld } from '../core/spatialGeometry.js';
import { building, tree, lamp, crate, barrel, bench, planter, marketStall, stairs, springPad, gearPlatform, blinkPlatform, rockLump, shade, mix, roofOn } from './kit.js';

const coverWall = (k, theme) => {
  k.solid([0, 0.55, 0], [2.4, 1.1, 0.8], theme.wall[0]);
  k.box([0, 0.6, 0.41], [2.2, 0.25, 0.04], theme.trim);
  k.box([0, 1.12, 0], [2.4, 0.06, 0.6], shade(theme.wall[0], 1.1));
};
// Sandbags: three staggered rows of flattened bags, 1 m high (low enough to shoot over, high enough to crouch at).
const sandbags = (k, theme, r) => {
  const bag = mix(theme.ground, '#b8a27a', 0.6);
  for (let row = 0; row < 3; row++) {
    const n = row === 2 ? 4 : 5, off = row % 2 ? 0.26 : 0;
    for (let i = 0; i < n; i++) k.part('sphere', [-1.04 + off + i * 0.52, 0.17 + row * 0.33, 0], [0.56, 0.36, 0.78], shade(bag, r.range(0.88, 1.08)));
  }
  k.collider([0, 0.5, 0], [2.6, 1.0, 0.8], false);
};
// An L-shaped low wall: cover from two sides at a corner.
const coverCorner = (k, theme) => {
  k.at(0, 0, 0, 0, kk => coverWall(kk, theme));
  k.at(-0.8, 0, 1.6, Math.PI / 2, kk => coverWall(kk, theme));
};
// A narrow plank on posts, 0.5 m up (a step onto it): a balance walk for an obstacle course.
const plankWalk = (k, theme) => {
  k.floor([0, 0.44, 0], [5.2, 0.12, 0.9], theme.wood);
  for (const x of [-2.2, 0, 2.2]) k.box([x, 0.19, 0], [0.24, 0.38, 0.7], shade(theme.wood, 0.7));
  for (const x of [-2.6, 2.6]) k.box([x, 0.505, 0], [0.06, 0.01, 0.9], theme.trim);
};
// Three blocks rising 0.5 m each with 0.7 m gaps: jumped, not walked.
const steppingBlocks = (k, theme, r) => {
  for (let i = 0; i < 3; i++) {
    const h = 0.5 * (i + 1), c = r.pick(theme.accent);
    k.floor([-2.1 + i * 2.1, h / 2, 0], [1.4, h, 1.4], c);
    k.box([-2.1 + i * 2.1, h + 0.02, 0], [1.1, 0.04, 1.1], theme.trim);
  }
};

// The list a person can add from. Each builds around its own origin with the base at y = 0. `modes` are the
// stage modes it is offered in (absent: every mode): cover for the shooting and free maps, mechanisms for the
// obstacle course only.
const COVER = ['fps', 'free'], COURSE = ['athletic'];
export const MODES = ['fps', 'free', 'athletic'];
export const ADDABLE = [
  { id: 'house', group: '建物', label: '小さな家', build: (k, t, r) => building(k, t, r, { w: r.pick([4.4, 5, 5.6]), d: r.pick([4.4, 5]), floors: r.pick([1, 2, 2]) }) },
  { id: 'tall', group: '建物', label: '3階建ての建物', build: (k, t, r) => building(k, t, r, { w: r.pick([5, 6]), d: 5, floors: 3, awning: r.chance(0.5) }) },
  { id: 'stall', group: '建物', label: '屋台', build: (k, t, r) => marketStall(k, t, r) },
  { id: 'tower', group: '建物', label: '見張り塔', build: (k, t, r) => {
    k.solid([0, 3, 0], [3, 6, 3], r.pick(t.wall));
    roofOn(k, t, r, { w: 3, d: 3, y: 6, style: t.building, color: r.pick(t.roof), wall: t.wall[0], accent: t.accent[0], low: true });
  } },
  { id: 'tree', group: '自然', label: '木', build: (k, t, r) => tree(k, t, r) },
  { id: 'grove', group: '自然', label: '木立（3本）', build: (k, t, r) => { for (const [x, z] of [[0, 0], [2.4, 1.2], [-1.8, 1.8]]) k.at(x, 0, z, 0, kk => tree(kk, t, r, t.tree, r.range(0.75, 1))); } },
  { id: 'rock', group: '自然', label: '岩', build: (k, t, r) => rockLump(k, t, r, r.range(2, 3), r.range(1.2, 2.2), r.range(1.8, 2.6)) },
  { id: 'planter', group: '自然', label: '花壇', build: (k, t, r) => planter(k, t, r, 2.2, 1.1) },
  { id: 'cover', group: '遮蔽', label: '低い壁（遮蔽）', modes: COVER, build: (k, t) => coverWall(k, t) },
  { id: 'crates', group: '遮蔽', label: '木箱の山', modes: COVER, build: (k, t, r) => { crate(k, t, r, 1.3); k.at(1.2, 0, 0.2, 0.2, kk => crate(kk, t, r, 1.1)); k.at(0.3, 1.3, 0, 0.4, kk => crate(kk, t, r, 0.9)); } },
  { id: 'barrels', group: '遮蔽', label: '樽', modes: COVER, build: (k, t, r) => { barrel(k, t, r); k.at(0.9, 0, 0.3, 0, kk => barrel(kk, t, r)); } },
  { id: 'sandbags', group: '遮蔽', label: '土嚢の壁', modes: ['fps'], build: (k, t, r) => sandbags(k, t, r) },
  { id: 'corner', group: '遮蔽', label: '低い遮蔽の角（L字）', modes: ['fps'], build: (k, t) => coverCorner(k, t) },
  { id: 'stairs', group: '通路', label: '階段（高さ1.2m）', build: (k, t) => { stairs(k, { width: 2.4, rise: 1.2, run: 1.6, color: t.path, nosing: t.trim }); } },
  { id: 'deck', group: '通路', label: '台（高さ1.2m・階段つき）', build: (k, t) => {
    k.floor([0, 0.6, 0], [3.6, 1.2, 3.6], shade(t.plaza, 0.92));
    k.at(0, 0, 1.8, 0, kk => { kk.push(0, 0, 1.6); stairs(kk, { width: 2.4, rise: 1.2, run: 1.6, color: t.path, nosing: t.trim }); kk.pop(); });
  } },
  { id: 'lamp', group: '小物', label: '街灯', build: (k, t) => lamp(k, t, t.lamp === 'wall' ? 'post' : t.lamp) },
  // stage 3 (2026-11-16, kitParts.js): the parts a request may name, offered by mode (walk and course get the
  // playground, the shooter gets parked cars as cover)
  { id: 'torii', group: '建物', label: '鳥居', build: (k, t) => torii(k, t, 3.4) },
  { id: 'stone_lantern', group: '小物', label: '石灯籠', build: (k, t) => stoneLantern(k, t) },
  { id: 'fountain3', group: '小物', label: '三段の噴水', modes: ['free', 'athletic'], build: (k, t) => tieredFountain(k, t) },
  { id: 'grave', group: '小物', label: '墓', build: (k, t, r) => SCENERY.grave.build(k, t, r) },
  { id: 'balloon', group: '小物', label: '風船', modes: ['free', 'athletic'], build: (k, t, r) => SCENERY.balloon.build(k, t, r) },
  { id: 'slide', group: '遊具', label: 'すべり台', modes: ['free', 'athletic'], build: (k, t, r) => slide(k, t, r) },
  { id: 'swing', group: '遊具', label: 'ブランコ', modes: ['free', 'athletic'], build: (k, t, r) => swing(k, t, r) },
  { id: 'jungle_gym', group: '遊具', label: 'ジャングルジム', modes: ['free', 'athletic'], build: (k, t, r) => jungleGym(k, t, r) },
  { id: 'bars', group: '遊具', label: '鉄棒', modes: ['free', 'athletic'], build: (k, t, r) => SCENERY.bars.build(k, t, r) },
  { id: 'car', group: '遮蔽', label: '止まっている車', modes: ['fps', 'free'], build: (k, t, r) => parkedCar(k, t, r) },
  { id: 'treasure', group: '小物', label: '宝箱', build: (k, t) => treasureChest(k, t) },
  { id: 'bench', group: '小物', label: 'ベンチ', build: (k, t) => bench(k, t) },
  { id: 'spring', group: '仕掛け', label: 'バネ', modes: COURSE, build: (k, t) => springPad(k, t, { power: 17 }) },
  { id: 'gear', group: '仕掛け', label: '回る歯車の足場', modes: COURSE, build: (k, t, r) => gearPlatform(k, t, { r: 2.8, h: 1.2, speed: r.pick([0.3, -0.3, 0.4]), color: r.pick(t.accent), plank: t.wood }) },
  { id: 'plank', group: '足場', label: '細い板の足場', modes: COURSE, build: (k, t) => plankWalk(k, t) },
  { id: 'steps', group: '足場', label: '飛び移る台（3段）', modes: COURSE, build: (k, t, r) => steppingBlocks(k, t, r) },
  { id: 'blink', group: '仕掛け', label: '開閉する足場', modes: COURSE, build: (k, t, r) => blinkPlatform(k, t, { w: 2.4, d: 2.4, h: 1.0, period: 3, phase: r.range(0, 1), color: r.pick(t.accent) }) },
];

// The stage's mode from its record (report, then plan); null for old saves or an unknown mode.
export function stageMode(session) {
  const m = session?.report?.mode ?? session?.plan?.mode;
  return MODES.includes(m) ? m : null;
}
// The items offered for a mode; every item when the mode is not known.
export function addableFor(mode) {
  return MODES.includes(mode) ? ADDABLE.filter(a => !a.modes || a.modes.includes(mode)) : ADDABLE;
}

// Build one listed item as an editor object at `pos` (x, floor height, z) turned by `ry`.
export function makeAddedPiece({ itemId, theme, pos, ry = 0, variation = 0, stageId = 'edit', serial = 1 }) {
  const item = ADDABLE.find(a => a.id === itemId);
  if (!item) return null;
  const seed = hashString(`${stageId}|${itemId}|${serial}`);
  const stage = createStage(theme, createRng(seed), { seed, variations: { [item.label]: variation } });
  stage.piece(item.label, 'added', k => item.build(k, theme, stage.rng), { label: item.label });
  const [obj] = stageToObjects(stage, { stageId: `${stageId}_add${serial}` }).filter(o => o.role === 'diorama');
  if (!obj) return null;
  // the piece was built around the origin; move it to the spot and turn it there
  const c = Math.cos(ry), s = Math.sin(ry);
  const [ox, oy, oz] = obj.pos;
  return {
    ...obj,
    id: `dio_${stageId}_add${serial}_${variation}`,
    name: `${item.label}（追加${serial}）`,
    pos: [+(pos[0] + ox * c + oz * s).toFixed(3), +(pos[1] + oy).toFixed(3), +(pos[2] - ox * s + oz * c).toFixed(3)],
    rot: [0, ry, 0],
    diorama: { ...obj.diorama, kind: 'added', title: item.label, added: { item: itemId, variation, serial, base: +pos[1].toFixed(3), origin: [+(pos[0] - (pos[0] + ox * c + oz * s)).toFixed(3), +(-oy).toFixed(3), +(pos[2] - (pos[2] - ox * s + oz * c)).toFixed(3)] } },
  };
}

// A floor spot near `around` (x, z) where a w x d footprint stands on one level with nothing in the way: the
// same colliders the walker uses are sampled every metre over the footprint (body height, hazards).
// `avoid(x, z, r)` (2026-12-04, docs chapter 61): true where a footprint of radius r must not stand
export function freeSpot(objects, around, w, d, { exclude = null, maxRing = 12, avoid = null } = {}) {
  const world = createSpatialWorld(objects.filter(o => o !== exclude));
  const xs = [], zs = [];
  for (let t = -w / 2; t <= w / 2 + 1e-6; t += Math.min(1, w)) xs.push(t);
  for (let t = -d / 2; t <= d / 2 + 1e-6; t += Math.min(1, d)) zs.push(t);
  for (let ring = 0; ring <= maxRing; ring++) {
    const r = ring * 2, n = ring ? 8 * ring : 1;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, x = around[0] + Math.cos(a) * r, z = around[1] + Math.sin(a) * r;
      const y = world.floor(x, z, 60);
      if (!Number.isFinite(y) || (avoid && avoid(x, z, Math.hypot(w, d) / 2))) continue;
      let ok = true;
      for (const dx of xs) { for (const dz of zs) {
        const f = world.floor(x + dx, z + dz, y + 0.1, 0.2);
        if (Math.abs(f - y) > 0.05 || world.blocked(x + dx, z + dz, y) || world.dangerous(x + dx, z + dz, y)) { ok = false; break; }
      } if (!ok) break; }
      if (ok) return [+x.toFixed(2), +y.toFixed(3), +z.toFixed(2)];
    }
  }
  return null;
}

// Add a listed item next to the selected piece (or near the middle of the stage).
export function addPiece(objects, { itemId, theme, near = null, stageId, serial }) {
  const probe = makeAddedPiece({ itemId, theme, pos: [0, 0, 0], stageId, serial });
  if (!probe) return null;
  const base = near ? [near.pos[0], near.pos[2]] : [0, 4];
  // a dense town leaves the big footprints (a house is 8.5 m square) their nearest clear floor further out
  const spot = freeSpot(objects, base, probe.size[0], probe.size[2], { maxRing: 18 });
  if (!spot) return null;
  return makeAddedPiece({ itemId, theme, pos: spot, stageId, serial });
}

// Copy a piece onto a free spot beside it; generated pieces remember which piece they came from.
export function duplicatePiece(objects, obj, { serial }) {
  // the copy's footprint (turned with the piece), searched outward from just beside the original
  const c = Math.abs(Math.cos(obj.rot?.[1] || 0)), sn = Math.abs(Math.sin(obj.rot?.[1] || 0));
  const w = obj.size[0] * c + obj.size[2] * sn, d = obj.size[0] * sn + obj.size[2] * c;
  // only the core has to be clear: roofs, eaves and railings may overhang paths and props
  const shiftTo = freeSpot(objects, [obj.pos[0] + w + 1, obj.pos[2]], Math.min(w * 0.7, 20), Math.min(d * 0.7, 20), { maxRing: 20 });
  if (!shiftTo) return null;
  const copy = structuredClone(obj);
  copy.id = `${obj.id}_copy${serial}`;
  copy.name = `${obj.name.replace(/（複製\d+）$/, '')}（複製${serial}）`;
  // the copy stands on the floor found there as high as the original stands on its own floor
  copy.pos = [shiftTo[0], +(shiftTo[1] + (obj.pos[1] - floorUnder(objects, obj))).toFixed(3), shiftTo[2]];
  copy.diorama = { ...copy.diorama, copyOf: obj.diorama?.copyOf || (obj.diorama?.added ? null : obj.name), variation: obj.diorama?.variation || 0 };
  return copy;
}
// the floor height an object stands on (the highest floor under its centre from the other pieces)
function floorUnder(objects, obj) {
  const world = createSpatialWorld(objects.filter(o => o !== obj));
  const f = world.floor(obj.pos[0], obj.pos[2], obj.pos[1] + obj.size[1] / 2 + 0.5);
  return Number.isFinite(f) ? f : obj.pos[1] - obj.size[1] / 2;
}

// "この部分を別案に" for a piece the person added or duplicated: rebuild it with the next variation in place.
export function rerollEdited(obj, session, theme) {
  const d = obj.diorama || {};
  if (d.added) {
    // the same origin point (where it was set down, plus any move since) and the same turn
    const o = d.added.origin || [0, -(obj.size[1] / 2), 0];
    const at = [obj.pos[0] + o[0], obj.pos[1] + o[1], obj.pos[2] + o[2]];
    const next = makeAddedPiece({ itemId: d.added.item, theme, pos: at, ry: obj.rot?.[1] || 0, variation: d.added.variation + 1, stageId: session.report?.seed ?? 'edit', serial: d.added.serial });
    if (!next) return null;
    return { ...next, id: `${obj.id.replace(/_\d+$/, '')}_${d.added.variation + 1}`, name: obj.name };
  }
  if (d.copyOf) {
    const variation = (d.variation || 0) + 1;
    const request = { ...session.request, seed: session.report.seed, layout: session.report.layout, pieceVariation: { ...(session.request.pieceVariation || {}), [d.copyOf]: variation + 100 } };
    const fresh = generateDiorama(request).objects.find(o => o.role === 'diorama' && o.name === d.copyOf);
    if (!fresh) return null;
    const foot = obj.pos[1] - obj.size[1] / 2;
    return { ...fresh, id: `${obj.id}_v${variation}`, name: obj.name, pos: [obj.pos[0], +(foot + fresh.size[1] / 2).toFixed(3), obj.pos[2]], rot: obj.rot, diorama: { ...fresh.diorama, copyOf: d.copyOf, variation } };
  }
  return null;
}

// What changed in the checks between two results (for the one-line note after each edit).
export function checkChange(before, after) {
  if (!after) return null;
  const was = new Map((before?.checks || []).map(c => [c.id, c.ok]));
  const broke = after.checks.filter(c => !c.ok && was.get(c.id) !== false);
  const fixed = after.checks.filter(c => c.ok && was.get(c.id) === false);
  const passed = after.checks.filter(c => c.ok).length;
  return { passed, total: after.checks.length, broke: broke.map(c => c.label), fixed: fixed.map(c => c.label) };
}
