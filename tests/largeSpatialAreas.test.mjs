import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPATIAL_PLAN_SCHEMA, validateSpatialPlan, spatialPlanningPrompt } from '../src/core/spatialPlan.js';
import { createMarketTerrainPlan } from '../src/core/marketTerrainPlan.js';
import { buildSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { terrainJoinMeasurements } from '../src/core/terrainJoins.js';
import { inspectTerrainPortalWalking } from '../src/core/terrainPortalWalking.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { STARTER_SCENES } from '../src/core/starterScenes.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { validateObjects } from '../src/core/rules.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('planner accepts independent dimensions through 24m and still rejects invalid bounds and enlarged overlapping rooms', () => {
  const plan = createMarketTerrainPlan();
  assert.deepEqual(validateSpatialPlan(plan), plan);
  assert.match(SPATIAL_PLAN_SCHEMA.properties.areas.items.properties.width.description, /8〜24m/);
  assert.match(spatialPlanningPrompt('広い中庭と細長い路地', '集落'), /24×18m/);
  for (const value of [7.99, 24.01, NaN, Infinity]) {
    const bad = structuredClone(plan); bad.areas[0].width = value;
    assert.throws(() => validateSpatialPlan(bad));
  }
  const cramped = structuredClone(plan);
  cramped.areas.find(a => a.id === 'arrival').width = 24;
  for (const a of cramped.areas.filter(a => ['arrival', 'lane', 'ridge'].includes(a.id))) a.gx = -0.75;
  assert.throws(() => buildSpatialStage(cramped), /重な/);
});

test('24m square and elongated areas keep maximum flared ramp and stair mouths flush and walkable in both axes', () => {
  for (const [width, depth] of [[24, 24], [8, 24], [24, 8]]) for (const rotate of [false, true]) {
    const plan = createMarketTerrainPlan();
    plan.areas = ['entry', 'court', 'goal'].map((id, i) => ({
      id, name: id, kind: i === 0 ? 'entry' : i === 2 ? 'goal' : 'courtyard',
      gx: rotate ? (i - 1) * 3 : 0, gz: rotate ? 0 : (i - 1) * 3,
      level: i * 0.5, width: rotate ? depth : width, depth: rotate ? width : depth, enclosure: 'open',
    }));
    plan.connections = [
      { from: 'entry', to: 'court', width: 5, flare: 1, curve: 2, traversal: 'ramp', enclosure: 'open' },
      { from: 'court', to: 'goal', width: 5, flare: 1, curve: -2, traversal: 'stairs', enclosure: 'open' },
    ];
    // Narrow 8m faces cannot contain a 7m mouth plus bevels; keep that
    // existing rejection, while exercising maximum mouths on broad faces.
    if ((rotate ? plan.areas[0].depth : plan.areas[0].width) === 8) {
      for (const c of plan.connections) { c.width = 3; c.flare = 0.5; }
    }
    plan.buildings = []; plan.requirements.minimumRoutes = 1;
    const stage = buildSpatialStage(plan);
    const measurements = terrainJoinMeasurements(stage.objects, stage.plan);
    assert.equal(measurements.length, 68);
    assert.ok(measurements.every(r => r.height !== null && r.linkHeight !== null && Math.abs(r.extraLip) < 1e-7 && Math.abs(r.joinError) < 1e-7));
    assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
    const portals = inspectTerrainPortalWalking(stage.objects, stage.plan);
    assert.equal(portals.length * 2, 24);
    assert.ok(portals.every(c => c.forward && c.backward), JSON.stringify(portals.filter(c => !c.forward || !c.backward)));
  }
});

test('market starter finishes, imports and rechecks with two routes, four native entrances and all portal lanes', () => {
  const sample = createSampleProject(STARTER_SCENES.find(s => s.id === 'spatial-market'));
  const restored = validateProjectImport(JSON.parse(JSON.stringify(sample.project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(restored.objects, sample.project.objects);
  const design = sample.project.metadata.design_rationale.spatial_design;
  const report = recheckSpatialStage(validateObjects(restored.objects), design);
  assert.equal(report.passed, true, JSON.stringify(report.issues));
  assert.equal(report.routes, 2);
  assert.equal(report.buildingApproaches.length, 4);
  assert.ok(report.buildingApproaches.every(c => c.passed));
  const portals = inspectTerrainPortalWalking(restored.objects, design.plan);
  assert.equal(portals.length * 2, 84);
  assert.ok(portals.every(c => c.forward && c.backward), JSON.stringify(portals.filter(c => !c.forward || !c.backward)));
});
