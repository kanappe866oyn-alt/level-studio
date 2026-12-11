import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('bridge rails retain supported dimensions through normalization and project restoration', () => {
  for (const channelWidth of [4, 10]) {
    const stage = buildNature({ ...DEFAULT_NATURE_PLAN, channelWidth });
    const rails = stage.objects.filter(o => o.role === 'barrier');
    assert.equal(rails.length, 4);
    const normalized = validateObjects(stage.objects);
    for (const rail of rails) {
      const bridge = stage.objects.find(o => rail.id.startsWith(`${o.id}_rail`));
      assert.ok(rail.size[0] <= bridge.size[0]);
      assert.ok(Math.abs(rail.pos[2] - bridge.pos[2]) + rail.size[2] / 2 <= bridge.size[2] / 2);
      assert.ok(Math.abs(rail.pos[1] - rail.size[1] / 2 - bridge.pos[1] - bridge.size[1] / 2) < 1e-6);
      const saved = normalized.find(o => o.id === rail.id);
      assert.deepEqual(saved.size, rail.size); assert.deepEqual(saved.pos, rail.pos); assert.equal(saved.variant, 2);
    }
    assert.deepEqual(validateProjectImport({ objects: stage.objects }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, stage.objects);
  }
});

test('rails block sideways walking while the bridge centre remains traversable from bank to bank', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN), world = createSpatialWorld(stage.objects);
  for (const bridge of stage.objects.filter(o => o.role === 'bridge')) {
    const top = bridge.pos[1] + bridge.size[1] / 2;
    let state = { x: 0, y: top, z: bridge.pos[2], vy: 0 };
    for (let i = 0; i < 100; i++) state = advanceWalker(world, state, 0, 0.05, 0.01);
    assert.ok(state.z - bridge.pos[2] < 1.4);
    assert.equal(state.y, top);
    assert.equal(world.dangerous(state.x, state.z, state.y), false);
    state = { x: -bridge.size[0] / 2 - 1, y: top, z: bridge.pos[2], vy: 0 };
    const destination = bridge.size[0] / 2 + 1;
    const steps = Math.ceil((destination - state.x) / 0.04), dx = (destination - state.x) / steps;
    for (let i = 0; i < steps; i++) state = advanceWalker(world, state, dx, 0, 0.01);
    assert.ok(Math.abs(state.x - destination) < 0.01);
    assert.equal(world.dangerous(state.x, state.z, state.y), false);
  }
});

test('plaza edging leaves the central path and side access open; athletic stages add no rail roles', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN), world = createSpatialWorld(stage.objects);
  assert.equal(stage.objects.filter(o => o.name === '展望広場の石の縁取り').length, 4);
  const goal = stage.objects.find(o => o.role === 'goal'), foot = goal.pos[1] - goal.size[1] / 2;
  let state = { x: goal.pos[0], y: foot, z: goal.pos[2], vy: 0 };
  for (let i = 0; i < 40; i++) state = advanceWalker(world, state, 0.05, 0, 0.01);
  assert.ok(Math.abs(state.x - goal.pos[0] - 2) < 0.01);
  assert.equal(world.dangerous(state.x, state.z, state.y), false);
  assert.equal(buildNature(DEFAULT_NATURE_PLAN, 'platforming').objects.some(o => o.role === 'barrier'), false);
});
