import { test } from 'node:test';
import assert from 'node:assert/strict';
import { terrainBoxOverlap } from '../src/core/terrainBoxOverlap.js';
import { boxesOverlap, worldXZ } from '../src/core/spatialGeometry.js';

test('actual ramp triangles distinguish empty headroom from solid terrain in four orientations', () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const terrain = { role: 'landform', pos: [10, 0, -12], size: [8, 4, 16], rot: [0, yaw, 0], terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0, grade: 4 } };
    const [x, z] = worldXZ(terrain, 0, -6);
    const beam = { role: 'wall', pos: [x, 0.8, z], size: [2, 0.3, 1], rot: [0, yaw, 0] };
    assert.equal(boxesOverlap(beam, terrain), true, 'bounding volumes alone falsely intersect');
    assert.equal(terrainBoxOverlap(beam, terrain), false);
    assert.equal(terrainBoxOverlap({ ...beam, pos: [x, -1.5, z] }, terrain), true, 'surface crossing');
    const [hx, hz] = worldXZ(terrain, 0, 6);
    assert.equal(terrainBoxOverlap({ ...beam, pos: [hx, 0, hz] }, terrain), true, 'contained box');
  }
});

test('a terrain entirely inside a box and ordinary obstacles remain collisions', () => {
  const terrain = { role: 'landform', pos: [0, 0, 0], size: [1, 1, 1], rot: [0, 0, 0], terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0 } };
  const box = { role: 'wall', pos: [1, 0, 0], size: [4, 4, 4], rot: [0, 0.3, 0] };
  assert.equal(terrainBoxOverlap(box, terrain), true);
  assert.equal(terrainBoxOverlap(box, { ...terrain, role: 'wall', terrainProfile: undefined }), true);
  assert.equal(terrainBoxOverlap({ ...box, pos: [20, 0, 0] }, terrain), false);
});
