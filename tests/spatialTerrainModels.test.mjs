import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync } from 'node:fs';
import { createTerrainSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, finishSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { isTerrainPlacedModel, placeTerrainModels, terrainModelFit } from '../src/core/spatialTerrainModels.js';
import { isWalkable, regroundTerrainObjects, snapToSupports, surfaceTop } from '../src/core/spatialGeometry.js';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { validateModelGrounding } from '../src/core/modelGrounding.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const base = buildSpatialStage(createTerrainSpatialPlan());
const finished = finishSpatialStage(base);
const models = finished.objects.filter(isTerrainPlacedModel);

test('existing public models preserve all original terrain, walking links and authored sight samples', () => {
  assert.ok(models.length >= 3 && models.length <= 30);
  assert.ok(models.some(o => o.role === 'tree'));
  assert.ok(models.some(o => o.role === 'plant'));
  for (const object of base.objects) assert.deepEqual(finished.objects.find(o => o.id === object.id), object);
  assert.deepEqual(inspectConnectionWalking(finished), inspectConnectionWalking(base));
  const before = inspectSpatialStage(base), after = inspectSpatialStage(finished);
  assert.deepEqual(after.issues, []);
  assert.deepEqual(after.sightlines, before.sightlines);
  assert.equal(after.independentRoutes, 3);
  const terrain = base.objects.find(o => o.id === 'sp_terrain_surround');
  const reserved = base.objects.filter(o => isWalkable(o) && !['sp_ground', terrain.id].includes(o.id));
  for (const object of models) {
    const ref = getModelDefault(object.role, object.variant);
    assert.ok(existsSync(new URL(`../public${ref.path}`, import.meta.url)));
    const scale = object.size.map((v, i) => v / ref.size[i]);
    assert.ok(Math.max(...scale) - Math.min(...scale) < 1e-12, 'models keep their measured aspect ratio');
    assert.ok(terrainModelFit(object, terrain, reserved).passed);
    assert.ok(Math.abs(object.pos[1] - object.size[1] / 2 - surfaceTop(terrain, object.pos[0], object.pos[2]) + object.modelGrounding.inset) < 1e-10);
  }
});

test('normalization, saved projects, recovery and AI layout serialization retain the chosen grounding', () => {
  const normalized = validateObjects(finished.objects);
  for (const model of models) {
    const actual = normalized.find(o => o.id === model.id);
    assert.deepEqual(actual.size, model.size);
    assert.deepEqual(actual.pos, model.pos);
    assert.deepEqual(actual.modelGrounding, model.modelGrounding);
    assert.equal(actual.material, 0, 'native GLB materials are not replaced during normalization');
  }
  const project = { objects: normalized, logs: createEmptyLogs(), metadata: { game_mode: 'free', design_rationale: finished.design_rationale } };
  assert.deepEqual(validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, normalized);
  const editor = { inputText: '', dummyPos: [0, 0, 16], showDummy: true, isPartialEdit: true };
  const snapshot = createDraftSnapshot(project, editor);
  const restored = validateDraft({ id: 'models', savedAt: new Date().toISOString(), ...snapshot });
  const shape = o => ({ id: o.id, pos: o.pos, size: o.size, rot: o.rot, material: o.material, modelDimensions: o.modelDimensions, modelGrounding: o.modelGrounding });
  assert.deepEqual(restored.project.objects.filter(isTerrainPlacedModel).map(shape), normalized.filter(isTerrainPlacedModel).map(shape));
  assert.ok(JSON.parse(serializeSceneForAI(normalized)).find(o => o.id === models[0].id).modelGrounding);
});

test('planting checks roots for support and the full canopy for walking clearance', () => {
  const terrain = base.objects.find(o => o.id === 'sp_terrain_surround');
  for (const model of models.filter(o => ['tree', 'plant'].includes(o.role))) {
    const fit = terrainModelFit(model, terrain, []);
    assert.equal(fit.samples, 25);
    assert.ok(fit.supportFootprint.every(v => v <= (model.role === 'tree' ? 0.35 : 0.45)));
    assert.ok(fit.supportMax - fit.centre <= model.modelGrounding.inset - 0.03);
    const path = { id: 'canopy-path', role: 'ground', size: [0.1, 0.1, 0.1],
      pos: [model.pos[0] + model.size[0] / 2, 0, model.pos[2]], rot: [0, 0, 0] };
    const unrotated = { ...model, rot: [0, 0, 0] };
    assert.equal(terrainModelFit(unrotated, terrain, [path]).reason, 'clearance');
  }
  assert.throws(() => validateModelGrounding({ surfaceId: terrain.id, inset: 0.1 }, { role: 'building' }), /接地/);
});

test('reapplying placement is deterministic, preserves manual objects and never duplicates a reserved identifier', () => {
  assert.deepEqual(placeTerrainModels(finished).objects, finished.objects);
  const edited = { ...models[0], role: 'wall', modelGrounding: undefined };
  const candidate = placeTerrainModels({ ...finished, objects: finished.objects.map(o => o.id === edited.id ? edited : o) });
  assert.deepEqual(candidate.objects.find(o => o.id === edited.id), edited);
  assert.equal(new Set(candidate.objects.map(o => o.id)).size, candidate.objects.length);
});

test('fitting rejects occupied paths and missing support; broken initial walking is never dressed', () => {
  const terrain = base.objects.find(o => o.id === 'sp_terrain_surround');
  const reserved = base.objects.filter(o => isWalkable(o) && !['sp_ground', terrain.id].includes(o.id));
  assert.equal(terrainModelFit({ ...models[0], pos: [0, 0, 16] }, terrain, reserved).passed, false);
  assert.equal(terrainModelFit({ ...models[0], pos: [1000, 0, 1000] }, terrain, reserved).passed, false);
  const obstructed = { ...base, objects: [...base.objects, { id: 'manual-blocker', role: 'wall', type: 'box', pos: [0, 1, 8], size: [6, 2, 1], rot: [0, 0, 0] }] };
  assert.throws(() => finishSpatialStage(obstructed), /土台/);
  assert.ok(obstructed.objects.every(o => !isTerrainPlacedModel(o)));
});

test('embedded models follow their chosen terrain when it changes, while deletion of that surface remains recoverable', () => {
  const before = base.objects.find(o => o.id === 'sp_terrain_surround');
  const after = { ...before, pos: [before.pos[0], before.pos[1] + 0.25, before.pos[2]] };
  const raised = regroundTerrainObjects(finished.objects.map(o => o.id === before.id ? after : o), before, after, ASSETS.SEMANTIC_PREFABS);
  for (const model of models) assert.ok(Math.abs(raised.find(o => o.id === model.id).pos[1] - model.pos[1] - 0.25) < 1e-10);
  const removed = finished.objects.filter(o => o.id !== before.id);
  for (const model of models) assert.deepEqual(snapToSupports(removed, ASSETS.SEMANTIC_PREFABS).find(o => o.id === model.id).pos, model.pos);
  validateProjectImport({ objects: removed }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const bad = structuredClone(models[0]); bad.modelGrounding.inset = -1;
  assert.throws(() => validateProjectImport({ objects: [bad] }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), /接地/);
});
