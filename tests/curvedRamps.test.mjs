import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTerrainSpatialPlan, validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { spatialConnectionPoints } from '../src/core/terrainCurve.js';
import { createSpatialWorld, worldXZ, surfaceTop } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { terrainMeshData, sampleTerrain } from '../src/core/terrainSurface.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { spatialConnectionDistance } from '../src/core/spatialMeasurements.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

function makePlan(turn = 0, curve = 3, reversed = false) {
  const plan = createTerrainSpatialPlan();
  plan.areas = [
    { ...plan.areas[0], gx: 0, gz: 1.5, level: 0 },
    { ...plan.areas[1], gx: 0, gz: -0.5, level: turn % 2 ? 0.5 : 1 },
    { ...plan.areas[2], gx: 1.5, gz: -0.5, level: turn % 2 ? 0.5 : 1 },
  ];
  for (const a of plan.areas) for (let i = 0; i < turn; i++) [a.gx, a.gz] = [-a.gz || 0, a.gx];
  plan.connections = [
    { from: reversed ? 'centre' : 'entry', to: reversed ? 'entry' : 'centre', width: 4, enclosure: 'open', traversal: 'ramp', curve },
    { from: 'centre', to: 'goal', width: 4, enclosure: 'open' },
  ];
  plan.requirements = { minimumRoutes: 1, sightlines: [] };
  return plan;
}

test('curved ramps ascend and descend in four orientations, mirrored and high-to-low declarations', () => {
  for (const turn of [0, 1, 2, 3]) for (const curve of [-3, 3]) for (const reversed of [false, true]) {
    const stage = buildSpatialStage(makePlan(turn, curve, reversed)), c = stage.connections[0];
    const a = stage.areas.find(a => a.id === c.from), b = stage.areas.find(a => a.id === c.to);
    const points = spatialConnectionPoints(a, b, c), floor = stage.objects.find(o => o.id === c.object_id), world = createSpatialWorld(stage.objects);
    assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
    assert.equal(floor.terrainProfile.grade, Math.abs(a.y - b.y));
    assert.equal(floor.terrainProfile.curve.offset, reversed ? -curve : curve);
    for (const point of points) assert.ok(Math.abs(world.floor(point.x, point.z, point.y) - point.y) < 1e-7);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z), right = [Math.cos(yaw), -Math.sin(yaw)];
    for (const offset of [-1.1, 0, 1.1]) for (const backwards of [false, true]) {
      let route = points.map(p => ({ x: p.x + right[0] * offset, y: p.y, z: p.z + right[1] * offset }));
      if (backwards) route = route.reverse();
      let state = { ...route[0], vy: 0 };
      for (let j = 1; j < route.length; j++) {
        const p = route[j - 1], q = route[j], count = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.05);
        for (let i = 0; i < count; i++) state = advanceWalker(world, state, (q.x - p.x) / count, (q.z - p.z) / count, 0.01);
      }
      const end = route.at(-1);
      assert.ok(Math.hypot(state.x - end.x, state.y - end.y, state.z - end.z) < 0.04, JSON.stringify({ turn, curve, reversed, offset, backwards, state, end }));
    }
  }
});

test('ramp rendering, sampling, wall heights, saved routes and blocked-bend checks share the same shape', () => {
  const stage = buildSpatialStage(makePlan()), c = stage.connections[0], floor = stage.objects.find(o => o.id === c.object_id);
  const data = terrainMeshData(floor);
  for (const triangle of data.triangles) {
    const p = [0, 1, 2].map(k => triangle.reduce((sum, index) => sum + data.positions[index * 3 + k] / 3, 0));
    assert.ok(Math.abs(sampleTerrain(floor, p[0], p[2]) - p[1]) < 1e-7);
  }
  for (const side of [-1, 1]) for (let i = 0; i < 24; i++) {
    const wall = stage.objects.find(o => o.id === `${c.object_id}_wall_${side}_${i}`);
    assert.ok(Math.abs(wall.pos[1] - wall.size[1] / 2 - c.rise * i / 24) < 1e-7);
    assert.ok(Math.abs(wall.pos[1] + wall.size[1] / 2 - (c.rise * (i + 1) / 24 + 0.8)) < 1e-7);
  }
  const [x, z] = worldXZ(floor, floor.terrainProfile.curve.offset, 0);
  assert.ok(Math.abs(surfaceTop(floor, x, z) - 2) < 1e-7);
  const project = JSON.parse(JSON.stringify({ objects: stage.objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } }));
  const imported = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const design = stage.design_rationale.spatial_design, report = recheckSpatialStage(imported.objects, design);
  assert.ok(report.passed);
  const [a, b] = [c.from, c.to].map(id => stage.areas.find(a => a.id === id));
  assert.ok(spatialConnectionDistance(a, b, c) > Math.hypot(b.x - a.x, b.z - a.z, b.y - a.y) + 0.5);
  const blocked = [...imported.objects, { id: 'bend-block', type: 'box', role: 'wall', pos: [x, 3, z], size: [5, 2, 0.8], rot: floor.rot }];
  assert.equal(recheckSpatialStage(blocked, design).connections[0].passed, false);
});

test('curved slopes require terrain foundations and sufficient ramp runs', () => {
  const platform = makePlan(); platform.foundation = 'platform';
  assert.throws(() => validateSpatialPlan(platform));
  const steep = makePlan(); steep.areas[0].gz = 0.6875;
  assert.throws(() => buildSpatialStage(steep), /急すぎ|短すぎ/);
});
