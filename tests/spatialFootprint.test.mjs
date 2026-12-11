import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SPATIAL_PLAN, validateSpatialPlan, SPATIAL_PLAN_SCHEMA } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectSpatialStage, inspectConnectionWalking } from '../src/core/spatialStageGenerator.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('inset corners are absent from the floor and bounded by real walls, while portals retain both-way access', () => {
  for (const [width, upper] of [[8, 0], [10, 0], [8, 1]]) {
    const plan = structuredClone(DEFAULT_SPATIAL_PLAN);
    plan.areas.forEach(a => { a.width = width; a.depth = width; a.footprint = 'inset-corners'; a.level += upper; });
    plan.connections.forEach(c => { c.width = 5; });
    const stage = buildSpatialStage(plan), world = createSpatialWorld(stage.objects);
    assert.deepEqual(inspectSpatialStage(stage).issues, []);
    assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
    const area = stage.areas.find(a => a.id === 'centre');
    assert.notEqual(world.floor(area.x + width / 2 - 0.1, area.z + width / 2 - 0.1, area.y), area.y);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      let state = { x: area.x, y: area.y, z: area.z, vy: 0 };
      for (let step = 0; step < 200; step++) state = advanceWalker(world, state, sx * 0.035, sz * 0.035, 0.01);
      assert.ok(Math.abs(state.y - area.y) < 0.05, 'corner walls must prevent a walking fall');
      assert.ok(Math.hypot(state.x - area.x, state.z - area.z) < width / Math.sqrt(2));
    }
    // The test-play controller traverses the entire high route and underpass.
    for (const c of stage.connections) for (const [from, to] of [[c.from, c.to], [c.to, c.from]]) {
      const a = stage.areas.find(a => a.id === from), b = stage.areas.find(a => a.id === to);
      let state = { x: a.x, y: a.y, z: a.z, vy: 0 };
      for (let step = 0; step < 1500 && Math.hypot(b.x - state.x, b.z - state.z) > 0.025; step++) {
        const distance = Math.hypot(b.x - state.x, b.z - state.z), length = Math.min(0.05, distance);
        state = advanceWalker(world, state, (b.x - state.x) / distance * length, (b.z - state.z) / distance * length, 0.01);
      }
      for (let i = 0; i < 30; i++) state = advanceWalker(world, state, 0, 0, 0.01);
      assert.ok(Math.hypot(b.x - state.x, b.y - state.y, b.z - state.z) < 0.05, `${from} → ${to}`);
    }
  }
});

test('footprint choice survives JSON import; legacy plans and schemas keep it optional', () => {
  assert.deepEqual(validateSpatialPlan(DEFAULT_SPATIAL_PLAN), DEFAULT_SPATIAL_PLAN);
  assert.equal(SPATIAL_PLAN_SCHEMA.properties.areas.items.required.includes('footprint'), false);
  const plan = structuredClone(DEFAULT_SPATIAL_PLAN);
  plan.areas.find(a => a.id === 'centre').footprint = 'inset-corners';
  const stage = buildSpatialStage(plan);
  const project = JSON.parse(JSON.stringify({ metadata: { game_mode: 'free', design_rationale: stage.design_rationale }, objects: stage.objects }));
  const imported = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.ok(recheckSpatialStage(imported.objects, project.metadata.design_rationale.spatial_design).passed);
  assert.equal(project.metadata.design_rationale.spatial_design.plan.areas.find(a => a.id === 'centre').footprint, 'inset-corners');
  plan.areas[0].footprint = 'unsupported';
  assert.throws(() => validateSpatialPlan(plan), /床の形/);
});
