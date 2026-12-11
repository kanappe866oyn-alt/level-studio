import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSettlementTerrainPlan, createTerrainSpatialPlan, validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { terrainMeshData, sampleTerrain, validateTerrainProfile } from '../src/core/terrainSurface.js';
import { worldXZ, createSpatialWorld } from '../src/core/spatialGeometry.js';
import { spatialConnectionPoints } from '../src/core/terrainCurve.js';
import { spatialConnectionDistance } from '../src/core/spatialMeasurements.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const stage = buildSpatialStage(createSettlementTerrainPlan());

test('curved terrain samples every rendered top triangle and removes the invisible straight bridge floor', () => {
  for (const floor of stage.objects.filter(o => o.terrainProfile?.curve)) {
    const data = terrainMeshData(floor);
    for (const triangle of data.triangles) {
      const heights = triangle.map(k => data.positions[k * 3 + 1]);
      if (floor.terrainProfile.stepCount && Math.max(...heights) - Math.min(...heights) > 1e-8) continue;
      const p = [0, 1, 2].map(axis => triangle.reduce((sum, k) => sum + data.positions[k * 3 + axis] / 3, 0));
      assert.ok(Math.abs(sampleTerrain(floor, p[0], p[2]) - p[1]) < 1e-7);
    }
    for (const triangle of data.boundaryTriangles.filter(t => t.every(k => Math.abs(data.positions[k * 3 + 1] + floor.size[1] / 2) < 1e-8))) {
      const x = triangle.reduce((sum, k) => sum + data.positions[k * 3] / 3, 0), z = triangle.reduce((sum, k) => sum + data.positions[k * 3 + 2] / 3, 0);
      assert.notEqual(sampleTerrain(floor, x, z), null, 'the underside never spans the empty part of a bend');
    }
    const before = terrainMeshData(floor), changed = structuredClone(floor);
    if (changed.terrainProfile.curve.offset) changed.terrainProfile.curve.offset *= -1;
    else if (changed.terrainProfile.curve.flare) changed.terrainProfile.curve.flare *= 0.5;
    else changed.terrainProfile.stepCount += 1;
    assert.notDeepEqual(terrainMeshData(changed).positions, before.positions);
    assert.ok(terrainMeshData({ ...floor, size: [2, ...floor.size.slice(1)] }).positions.every(Number.isFinite));
  }
  const bridge = stage.objects.find(o => o.id === 'sp_link_3');
  assert.equal(bridge.size[1], 0.3);
  assert.equal(sampleTerrain(bridge, 0, 0), null);
  assert.equal(segmentHitsBox([bridge.pos[0], 3, bridge.pos[2]], [bridge.pos[0], 5, bridge.pos[2]], bridge), false, 'no invisible underside spans the original straight centre');
  const world = createSpatialWorld(stage.objects);
  const [x, z] = worldXZ(bridge, bridge.terrainProfile.curve.offset, 0);
  assert.equal(world.floor(x, z, 4), 4);
  assert.equal(world.blocked(x, z, 0), false, 'lower circulation remains below the curved deck');
});

test('controller follows mirrored curves in four orientations across the usable road width', () => {
  for (const turn of [0, 1, 2, 3]) for (const curve of [-3, 3]) {
    const plan = createTerrainSpatialPlan();
    plan.areas = [
      { ...plan.areas[0], gx: 0, gz: 1.5 },
      { ...plan.areas[1], gx: 0, gz: -0.5 },
      { ...plan.areas[2], gx: 1.5, gz: -0.5 },
    ];
    plan.areas.forEach(a => { for (let i = 0; i < turn; i++) [a.gx, a.gz] = [-a.gz || 0, a.gx]; });
    plan.connections = [{ from: 'entry', to: 'centre', width: 4, enclosure: 'open', curve }, { from: 'centre', to: 'goal', width: 4, enclosure: 'open' }];
    plan.requirements = { minimumRoutes: 1, sightlines: [] };
    const s = buildSpatialStage(plan), world = createSpatialWorld(s.objects), c = s.connections[0], a = s.areas[0], b = s.areas[1];
    assert.ok(inspectConnectionWalking(s).every(c => c.forward && c.backward));
    const axis = [Math.cos(c.yaw), -Math.sin(c.yaw)];
    for (const offset of [-1, 0, 1]) for (const reverse of [false, true]) {
      let points = spatialConnectionPoints(a, b, c).map(p => ({ x: p.x + axis[0] * offset, y: p.y, z: p.z + axis[1] * offset }));
      if (reverse) points = points.reverse();
      let state = { ...points[0], vy: 0 };
      for (let j = 1; j < points.length; j++) {
        const from = points[j - 1], to = points[j], steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.05);
        for (let i = 0; i < steps; i++) state = advanceWalker(world, state, (to.x - from.x) / steps, (to.z - from.z) / steps, 0.01);
      }
      const end = points.at(-1);
      assert.ok(Math.hypot(state.x - end.x, state.y - end.y, state.z - end.z) < 0.04, JSON.stringify({ turn, curve, offset, reverse, state }));
    }
  }
});

test('saved curves recheck along their actual path and route measurements include the detour', () => {
  const design = stage.design_rationale.spatial_design, report = recheckSpatialStage(stage.objects, design);
  assert.ok(report.passed);
  for (const c of stage.connections) {
    const saved = report.connections.find(link => link.from === c.from && link.to === c.to);
    for (const key of ['width', 'curve', 'flare', 'traversal']) assert.equal(saved[key], c[key], `walking reports retain ${key} for route geometry`);
  }
  for (const route of report.routeViews) {
    const drawn = route.points.slice(1).reduce((sum, p, i) => sum + Math.hypot(...p.map((v, k) => v - route.points[i][k])), 0);
    assert.ok(Math.abs(drawn - route.distance) < 1e-7, 'saved route lines and reported distances use the same geometry');
  }
  for (const c of stage.connections.filter(c => c.curve)) {
    const a = stage.areas.find(a => a.id === c.from), b = stage.areas.find(a => a.id === c.to);
    const measured = spatialConnectionDistance(a, b, c);
    assert.ok(measured > Math.hypot(a.x - b.x, a.z - b.z) + 0.5);
    const route = report.routeViews.find(r => r.links.some(([from, to]) => from === c.from && to === c.to || from === c.to && to === c.from));
    if (route) {
      const point = spatialConnectionPoints(a, b, c).at(-2);
      assert.ok(route.points.some(p => Math.hypot(p[0] - point.x, p[1] - point.y - 0.25, p[2] - point.z) < 1e-7));
    }
  }
  const bridge = stage.objects.find(o => o.id === 'sp_link_3'), [x, z] = worldXZ(bridge, bridge.terrainProfile.curve.offset, 0);
  const blocked = [...stage.objects, { id: 'block-curved-deck', type: 'box', role: 'wall', pos: [x, 5, z], size: [5, 2, 0.8], rot: bridge.rot }];
  assert.equal(recheckSpatialStage(blocked, design).connections[3].passed, false);
  const project = JSON.parse(JSON.stringify({ objects: stage.objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale } }));
  const imported = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.ok(recheckSpatialStage(imported.objects, design).passed);
  assert.equal(validateSpatialPlan(project.metadata.design_rationale.spatial_design.plan).connections.filter(c => c.curve).length, 5);
  const invalid = structuredClone(project); invalid.objects.find(o => o.id === bridge.id).size[0] = 5;
  assert.throws(() => validateProjectImport(invalid, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), /幅が不足/);
});

test('short or oversized curved stairs and bends are rejected before construction', () => {
  for (const [id, value] of [[0, 2], [3, 7], [2, 5]]) {
    const plan = createSettlementTerrainPlan(); plan.connections[id].curve = value;
    if (id === 2) plan.connections[id].traversal = 'stairs';
    assert.throws(() => buildSpatialStage(plan));
  }
  assert.throws(() => validateTerrainProfile({ seed: 0, relief: 0, edgeRoughness: 0, curve: { offset: Infinity, width: 4 } }), /曲がる道/);
});
