import { test } from 'node:test';
import assert from 'node:assert/strict';
import { terrainFamily, seedForTerrainFamily, validateTerrainRecipe, TERRAIN_FAMILIES, TERRAIN_VERSION } from '../src/core/terrainRecipe.js';
import { createProceduralTerrainLayout } from '../src/core/proceduralTerrainPlan.js';

test('each selected family resolves at unsigned boundaries and agrees with the real planner', () => {
  for (const seed of [0, 1, 8, 0xfffffff8, 0xfffffffe, 0xffffffff]) for (const { id } of TERRAIN_FAMILIES) {
    const selected = seedForTerrainFamily(seed, id);
    assert.ok(selected >= 0 && selected <= 0xffffffff);
    assert.equal(createProceduralTerrainLayout(selected).variation.family, id);
  }
  assert.equal(terrainFamily(8, 8), 'bridge');
  assert.equal(terrainFamily(8, 9), 'cloister');
});

test('recipe validation rejects missing, fractional and unsupported saved recipe values', () => {
  for (const seed of [-1, 0x100000000, NaN, Infinity, 1.5, '', '8', undefined]) assert.throws(() => validateTerrainRecipe({ seed }));
  for (const version of [0, TERRAIN_VERSION + 1, 1.5, '9']) assert.throws(() => validateTerrainRecipe({ seed: 8, version }));
  assert.throws(() => seedForTerrainFamily(8, 'missing'));
  assert.deepEqual(validateTerrainRecipe({ seed: 8, version: 8, family: 'bridge' }), { seed: 8, version: 8 });
});
