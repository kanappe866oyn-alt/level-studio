import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSpatialRailingGeometry, hasSpatialWallCourses } from '../src/core/spatialWallGeometry.js';
import { railingParts, isSpatialRailing } from '../src/core/railingParts.js';
import { getCollisionParts, createSpatialWorld, worldXZ, surfaceTop } from '../src/core/spatialGeometry.js';
import { curveOffset } from '../src/core/terrainCurve.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { createSettlementTerrainPlan, validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateSpatialAppearance } from '../src/core/spatialAppearance.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const appearance = { version: 1, style: 'harbor', surface: 'metal', district: 'high', category: 'structure', railing: true };
const wall = (yaw = 0, y = 0) => ({ id: 'rail', role: 'wall', type: 'box', pos: [0, y + 0.4, 0], size: [0.25, 0.8, 6], rot: [0, yaw, 0], spatialAppearance: appearance });

test('railing rendering uses exactly the base, top and post volumes, with real openings for rays', () => {
  for (const size of [[0.25, 0.8, 6], [6, 0.8, 0.25], [0.25, 0.8, 0.3], [0.25, 0.12, 0.2]]) {
    const parts = railingParts(size), geometry = createSpatialRailingGeometry(size, ['#aabbcc', '#336677', '#778899']);
    assert.equal(geometry.attributes.position.count, parts.length * 36);
    geometry.computeBoundingBox();
    for (let axis = 0; axis < 3; axis++) {
      assert.ok(Math.abs(geometry.boundingBox.min.getComponent(axis) + size[axis] / 2) < 1e-6);
      assert.ok(Math.abs(geometry.boundingBox.max.getComponent(axis) - size[axis] / 2) < 1e-6);
    }
    for (const key of ['position', 'normal', 'uv', 'color']) assert.ok([...geometry.attributes[key].array].every(Number.isFinite));
    geometry.dispose();
  }
  const o = wall();
  assert.equal(segmentHitsBox([-1, 0.4, 0], [1, 0.4, 0], o), false, 'no invisible rectangular wall in the opening');
  assert.equal(segmentHitsBox([-1, 0.75, 0], [1, 0.75, 0], o), true);
  assert.equal(segmentHitsBox([-1, 0.4, 0.98], [1, 0.4, 0.98], o), true);
  assert.equal(getCollisionParts(o).length, railingParts(o.size).length);
  assert.equal(hasSpatialWallCourses(o), false);
  assert.ok(railingParts([0.25, 0.8, 100000]).length <= 67, 'manual resizing cannot allocate unbounded posts');
});

test('actual rail geometry prevents walking off raised edges at gaps and posts in four orientations', () => {
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) for (const y of [0, 4]) {
    const rail = wall(yaw, y), origin = worldXZ(rail, -2.125, 0);
    const floor = { id: 'floor', role: 'bridge', type: 'box', pos: [origin[0], y - 0.15, origin[1]], size: [4, 0.3, 6], rot: rail.rot };
    const world = createSpatialWorld([floor, rail]);
    for (const z of [-2.7, -1.9, -0.98, 0, 0.98, 1.9, 2.7]) {
      const [x, wz] = worldXZ(floor, 0, z), direction = worldXZ({ ...rail, pos: [0, 0, 0] }, 0.05, 0);
      let state = { x, y, z: wz, vy: 0 };
      for (let i = 0; i < 120; i++) state = advanceWalker(world, state, ...direction, 0.01);
      assert.ok(Number.isFinite(world.floor(state.x, state.z, y)) && Math.abs(state.y - y) < 0.05, JSON.stringify({ yaw, y, z, state }));
      assert.ok(Math.hypot(state.x - x, state.z - wz) < 2, 'the curb and rail stop the player before the floor edge');
    }
  }
});

test('raised open boundaries retain their rail geometry, routes and sight conditions after saving', () => {
  const plan = createSettlementTerrainPlan(), stage = buildSpatialStage(plan), rails = stage.objects.filter(isSpatialRailing);
  assert.ok(rails.length > 50);
  assert.ok(!rails.some(o => o.id.startsWith('sp_build_') || o.id.startsWith('sp_wall_entry_') || o.id.startsWith('sp_wall_east_mid_')));
  for (const c of stage.connections.filter(c => c.rise && c.enclosure === 'walled')) assert.ok(!rails.some(o => o.id.startsWith(`${c.object_id}_`)));
  assert.ok(stage.connections.some(c => c.rise && rails.some(o => o.id.startsWith(`${c.object_id}_`))), 'open slopes can use rails while enclosed lanes retain walls');
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
  const world = createSpatialWorld(stage.objects);
  for (const c of stage.connections.filter(c => !c.rise && c.curve)) {
    const floor = stage.objects.find(o => o.id === c.object_id), profile = floor.terrainProfile;
    for (const t of [0.1, 0.35, 0.5, 0.7, 0.9]) for (const side of [-1, 1]) {
      const [x, z] = worldXZ(floor, curveOffset(profile.curve.offset, t), (t - 0.5) * floor.size[2]);
      const height = surfaceTop(floor, x, z);
      let state = { x, y: height, z, vy: 0 };
      const direction = worldXZ({ ...floor, pos: [0, 0, 0] }, side * 0.05, 0);
      for (let i = 0; i < 120; i++) state = advanceWalker(world, state, ...direction, 0.01);
      assert.ok(surfaceTop(floor, state.x, state.z) !== null && Math.abs(state.y - height) < 0.05, `${c.object_id}:${t}:${side}: curved rail holds`);
    }
  }
  const objects = validateObjects(stage.objects), project = { objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.equal(imported.objects.filter(isSpatialRailing).length, rails.length);
  assert.ok(recheckSpatialStage(imported.objects, stage.design_rationale.spatial_design).passed);
  const legacy = structuredClone(plan); delete legacy.openRailings;
  assert.equal(buildSpatialStage(legacy).objects.filter(isSpatialRailing).length, 0);
  assert.throws(() => validateSpatialAppearance({ ...appearance, railing: 'yes' }), /手すり/);
  assert.throws(() => validateSpatialPlan({ ...plan, openRailings: 'yes' }), /手すり/);
});
