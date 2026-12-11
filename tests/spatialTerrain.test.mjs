import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTerrainSpatialPlan, validateSpatialPlan, DEFAULT_SPATIAL_PLAN } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking, generatePlannedSpatialStage, finishSpatialStage } from '../src/core/spatialStageGenerator.js';
import { createSpatialWorld, surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { STARTER_SCENES } from '../src/core/starterScenes.js';
import { terrainMeshData } from '../src/core/terrainSurface.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('terrain replaces playable floors with solid soil while keeping the bridge underpass clear', () => {
  const stage = buildSpatialStage(createTerrainSpatialPlan());
  assert.equal(stage.objects.find(o => o.id === 'sp_area_entry').role, 'landform');
  assert.equal(stage.objects.find(o => o.id === 'sp_link_3').role, 'bridge');
  const area = stage.objects.find(o => o.id === 'sp_area_entry');
  assert.ok(surfaceTop(area, 3.3, 19.3) < -0.01, 'corners have actual relief');
  const world = createSpatialWorld(stage.objects);
  assert.equal(world.floor(-32, 0, 0), 0);
  assert.equal(world.floor(-32, 0, 4), 4);
  assert.equal(world.blocked(-32, 0, 0), false);
  assert.equal(world.blocked(-32, 0, 1.95), true, 'head hits the elevated bridge');
  assert.deepEqual(inspectSpatialStage(stage).issues, []);
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
});

test('actual controller traverses all links in both directions, including mirrored ramps across their width', () => {
  for (const [mirror, level] of [[1, 0], [-1, 0], [1, 1]]) {
    const plan = createTerrainSpatialPlan();
    plan.areas.forEach(a => { a.gx *= mirror; a.gz *= mirror; a.level += level; });
    const stage = buildSpatialStage(plan), world = createSpatialWorld(stage.objects);
    for (const c of stage.connections) for (const reverse of [false, true]) {
      const from = stage.areas.find(a => a.id === (reverse ? c.to : c.from));
      const to = stage.areas.find(a => a.id === (reverse ? c.from : c.to));
      for (const offset of c.traversal === 'ramp' ? [-1.2, 0, 1.2] : [0]) {
        let state = { x: from.x + (c.axis === 'z' ? offset : 0), y: from.y, z: from.z + (c.axis === 'x' ? offset : 0), vy: 0 };
        const count = Math.round(Math.hypot(to.x - from.x, to.z - from.z) / 0.05);
        for (let i = 0; i < count; i++) {
          state = advanceWalker(world, state, (to.x - from.x) / count, (to.z - from.z) / count, 0.01);
          assert.ok(!world.dangerous(state.x, state.z, state.y));
        }
        for (let i = 0; i < 40; i++) state = advanceWalker(world, state, 0, 0, 0.01);
        assert.ok(Math.hypot(state.x - to.x - (c.axis === 'z' ? offset : 0), state.z - to.z - (c.axis === 'x' ? offset : 0), state.y - to.y) < 0.05, `${c.from}:${c.to} reverse=${reverse} ${JSON.stringify(state)}`);
      }
    }
  }
});

test('ramp sightlines test the mesh instead of the enclosing box and grade edits invalidate mesh cache', () => {
  const ramp = buildSpatialStage(createTerrainSpatialPlan()).objects.find(o => o.id === 'sp_link_2');
  const point = (x, y, z) => { const [wx, wz] = worldXZ(ramp, x, z); return [wx, y, wz]; };
  assert.equal(segmentHitsBox(point(-3, 1, -9), point(3, 1, -9), ramp), false, 'ray above low ramp passes inside its enclosing box');
  assert.equal(segmentHitsBox(point(-3, 1, 9), point(3, 1, 9), ramp), true, 'same ray height hits the high end');
  const before = terrainMeshData(ramp);
  ramp.terrainProfile.grade = 3;
  assert.notEqual(terrainMeshData(ramp), before);
});

test('terrain plan, ramp shape and editable geometry survive validation and saved-project import', () => {
  const sample = createSampleProject(STARTER_SCENES.find(s => s.id === 'spatial-terrain'));
  const imported = validateProjectImport(JSON.parse(JSON.stringify(sample.project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects, sample.project.objects);
  const normalized = validateObjects(sample.project.objects);
  const stage = buildSpatialStage(sample.project.metadata.design_rationale.spatial_design.plan);
  assert.deepEqual(inspectSpatialStage({ ...stage, objects: normalized }).issues, []);
  assert.ok(inspectConnectionWalking({ ...stage, objects: normalized }).every(c => c.forward && c.backward));
  const bad = structuredClone(sample.project);
  const ramp = bad.objects.find(o => o.terrainProfile?.grade);
  ramp.size[1] = 3;
  assert.throws(() => validateProjectImport(bad, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), /厚く/);
});

test('steep ramps and invalid traversal are rejected; planned terrain uses native models without urban facades', async () => {
  const steep = structuredClone(DEFAULT_SPATIAL_PLAN);
  steep.foundation = 'terrain'; steep.connections[2].traversal = 'ramp';
  assert.throws(() => buildSpatialStage(steep), /坂が急すぎ/);
  const bad = createTerrainSpatialPlan(); bad.connections[0].traversal = 'teleport';
  assert.throws(() => validateSpatialPlan(bad), /形式/);
  const stage = await generatePlannedSpatialStage({ mode: 'free', prompt: '', userPrompt: '', signal: new AbortController().signal, requestPlan: async () => createTerrainSpatialPlan(), validateStage: () => [] });
  assert.ok(stage.objects.some(o => o.terrainProfile?.grade === 4));
  assert.ok(stage.objects.every(o => !['building', 'roof', 'sign'].includes(o.spatialAppearance?.category)), 'terrain uses surface materials without generating urban facades');
  assert.ok(finishSpatialStage(stage).objects.some(o => o.modelGrounding));
});
