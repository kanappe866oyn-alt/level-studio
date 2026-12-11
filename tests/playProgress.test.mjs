import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPlayProgress } from '../src/core/playProgress.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';

const box = (id, role, pos, size, name = id) => ({ id, role, pos, size, name, rot: [0, 0, 0] });
const ground = box('floor', 'ground', [0, -0.5, 0], [20, 1, 20]);
const checkpoint = box('rest', 'checkpoint', [0, 0.05, 0], [1.5, 0.1, 1.5]);
const goal = box('goal', 'goal', [4, 0.15, 0], [1.5, 0.3, 1.5]);
const setup = objects => createPlayProgress(objects, createSpatialWorld(objects), [-4, 0, 0]);

test('checkpoint arrival changes recovery position; goal reports once without ending the run', () => {
  const run = setup([ground, checkpoint, goal]);
  assert.deepEqual(run.recover().feet, [-4, 0, 0]);
  assert.equal(run.arrive([0, 0, 0]).checkpointCount, 1);
  assert.equal(run.arrive([0.1, 0, 0]), null);
  assert.deepEqual(run.recover().feet, [0, 0, 0]);
  assert.equal(run.arrive([4, 0, 0]).goalReached, true);
  assert.equal(run.arrive([4, 0, 0]), null);
  assert.deepEqual(run.recover().feet, [0, 0, 0]);
});

test('same horizontal position on another floor or while falling never activates a checkpoint', () => {
  const run = setup([ground, checkpoint, goal]);
  for (const y of [3, -3, 0.5]) assert.equal(run.arrive([0, y, 0]), null);
  assert.equal(run.snapshot().checkpointCount, 0);
});

test('nearby checkpoints across walls, gaps, or water do not activate', () => {
  const wall = box('wall', 'wall', [0.4, 1, 0], [0.1, 2, 3]);
  const water = box('water', 'water', [0.4, 0, 0], [0.1, 0.2, 3]);
  const split = [box('left', 'ground', [-5.05, -0.5, 0], [10, 1, 20]), box('right', 'ground', [5.55, -0.5, 0], [9, 1, 20])];
  for (const objects of [[ground, checkpoint, wall], [ground, checkpoint, water], [...split, checkpoint]]) {
    assert.equal(setup(objects).arrive([0.8, 0, 0]), null);
  }
});

test('returning to an earlier checkpoint updates respawn without increasing visited count', () => {
  const second = box('rest2', 'checkpoint', [3, 0.05, 0], [1.5, 0.1, 1.5]);
  const objects = [ground, checkpoint, second];
  const run = setup(objects);
  run.arrive([0, 0, 0]);
  assert.equal(run.arrive([3, 0, 0]).checkpointCount, 2);
  assert.equal(run.arrive([0, 0, 0]).checkpointCount, 2);
  assert.deepEqual(run.recover().feet, [0, 0, 0]);
  assert.equal(setup(objects).snapshot().checkpointCount, 0);
});

test('floating or unsafe markers are excluded and stages without targets remain supported', () => {
  const floating = { ...checkpoint, pos: [0, 3, 0] };
  const water = box('water', 'water', [0, 0, 0], [3, 0.2, 3]);
  assert.equal(setup([ground, floating]).snapshot().checkpointTotal, 0);
  assert.equal(setup([ground, checkpoint, water]).snapshot().checkpointTotal, 0);
  assert.equal(setup([ground]).snapshot().hasGoal, false);
});

test('generated natural stages activate both supported rest points and the elevated goal without editing objects', () => {
  for (const mode of ['free', 'platforming']) {
    const { objects } = buildNature(DEFAULT_NATURE_PLAN, mode);
    const before = structuredClone(objects), world = createSpatialWorld(objects);
    const run = createPlayProgress(objects, world, [-10, 0.4, 0]);
    const points = objects.filter(o => o.role === 'checkpoint' || o.role === 'goal');
    for (const point of points) {
      const feet = [point.pos[0], point.pos[1] - point.size[1] / 2, point.pos[2]];
      assert.ok(run.arrive(feet));
      if (point.role === 'checkpoint') run.recover().feet.forEach((value, i) => assert.ok(Math.abs(value - feet[i]) < 1e-6));
    }
    assert.equal(run.snapshot().checkpointCount, 2);
    assert.equal(run.snapshot().goalReached, true);
    assert.deepEqual(objects, before);
  }
});
