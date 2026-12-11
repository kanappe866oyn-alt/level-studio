import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTerrainSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectConnectionWalking, inspectSpatialStage } from '../src/core/spatialStageGenerator.js';
import { placePlazaFurniture, isPlazaFurniture, plazaMovementHalfWidth } from '../src/core/spatialPlazaFurniture.js';
import { createSpatialWorld, getBounds, surfaceTop, regroundTerrainObjects } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { validateObjects } from '../src/core/rules.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { getModelDefault } from '../src/core/modelCatalog.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const plan = createTerrainSpatialPlan();
plan.areas = plan.areas.filter(a => ['entry', 'centre', 'goal'].includes(a.id));
plan.areas.forEach(a => { a.width = a.depth = 12; });
plan.connections = plan.connections.slice(0, 2);
plan.requirements = { minimumRoutes: 1, sightlines: [{ from: 'entry', to: 'centre', relation: 'visible' }] };
const base = buildSpatialStage(plan), stage = placePlazaFurniture(base), decoration = stage.objects.filter(isPlazaFurniture);

test('plaza groups keep all original geometry, portal cross, sight samples and bidirectional walking', () => {
  const groups = stage.design_rationale.spatial_design.plaza_furniture.groups;
  assert.ok(groups.length >= 2 && groups.length <= 8);
  assert.ok(groups.some(g => g.bench));
  for (const o of base.objects) assert.deepEqual(stage.objects.find(p => p.id === o.id), o);
  assert.deepEqual(inspectConnectionWalking(stage), inspectConnectionWalking(base));
  assert.deepEqual(inspectSpatialStage(stage).sightlines, inspectSpatialStage(base).sightlines);
  assert.deepEqual(inspectSpatialStage(stage).issues, []);
  for (const group of groups) {
    const a = stage.areas.find(a => a.id === group.areaId), half = plazaMovementHalfWidth(stage, a);
    for (const object of decoration.filter(o => o.id.startsWith(`${group.id}_`))) {
      const b = getBounds(object);
      assert.ok(Math.min(Math.abs(b.minX - a.x), Math.abs(b.maxX - a.x)) >= half - 1e-6);
      assert.ok(Math.min(Math.abs(b.minZ - a.z), Math.abs(b.maxZ - a.z)) >= half - 1e-6);
      if (object.role === 'landform' || /_rim_|_leg_/.test(object.id)) assert.ok(object.pos[1] - object.size[1] / 2 <= group.supportMin - 0.019, 'foundations reach below the lowest sampled paving');
    }
  }
  const world = createSpatialWorld(stage.objects);
  for (const reverse of [false, true]) {
    const points = reverse ? [...stage.areas].reverse() : stage.areas;
    let state = { x: points[0].x, y: points[0].y, z: points[0].z, vy: 0 };
    for (let j = 1; j < points.length; j++) {
      const a = points[j - 1], b = points[j], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
      for (let i = 0; i < steps; i++) state = advanceWalker(world, state, (b.x - a.x) / steps, (b.z - a.z) / steps, 0.01);
      assert.ok(Math.hypot(state.x - b.x, state.y - b.y, state.z - b.z) < 0.04);
    }
  }
});

test('native planting keeps its proportions and stays grounded through import, recovery and soil edits', () => {
  const plants = decoration.filter(o => o.role === 'plant'); assert.ok(plants.length);
  const normalized = validateObjects(stage.objects);
  const project = { objects: normalized, logs: createEmptyLogs(), metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 16], showDummy: true, isPartialEdit: true });
  const restored = validateDraft({ id: 'plazas', savedAt: new Date().toISOString(), ...snapshot });
  for (const plant of plants) {
    const ref = getModelDefault(plant.role, plant.variant), ratios = plant.size.map((v, i) => v / ref.size[i]);
    assert.ok(Math.max(...ratios) - Math.min(...ratios) < 1e-10);
    const soil = stage.objects.find(o => o.id === plant.modelGrounding.surfaceId);
    assert.ok(Math.abs(plant.pos[1] - plant.size[1] / 2 - surfaceTop(soil, plant.pos[0], plant.pos[2]) + 0.03) < 1e-10);
    for (const list of [imported.objects, restored.project.objects]) {
      const actual = list.find(o => o.id === plant.id);
      assert.deepEqual(actual.modelGrounding, plant.modelGrounding); assert.deepEqual(actual.size, plant.size);
      assert.equal(actual.spatialAppearance, undefined, 'native GLB is not replaced with a procedural wall box');
    }
    const raised = { ...soil, pos: [soil.pos[0], soil.pos[1] + 0.2, soil.pos[2]] };
    const edited = regroundTerrainObjects(stage.objects.map(o => o.id === soil.id ? raised : o), soil, raised, ASSETS.SEMANTIC_PREFABS);
    assert.ok(Math.abs(edited.find(o => o.id === plant.id).pos[1] - plant.pos[1] - 0.2) < 1e-10);
  }
});

test('reapplying is deterministic, preserves edited manual objects and skips narrow areas', () => {
  assert.deepEqual(placePlazaFurniture(stage).objects, stage.objects);
  const manual = { ...decoration[0], role: 'wall', terrainProfile: undefined, name: '手動の物体' };
  const edited = placePlazaFurniture({ ...stage, objects: stage.objects.map(o => o.id === manual.id ? manual : o) });
  assert.deepEqual(edited.objects.find(o => o.id === manual.id), manual);
  assert.equal(new Set(edited.objects.map(o => o.id)).size, edited.objects.length);
  const small = structuredClone(plan); small.areas.forEach(a => { a.width = a.depth = 8; });
  assert.equal(placePlazaFurniture(buildSpatialStage(small)).objects.filter(isPlazaFurniture).length, 0);
});

test('manually extended upper floors keep their standing volume free of plaza planting', () => {
  const plant = decoration.find(o => o.role === 'plant'), group = stage.design_rationale.spatial_design.plaza_furniture.groups.find(g => plant.id.startsWith(g.id));
  const floor = { id: 'manual-corner-floor', role: 'bridge', type: 'box', pos: [plant.pos[0], 0.75, plant.pos[2]], size: [2.2, 0.1, 2.2], rot: [0, 0, 0] };
  const guarded = placePlazaFurniture({ ...base, objects: [...base.objects, floor] });
  assert.ok(guarded.design_rationale.spatial_design.plaza_furniture.rejected.overlap > 0);
  assert.ok(!guarded.objects.some(o => o.id.startsWith(`${group.id}_`)));
  assert.deepEqual(guarded.objects.find(o => o.id === floor.id), floor);
});
