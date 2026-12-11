import { BufferGeometry, Float32BufferAttribute } from 'three';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTerrainSpatialPlan, validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { spatialConnectionPoints } from '../src/core/terrainCurve.js';
import { createSpatialWorld, worldXZ, surfaceTop } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { terrainMeshData, sampleTerrain, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { spatialConnectionDistance } from '../src/core/spatialMeasurements.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { buildSpatialTerrain } from '../src/core/spatialTerrain.js';
import { curvedStairRows } from '../src/core/terrainCurve.js';
import { terrainContour } from '../src/core/terrainContours.js';

function makePlan(turn = 0, curve = 3, reversed = false) {
  const plan = createTerrainSpatialPlan();
  plan.areas = [
    { ...plan.areas[0], gx: 0, gz: 1.5, level: 0 },
    { ...plan.areas[1], gx: 0, gz: -0.5, level: turn % 2 ? 0.5 : 1 },
    { ...plan.areas[2], gx: 1.5, gz: -0.5, level: turn % 2 ? 0.5 : 1 },
  ];
  for (const a of plan.areas) for (let i = 0; i < turn; i++) [a.gx, a.gz] = [-a.gz || 0, a.gx];
  plan.connections = [
    { from: reversed ? 'centre' : 'entry', to: reversed ? 'entry' : 'centre', width: 4, enclosure: 'open', traversal: 'stairs', curve },
    { from: 'centre', to: 'goal', width: 4, enclosure: 'open' },
  ];
  plan.requirements = { minimumRoutes: 1, sightlines: [] };
  return plan;
}

test('curved stairs ascend and descend in four orientations, mirrored and high-to-low declarations', () => {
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

test('curved stairs have horizontal treads, vertical risers and sharp normals shared with sampling', () => {
  const stage = buildSpatialStage(makePlan()), c = stage.connections[0], floor = stage.objects.find(o => o.id === c.object_id);
  const data = terrainMeshData(floor), heights = new Set(), risers = new Set();
  for (const [x, z] of terrainContour(floor)) assert.notEqual(sampleTerrain(floor, x, z), null, 'surrounding terrain uses the actual stair outline');
  const mesh = new BufferGeometry();
  mesh.setAttribute('position', new Float32BufferAttribute(data.positions, 3));
  mesh.setIndex(data.indices); mesh.computeVertexNormals();
  for (const triangle of data.triangles) {
    const p = triangle.map(k => data.positions.slice(k * 3, k * 3 + 3));
    const centre = [0, 1, 2].map(axis => p.reduce((sum, point) => sum + point[axis] / 3, 0));
    if (Math.max(...p.map(p => p[1])) - Math.min(...p.map(p => p[1])) < 1e-8) {
      heights.add(centre[1].toFixed(6));
      assert.ok(Math.abs(sampleTerrain(floor, centre[0], centre[2]) - centre[1]) < 1e-7);
      for (const k of triangle) assert.ok(mesh.attributes.normal.getY(k) > 0.9999, 'tread normals stay upright');
    } else {
      assert.ok(p.every(p => Math.abs(p[2] - centre[2]) < 1e-8), 'a riser is vertical');
      risers.add(centre[2].toFixed(6));
      for (const k of triangle) assert.ok(Math.abs(mesh.attributes.normal.getY(k)) < 1e-7, 'riser normals stay horizontal');
    }
  }
  assert.equal(heights.size, floor.terrainProfile.stepCount);
  assert.equal(risers.size, floor.terrainProfile.stepCount - 1);
  assert.ok([...mesh.attributes.normal.array].every(Number.isFinite));
  assert.equal(floor.role, 'landform');
  assert.ok(!stage.objects.some(o => o.id === `${floor.id}_soil`));
  assert.equal(data.indices.length % 3, 0);
  const rows = curvedStairRows(floor.terrainProfile.stepCount);
  for (const side of [-1, 1]) for (let i = 0; i < rows.length - 1; i++) {
    const wall = stage.objects.find(o => o.id === `${floor.id}_wall_${side}_${i}`);
    if (rows[i + 1].t - rows[i].t < 1e-8) { assert.equal(wall, undefined); continue; }
    assert.ok(Math.abs(wall.pos[1] + wall.size[1] / 2 - (c.rise * rows[i].height + 0.8)) < 1e-7);
  }
  const firstMesh = terrainMeshData(floor); floor.terrainProfile.stepCount = 8;
  assert.notEqual(terrainMeshData(floor), firstMesh, 'editing the number of steps invalidates geometry');
  mesh.dispose();
});

test('saved curved stairs retain their steps, route heights and blocked-bend detection', () => {
  const stage = buildSpatialStage(makePlan()), c = stage.connections[0], floor = stage.objects.find(o => o.id === c.object_id);
  const design = stage.design_rationale.spatial_design;
  const project = JSON.parse(JSON.stringify({ objects: stage.objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } }));
  const imported = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const report = recheckSpatialStage(imported.objects, design);
  assert.ok(report.passed);
  assert.deepEqual(imported.objects.find(o => o.id === floor.id).terrainProfile, floor.terrainProfile);
  const [a, b] = [c.from, c.to].map(id => stage.areas.find(a => a.id === id));
  const points = spatialConnectionPoints(a, b, c);
  assert.ok(spatialConnectionDistance(a, b, c) > Math.hypot(b.x - a.x, b.z - a.z) + 0.5);
  for (const p of points.slice(1, -1)) assert.ok(Math.abs(surfaceTop(floor, p.x, p.z) - p.y) < 1e-7);
  const mid = points[Math.floor(points.length / 2)];
  const blocked = [...imported.objects, { id: 'stair-bend-block', type: 'box', role: 'wall', pos: [mid.x, mid.y + 1, mid.z], size: [5, 2, 0.8], rot: floor.rot }];
  assert.equal(recheckSpatialStage(blocked, design).connections[0].passed, false);
  const [x, z] = worldXZ(floor, floor.terrainProfile.curve.offset, 0);
  assert.ok(Number.isFinite(surfaceTop(floor, x, z)));
});

test('curved stair profiles reject malformed or incompatible shapes', () => {
  const base = { seed: 0, relief: 0, edgeRoughness: 0, grade: 4, curve: { offset: 2, width: 4 }, stepCount: 10 };
  assert.equal(validateTerrainProfile(base).stepCount, 10);
  for (const patch of [{ stepCount: 0 }, { stepCount: 1.5 }, { stepCount: 65 }, { curve: undefined }, { grade: 0 }, { relief: 0.1 }, { outerInset: 0.1 }]) {
    assert.throws(() => validateTerrainProfile({ ...base, ...patch }), /階段/);
  }
  const short = makePlan(); short.areas[0].gz = 0.5;
  assert.throws(() => buildSpatialStage(short), /短すぎ/);
  const platform = makePlan(); platform.foundation = 'platform';
  assert.throws(() => validateSpatialPlan(platform));
  const stair = { id: 'sp_link_0', role: 'climb', pos: [0, 2, 0], size: [8, 4, 12], rot: [0, 0, 0] };
  const lower = { id: 'sp_area_lower', role: 'bridge', pos: [0, -0.15, 0], size: [4, 0.3, 4], rot: [0, 0, 0] };
  const link = { object_id: stair.id, from: 'low', to: 'high', low: 'low', curve: 2, width: 4, rise: 4, length: 12 };
  assert.throws(() => buildSpatialTerrain([stair, lower], [link]), /下の通路を塞ぎ/);
});

