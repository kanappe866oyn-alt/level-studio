import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ray, Vector3 } from 'three';
import { createTerrainSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { createSpatialWorld, getCollisionParts, isWalkable, surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { terrainMeshData, sampleTerrain, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { STARTER_SCENES } from '../src/core/starterScenes.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { buildTerrainSurround } from '../src/core/spatialTerrainSurround.js';

const stage = buildSpatialStage(createTerrainSpatialPlan());
const field = stage.objects.find(o => o.id === 'sp_terrain_surround');

const mass = (id, x, top, width = 10, depth = 10) => ({ id, role: 'landform', type: 'box', pos: [x, (top - 3) / 2, 0],
  size: [width, top + 3, depth], rot: [0, 0, 0], terrainProfile: { seed: 1, relief: 0, edgeRoughness: 0 } });

test('raised masonry remains exposed above low landscape shoulders and street cuts have no abrupt height jump', () => {
  const terrace = mass('terrace', 0, 4), street = mass('street', 12, 0, 4, 24);
  const field = buildTerrainSurround([terrace, street]);
  for (const x of [-5.2, -6, 5.2, 6]) {
    const y = surfaceTop(field, x, 0);
    assert.ok(y > -2 && y < 1.4, `${x}: ${y}; the 4m terrace wall stays visible`);
  }
  let previous = surfaceTop(field, 5, 0);
  for (let x = 5.1; x <= 11; x += 0.1) {
    const y = surfaceTop(field, x, 0);
    assert.ok(Math.abs(y - previous) < 0.12, `${x}: no cell-sized spike beside the low street`);
    previous = y;
  }
  for (let z = -11; z <= 11; z += 0.5) for (const x of [10.1, 12, 13.9]) assert.ok(surfaceTop(field, x, z) <= -0.09);
  assert.deepEqual(field, buildTerrainSurround([terrace, street]));
});

test('a thin curved upper deck reserves headroom without growing a hill beneath its span', () => {
  const low = mass('low', 0, 0), high = mass('high', -20, 4);
  const deck = { id: 'upper', type: 'box', role: 'bridge', pos: [25, 3.85, 0], size: [4, 0.3, 20], rot: [0, 0, 0] };
  const ordinary = buildTerrainSurround([low, high, deck]);
  const curved = buildTerrainSurround([low, high, { ...deck, role: 'landform', terrainProfile: { seed: 0, relief: 0, edgeRoughness: 0, curve: { offset: 2, width: 4 } } }]);
  for (const field of [ordinary, curved]) {
    for (const z of [-6, 0, 6]) assert.ok(surfaceTop(field, 25, z) < -3, 'air under the deck stays open');
    assert.ok(field.terrainProfile.surfaceGrid.heights.every(Number.isFinite));
  }
  assert.equal(buildTerrainSurround([{ ...deck, role: 'landform' }]), null);
});

test('continuous surrounding landforms rise near soil masses and reserve every sampled original walking footprint', () => {
  assert.ok(field);
  assert.equal(sampleTerrain(field, field.size[0] / 2 - 0.05, field.size[2] / 2 - 0.05), null, 'curved outer edge has no invisible rectangular floor');
  const near = surfaceTop(field, -38, 16), far = surfaceTop(field, -42, 16);
  assert.ok(near > far + 1, `${near} > ${far}`);
  for (const o of stage.objects.filter(o => isWalkable(o) && !['sp_ground', field.id].includes(o.id) && !o.id.endsWith('_soil')).flatMap(getCollisionParts)) {
    for (let x = -o.size[0] / 2; x <= o.size[0] / 2 + 1e-6; x += 0.4) for (let z = -o.size[2] / 2; z <= o.size[2] / 2 + 1e-6; z += 0.4) {
      const [wx, wz] = worldXZ(o, x, z), original = surfaceTop(o, wx, wz), added = surfaceTop(field, wx, wz);
      if (original !== null) assert.ok(added <= original - 0.09, `${o.id} ${wx}:${wz} ${added} <= ${original}`);
    }
  }
  assert.deepEqual(inspectSpatialStage(stage).issues, []);
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
  const world = createSpatialWorld(stage.objects);
  let state = { x: 0, y: 0, z: 16, vy: 0 };
  for (let i = 0; i < 160; i++) state = advanceWalker(world, state, 0, 0.05, 0.01);
  assert.ok(state.z < 20 && Math.abs(state.y) < 0.05, 'surrounding soil does not let a walker cross a closed boundary');
});

test('rectangular height grids use rendered triangles for sampling and retain their data through import and recovery', () => {
  const data = terrainMeshData(field);
  for (let i = 0; i < data.triangles.length; i += 23) {
    const points = data.triangles[i].map(k => data.positions.slice(k * 3, k * 3 + 3));
    const centre = [0, 1, 2].map(k => points.reduce((sum, p) => sum + p[k] / 3, 0));
    assert.ok(Math.abs(sampleTerrain(field, centre[0], centre[2]) - centre[1]) < 1e-8);
  }
  const sample = createSampleProject(STARTER_SCENES.find(s => s.id === 'spatial-terrain'));
  const imported = validateProjectImport(JSON.parse(JSON.stringify(sample.project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects, sample.project.objects);
  const snapshot = createDraftSnapshot(sample.project, sample.editor);
  const restored = validateDraft({ id: 'terrain', savedAt: new Date().toISOString(), ...snapshot });
  assert.deepEqual(restored.project.objects.find(o => o.id === field.id).terrainProfile, sample.project.objects.find(o => o.id === field.id).terrainProfile);
  const edited = structuredClone(field), before = terrainMeshData(edited);
  edited.terrainProfile.surfaceGrid = { ...edited.terrainProfile.surfaceGrid, heights: edited.terrainProfile.surfaceGrid.heights.map(h => h * 0.9) };
  assert.notEqual(terrainMeshData(edited), before);
  const bad = structuredClone(field.terrainProfile); bad.surfaceGrid.heights[0] = NaN;
  assert.throws(() => validateTerrainProfile(bad), /高さ格子/);
});

test('accelerated terrain ray intersections match all rendered triangles for slanted, vertical and grid-boundary rays', () => {
  const data = terrainMeshData(field), ray = new Ray(), va = new Vector3(), vb = new Vector3(), vc = new Vector3(), hit = new Vector3();
  const cases = Array.from({ length: 70 }, (_, i) => {
    const z = -field.size[2] / 2 + field.size[2] * i / 69;
    return [[-field.size[0], -4 + i % 11, z], [field.size[0], 5 - i % 9, -z]];
  });
  for (let i = -3; i <= 3; i++) cases.push([[i * data.cellX, 10, i * data.cellZ], [i * data.cellX, -8, i * data.cellZ]]);
  for (const [a, b] of cases) {
    ray.origin.fromArray(a); ray.direction.fromArray(b).sub(ray.origin);
    const length = ray.direction.length(); ray.direction.normalize();
    let expected = false;
    for (let i = 0; i < data.indices.length; i += 3) {
      va.fromArray(data.positions, data.indices[i] * 3); vb.fromArray(data.positions, data.indices[i + 1] * 3); vc.fromArray(data.positions, data.indices[i + 2] * 3);
      if (ray.intersectTriangle(va, vb, vc, false, hit) && hit.distanceTo(ray.origin) > length * 0.00001 && hit.distanceTo(ray.origin) < length * 0.99999) { expected = true; break; }
    }
    const world = p => { const [x, z] = worldXZ(field, p[0], p[2]); return [x, p[1] + field.pos[1], z]; };
    assert.equal(segmentHitsBox(world(a), world(b), field), expected, JSON.stringify([a, b]));
  }
});

test('outer terrain at the bounded planning-grid extremes remains within the navigation verification budget', () => {
  const plan = createTerrainSpatialPlan();
  plan.areas.forEach(a => { a.gz *= 3; if (a.gx === 1) a.gx = 3; });
  const wide = buildSpatialStage(plan), report = inspectSpatialStage(wide);
  assert.deepEqual(report.issues, []);
  assert.equal(report.navigation.status, 'checked');
  assert.ok(inspectConnectionWalking(wide).every(c => c.forward && c.backward));
});
