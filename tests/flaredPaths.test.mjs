import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTerrainSpatialPlan, validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { spatialConnectionPoints, connectionWidth } from '../src/core/terrainCurve.js';
import { createSpatialWorld, surfaceTop, worldXZ, localXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { terrainMeshData, sampleTerrain, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { terrainContour } from '../src/core/terrainContours.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateObjects } from '../src/core/rules.js';
import { plazaMovementHalfWidth } from '../src/core/spatialPlazaFurniture.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

function planFor(kind, turn = 0) {
  const plan = createTerrainSpatialPlan(), level = kind === 'level' ? 0 : 1;
  plan.areas = [
    { ...plan.areas[0], gx: 0, gz: 1.5, level: 0 },
    { ...plan.areas[1], gx: 0, gz: -0.5, level },
    { ...plan.areas[2], gx: 1.5, gz: -0.5, level },
  ];
  for (const a of plan.areas) for (let i = 0; i < turn; i++) [a.gx, a.gz] = [-a.gz || 0, a.gx];
  plan.connections = [{ from: turn % 2 ? 'centre' : 'entry', to: turn % 2 ? 'entry' : 'centre', width: 4, enclosure: 'open',
    flare: 0.75, ...(turn === 1 ? { curve: 2 } : turn === 2 ? { curve: -2 } : {}), ...(kind === 'ramp' ? { traversal: 'ramp' } : {}) },
  { from: 'centre', to: 'goal', width: 4, enclosure: 'open' }];
  plan.requirements = { minimumRoutes: 1, sightlines: [] };
  return plan;
}

test('flared level paths, slopes and stairs support fan-shaped walking in both directions and four orientations', () => {
  for (const kind of ['level', 'ramp', 'stairs']) for (const turn of [0, 1, 2, 3]) {
    const stage = buildSpatialStage(planFor(kind, turn)), c = stage.connections[0], floor = stage.objects.find(o => o.id === c.object_id);
    const world = createSpatialWorld(stage.objects), [a, b] = [c.from, c.to].map(id => stage.areas.find(a => a.id === id));
    assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
    assert.equal(floor.terrainProfile.curve.flare, 0.75);
    assert.equal(plazaMovementHalfWidth(stage, a), (5.5 + 0.7 + 0.5) / 2);
    for (const side of [-1, 0, 1]) for (const backward of [false, true]) {
      let route = spatialConnectionPoints(a, b, c).map(p => {
        const [x, z] = localXZ(floor, p.x, p.z), t = Math.max(0, Math.min(1, z / floor.size[2] + 0.5));
        const [wx, wz] = worldXZ(floor, x + side * (connectionWidth(c.width, c.flare, t) / 2 - 0.65), z);
        return { x: wx, y: p.y, z: wz };
      });
      if (backward) route = route.reverse();
      let state = { ...route[0], vy: 0 };
      for (let j = 1; j < route.length; j++) {
        const p = route[j - 1], q = route[j], count = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.05);
        for (let i = 0; i < count; i++) state = advanceWalker(world, state, (q.x - p.x) / count, (q.z - p.z) / count, 0.01);
      }
      assert.ok(Math.hypot(state.x - route.at(-1).x, state.y - route.at(-1).y, state.z - route.at(-1).z) < 0.04,
        JSON.stringify({ kind, turn, side, backward, state, target: route.at(-1) }));
    }
  }
});

test('flared floors, exact outlines, boundary walls and saved routes use the same width', () => {
  const stage = buildSpatialStage(planFor('level')), floor = stage.objects.find(o => o.id === 'sp_link_0'), data = terrainMeshData(floor);
  assert.equal(connectionWidth(4, 0.75, 0), 5.5);
  assert.equal(connectionWidth(4, 0.75, 0.5), 4);
  for (const [x, z] of terrainContour(floor)) assert.notEqual(sampleTerrain(floor, x, z), null);
  assert.notEqual(sampleTerrain(floor, 2.6, -floor.size[2] / 2 + 0.1), null, 'the widened mouth is a real floor');
  assert.equal(sampleTerrain(floor, 2.1, 0), null, 'no invisible wide rectangle at the narrow middle');
  for (const triangle of data.triangles) {
    const point = [0, 1, 2].map(axis => triangle.reduce((sum, k) => sum + data.positions[k * 3 + axis] / 3, 0));
    assert.ok(Math.abs(sampleTerrain(floor, point[0], point[2]) - point[1]) < 1e-7);
  }
  for (const side of [-1, 1]) for (let i = 0; i < 24; i++) {
    const wall = stage.objects.find(o => o.id === `${floor.id}_wall_${side}_${i}`);
    const [x] = localXZ(floor, wall.pos[0], wall.pos[2]);
    const expected = side * ((connectionWidth(4, 0.75, i / 24) + connectionWidth(4, 0.75, (i + 1) / 24)) / 4 + 0.125);
    assert.ok(Math.abs(x - expected) < 1e-7);
  }
  const design = stage.design_rationale.spatial_design;
  const project = JSON.parse(JSON.stringify({ objects: validateObjects(stage.objects), metadata: { game_mode: 'free', design_rationale: stage.design_rationale } }));
  const imported = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.equal(validateSpatialPlan(project.metadata.design_rationale.spatial_design.plan).connections[0].flare, 0.75);
  assert.equal(imported.objects.find(o => o.id === floor.id).terrainProfile.curve.flare, 0.75);
  assert.ok(recheckSpatialStage(imported.objects, design).passed);
  const [x, z] = worldXZ(floor, 2.4, -floor.size[2] / 2 + 0.1);
  assert.ok(Number.isFinite(surfaceTop(floor, x, z)));
  floor.terrainProfile.curve.flare = 0.25;
  assert.notEqual(terrainMeshData(floor), data);
  assert.equal(sampleTerrain(floor, 2.6, -floor.size[2] / 2 + 0.1), null);
  const legacy = planFor('level'); delete legacy.connections[0].flare;
  const unchanged = buildSpatialStage(legacy).objects.find(o => o.id === floor.id);
  assert.equal(unchanged.terrainProfile.curve, undefined, 'old plans retain their constant width');
});

test('flared paths reject invalid profiles, narrow portal mouths and missing footprint reservations', () => {
  const profile = { seed: 0, relief: 0, edgeRoughness: 0, curve: { offset: 0, width: 4 } };
  for (const flare of [-1, 1.1, NaN]) assert.throws(() => validateTerrainProfile({ ...profile, curve: { ...profile.curve, flare } }), /広がり/);
  const narrow = planFor('level'); narrow.connections[0].width = 5; narrow.connections[0].flare = 1;
  assert.throws(() => buildSpatialStage(narrow), /収まりません/);
  const invalid = planFor('level'); delete invalid.foundation;
  assert.throws(() => validateSpatialPlan(invalid), /土台/);
  const stage = buildSpatialStage(planFor('level')), project = { objects: stage.objects };
  project.objects.find(o => o.id === 'sp_link_0').size[0] = 4;
  assert.throws(() => validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), /幅が不足/);
});
