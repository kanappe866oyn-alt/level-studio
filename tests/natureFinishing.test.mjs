import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { terrainMeshData } from '../src/core/terrainSurface.js';
import { terrainSurfaceColors } from '../src/core/natureAppearance.js';
import { surfaceTop, worldXZ, footprintContains, boxesOverlap, getBounds } from '../src/core/spatialGeometry.js';
import { validateObjects } from '../src/core/rules.js';

test('ground trail colours preserve geometry and connect sideways only at an existing bridge', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN), bridges = stage.objects.filter(o => o.role === 'bridge');
  for (const id of ['bank_0_0', 'bank_0_1', 'bank_1_2']) {
    const land = stage.objects.find(o => o.id === id), data = terrainMeshData(land);
    const original = [...data.positions], colors = terrainSurfaceColors(data, land, bridges);
    assert.equal(colors.length, data.positions.length);
    assert.ok(colors.every(v => Number.isFinite(v) && v >= 0 && v <= 1));
    assert.deepEqual(data.positions, original);
    const withoutBridge = terrainSurfaceColors(data, land, []);
    if (id === 'bank_0_1') assert.deepEqual(colors, withoutBridge);
    else assert.notDeepEqual(colors, withoutBridge);
    const n = Math.round(land.size[0] / data.cellX);
    const mainCentre = (n / 2 * (n + 1) + n / 2) * 3, outerCentre = (n / 2 * (n + 1) + (land.terrainProfile.shoreline.side === 1 ? 0 : n)) * 3;
    assert.notDeepEqual(colors.slice(mainCentre, mainCentre + 3), colors.slice(outerCentre, outerCentre + 3));
  }
});

test('understory remains small, supported, outside routes and separated from all structures across seeds', () => {
  for (const seed of [0, 17, 65535]) {
    const stage = buildNature({ ...DEFAULT_NATURE_PLAN, terrainSeed: seed, width: 48, depth: 48, rise: 3, relief: 1.2, density: 'dense' });
    const plants = stage.objects.filter(o => o.role === 'plant');
    assert.ok(plants.length > 10);
    for (const plant of plants) {
      const land = stage.objects.find(o => o.terrainProfile && plant.id.startsWith(o.id));
      const b = getBounds(plant), foot = plant.pos[1] - plant.size[1] / 2;
      assert.ok(plant.size[1] <= 0.8);
      assert.ok(b.maxX <= land.pos[0] - 2.1 || b.minX >= land.pos[0] + 2.1);
      assert.ok(b.maxZ <= land.pos[2] - 2.6 || b.minZ >= land.pos[2] + 2.6);
      assert.ok(Math.abs(surfaceTop(land, plant.pos[0], plant.pos[2]) - foot) < 1e-6);
      for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) {
        const [wx, wz] = worldXZ(plant, x * plant.size[0] / 2, z * plant.size[2] / 2);
        assert.ok(footprintContains(land, wx, wz));
        assert.ok(Math.abs(surfaceTop(land, wx, wz) - foot) <= 0.12 + 1e-6);
      }
      for (const other of stage.objects.filter(o => o.id !== plant.id && ['plant', 'tree', 'rock', 'wall', 'corridor', 'landmark'].includes(o.role))) assert.equal(boxesOverlap(plant, other), false);
    }
    for (const plant of plants) assert.deepEqual(validateObjects(stage.objects).find(o => o.id === plant.id).size, plant.size);
  }
});
