import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBuildingTerrainPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { terrainMeshData, sampleTerrain, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { createSpatialWorld, surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';

const stage = buildSpatialStage(createBuildingTerrainPlan());

test('bevels and tapered paths share their rendered triangles with walking and invalidate edited mesh caches', () => {
  for (const object of stage.objects.filter(o => o.terrainProfile?.cornerCut || o.terrainProfile?.widthScale)) {
    const data = terrainMeshData(object);
    for (const triangle of data.triangles) {
      const p = [0, 1, 2].map(k => triangle.reduce((sum, v) => sum + data.positions[v * 3 + k] / 3, 0));
      assert.ok(Math.abs(sampleTerrain(object, p[0], p[2]) - p[1]) < 1e-7);
    }
    const near = [object.size[0] / 2 - 0.01, object.size[2] / 2 - 0.01];
    assert.equal(sampleTerrain(object, ...near), null, `${object.id}: removed corner has no invisible floor`);
    const edited = structuredClone(object), before = terrainMeshData(edited);
    if (edited.terrainProfile.cornerCut) edited.terrainProfile.cornerCut *= 0.5;
    else edited.terrainProfile.widthScale[1] = 0.8;
    assert.notEqual(terrainMeshData(edited), before);
  }
  const profile = { seed: 0, relief: 0, edgeRoughness: 0 };
  for (const change of [{ cornerCut: -1 }, { cornerCut: 3 }, { widthScale: [1, NaN] }, { widthScale: [1, 2] }]) assert.throws(() => validateTerrainProfile({ ...profile, ...change }));
});

test('all four trimmed area corners remain bounded to the walking controller and portals remain full width', () => {
  const world = createSpatialWorld(stage.objects);
  for (const a of stage.areas) {
    const soil = stage.objects.find(o => o.id === `sp_area_${a.id}`);
    if (!soil.terrainProfile?.cornerCut) continue;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      let state = { x: a.x, y: a.y, z: a.z, vy: 0 };
      for (let i = 0; i < 220; i++) state = advanceWalker(world, state, sx * 0.035, sz * 0.035, 0.01);
      const inside = surfaceTop(soil, state.x, state.z);
      assert.ok(inside !== null && Math.abs(inside - state.y) < 0.05, `${a.id}: boundary holds at ${sx}:${sz}`);
    }
    for (const [x, z] of [[0, -a.depth / 2], [0, a.depth / 2], [-a.width / 2, 0], [a.width / 2, 0]]) assert.equal(sampleTerrain(soil, x, z), soil.size[1] / 2);
  }
});

test('building approaches widen from three to five metres without an invisible rectangular walking strip', () => {
  const completeWorld = createSpatialWorld(stage.objects);
  for (const path of stage.objects.filter(o => o.terrainProfile?.widthScale)) {
    assert.equal(path.size[0], 5);
    const world = createSpatialWorld([path]);
    for (const [z, halfWidth] of [[-2.5, 2.5], [0, 2], [2.5, 1.5]]) {
      const [ix, iz] = worldXZ(path, halfWidth - 0.01, z), [ox, oz] = worldXZ(path, halfWidth + 0.01, z);
      assert.ok(Number.isFinite(world.floor(ix, iz, 0)));
      assert.deepEqual(world.heights(ox, oz), []);
    }
    for (const z of [-1.5, 0, 1.5]) for (const side of [-1, 1]) {
      const [x, wz] = worldXZ(path, 0, z), [dx, dz] = worldXZ({ ...path, pos: [0, 0, 0] }, side * 0.05, 0);
      let state = { x, y: path.pos[1] + path.size[1] / 2, z: wz, vy: 0 };
      for (let i = 0; i < 100; i++) state = advanceWalker(completeWorld, state, dx, dz, 0.01);
      assert.ok(surfaceTop(path, state.x, state.z) !== null, `${path.id}: tapered boundary holds at ${z}:${side}`);
      assert.ok(Math.abs(state.y - path.pos[1] - path.size[1] / 2) < 0.05);
    }
  }
});
