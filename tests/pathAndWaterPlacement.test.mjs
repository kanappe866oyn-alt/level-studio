import test from 'node:test';
import assert from 'node:assert/strict';
import { compileTerrainDesign } from '../src/core/terrainDesign.js';
import { dressGeneratedTerrain } from '../src/core/terrainDressing.js';
import { validateObjects } from '../src/core/rules.js';
import { getBounds, footprintContains } from '../src/core/spatialGeometry.js';
import recorded from './fixtures/riverPlazaRun.json' with { type: 'json' };

// Shape of the stage the public web build generated on 2026-10-27 for the river-and-plaza request
// (reconstructed from the saved stage's own design record): a road object with only a position and size.
test('a road without its own centerline keeps its place instead of a fixed diagonal', () => {
  const [road] = validateObjects([{ id: 'ground', type: 'box', role: 'ground', pos: [0, -0.5, 0], size: [56, 1, 56] }, { id: 'p1', type: 'box', role: 'path', pos: [0, 0.1, 14], size: [4, 0.1, 18] }]).filter(o => o.role === 'path');
  assert.equal(road.type, 'spline');
  assert.deepEqual(road.points, [[0, 0.1, 5], [0, 0.1, 14], [0, 0.1, 23]]);
  const [turned] = validateObjects([{ id: 'p2', type: 'box', role: 'path', pos: [10, 0.1, 0], size: [12, 0.1, 3], rot: [0, Math.PI / 2, 0] }]).filter(o => o.role === 'path');
  assert.ok(turned.points.every(p => Math.abs(p[0] - 10) < 1e-3) && Math.abs(turned.points[0][2] - turned.points[2][2]) === 12);
});

test('an explicit centerline and a bare new path are unchanged', () => {
  const [kept] = validateObjects([{ id: 'p', role: 'path', type: 'spline', points: [[0, 0, 0], [3, 0, 3], [6, 0, 0]], pos: [0, 0, 0], size: [4, 0.1, 4] }]).filter(o => o.role === 'path');
  assert.deepEqual(kept.points, [[0, 0, 0], [3, 0, 3], [6, 0, 0]]);
  const [bare] = validateObjects([{ id: 'q', role: 'path' }]).filter(o => o.role === 'path');
  assert.deepEqual(bare.points, [[-10, 0, -10], [0, 0, 0], [10, 0, 10]]);
});

test('trees, plants and rocks are not grown inside a river', () => {
  const draft = compileTerrainDesign(structuredClone(recorded)), objects = validateObjects(draft.objects);
  const water = objects.filter(o => o.role === 'water');
  assert.ok(water.length > 0);
  const { objects: dressed, dressing } = dressGeneratedTerrain({ objects, brief: { requirements: [] }, compilation: draft.terrainCompilation, mode: 'free', normalize: validateObjects });
  assert.ok(dressing.trees + dressing.plants > 0);
  // The river's own winding course, sampled every 10 cm under each prop: its bounding box also covers the dry banks.
  const inside = dressed.filter(o => o.id.startsWith('dress_')).filter(o => { const b = getBounds(o);
    for (let x = b.minX; x <= b.maxX; x += 0.1) for (let z = b.minZ; z <= b.maxZ; z += 0.1) if (water.some(w => footprintContains(w, x, z))) return true;
    return false; });
  assert.deepEqual(inside.map(o => o.id), []);
});
