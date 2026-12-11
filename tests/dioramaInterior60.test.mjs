// docs chapter 60, stage 0: the variety yardstick of indoor and building + grounds stages (src/diorama/interiorMeasure.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { planSignature, planSimilarity, layoutSimilarity, planSymmetry, furnitureStats, SAME_PLAN } from '../src/diorama/interiorMeasure.js';
import { INTERIOR_PROMPTS } from '../tools/diorama_interior_prompts.mjs';

const build = (text, mode, seed) => generateDiorama({ text, mode, seed });

test('ch.60 yardstick: the same build is the same plan, a mirrored plan too, other types are apart', () => {
  const a = planSignature(build('お屋敷の中を探検したい', 'free', 11));
  assert.equal(planSimilarity(a, a), 1);
  const flipped = { wall: new Set([...a.wall].map(k => { const [x, z] = k.split(',').map(Number); return `${-x - 1},${z}`; })), big: new Set() };
  assert.ok(planSimilarity({ wall: a.wall, big: new Set() }, flipped) > 0.99);
  const c = planSignature(build('校舎と校庭を歩きたい', 'free', 11));
  assert.ok(planSimilarity(a, c) < SAME_PLAN && layoutSimilarity(a, c) < SAME_PLAN);
  // (stage 1) the house walk is no longer a mirror image of itself unless asked
  assert.ok(planSymmetry(a) < 0.95);
});

test('ch.60 yardstick: furniture is read from the colliders (against a wall / out in the room)', () => {
  const f = furnitureStats(build('お屋敷の中を探検したい', 'free', 11));
  assert.ok(f.pieces > 20);
  assert.equal(f.wall + f.middle, f.pieces);
});

test('ch.60 fixed requests: 35, four groups, ids unique', () => {
  assert.equal(INTERIOR_PROMPTS.length, 35);
  assert.equal(new Set(INTERIOR_PROMPTS.map(p => p.id)).size, 35);
  assert.deepEqual([...new Set(INTERIOR_PROMPTS.map(p => p.group))], ['indoor-free', 'indoor-fps', 'indoor-ath', 'grounds']);
});

// ---- stage 1: floor plans from a graph of rooms (src/diorama/floorGraph.js, plans/indoorGraph.js) ----
import { roomGraph, rewriteGraph, layoutGraph, wantsSymmetry } from '../src/diorama/floorGraph.js';
import { readFloorplan } from '../src/diorama/contents.js';
import { createRng } from '../src/diorama/rng.js';
import { CATALOG, catalogRequest } from '../src/diorama/catalog.js';

test('ch.60 stage 1: the same house request gives other plans on other seeds, every room reachable, checks pass', () => {
  const sigs = [];
  for (const seed of [3, 4, 5]) {
    const r = build('お屋敷の中を探検したい', 'free', seed);
    assert.equal(r.report.layout, 'mansion');
    assert.ok(r.report.checks.every(c => c.ok), r.report.checks.filter(c => !c.ok).map(c => c.id + ':' + c.detail).join(' '));
    assert.ok(r.report.checks.some(c => c.id === 'allRooms' && c.ok));
    sigs.push(planSignature(r));
  }
  assert.ok(planSimilarity(sigs[0], sigs[1]) < 0.95 && planSimilarity(sigs[1], sigs[2]) < 0.95);
});

test('ch.60 stage 1: left-right mirrored only when asked (a castle, an FPS match), else not', () => {
  assert.equal(wantsSymmetry('お城の中を散策する', 'castle', false), true);
  assert.equal(wantsSymmetry('お屋敷の中を探検したい', 'house', false), false);
  assert.equal(wantsSymmetry('病院の中で5対5', 'hospital', true), true);
  assert.equal(wantsSymmetry('お屋敷の中で撃ち合い', 'house', true), false);
  const rng = createRng(7);
  const p = layoutGraph(rewriteGraph(roomGraph({ text: 'お城の中', free: true, rng, half: true }), rng), rng, { symmetric: true });
  assert.ok(p.symmetric);
  assert.ok(planSymmetry(planSignature(build('お城の中を散策する', 'free', 21))) > 0.9);
});

test('ch.60 stage 1: an FPS indoor build that is not mirrored keeps the two teams even (the walk check)', () => {
  const r = build('お屋敷の中で撃ち合い', 'fps', 104);
  assert.equal(r.report.layout, 'indoor');
  assert.ok(r.report.checks.find(c => c.id === 'balance').ok);
});

test('ch.60 stage 1: the AI floorplan field is read with names and links only, and builds its rooms', () => {
  const fp = readFloorplan({ rooms: [{ name: '玄関', kind: 'room', size: 'medium', dead: false }, { name: '廊下', kind: 'corridor', size: 'large', dead: false }, { name: '書斎', kind: 'study', size: 'small', dead: true }, { name: 'x', kind: 'nope', size: 'huge' }], links: [{ from: '玄関', to: '廊下' }, { from: '廊下', to: '書斎' }, { from: '廊下', to: '無い部屋' }], symmetric: false });
  assert.equal(fp.rooms.length, 3);
  assert.equal(fp.links.length, 2);
  const g = roomGraph({ contents: { floorplan: fp }, free: true, rng: createRng(1) });
  assert.equal(g.from, 'ai');
  assert.deepEqual(g.nodes.map(n => n.name), ['玄関', '廊下', '書斎']);
});

test('ch.60 stage 1: the catalog indoor maps keep the plan of 0.1.90 (classic)', () => {
  const e = CATALOG.find(x => x.layout === 'indoor');
  const req = catalogRequest(e);
  assert.equal(req.classic, true);
  const r = generateDiorama(req);
  assert.ok(r.plan.variant.spawnRows, 'the classic plan reports its spawn rows');
});

// ---- stage 2: furniture by what a room is for (src/diorama/furnishRooms.js) ----
import { furnishRoom, FOOT } from '../src/diorama/furnishRooms.js';
const cellBox = (c, r) => [c * 4, r * 4, c * 4 + 4, r * 4 + 4];

test('ch.60 stage 2: a bedroom has its bed head to a wall with side tables; a dining room a table with chairs round it', () => {
  const bed = furnishRoom({ room: { cells: [[0, 0], [1, 0]] }, doors: [[8, 2]], cellBox, rng: createRng(1), kind: 'bedroom' });
  const b = bed.items.find(o => o.k === 'bed');
  assert.ok(b, 'a bed');
  assert.ok(bed.items.filter(o => o.k === 'nightstand').every(n => Math.hypot(n.x - b.x, n.z - b.z) < 1.6), 'side tables beside the bed');
  assert.ok(bed.groups.some(g => g.kind === 'wall'));
  const din = furnishRoom({ room: { cells: [[0, 0], [1, 0], [0, 1], [1, 1]] }, doors: [[4, 8], [8, 2]], cellBox, rng: createRng(2), kind: 'dining' });
  const tables = din.items.filter(o => /^table/.test(o.k)), chairs = din.items.filter(o => o.k === 'chair');
  assert.ok(tables.length && chairs.length >= 4);
  assert.ok(chairs.every(c => tables.some(t => Math.hypot(c.x - t.x, c.z - t.z) < 2.2)), 'every chair at a table');
});

test('ch.60 stage 2: the door fronts stay clear, and other seeds choose other groups or places', () => {
  const doors = [[0, 2], [8, 6]];
  const seen = new Set();
  for (let seed = 1; seed <= 6; seed++) {
    const r = furnishRoom({ room: { cells: [[0, 0], [1, 0], [0, 1], [1, 1]] }, doors, cellBox, rng: createRng(seed), kind: 'lounge' });
    for (const o of r.items) {
      if (['rug', 'runner', 'painting'].includes(o.k)) continue;
      for (const [dx, dz] of doors) assert.ok(Math.hypot(o.x - dx, o.z - dz) > 1.2, `${o.k} in front of a door`);
    }
    seen.add(JSON.stringify(r.groups.map(g => [g.kind, g.variant, g.turn])) + r.items.filter(o => o.k === 'sofa').map(o => `${o.x.toFixed(1)},${o.z.toFixed(1)}`).join(' '));
  }
  assert.ok(seen.size >= 3, [...seen].join(' / '));
  assert.ok(FOOT.chair(0.8)[0] > 0);
});

test('ch.60 stage 2: the furniture of the indoor types stands in groups, and every room is still reached', () => {
  for (const [text, mode, seed] of [['お屋敷の中を探検したい', 'free', 7], ['お屋敷の中で撃ち合い', 'fps', 8]]) {
    const r = build(text, mode, seed);
    assert.ok(r.report.checks.every(c => c.ok), r.report.checks.filter(c => !c.ok).map(c => c.id).join(','));
    const f = furnitureStats(r);
    assert.ok(f.groups >= 3 && f.middle >= 10, JSON.stringify(f));
  }
});
