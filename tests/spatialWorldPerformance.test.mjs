import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { createReferenceWorld } from './fixtures/spatialWorldReference.mjs';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { spatialConnectionPoints } from '../src/core/terrainCurve.js';
import { SPATIAL_GRID } from '../src/core/spatialPlan.js';

const project = JSON.parse(readFileSync(fixture('output/spatial-terrain-foundation.json'), 'utf8'));
const compare = (objects, points) => {
  const a = createReferenceWorld(objects), b = createSpatialWorld(objects);
  for (const [x, y, z] of points) {
    assert.deepEqual(b.heights(x, z), a.heights(x, z));
    assert.equal(b.blocked(x, z, y), a.blocked(x, z, y), `blocked ${x}:${y}:${z}`);
    assert.equal(b.dangerous(x, z, y), a.dangerous(x, z, y));
    for (const rise of [0, 0.6, 5]) assert.equal(b.floor(x, z, y, rise), a.floor(x, z, y, rise), `floor ${x}:${y}:${z}:${rise}`);
  }
};

test('optimized world queries match the previous implementation across stacked floors, terrain and the saved settlement', () => {
  const points = Array.from({ length: 1400 }, (_, i) => [-54 + (i * 17 % 1600) / 20, [-8.5, 0, 1.65, 2, 4, 6][i % 6], -24 + (i * 23 % 1200) / 20]);
  compare(project.objects, points);
  const box = (id, role, pos, size) => ({ id, role, type: 'box', pos, size, rot: [0, 0, 0] });
  const floors = [box('low', 'bridge', [0, -0.15, 0], [10, 0.3, 10]), box('high', 'bridge', [0, 3.85, 0], [10, 0.3, 10]),
    box('ceiling', 'wall', [0, 5.1, 0], [2, 0.3, 2]), box('pit', 'pit', [4, -0.05, 0], [2, 0.1, 4])];
  const world = createSpatialWorld(floors);
  assert.equal(world.floor(0, 0, 4), 0, 'a blocked upper floor must fall back to the lower valid floor');
  assert.equal(world.floor(3, 0, 4), 4);
  compare(floors, [[0, 4, 0], [3, 4, 0], [4, 0, 0], [0, 0.60001, 0], [20, 0, 20]]);
});

test('walking over curved ramps, stairs and the route below the bridge is identical to the previous world', () => {
  const plan = project.metadata.design_rationale.spatial_design.plan;
  const areas = plan.areas.map(a => ({ ...a, x: a.gx * SPATIAL_GRID, z: a.gz * SPATIAL_GRID, y: a.level * 4 }));
  const before = createReferenceWorld(project.objects), after = createSpatialWorld(project.objects);
  for (const c of plan.connections.filter(c => c.traversal === 'ramp' || c.curve && (c.from === 'centre' || c.to === 'centre'))) {
    const points = spatialConnectionPoints(areas.find(a => a.id === c.from), areas.find(a => a.id === c.to), c);
    for (const reversed of [false, true]) {
      const route = reversed ? [...points].reverse() : points;
      let a = { x: route[0].x, y: route[0].y, z: route[0].z, vy: 0 }, b = { ...a };
      for (let j = 1; j < route.length; j++) {
        const p = route[j - 1], q = route[j], count = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.05));
        for (let i = 0; i < count; i++) {
          const dx = (q.x - p.x) / count, dz = (q.z - p.z) / count;
          a = advanceWalker(before, a, dx, dz, 0.01); b = advanceWalker(after, b, dx, dz, 0.01);
          assert.deepEqual(b, a);
        }
      }
    }
  }
});

test('terrain upper-bound caching follows replacement height grids and live vertical transforms', () => {
  const object = { id: 'grid', role: 'landform', type: 'box', pos: [0, 1, 0], size: [6, 6, 6], rot: [0, 0, 0],
    terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0, surfaceGrid: { columns: 2, rows: 2, heights: [0.4, 0.4, 0.4, 0.4] } } };
  const before = createReferenceWorld([object]), after = createSpatialWorld([object]);
  assert.equal(after.blocked(0, 0, 1), false);
  object.terrainProfile.surfaceGrid.heights = [0.95, 0.95, 0.95, 0.95];
  assert.equal(after.blocked(0, 0, 1), true);
  assert.equal(after.blocked(0, 0, 1), before.blocked(0, 0, 1));
  object.pos[1] += 6;
  assert.equal(after.blocked(0, 0, 1), before.blocked(0, 0, 1));
  assert.equal(after.blocked(0, 0, 1), false);
});
