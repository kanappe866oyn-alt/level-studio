import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTerrainSpatialPlan, validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { inspectBuildingApproaches } from '../src/core/buildingPlots.js';
import { buildingKit, buildingPlotLayout } from '../src/core/buildingKit.js';
import { placeBuildingFoundations, isBuildingFoundation } from '../src/core/buildingFoundations.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { createSpatialWorld, boxesOverlap } from '../src/core/spatialGeometry.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

function rowPlan(variant = 2, side = 'north', count = 2) {
  const plan = createTerrainSpatialPlan();
  plan.areas = plan.areas.slice(0, 3);
  plan.connections = plan.connections.slice(0, 2);
  plan.requirements = { minimumRoutes: 1, sightlines: [] };
  if (variant === 3) for (const a of plan.areas) a.level = 0.5;
  plan.buildings = [{ id: 'row', from: side === 'north' ? 'goal' : side === 'south' ? 'entry' : 'centre', side, variant, count, approachLength: 2 }];
  return plan;
}

test('native building rows share a forecourt while every entrance remains walkable in four orientations', () => {
  for (const variant of [1, 2, 3]) for (const side of ['north', 'south', 'east', 'west']) {
    const count = variant === 2 ? 3 : 2, base = buildSpatialStage(rowPlan(variant, side, count)), stage = placeBuildingFoundations(base);
    const checks = inspectBuildingApproaches(stage), models = stage.objects.filter(o => o.buildingPlacement), world = createSpatialWorld(stage.objects);
    assert.equal(models.length, count);
    assert.equal(stage.objects.filter(o => o.id.endsWith('_pad')).length, 1);
    assert.equal(stage.objects.filter(isBuildingFoundation).length, count * 5);
    assert.ok(checks.every(c => c.passed), JSON.stringify({ variant, side, checks }));
    for (let i = 0; i < count; i++) {
      assert.deepEqual(models[i].size, buildingKit(variant).size, 'the public GLB is not stretched');
      for (let j = i + 1; j < count; j++) assert.equal(boxesOverlap(models[i], models[j]), false);
      for (const reverse of [false, true]) {
        const route = reverse ? [...checks[i].waypoints].reverse() : checks[i].waypoints;
        let state = { ...route[0], vy: 0 };
        for (let j = 1; j < route.length; j++) {
          const p = route[j - 1], q = route[j], steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.05));
          for (let k = 0; k < steps; k++) state = advanceWalker(world, state, (q.x - p.x) / steps, (q.z - p.z) / steps, 0.01);
        }
        for (let k = 0; k < 40; k++) state = advanceWalker(world, state, 0, 0, 0.01);
        const end = route.at(-1);
        assert.ok(Math.hypot(state.x - end.x, state.y - end.y, state.z - end.z) < 0.035, JSON.stringify({ variant, side, i, reverse, state, end }));
      }
    }
  }
});

test('row counts, native placements and shared forecourt routes survive normalization, import and recovery', () => {
  const stage = placeBuildingFoundations(buildSpatialStage(rowPlan())), objects = validateObjects(stage.objects);
  const project = { objects, logs: createEmptyLogs(), metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const editor = { inputText: '', dummyPos: [0, 0, 16], showDummy: true, isPartialEdit: true };
  const snapshot = createDraftSnapshot(project, editor), restored = validateDraft({ id: 'row', savedAt: new Date().toISOString(), ...snapshot });
  for (const saved of [{ objects: imported.objects, metadata: project.metadata }, restored.project]) {
    assert.equal(saved.metadata.design_rationale.spatial_design.plan.buildings[0].count, 2);
    assert.ok(inspectBuildingApproaches({ ...stage, objects: saved.objects }).every(b => b.passed));
    assert.ok(recheckSpatialStage(saved.objects, saved.metadata.design_rationale.spatial_design).passed);
  }
  const explicit = rowPlan(2, 'north', 1), legacy = structuredClone(explicit); delete legacy.buildings[0].count;
  assert.deepEqual(buildSpatialStage(explicit).objects, buildSpatialStage(legacy).objects);
});

test('blocked row forecourts, missing shared pads and changed individual buildings are reported per entrance', () => {
  const stage = buildSpatialStage(rowPlan()), checks = inspectBuildingApproaches(stage), route = checks[0].waypoints;
  const a = route[1], b = route[2], blocker = { id: 'row-block', role: 'wall', type: 'box', pos: [(a.x + b.x) / 2, 1, (a.z + b.z) / 2], size: [1, 2, 1], rot: [0, 0, 0] };
  const blocked = recheckSpatialStage([...stage.objects, blocker], stage.design_rationale.spatial_design);
  assert.equal(blocked.buildingApproaches[0].passed, false);
  assert.ok(blocked.locations.some(l => l.objectId === 'sp_build_row_unit_1_model'));
  assert.ok(inspectBuildingApproaches({ ...stage, objects: stage.objects.filter(o => o.id !== 'sp_build_row_pad') }).every(c => !c.passed));
  const moved = stage.objects.map(o => o.id === 'sp_build_row_unit_1_model' ? { ...o, pos: [o.pos[0] + 1, ...o.pos.slice(1)] } : o);
  assert.equal(inspectBuildingApproaches({ ...stage, objects: moved })[0].passed, false);
  assert.equal(inspectBuildingApproaches({ ...stage, objects: moved })[1].passed, true);
  for (const count of [0, 1.5, 4]) { const p = rowPlan(); p.buildings[0].count = count; assert.throws(() => validateSpatialPlan(p), /建物の数/); }
  const source = stage.areas.find(a => a.id === stage.plan.buildings[0].from), layout = buildingPlotLayout(stage.plan.buildings[0], source);
  assert.equal(layout.lot[0], buildingKit(2).size[0] * 2 + 1.5 + 2);
});
