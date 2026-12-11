import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTerrainSpatialPlan, validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage } from '../src/core/spatialStageGenerator.js';
import { inspectBuildingApproaches } from '../src/core/buildingPlots.js';
import { buildingKit, buildingPlotLayout } from '../src/core/buildingKit.js';
import { placeBuildingFoundations, isBuildingFoundation } from '../src/core/buildingFoundations.js';
import { createSpatialWorld, boxesOverlap, localXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

function makePlan(variants = [1, 2], side = 'north') {
  const p = createTerrainSpatialPlan(); p.areas = p.areas.slice(0, 3); p.connections = p.connections.slice(0, 2);
  p.requirements = { minimumRoutes: 1, sightlines: [] };
  if (side === 'west') p.areas.forEach(a => { a.level = 0.5; });
  p.buildings = [{ id: 'mixed', from: side === 'north' ? 'goal' : side === 'south' ? 'entry' : 'centre', side, variant: 1, variants, approachLength: 2 }];
  return p;
}

test('different native building widths and depths align at a shared street in all four orientations', () => {
  for (const variants of [[1, 2], [3, 2], [1, 3, 2], [2, 3, 1]]) for (const side of ['north', 'south', 'east', 'west']) {
    const stage = placeBuildingFoundations(buildSpatialStage(makePlan(variants, side))), models = stage.objects.filter(o => o.buildingPlacement);
    const pad = stage.objects.find(o => o.id === 'sp_build_mixed_pad'), depth = Math.max(...variants.map(v => buildingKit(v).size[2]));
    const checks = inspectBuildingApproaches(stage), world = createSpatialWorld(stage.objects);
    assert.equal(models.length, variants.length);
    assert.equal(stage.objects.filter(isBuildingFoundation).length, variants.length * 5);
    assert.ok(checks.every(c => c.passed), JSON.stringify({ variants, side, checks }));
    for (let i = 0; i < models.length; i++) {
      const model = models[i], [x, z] = localXZ(pad, model.pos[0], model.pos[2]);
      assert.equal(model.variant, variants[i]); assert.deepEqual(model.size, buildingKit(variants[i]).size);
      assert.ok(Math.abs(z + model.size[2] / 2 - depth / 2) < 1e-7, 'native front bounds align without scaling');
      assert.ok(Math.abs(model.pos[1] - model.size[1] / 2 - (side === 'west' ? 2 : 0)) < 1e-8);
      if (i) {
        const [previousX] = localXZ(pad, models[i - 1].pos[0], models[i - 1].pos[2]);
        assert.ok(Math.abs(x - model.size[0] / 2 - previousX - models[i - 1].size[0] / 2 - 1.5) < 1e-7);
      }
      for (let j = i + 1; j < models.length; j++) assert.equal(boxesOverlap(model, models[j]), false);
      for (const reverse of [false, true]) {
        const route = reverse ? [...checks[i].waypoints].reverse() : checks[i].waypoints;
        let state = { ...route[0], vy: 0 };
        for (let j = 1; j < route.length; j++) {
          const p = route[j - 1], q = route[j], steps = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.05));
          for (let k = 0; k < steps; k++) state = advanceWalker(world, state, (q.x - p.x) / steps, (q.z - p.z) / steps, 0.01);
        }
        for (let k = 0; k < 40; k++) state = advanceWalker(world, state, 0, 0, 0.01);
        const end = route.at(-1); assert.ok(Math.hypot(state.x - end.x, state.y - end.y, state.z - end.z) < 0.035, JSON.stringify({ variants, side, i, reverse, state, end }));
      }
    }
  }
});

test('mixed rows retain their per-building variants and entrance routes through saving and recovery', () => {
  const stage = buildSpatialStage(makePlan()), objects = validateObjects(stage.objects), metadata = { game_mode: 'free', design_rationale: stage.design_rationale };
  const project = { objects, metadata, logs: createEmptyLogs() }, imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const editor = { inputText: '', dummyPos: [0, 0, 16], showDummy: true, isPartialEdit: true };
  const snapshot = createDraftSnapshot(project, editor), restored = validateDraft({ id: 'mixed', savedAt: new Date().toISOString(), ...snapshot });
  for (const p of [{ objects: imported.objects, metadata }, restored.project]) {
    assert.deepEqual(p.metadata.design_rationale.spatial_design.plan.buildings[0].variants, [1, 2]);
    assert.deepEqual(p.objects.filter(o => o.buildingPlacement).map(o => o.variant), [1, 2]);
    assert.ok(recheckSpatialStage(p.objects, p.metadata.design_rationale.spatial_design).passed);
  }
  const wrong = objects.map(o => o.id === 'sp_build_mixed_unit_2_model' ? { ...o, variant: 1 } : o);
  assert.equal(inspectBuildingApproaches({ ...stage, objects: wrong })[1].passed, false);
  const uniform = makePlan([2, 2]), repeated = structuredClone(uniform); delete repeated.buildings[0].variants;
  repeated.buildings[0].variant = 2; repeated.buildings[0].count = 2;
  assert.deepEqual(buildSpatialStage(uniform).objects, buildSpatialStage(repeated).objects);
});

test('mixed row layouts reject invalid model lists and contradictory counts', () => {
  for (const variants of [[], [1, 2, 3, 1], [0, 2], [1.5, 2], '1,2', [1, null]]) {
    const p = makePlan(); p.buildings[0].variants = variants; assert.throws(() => validateSpatialPlan(p), /建物列/);
  }
  const contradiction = makePlan([1, 2]); contradiction.buildings[0].count = 3;
  assert.throws(() => validateSpatialPlan(contradiction), /棟数/);
  const p = makePlan([1, 2, 3]), a = { ...p.areas[2], x: 0, y: 0, z: 0 };
  assert.equal(buildingPlotLayout(p.buildings[0], a).lot[0], [1, 2, 3].reduce((sum, v) => sum + buildingKit(v).size[0], 0) + 3 + 2);
});
