import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSettlementTerrainPlan, validateSpatialPlan, SPATIAL_GRID } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { createSpatialWorld, surfaceTop } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { spatialConnectionPoints } from '../src/core/terrainCurve.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const stage = buildSpatialStage(createSettlementTerrainPlan());

test('metre placement and close frontages produce a three-route settlement with eight native entrances and an elevated destination', () => {
  const report = inspectSpatialStage(stage);
  assert.deepEqual(report.issues, []);
  assert.equal(report.independentRoutes, 3);
  assert.ok(report.sightlines.every(s => s.passed));
  assert.equal(report.buildingApproaches.length, 8);
  assert.ok(report.buildingApproaches.every(b => b.passed));
  assert.equal(stage.areas.find(a => a.kind === 'goal').y, 4);
  const world = createSpatialWorld(stage.objects);
  const walks = stage.connections.map(c => spatialConnectionPoints(stage.areas.find(a => a.id === c.from), stage.areas.find(a => a.id === c.to), c));
  walks.push(...report.buildingApproaches.map(b => b.waypoints || [stage.areas.find(a => a.id === b.from), b.target]));
  for (const pair of walks) for (const reverse of [false, true]) {
    const points = reverse ? [...pair].reverse() : pair, a = points[0], b = points.at(-1);
    let state = { x: a.x, y: a.y, z: a.z, vy: 0 };
    for (let segment = 1; segment < points.length; segment++) {
      const from = points[segment - 1], to = points[segment], steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.05);
      for (let i = 0; i < steps; i++) state = advanceWalker(world, state, (to.x - from.x) / steps, (to.z - from.z) / steps, 0.01);
    }
    for (let i = 0; i < 40; i++) state = advanceWalker(world, state, 0, 0, 0.01);
    assert.ok(Math.hypot(state.x - b.x, state.y - b.y, state.z - b.z) < 0.04, JSON.stringify({ a, b, state }));
  }
});

test('metre coordinates, frontage distance and textured terrain survive normalization, JSON and rechecking', () => {
  const objects = validateObjects(stage.objects), project = { objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  const saved = JSON.parse(JSON.stringify(project));
  const restored = validateProjectImport(saved, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(restored.objects, JSON.parse(JSON.stringify(objects)));
  const plan = validateSpatialPlan(saved.metadata.design_rationale.spatial_design.plan);
  assert.ok(plan.areas.some(a => !Number.isInteger(a.gx) || !Number.isInteger(a.gz)));
  assert.ok(plan.areas.every(a => Number.isInteger(a.gx * SPATIAL_GRID) && Number.isInteger(a.gz * SPATIAL_GRID)));
  assert.ok(plan.buildings.every(b => b.approachLength === 2));
  assert.ok(objects.filter(o => o.terrainProfile).every(o => o.terrainProfile.surfaceMaterial));
  assert.ok(recheckSpatialStage(objects, stage.design_rationale.spatial_design).passed);
  const bad = createSettlementTerrainPlan(); bad.areas[0].gx = 0.1;
  assert.throws(() => validateSpatialPlan(bad), /1m/);
  bad.areas[0].gx = 0; bad.buildings[0].approachLength = 0.1;
  assert.throws(() => validateSpatialPlan(bad), /枝道/);
});

test('bridge piers meet the underside of the deck and keep the lower circulation clear', () => {
  const piers = stage.objects.filter(o => o.id.startsWith('sp_terrain_pier_'));
  assert.equal(piers.length, 12);
  assert.equal(piers.filter(o => o.id.endsWith('_footing')).length, 4);
  assert.equal(piers.filter(o => o.id.endsWith('_shaft')).length, 4);
  assert.equal(piers.filter(o => o.id.endsWith('_capital')).length, 4);
  const deck = stage.objects.find(o => o.id === 'sp_link_3'), bottom = deck.pos[1] - deck.size[1] / 2;
  for (const pier of piers.filter(o => o.id.endsWith('_capital'))) assert.ok(Math.abs(pier.pos[1] + pier.size[1] / 2 - bottom) < 1e-8);
  const under = stage.areas.find(a => a.id === 'under'), world = createSpatialWorld(stage.objects);
  const original = createSpatialWorld(stage.objects.filter(o => !o.id.startsWith('sp_terrain_pier_')));
  for (let x = under.x - under.width / 2 + 0.5; x < under.x + under.width / 2; x += 0.5) for (let z = under.z - under.depth / 2 + 0.5; z < under.z + under.depth / 2; z += 0.5) {
    const floor = surfaceTop(stage.objects.find(o => o.id === 'sp_area_under'), x, z);
    if (floor !== null) assert.equal(world.blocked(x, z, floor), original.blocked(x, z, floor));
  }
});
