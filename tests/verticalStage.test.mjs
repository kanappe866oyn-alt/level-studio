import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSpatialWorld, snapToSupports, boxesOverlap, worldXZ } from '../src/core/spatialGeometry.js';
import { analyzeWalkability } from '../src/core/walkability.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { STARTER_SCENES } from '../src/core/starterScenes.js';

const box = (id, role, pos, size, yaw = 0) => ({ id, role, type: 'box', pos, size, rot: [0, yaw, 0], variant: 1 });
const ground = box('ground', 'ground', [0, -0.5, 0], [20, 1, 20]);
const upper = box('upper', 'bridge', [0, 2.8, 4], [6, 0.4, 4]);
const stair = box('stairs', 'climb', [0, 1.5, -1], [2, 3, 6]);
const spawn = box('spawn', 'spawn', [0, 0.05, -6], [1, 0.1, 1]);
const goal = box('goal', 'goal', [0, 3.1, 4], [1, 0.2, 1]);
const stage = [ground, upper, stair, spawn, goal];

test('grounded objects keep their intended floor, including elevated and shifted ground', () => {
  const prefabs = { goal: { groundSnap: true }, spawn: { groundSnap: true } };
  const snapped = snapToSupports(stage, prefabs);
  assert.equal(snapped.find(o => o.id === 'goal').pos[1], 3.1);
  const shifted = snapToSupports([box('g', 'ground', [0, 4.5, 0], [10, 1, 10]), box('s', 'spawn', [0, 5.2, 0], [1, 0.2, 1])], prefabs);
  assert.equal(shifted[1].pos[1], 5.1);
  const unsupported = box('floating', 'goal', [8, 9, 8], [1, 1, 1]);
  assert.equal(snapToSupports([ground, unsupported], prefabs)[1], unsupported);
});

test('two floors at the same XZ stay separate; disconnected upper goal is rejected', () => {
  const disconnected = analyzeWalkability(stage.filter(o => o.id !== 'stairs'));
  assert.equal(disconnected.levels, 2);
  assert.equal(disconnected.status, 'warning');
  assert.deepEqual(disconnected.unreachable, [{ from: 'spawn', to: 'goal' }]);
  const connected = analyzeWalkability(stage);
  assert.equal(connected.status, 'checked', JSON.stringify(connected));
});

test('stairs can be walked up and down with the rendered step geometry', () => {
  const world = createSpatialWorld(stage);
  let state = { x: 0, y: 0, z: -6, vy: 0 };
  for (let i = 0; i < 200; i++) state = advanceWalker(world, state, 0, 0.05, 0.01);
  assert.ok(state.z > 3.9, JSON.stringify(state));
  assert.ok(Math.abs(state.y - 3) < 0.01, JSON.stringify(state));
  for (let i = 0; i < 200; i++) state = advanceWalker(world, state, 0, -0.05, 0.01);
  for (let i = 0; i < 50; i++) state = advanceWalker(world, state, 0, 0, 0.01);
  assert.ok(state.z < -5.9, JSON.stringify(state));
  assert.ok(Math.abs(state.y) < 0.01);
});

test('a yaw-rotated stair connects and can be climbed along its local +Z axis', () => {
  const rotated = stage.map(o => { const [x, z] = worldXZ({ pos: [0, 0, 0], rot: [0, Math.PI / 2, 0] }, o.pos[0], o.pos[2]); return { ...o, pos: [x, o.pos[1], z], rot: [0, Math.PI / 2, 0] }; });
  assert.equal(analyzeWalkability(rotated).status, 'checked');
  const world = createSpatialWorld(rotated);
  let state = { x: -6, y: 0, z: 0, vy: 0 };
  for (let i = 0; i < 200; i++) state = advanceWalker(world, state, 0.05, 0, 0.01);
  assert.ok(state.x > 3.9);
  assert.ok(Math.abs(state.y - 3) < 0.01);
});

test('walls and low ceilings block routes; high ceilings permit walking underneath', () => {
  const start = box('s', 'spawn', [0, 0.05, -4], [1, 0.1, 1]);
  const end = box('e', 'goal', [0, 0.05, 4], [1, 0.1, 1]);
  const wall = box('wall', 'wall', [0, 1.5, 0], [20, 3, 0.2]);
  assert.equal(analyzeWalkability([ground, start, end, wall]).status, 'warning');
  const low = box('ceiling', 'bridge', [0, 1.6, 0], [20, 0.2, 2]);
  assert.equal(analyzeWalkability([ground, start, end, low]).status, 'warning');
  const high = { ...low, pos: [0, 2.5, 0] };
  assert.equal(analyzeWalkability([ground, start, end, high]).status, 'checked');
});

test('markers do not block walking, but rotated walls and boundaries do', () => {
  const wall = box('wall', 'wall', [0, 1, 0], [6, 2, 0.2], Math.PI / 2);
  const world = createSpatialWorld([ground, spawn, goal, wall]);
  assert.equal(world.blocked(0, 0, 0), true);
  assert.equal(world.blocked(2, 0, 0), false);
  assert.equal(world.blocked(0, -6, 0), false);
  const boundary = createSpatialWorld([ground, box('b', 'boundary', [0, 1, 0], [1, 2, 1])]);
  assert.equal(boundary.blocked(0, 0, 0), true);
  let state = { x: -1, y: 0, z: 0, vy: 0 };
  state = advanceWalker(boundary, state, 2, 0, 0.05);
  assert.ok(state.x < -0.8, JSON.stringify(state));
});

test('yaw-aware overlap distinguishes rotated walls from their unrotated boxes', () => {
  const a = box('a', 'wall', [0, 1, 0], [8, 2, 0.2], Math.PI / 2);
  assert.equal(boxesOverlap(a, box('b', 'wall', [3, 1, 0], [1, 2, 1])), false);
  assert.equal(boxesOverlap(a, box('b', 'wall', [0, 1, 3], [1, 2, 1])), true);
});

test('unsupported features and oversized stages explicitly report verification limits', () => {
  assert.equal(analyzeWalkability(stage, { maxCells: 10 }).status, 'limited');
  assert.equal(analyzeWalkability(stage, { maxNodes: 2 }).status, 'limited');
  assert.ok(analyzeWalkability([...stage, { ...stair, id: 'ladder', variant: 2 }]).notes.length);
  assert.equal(analyzeWalkability([ground]).status, 'unavailable');
  assert.equal(analyzeWalkability([ground, spawn]).status, 'no-targets');
});

test('shipped ruins remain walkable to the elevated goal after the controller change', () => {
  const { project } = createSampleProject(STARTER_SCENES.find(s => s.id === 'ruins'));
  const result = analyzeWalkability(project.objects);
  assert.equal(result.status, 'checked', JSON.stringify(result));
});
