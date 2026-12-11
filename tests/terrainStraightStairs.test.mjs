import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { createSettlementTerrainPlan, createBuildingTerrainPlan } from '../src/core/spatialPlan.js';
import { buildSpatialTerrain } from '../src/core/spatialTerrain.js';
import { getCollisionParts, surfaceTop, worldXZ, createSpatialWorld } from '../src/core/spatialGeometry.js';
import { terrainMeshData } from '../src/core/terrainSurface.js';
import { validateObjects } from '../src/core/rules.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';

const before = JSON.parse(readFileSync(fixture('output/spatial-terrain-before-straight-stairs.json'))).objects;
const stage = buildSpatialStage(createSettlementTerrainPlan());

test('straight terrain stairs preserve each old tread across their full width with a closed stone foundation', () => {
  const oldStairs = before.filter(o => o.role === 'climb' && stage.connections.some(c => c.object_id === o.id));
  assert.equal(oldStairs.length, 3);
  for (const old of oldStairs) {
    const stairs = stage.objects.find(o => o.id === old.id), parts = getCollisionParts(old);
    assert.equal(stairs.role, 'landform');
    assert.equal(stairs.terrainProfile.stepCount, parts.length);
    assert.equal(stairs.terrainProfile.sideMaterial, 'masonry');
    assert.equal(stairs.pos[1] - stairs.size[1] / 2, -3);
    assert.ok(!stage.objects.some(o => o.id === `${old.id}_soil`));
    for (const part of parts) for (const x of [-0.49, 0, 0.49]) for (const dz of [-0.49, 0, 0.49]) {
      const [wx, wz] = worldXZ(part, x * part.size[0], dz * part.size[2]);
      assert.ok(Math.abs(surfaceTop(stairs, wx, wz) - surfaceTop(part, wx, wz)) < 1e-7);
    }
    assert.ok(terrainMeshData(stairs).triangles.length > parts.length);
  }
});

test('new stair surfaces keep all routes after normalization and saved serialization', () => {
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
  const objects = validateObjects(JSON.parse(JSON.stringify(stage.objects)));
  for (const o of stage.objects.filter(o => o.terrainProfile?.stepCount)) assert.deepEqual(objects.find(p => p.id === o.id).terrainProfile, o.terrainProfile);
  assert.ok(recheckSpatialStage(objects, stage.design_rationale.spatial_design).passed);
  // A descending authored link must serialize the same canonical zero offset.
  const descending = buildSpatialStage(createBuildingTerrainPlan()).objects.find(o => o.id === 'sp_link_4');
  assert.equal(descending.terrainProfile.curve.offset, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(descending)), descending);
});

test('straight stairs keep their open assembly when a solid foundation would close a lower passage', () => {
  const stairs = { id: 'stairs', role: 'climb', type: 'box', variant: 1, pos: [0, 2, 0], size: [4, 4, 10], rot: [0, 0, 0] };
  const lower = { id: 'lower', role: 'bridge', type: 'box', pos: [0, -2.65, 0], size: [10, 0.3, 4], rot: [0, 0, 0] };
  const c = { object_id: 'stairs', width: 4, rise: 4, length: 10, from: 'a', to: 'b', low: 'a' };
  const result = buildSpatialTerrain([stairs, lower], [c]);
  const retained = result.find(o => o.id === stairs.id);
  assert.equal(retained.role, 'climb');
  assert.deepEqual(retained.pos, stairs.pos); assert.deepEqual(retained.size, stairs.size);
  assert.ok(!result.some(o => o.id === 'stairs_soil'));
  const world = createSpatialWorld([retained, lower]);
  assert.equal(world.blocked(0, 0, -2.5), false);
});
