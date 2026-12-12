// (2026-12-12, docs chapter 76) practice targets of an FPS test play: on floor the player reaches, away from the
// start, spread out, the same for the same seed and round, moved by a new round.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateDiorama } from '../src/diorama/generate.js';
import { buildNavigation } from '../src/diorama/validate.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { placeTargets, TARGET } from '../src/diorama/targets.js';

const CASES = [['廃工場で撃ち合う', 1], ['雪の街で銃撃戦', 2], ['雪の街で銃撃戦', 3], ['城の中庭で陣取り', 4], ['小さな倉庫で戦う', 5], ['修道院の回廊で対戦する', 6]];

test('targets stand on reachable floor, away from the start and from each other', () => {
  for (const [text, seed] of CASES) {
    const r = generateDiorama({ text, mode: 'fps', seed, useAI: false });
    const start = r.report.playStart;
    const targets = placeTargets(r.objects, start, { seed });
    assert.ok(targets.length >= 3, `${text}/${seed}: ${targets.length} targets`);
    assert.ok(targets.length <= TARGET.maxCount);
    const world = createSpatialWorld(r.objects);
    const nav = buildNavigation(r.objects);
    const reach = nav.search(nav.nearest(start[0], start[2], start[1]));
    for (const t of targets) {
      const [x, y, z] = t.pos;
      assert.ok(Math.hypot(x - start[0], z - start[2]) >= TARGET.minFromStart, `${text}/${seed} ${t.id} near the start`);
      assert.ok(Math.abs(world.floor(x, z, y + 0.3, 1) - y) < 0.05, `${text}/${seed} ${t.id} not on the floor`);
      assert.ok(!world.blocked(x, z, y + 1.2), `${text}/${seed} ${t.id} inside something`);
      const node = nav.nearest(x, z, y);
      assert.ok(node != null && node >= 0 && reach.reached(node), `${text}/${seed} ${t.id} not reachable`);
      for (const o of targets) if (o !== t) assert.ok(Math.hypot(o.pos[0] - x, o.pos[2] - z) >= TARGET.spacing - 1e-6);
    }
  }
});

test('the same seed and round give the same targets, a new round moves them', () => {
  const r = generateDiorama({ text: '廃工場で撃ち合う', mode: 'fps', seed: 1, useAI: false });
  const a = placeTargets(r.objects, r.report.playStart, { seed: 1, round: 0 });
  const b = placeTargets(r.objects, r.report.playStart, { seed: 1, round: 0 });
  const c = placeTargets(r.objects, r.report.playStart, { seed: 1, round: 1 });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.map(t => t.pos), c.map(t => t.pos));
});

test('no targets without a stage or a start', () => {
  assert.deepEqual(placeTargets([], [0, 0, 0]), []);
  assert.deepEqual(placeTargets(null, [0, 0, 0]), []);
});
