import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePlayStart } from '../src/core/playStart.js';
import { createSpatialWorld, surfaceTop } from '../src/core/spatialGeometry.js';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { createPlayProgress } from '../src/core/playProgress.js';

const ground = { id: 'g', role: 'ground', type: 'box', pos: [0, -.5, 0], size: [32, 1, 32], rot: [0, 0, 0] };
test('a dummy below generated relief starts and recovers on its real walkable surface without an idle fall', () => {
  const { objects } = compileTerrainDesign({ objects: [ground], terrainDesign: { enabled: true, baseHeight: 0, material: 'grass', hills: [{ x: 0, z: 0, radius: 10, rise: 3 }], ridges: [], pads: [], paths: [] } });
  const world = createSpatialWorld(objects), requested = [0, 0, 0];
  assert.equal(world.floor(0, 0, 0), -Infinity);
  const feet = resolvePlayStart(objects, world, requested), terrain = objects.find(o => o.id === '__generated_terrain');
  assert.equal(feet[1], surfaceTop(terrain, 0, 0));
  assert.ok(feet[1] > .6); assert.deepEqual(requested, [0, 0, 0]);
  let state = { x: feet[0], y: feet[1], z: feet[2], vy: 0 };
  for (let n = 0; n < 1200; n++) state = advanceWalker(world, state, 0, 0, 1 / 60);
  assert.ok(Math.abs(state.y - feet[1]) < 1e-6);
  assert.deepEqual(createPlayProgress(objects, world, feet).recover().feet, feet);
});
test('valid selected upper floors stay selected, while a start inside a solid is moved to clear ground', () => {
  const deck = { id: 'p', role: 'platform', type: 'box', pos: [0, 1.9, 0], size: [4, .2, 4], rot: [0, 0, 0] };
  const stage = [ground, deck], world = createSpatialWorld(stage);
  assert.deepEqual(resolvePlayStart(stage, world, [0, 2, 0]), [0, 2, 0]);
  assert.deepEqual(resolvePlayStart(stage, world, [8, 0, 8]), [8, 0, 8]);
  const blocked = [ground, { ...deck, id: 'wall', role: 'wall', pos: [0, 2, 0], size: [4, 4, 4] }];
  const blockedWorld = createSpatialWorld(blocked), feet = resolvePlayStart(blocked, blockedWorld, [0, 0, 0]);
  assert.ok(Math.hypot(feet[0], feet[2]) > 2);
  assert.equal(blockedWorld.blocked(feet[0], feet[2], feet[1]), false);
  assert.deepEqual(resolvePlayStart([], createSpatialWorld([]), [0, 5, 0]), [0, 5, 0]);
});
