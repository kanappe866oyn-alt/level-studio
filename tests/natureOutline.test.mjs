import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { terrainMeshData, sampleTerrain, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { validateObjects } from '../src/core/rules.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';

test('terrace footprints and river turns vary reproducibly while safe connector axes remain flat', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN), lands = stage.objects.filter(o => o.terrainProfile?.shoreline);
  const areas = lands.map(o => {
    const data = terrainMeshData(o);
    return data.triangles.reduce((area, [a, b, c]) => {
      const p = data.positions;
      return area + Math.abs((p[b * 3] - p[a * 3]) * (p[c * 3 + 2] - p[a * 3 + 2]) - (p[c * 3] - p[a * 3]) * (p[b * 3 + 2] - p[a * 3 + 2])) / 2;
    }, 0);
  });
  assert.ok(Math.max(...areas) - Math.min(...areas) > 5);
  assert.equal(new Set(lands.slice(0, 3).map(o => JSON.stringify(o.terrainProfile.shoreline.sections))).size, 3);
  assert.deepEqual(buildNature(DEFAULT_NATURE_PLAN), stage);
  for (const land of lands) {
    for (const z of [-land.size[2] / 2, 0, land.size[2] / 2]) assert.ok(Math.abs(sampleTerrain(land, 0, z) - land.size[1] / 2) < 1e-6);
    for (const x of [-land.size[0] * 0.4, 0, land.size[0] * 0.4]) assert.ok(Math.abs(sampleTerrain(land, x, 0) - land.size[1] / 2) < 1e-6);
  }
});

test('removed outer shoulders have no invisible floor and changing the outline invalidates cached geometry', () => {
  const land = buildNature(DEFAULT_NATURE_PLAN).objects.find(o => o.id === 'bank_0_1');
  const before = { ...land, terrainProfile: { ...land.terrainProfile, outerInset: 0 } };
  const a = terrainMeshData(before), b = terrainMeshData(land);
  const n = Math.round(land.size[0] / b.cellX), k = (n * 0.75 * (n + 1)) * 3;
  const x = (a.positions[k] + b.positions[k]) / 2, z = a.positions[k + 2];
  assert.notEqual(sampleTerrain(before, x, z), null);
  assert.equal(sampleTerrain(land, x, z), null);
  const world = createSpatialWorld([land]);
  assert.equal(world.floor(x + land.pos[0], z + land.pos[2], land.pos[1] + land.size[1] / 2), -Infinity);
  const cached = terrainMeshData(land);
  land.terrainProfile.outerInset = 0;
  assert.notStrictEqual(terrainMeshData(land), cached);
  assert.deepEqual(terrainMeshData(land).positions, a.positions);
});

test('extreme outlines stay triangulated without folded grid cells, round-trip, and reject invalid values', () => {
  const original = buildNature(DEFAULT_NATURE_PLAN).objects.find(o => o.terrainProfile?.shoreline);
  for (const width of [3, 4.1, 5, 17, 38]) {
    const land = { ...original, size: [width, 4, 18], terrainProfile: { ...original.terrainProfile, outerInset: 0.24 } };
    const data = terrainMeshData(land), p = data.positions;
    for (const [a, b, c] of data.triangles) {
      const signed = (p[b * 3 + 2] - p[a * 3 + 2]) * (p[c * 3] - p[a * 3]) - (p[b * 3] - p[a * 3]) * (p[c * 3 + 2] - p[a * 3 + 2]);
      assert.ok(signed > 0, `folded triangle at width ${width}`);
    }
  }
  for (const objects of [validateObjects([original]), JSON.parse(serializeSceneForAI([original]))]) assert.deepEqual(objects.find(o => o.id === original.id).terrainProfile, original.terrainProfile);
  const zero = buildNature({ ...DEFAULT_NATURE_PLAN, edgeRoughness: 0 }).objects.filter(o => o.terrainProfile?.shoreline);
  assert.ok(zero.every(o => o.terrainProfile.outerInset === 0));
  for (const outerInset of [-1, 0.25, NaN, Infinity, '0.1']) assert.throws(() => validateTerrainProfile({ ...original.terrainProfile, outerInset }));
});
