import assert from 'node:assert/strict';
import { test } from 'node:test';
import { terrainMeshData, sampleTerrain, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { surfaceTop, worldXZ, createSpatialWorld, footprintContains, regroundTerrainObjects } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { buildNature, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const terrain = () => ({ id: 'terrain', name: '地形', type: 'box', role: 'landform', size: [24, 6, 18], pos: [4, 1, -3], rot: [0, 0, 0], color: '#6f9167', color2: '#74797e', terrainProfile: { seed: 17, relief: 1, edgeRoughness: 0.1 } });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('every rendered top triangle centroid has exactly the height returned by collision sampling', () => {
  const object = terrain();
  const data = terrainMeshData(object);
  for (const triangle of data.triangles) {
    const centroid = [0, 1, 2].map(axis => triangle.reduce((sum, i) => sum + data.positions[i * 3 + axis], 0) / 3);
    near(sampleTerrain(object, centroid[0], centroid[2]), centroid[1]);
  }
  assert.equal(data.topIndexCount, data.triangles.length * 3);
  for (const v of data.positions) assert.ok(Number.isFinite(v));
});

test('shape seeds reproduce geometry; cache responds to dimension and profile changes', () => {
  const object = terrain();
  const a = terrainMeshData(object);
  assert.equal(terrainMeshData(object), a);
  assert.deepEqual(terrainMeshData(structuredClone(object)).positions, a.positions);
  object.terrainProfile.seed++;
  assert.notDeepEqual(terrainMeshData(object).positions, a.positions);
  const b = terrainMeshData(object);
  object.size[0] *= 2;
  assert.notDeepEqual(terrainMeshData(object).positions, b.positions);
});

test('irregular corners contain no invisible box floor or wall; connecting axes remain flat', () => {
  const object = terrain();
  assert.equal(sampleTerrain(object, 11.99, 8.99), null);
  const [x, z] = worldXZ(object, 11.99, 8.99);
  assert.equal(footprintContains(object, x, z), false);
  const world = createSpatialWorld([object]);
  assert.deepEqual(world.heights(x, z), []);
  assert.equal(world.blocked(x, z, -1), false);
  for (const point of [[0, -9], [0, 9], [-12, 0], [12, 0], [0, 3], [4, 0]]) near(sampleTerrain(object, ...point), 3);
  assert.ok(sampleTerrain(object, 7, 5) < 3);
});

test('zero relief and zero edge variation preserve a rectangular, flat legacy surface', () => {
  const object = { ...terrain(), terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0 } };
  for (const point of [[11.99, 8.99], [-11.99, -8.99], [0, 0], [4, -3]]) near(sampleTerrain(object, ...point), 3);
  assert.equal(sampleTerrain(object, 12.01, 0), null);
  const legacy = { ...object, terrainProfile: undefined };
  near(surfaceTop(legacy, 4, -3), 4);
});

test('yaw-rotated and resized terrain uses transformed rendered height for floor and grounding', () => {
  const object = { ...terrain(), rot: [0, Math.PI / 3, 0], size: [30, 8, 22] };
  const [x, z] = worldXZ(object, 8, 6);
  const y = object.pos[1] + sampleTerrain(object, 8, 6);
  near(surfaceTop(object, x, z), y);
  const world = createSpatialWorld([object]);
  near(world.floor(x, z, y), y);
  assert.equal(world.blocked(x, z, y), false);
  assert.equal(world.blocked(x, z, y - 2), true);
});

test('walking follows a triangulated slope and settles on its actual surface', () => {
  const object = terrain(), world = createSpatialWorld([object]);
  let state = { x: 4, y: 4, z: 1, vy: 0 };
  for (let i = 0; i < 120; i++) state = advanceWalker(world, state, 0.05, 0, 0.01);
  for (let i = 0; i < 100; i++) state = advanceWalker(world, state, 0, 0, 0.01);
  near(state.x, 10);
  near(state.y, surfaceTop(object, state.x, state.z));
  assert.ok(state.y < 4);
});

test('changing a terrain profile regrounds attached props while retaining floating objects', () => {
  const before = terrain();
  const [x, z] = worldXZ(before, 7, 5);
  const tree = { id: 'tree', role: 'tree', pos: [x, surfaceTop(before, x, z) + 1, z], size: [1, 2, 1], rot: [0, 0, 0] };
  const floating = { ...tree, id: 'floating', pos: [x, tree.pos[1] + 4, z] };
  const next = { ...before, terrainProfile: { ...before.terrainProfile, relief: 0 } };
  const changed = regroundTerrainObjects([next, tree, floating], before, next, ASSETS.SEMANTIC_PREFABS);
  near(changed[1].pos[1] - 1, surfaceTop(next, x, z));
  assert.equal(changed[2], floating);
});

test('terrain settings and geometry survive JSON, autosave and AI scene serialization', () => {
  const stage = buildNature(DEFAULT_NATURE_PLAN);
  const project = { objects: stage.objects, metadata: { game_mode: 'free', theme: '自然', design_rationale: stage.design_rationale }, logs: createEmptyLogs(), aiReview: null };
  const editor = { inputText: '自然地形', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: true };
  const saved = { id: 'terrain-test', savedAt: new Date().toISOString(), ...createDraftSnapshot(project, editor) };
  const restored = validateDraft(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(restored.project.objects, project.objects);
  const aiObjects = JSON.parse(serializeSceneForAI(stage.objects));
  const a = stage.objects.find(o => o.terrainProfile), b = restored.project.objects.find(o => o.id === a.id);
  assert.deepEqual(aiObjects.find(o => o.id === a.id).terrainProfile, a.terrainProfile);
  assert.deepEqual(terrainMeshData(a).positions, terrainMeshData(b).positions);
});

test('invalid profiles are rejected before import or mesh construction; custom models retain box approximation', () => {
  for (const change of [{ seed: -1 }, { seed: 1.5 }, { relief: Infinity }, { relief: 2 }, { edgeRoughness: -0.1 }, { edgeRoughness: 1 }]) {
    const object = { ...terrain(), terrainProfile: { ...terrain().terrainProfile, ...change } };
    assert.throws(() => validateTerrainProfile(object.terrainProfile));
    assert.throws(() => validateProjectImport({ objects: [object] }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG));
  }
  assert.throws(() => validateProjectImport({ objects: [{ ...terrain(), role: 'wall' }] }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG));
  const custom = { ...terrain(), customModelUrl: '/custom.glb' };
  near(surfaceTop(custom, custom.pos[0] + 11.99, custom.pos[2] + 8.99), 4);
});
