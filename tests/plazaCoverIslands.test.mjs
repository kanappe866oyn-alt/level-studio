import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMarketTerrainPlan } from '../src/core/marketTerrainPlan.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { placePlazaFurniture } from '../src/core/spatialPlazaFurniture.js';
import { createSpatialWorld, surfaceTop } from '../src/core/spatialGeometry.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { inspectTerrainPortalWalking } from '../src/core/terrainPortalWalking.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const base = buildSpatialStage(createMarketTerrainPlan()), stage = placePlazaFurniture(base);
const covers = stage.design_rationale.spatial_design.plaza_furniture.groups.filter(g => g.cover);
const advance = (world, state, target) => {
  const dx = target[0] - state.x, dz = target[1] - state.z, steps = Math.ceil(Math.hypot(dx, dz) / 0.04);
  for (let i = 0; i < steps; i++) state = advanceWalker(world, state, dx / steps, dz / steps, 0.008);
  for (let i = 0; i < 40; i++) state = advanceWalker(world, state, 0, 0, 0.01);
  return state;
};

test('large courtyard cover stops direct walking and standing sight, while all four sides remain walkable', () => {
  assert.equal(covers.length, 4);
  const world = createSpatialWorld(stage.objects);
  for (const group of covers) {
    const block = stage.objects.find(o => o.id === `${group.id}_rim_base`);
    const screen = stage.objects.find(o => o.id === `${group.id}_screen`);
    const floor = stage.objects.find(o => o.id === 'sp_area_court');
    const [x, , z] = block.pos, y = surfaceTop(floor, x, z);
    assert.equal(segmentHitsBox([x, y + 1.65, z - 3], [x, y + 1.65, z + 3], screen), true);
    const start = { x, z: z - 2, y: world.floor(x, z - 2, y), vy: 0 };
    const stopped = advance(world, start, [x, z + 2]);
    assert.ok(stopped.z < z - 1, 'cannot walk straight through the cover');
    const loop = [[x - 2.3, z - 1.7], [x + 2.3, z - 1.7], [x + 2.3, z + 1.7], [x - 2.3, z + 1.7], [x - 2.3, z - 1.7]];
    let state = { x: loop[0][0], z: loop[0][1], y: world.floor(loop[0][0], loop[0][1], y), vy: 0 };
    for (const point of loop.slice(1)) {
      state = advance(world, state, point);
      assert.ok(Math.hypot(state.x - point[0], state.z - point[1]) < 0.03, `${group.id}: can pass every side`);
      assert.ok(Math.abs(state.y - world.floor(state.x, state.z, y)) < 0.03);
    }
  }
  assert.deepEqual(inspectSpatialStage(stage).issues, []);
  assert.deepEqual(inspectConnectionWalking(stage), inspectConnectionWalking(base));
  assert.ok(inspectTerrainPortalWalking(stage.objects, stage.plan).every(c => c.forward && c.backward));
});

test('normalization and save preserve assembled heights, native proportions and deterministic reapplication', () => {
  const normalized = validateObjects(stage.objects);
  const project = { objects: normalized, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  const restored = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  for (const group of covers) for (const original of stage.objects.filter(o => o.id.startsWith(`${group.id}_`))) {
    for (const objects of [normalized, restored.objects]) {
      const actual = objects.find(o => o.id === original.id);
      for (const key of ['pos', 'size', 'rot', 'variant', 'spatialAppearance', 'terrainProfile', 'modelGrounding', 'modelDimensions']) assert.deepEqual(actual[key], original[key], `${original.id}: ${key}`);
    }
  }
  assert.deepEqual(placePlazaFurniture(stage).objects, stage.objects);
});

test('manual obstacles and reserved sight rays reject only interfering cover groups', () => {
  const first = covers[0], block = stage.objects.find(o => o.id === `${first.id}_rim_base`);
  const obstacle = { ...block, id: 'manual-obstacle', spatialAppearance: undefined };
  const guarded = placePlazaFurniture({ ...base, objects: [...base.objects, obstacle] });
  assert.ok(guarded.design_rationale.spatial_design.plaza_furniture.rejected.overlap > 0);
  assert.ok(!guarded.objects.some(o => o.id.startsWith(`${first.id}_`)));
  assert.deepEqual(guarded.objects.find(o => o.id === obstacle.id), obstacle);
  const manual = { ...block, spatialAppearance: undefined, name: '手動の物体' };
  const edited = placePlazaFurniture({ ...stage, objects: stage.objects.map(o => o.id === manual.id ? manual : o) });
  assert.deepEqual(edited.objects.find(o => o.id === manual.id), manual);
  assert.equal(new Set(edited.objects.map(o => o.id)).size, edited.objects.length);
  const plan = createMarketTerrainPlan(); plan.requirements.sightlines = [{ from: 'court', to: 'market', relation: 'visible' }];
  const withSight = buildSpatialStage(plan), furnished = placePlazaFurniture(withSight);
  const rejected = furnished.design_rationale.spatial_design.plaza_furniture.rejected;
  assert.ok(rejected.sight + rejected.observation > 0, 'actually reject candidates interfering with eye samples or reserved rays');
  assert.deepEqual(inspectSpatialStage(furnished).sightlines, inspectSpatialStage(withSight).sightlines);
  assert.deepEqual(inspectSpatialStage(furnished).issues, []);
});
