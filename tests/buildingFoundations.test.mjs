import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTerrainSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { placeBuildingFoundations, isBuildingFoundation } from '../src/core/buildingFoundations.js';
import { inspectBuildingApproaches } from '../src/core/buildingPlots.js';
import { localXZ, surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { scaledBuildingEntry } from '../src/core/buildingKit.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

function planFor(variant, side) {
  const plan = createTerrainSpatialPlan();
  plan.areas = plan.areas.filter(a => ['entry', 'centre', 'goal'].includes(a.id));
  plan.connections = plan.connections.slice(0, 2); plan.requirements = { minimumRoutes: 1, sightlines: [] };
  if (variant === 3) plan.areas.forEach(a => { a.level = 0.5; });
  plan.buildings = [{ id: 'house', from: side === 'north' ? 'goal' : side === 'south' ? 'entry' : 'centre', side, variant }];
  return plan;
}

test('native facade foundations leave every entrance ramp open in four orientations and on raised lots', () => {
  for (const variant of [1, 2, 3]) for (const side of ['north', 'south', 'east', 'west']) {
    const base = buildSpatialStage(planFor(variant, side)), finished = placeBuildingFoundations(base);
    const parts = finished.objects.filter(isBuildingFoundation), model = base.objects.find(o => o.buildingPlacement);
    assert.equal(parts.length, 5, `${variant} ${side}`);
    assert.deepEqual(finished.objects.slice(0, base.objects.length), base.objects);
    assert.deepEqual(inspectSpatialStage(finished).issues, []);
    assert.ok(inspectBuildingApproaches(finished).every(c => c.passed));
    assert.ok(inspectConnectionWalking(finished).every(c => c.forward && c.backward));
    const entry = scaledBuildingEntry(model), pad = base.objects.find(o => o.id === 'sp_build_house_pad');
    for (const part of parts) {
      const [x, z] = localXZ(model, part.pos[0], part.pos[2]);
      if (part.id.includes('_front_')) assert.ok(Math.abs(x - entry.ramp.x) - part.size[0] / 2 >= entry.ramp.width / 2 + 0.49);
      assert.ok(z <= entry.front + 1e-8);
      for (const dx of [-0.5, 0.5]) for (const dz of [-0.5, 0.5]) {
        const [wx, wz] = worldXZ(part, dx * part.size[0], dz * part.size[2]);
        assert.ok(Math.abs(surfaceTop(pad, wx, wz) - (model.pos[1] - model.size[1] / 2)) < 1e-8);
      }
    }
  }
});

test('foundation placement is repeatable and survives saved project import', () => {
  const finished = placeBuildingFoundations(buildSpatialStage(planFor(2, 'south')));
  assert.deepEqual(placeBuildingFoundations(finished).objects, finished.objects);
  const project = { objects: finished.objects, logs: createEmptyLogs(), metadata: { game_mode: 'free', design_rationale: finished.design_rationale } };
  const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects.filter(isBuildingFoundation), finished.objects.filter(isBuildingFoundation));
  const manual = { ...finished.objects.find(isBuildingFoundation), spatialAppearance: undefined, name: '手動基礎' };
  const edited = placeBuildingFoundations({ ...finished, objects: finished.objects.map(o => o.id === manual.id ? manual : o) });
  assert.deepEqual(edited.objects.find(o => o.id === manual.id), manual);
  assert.equal(edited.design_rationale.spatial_design.building_foundations.rejected[0].reason, 'identifier');
});

test('an added upper floor or unsupported lot prevents the affected foundation group', () => {
  const base = buildSpatialStage(planFor(2, 'south')), candidate = placeBuildingFoundations(base).objects.find(isBuildingFoundation);
  const floor = { id: 'manual-floor', role: 'bridge', type: 'box', pos: [candidate.pos[0], candidate.pos[1] - 0.13, candidate.pos[2]],
    size: [1, 0.05, 1], rot: [0, 0, 0] };
  const guarded = placeBuildingFoundations({ ...base, objects: [...base.objects, floor] });
  assert.equal(guarded.objects.filter(isBuildingFoundation).length, 0);
  assert.equal(guarded.design_rationale.spatial_design.building_foundations.rejected[0].reason, 'overlap');
  const narrow = { ...base, objects: base.objects.map(o => o.id === 'sp_build_house_pad' ? { ...o, size: [1, o.size[1], 1] } : o) };
  assert.equal(placeBuildingFoundations(narrow).objects.filter(isBuildingFoundation).length, 0);
});
