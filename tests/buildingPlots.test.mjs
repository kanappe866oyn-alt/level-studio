import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Group, Vector3 } from 'three';
import { createBuildingTerrainPlan, createTerrainSpatialPlan, validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { inspectBuildingApproaches } from '../src/core/buildingPlots.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { createSpatialWorld, getCollisionParts, surfaceTop, worldXZ } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { measureVisibleModel, getNativeModelTransform } from '../src/core/modelSizing.js';
import { buildingKit } from '../src/core/buildingKit.js';
import { loadGlbGeometry } from './helpers/loadGlbGeometry.mjs';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('native building lots add reachable entrance branches without changing main routes or authored views', () => {
  const stage = buildSpatialStage(createBuildingTerrainPlan()), report = inspectSpatialStage(stage);
  assert.deepEqual(report.issues, []);
  assert.equal(report.independentRoutes, 3);
  assert.deepEqual(report.sightlines.map(s => s.visibleSamples), [79, 0]);
  assert.equal(report.buildingApproaches.length, 2);
  assert.ok(report.buildingApproaches.every(b => b.passed));
  for (const id of ['entry_house', 'goal_house']) assert.ok(report.navigation.reachable.some(r => r.to === `sp_build_${id}_door`));
  assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
});

test('controller reaches and leaves all three model entrances in four orientations, including an elevated plot', () => {
  for (const variant of [1, 2, 3]) for (const side of ['north', 'south', 'east', 'west']) {
    const plan = createTerrainSpatialPlan();
    plan.areas = plan.areas.filter(a => ['entry', 'centre', 'goal'].includes(a.id));
    plan.connections = plan.connections.slice(0, 2); plan.requirements = { minimumRoutes: 1, sightlines: [] };
    if (variant === 3) plan.areas.forEach(a => { a.level = 1; });
    const from = side === 'north' ? 'goal' : side === 'south' ? 'entry' : 'centre';
    plan.buildings = [{ id: 'house', from, side, variant }];
    const stage = buildSpatialStage(plan), check = inspectBuildingApproaches(stage)[0];
    assert.ok(check.passed, JSON.stringify({ variant, side, check }));
    const world = createSpatialWorld(stage.objects), source = stage.areas.find(a => a.id === from);
    for (const reverse of [false, true]) {
      const a = reverse ? check.target : source, b = reverse ? source : check.target;
      let state = { x: a.x, y: a.y, z: a.z, vy: 0 };
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
      for (let i = 0; i < steps; i++) state = advanceWalker(world, state, (b.x - a.x) / steps, (b.z - a.z) / steps, 0.01);
      for (let i = 0; i < 40; i++) state = advanceWalker(world, state, 0, 0, 0.01);
      assert.ok(Math.hypot(state.x - b.x, state.y - b.y, state.z - b.z) < 0.03, `${variant} ${side} ${reverse}: ${JSON.stringify(state)}`);
    }
  }
});

test('virtual entrance ramps match actual public GLB triangles, while building interiors remain solid', async () => {
  for (const variant of [1, 2, 3]) {
    const plan = createBuildingTerrainPlan(); plan.buildings = [{ ...plan.buildings[0], variant }];
    const stage = buildSpatialStage(plan), model = stage.objects.find(o => o.buildingPlacement), parts = getCollisionParts(model);
    const ramp = parts.find(o => o.role === 'landform');
    const scene = await loadGlbGeometry(new URL(`../public/building/${variant}.glb`, import.meta.url));
    const transform = getNativeModelTransform(model.size, measureVisibleModel(scene), true);
    const root = new Group(), fit = new Group(); root.position.fromArray(model.pos); root.rotation.fromArray([...model.rot, 'XYZ']);
    fit.scale.fromArray(transform.scale); fit.position.fromArray(transform.position); fit.add(scene); root.add(fit); root.updateMatrixWorld(true);
    const mesh = scene.getObjectByName('Entry_ramp'), p = mesh.geometry.getAttribute('position'), index = mesh.geometry.index;
    const count = index ? index.count : p.count;
    let tops = 0;
    for (let i = 0; i < count; i += 3) {
      const points = [0, 1, 2].map(k => new Vector3().fromBufferAttribute(p, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
      const normal = new Vector3().subVectors(points[1], points[0]).cross(new Vector3().subVectors(points[2], points[0]));
      if (normal.y <= 1e-8) continue;
      const centre = points.reduce((sum, point) => sum.addScaledVector(point, 1 / 3), new Vector3());
      assert.ok(Math.abs(surfaceTop(ramp, centre.x, centre.z) - centre.y) < 1e-5);
      tops++;
    }
    assert.ok(tops >= 1, 'the rendered ramp has upward triangles');
    const entry = buildingKit(variant), [x, z] = worldXZ(model, entry.doorX, entry.collisionFront - 0.2);
    assert.ok(createSpatialWorld(stage.objects).blocked(x, z, 0.208), 'closed facade cannot be walked through');
  }
});

test('rechecking catches a blocked branch, missing lot, moved building and a marker moved away from its actual door', () => {
  const stage = buildSpatialStage(createBuildingTerrainPlan()), design = stage.design_rationale.spatial_design;
  const blocked = [...stage.objects, { id: 'manual-block', role: 'wall', type: 'box', pos: [0, 1, 23], size: [5, 2, 0.5], rot: [0, 0, 0] }];
  const report = recheckSpatialStage(blocked, design);
  assert.equal(report.routes, 3);
  assert.ok(report.connections.every(c => c.passed));
  assert.ok(report.issues.some(s => s.includes('entry_house')));
  assert.ok(report.locations.some(l => l.objectId === 'sp_build_entry_house_model'));
  for (const mutation of ['pad', 'approach', 'model', 'door']) {
    const objects = stage.objects.flatMap(o => {
      if (o.id !== `sp_build_entry_house_${mutation}`) return [o];
      return mutation === 'pad' || mutation === 'approach' ? [] : [{ ...o, pos: [0, o.pos[1], 16] }];
    });
    assert.equal(inspectBuildingApproaches({ ...stage, objects })[0].passed, false, mutation);
  }
});

test('plot reservations reject occupied exits, crossing an unrelated room and duplicate source sides', () => {
  const occupied = createBuildingTerrainPlan(); occupied.buildings[0].side = 'north';
  assert.throws(() => buildSpatialStage(occupied), /既存の出口/);
  const duplicate = createBuildingTerrainPlan(); duplicate.buildings.push({ ...duplicate.buildings[0], id: 'another' });
  assert.throws(() => validateSpatialPlan(duplicate), /重複/);
  const crossing = createTerrainSpatialPlan();
  crossing.areas = crossing.areas.filter(a => ['entry', 'centre', 'goal', 'east_s'].includes(a.id));
  Object.assign(crossing.areas.find(a => a.id === 'goal'), { gx: 1, gz: 1 });
  Object.assign(crossing.areas.find(a => a.id === 'east_s'), { gx: 1, gz: 0 });
  crossing.connections = [['entry', 'centre'], ['entry', 'goal'], ['goal', 'east_s']].map(([from, to]) => ({ from, to, width: 4, enclosure: 'open' }));
  crossing.requirements = { minimumRoutes: 1, sightlines: [] }; crossing.buildings = [{ id: 'bad', from: 'centre', side: 'east', variant: 2 }];
  assert.throws(() => buildSpatialStage(crossing), /重なります/);
});

test('plot plans and entrance collision metadata survive normalization, import and recovery', () => {
  const stage = buildSpatialStage(createBuildingTerrainPlan()), objects = validateObjects(stage.objects);
  assert.ok(inspectBuildingApproaches({ ...stage, objects }).every(b => b.passed));
  const project = { objects, logs: createEmptyLogs(), metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  const imported = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects, objects);
  const jsonImport = validateProjectImport(JSON.parse(JSON.stringify({ ...project, objects: stage.objects })), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(jsonImport.objects, stage.objects);
  const editor = { inputText: '', dummyPos: [0, 0, 16], showDummy: true, isPartialEdit: true };
  const snapshot = createDraftSnapshot(project, editor), restored = validateDraft({ id: 'buildings', savedAt: new Date().toISOString(), ...snapshot });
  assert.ok(inspectBuildingApproaches({ ...stage, objects: restored.project.objects }).every(b => b.passed));
  assert.deepEqual(restored.project.metadata.design_rationale.spatial_design.plan.buildings, stage.plan.buildings);
});
