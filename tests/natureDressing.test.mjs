import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { createSpatialWorld, getBounds, worldXZ, surfaceTop, footprintContains, boxesOverlap } from '../src/core/spatialGeometry.js';
import { validateObjects } from '../src/core/rules.js';
import { analyzeWalkability } from '../src/core/walkability.js';

const props = stage => stage.objects.filter(o => ['tree', 'rock'].includes(o.role));

test('landscape keeps coherent groups, model and size variety, and seed reproducibility', () => {
  const a = buildNature(DEFAULT_NATURE_PLAN), b = buildNature({ ...DEFAULT_NATURE_PLAN, terrainSeed: 812 });
  assert.deepEqual(a, buildNature(DEFAULT_NATURE_PLAN));
  assert.notDeepEqual(props(a).map(o => o.pos), props(b).map(o => o.pos));
  assert.ok(new Set(props(a).filter(o => o.role === 'tree').map(o => o.variant)).size >= 2);
  assert.ok(props(a).some(o => o.role === 'tree' && o.variant === 11), 'Groves need solid rounded crowns');
  assert.ok(props(a).some(o => o.role === 'tree' && [1, 4].includes(o.variant)), 'Keep pines and saplings alongside the rounded crowns');
  const matureTrees = props(a).filter(o => o.role === 'tree' && o.name !== '岸辺の若木');
  const saplings = props(a).filter(o => o.name === '岸辺の若木');
  assert.ok(matureTrees.length >= 6, 'Keep mature trees on several terraces after enlarging them');
  assert.ok(matureTrees.every(o => o.size[1] >= 3.5 && o.size[1] <= 7.5));
  assert.ok(matureTrees.some(o => o.size[1] >= 5), 'Tall pines should frame the stage');
  assert.ok(saplings.length && saplings.every(o => o.size[1] <= 3.5));
  assert.ok(new Set(props(a).filter(o => o.role === 'rock').map(o => o.variant)).size >= 3);
  assert.ok(new Set(props(a).map(o => o.rot[1])).size > 10);
  assert.ok(new Set(props(a).map(o => o.size[1].toFixed(2))).size > 10);
  const high = props(a).filter(o => o.id.startsWith('bank_0_2') || o.id.startsWith('bank_1_2'));
  assert.ok(high.some(o => o.name === '展望地の岩群'));
  const middle = props(a).filter(o => o.id.startsWith('bank_0_1') || o.id.startsWith('bank_1_1'));
  assert.ok(middle.filter(o => o.role === 'tree').length > middle.filter(o => o.role === 'rock').length);
  assert.equal(new Set(a.objects.filter(o => o.terrainProfile?.shoreline).map(o => o.color)).size, 3);
});

test('increasing density adds to the same arrangement without shifting the existing groups', () => {
  const stages = ['sparse', 'balanced', 'dense'].map(density => buildNature({ ...DEFAULT_NATURE_PLAN, density }));
  for (let i = 1; i < stages.length; i++) {
    const earlier = props(stages[i - 1]), later = props(stages[i]);
    assert.ok(later.length > earlier.length);
    for (const object of earlier) assert.deepEqual(later.find(o => o.id === object.id), object);
  }
});

test('full rotated footprints are supported and keep stair, bridge and lookout approaches clear across seeds', () => {
  for (const terrainSeed of [0, 1, 17, 812, 65535]) {
    const stage = buildNature({ ...DEFAULT_NATURE_PLAN, terrainSeed, width: 48, depth: 48, rise: 3, channelWidth: 10, relief: 1.2, density: 'dense' });
    const decorations = props(stage);
    assert.ok(decorations.length > 0);
    for (const o of decorations) {
      const land = stage.objects.find(p => p.terrainProfile && o.id.startsWith(p.id));
      const bounds = getBounds(o);
      assert.ok(bounds.maxX <= land.pos[0] - 2.1 || bounds.minX >= land.pos[0] + 2.1);
      assert.ok(bounds.maxZ <= land.pos[2] - 2.6 || bounds.minZ >= land.pos[2] + 2.6);
      const bottom = o.pos[1] - o.size[1] / 2;
      assert.ok(Math.abs(bottom - surfaceTop(land, o.pos[0], o.pos[2])) < 1e-6);
      for (const dx of [-o.size[0] / 2, 0, o.size[0] / 2]) for (const dz of [-o.size[2] / 2, 0, o.size[2] / 2]) {
        const [x, z] = worldXZ(o, dx, dz);
        assert.ok(footprintContains(land, x, z));
        assert.ok(Math.abs(surfaceTop(land, x, z) - bottom) <= 0.18 + 1e-6);
      }
    }
    for (let i = 0; i < decorations.length; i++) for (let j = i + 1; j < decorations.length; j++) assert.equal(boxesOverlap(decorations[i], decorations[j]), false);
    const world = createSpatialWorld(stage.objects);
    for (const patch of stage.patches) for (let i = -4; i <= 4; i++) {
      for (const [x, z] of [[patch.x, patch.z + patch.depth * i / 10], [patch.x + patch.width * i / 10, patch.z]]) {
        const floor = world.floor(x, z, patch.y);
        assert.ok(Number.isFinite(floor) && Math.abs(floor - patch.y) <= 0.6);
        assert.equal(world.blocked(x, z, floor), false);
      }
    }
  }
});

test('normalized landscape retains its measured dimensions and routes in a large dense stage', () => {
  const stage = buildNature({ ...DEFAULT_NATURE_PLAN, width: 80, depth: 80, density: 'dense' });
  const normalized = validateObjects(stage.objects);
  for (const o of props(stage)) {
    const saved = normalized.find(n => n.id === o.id);
    assert.deepEqual(saved.size, o.size);
    assert.deepEqual(saved.rot, o.rot);
    assert.deepEqual(saved.modelDimensions, o.modelDimensions);
  }
  assert.equal(analyzeWalkability(normalized).status, 'checked');
});
