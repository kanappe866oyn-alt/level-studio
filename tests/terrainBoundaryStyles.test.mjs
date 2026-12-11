import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finishTerrainBoundaryStyles } from '../src/core/terrainBoundaryStyles.js';
import { createMarketTerrainPlan } from '../src/core/marketTerrainPlan.js';
import { createSettlementTerrainPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, finishSpatialStageWithReport, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { isSpatialRailing } from '../src/core/railingParts.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { inspectSpatialSightlines } from '../src/core/spatialSightlines.js';
import { createSpatialWallGeometry, hasSpatialWallCourses } from '../src/core/spatialWallGeometry.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('plaza stone boundaries keep their original envelopes and stop walking; paths retain open rails', () => {
  const stage = buildSpatialStage(createMarketTerrainPlan());
  const stones = stage.objects.filter(o => o.spatialAppearance?.moduleId === 'stone_boundary');
  assert.equal(stones.length, 16);
  const world = createSpatialWorld(stage.objects);
  for (const wall of stones) {
    assert.ok(hasSpatialWallCourses(wall));
    const geometry = createSpatialWallGeometry(wall.size, ['#aabbcc', '#336677', '#778899']);
    geometry.computeBoundingBox();
    for (const [i, axis] of ['x', 'y', 'z'].entries()) {
      assert.ok(Math.abs(geometry.boundingBox.min[axis] + wall.size[i] / 2) < 1e-6);
      assert.ok(Math.abs(geometry.boundingBox.max[axis] - wall.size[i] / 2) < 1e-6);
    }
    geometry.dispose();
    const y = wall.pos[1] - wall.size[1] / 2;
    let state = { x: wall.pos[0], z: wall.pos[2], y, vy: 0 };
    assert.ok(world.blocked(state.x, state.z, y));
    // Cover actual outward walking on the long north courtyard wall.
    if (wall.id === 'sp_wall_court_north_0') {
      state.z += 1;
      for (let i = 0; i < 60; i++) state = advanceWalker(world, state, 0, -0.04, 0.008);
      assert.ok(state.z >= wall.pos[2] + wall.size[2] / 2 + 0.34);
    }
  }
  assert.ok(stage.objects.some(o => o.id.startsWith('sp_link_') && isSpatialRailing(o)));
  assert.ok(stage.objects.some(o => o.id.startsWith('sp_wall_destination_') && isSpatialRailing(o)));
  assert.ok(!stones.some(o => o.id.startsWith('sp_link_')));
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
  assert.strictEqual(finishTerrainBoundaryStyles(stage.objects, stage.areas, stage.plan.buildings, stage.plan.requirements), stage.objects);
});

test('an originally clear low eye ray vetoes stone infill while unrelated boundaries and manual objects stay unchanged', () => {
  const appearance = { version: 1, style: 'harbor', surface: 'metal', district: 'high', category: 'structure', railing: true };
  const wall = { id: 'sp_wall_court_north_0', role: 'wall', type: 'box', pos: [0, 0.4, 0], size: [8, 0.8, 0.25], rot: [0, 0, 0], spatialAppearance: appearance };
  const area = { id: 'court', kind: 'courtyard', enclosure: 'open', x: 0, z: 0, y: 0, width: 24, depth: 18 };
  const near = { id: 'near', x: 0.7, z: -2, y: -1.25, width: 0.1, depth: 0.1 }, far = { ...near, id: 'far', z: 2 };
  const areas = [area, near, far], requirements = { sightlines: [{ from: 'near', to: 'far', relation: 'visible' }] };
  const manual = { ...wall, id: 'manual-railing' }, link = { ...wall, id: 'sp_link_0_wall_0' };
  const objects = [wall, manual, link];
  assert.equal(inspectSpatialSightlines([wall], areas, requirements.sightlines)[0].visibleSamples, 81);
  assert.strictEqual(finishTerrainBoundaryStyles(objects, areas, [], requirements), objects);
  const converted = finishTerrainBoundaryStyles(objects, areas);
  assert.equal(converted[0].spatialAppearance.moduleId, 'stone_boundary');
  assert.equal(inspectSpatialSightlines([converted[0]], areas, requirements.sightlines)[0].visibleSamples, 0);
  assert.strictEqual(converted[1], manual); assert.strictEqual(converted[2], link);
  for (const key of ['id', 'pos', 'size', 'rot']) assert.deepEqual(converted[0][key], wall[key]);
});

test('finished market and original bridge town retain navigation, native entrances and authored sights after import', () => {
  for (const plan of [createMarketTerrainPlan(), createSettlementTerrainPlan()]) {
    const { stage, report } = finishSpatialStageWithReport(buildSpatialStage(plan));
    assert.deepEqual(report.issues, []);
    const objects = validateObjects(stage.objects);
    const restored = validateProjectImport({ objects: JSON.parse(JSON.stringify(objects)), metadata: { game_mode: 'free', design_rationale: stage.design_rationale } }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    assert.deepEqual(JSON.parse(JSON.stringify(restored.objects)), JSON.parse(JSON.stringify(objects)));
    const checked = recheckSpatialStage(restored.objects, stage.design_rationale.spatial_design);
    assert.equal(checked.passed, true, JSON.stringify(checked.issues));
    const stones = objects.filter(o => o.spatialAppearance?.moduleId === 'stone_boundary');
    assert.ok(stones.length);
    if (plan.requirements.sightlines.length) assert.deepEqual(checked.sightlines.map(s => s.visibleSamples), [64, 0]);
  }
});
