import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SPATIAL_PLAN, independentRouteCount, validateSpatialPlan } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectSpatialStage, generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { segmentHitsBox } from '../src/core/spatialSightlines.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createSampleProject } from '../src/core/sampleProjects.js';
import { STARTER_SCENES } from '../src/core/starterScenes.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { spatialWalkingViews } from '../src/core/stageViews.js';

const planCopy = () => structuredClone(DEFAULT_SPATIAL_PLAN);

test('variable topology assembles actual portals and validates walking and sampled sightlines', () => {
  const stage = buildSpatialStage();
  const report = inspectSpatialStage(stage);
  assert.deepEqual(report.issues, []);
  assert.equal(report.navigation.reachable.length, stage.areas.length - 1);
  assert.equal(report.independentRoutes, 3);
  assert.ok(report.sightlines[0].ratio >= 0.2);
  assert.equal(report.sightlines[1].ratio, 0);
  assert.deepEqual(inspectSpatialStage({ ...stage, objects: validateObjects(stage.objects) }).issues, []);
  const small = planCopy();
  small.areas = small.areas.filter(a => ['entry', 'centre', 'goal'].includes(a.id));
  small.connections = small.connections.slice(0, 2);
  small.requirements = { minimumRoutes: 1, sightlines: [] };
  assert.equal(buildSpatialStage(small).areas.length, 3);
  assert.deepEqual(inspectSpatialStage(buildSpatialStage(small)).issues, []);
});

test('mirrored routes, wider rooms and upper-storey starts retain real walking access', () => {
  for (const [width, lane, signX, signZ, level] of [[8, 3, -1, 1, 0], [10, 5, 1, -1, 0], [8, 4, -1, -1, 1]]) {
    const plan = planCopy();
    plan.areas.forEach(a => { a.gx *= signX; a.gz *= signZ; a.width = width; a.depth = width; a.level += level; });
    plan.connections.forEach(c => { c.width = lane; });
    // Visibility is a separate requirement, not inferred from successful movement.
    plan.requirements.sightlines = [];
    const report = inspectSpatialStage(buildSpatialStage(plan));
    assert.deepEqual(report.issues, []);
  }
});

test('controller traverses a complete elevated route and the independent passage below', () => {
  const world = createSpatialWorld(buildSpatialStage().objects);
  let state = { x: 0, y: 0, z: 16, vy: 0 };
  const move = (dx, dz, count) => { for (let i = 0; i < count; i++) state = advanceWalker(world, state, dx, dz, 0.01); };
  move(-0.05, 0, 320);
  assert.ok(Math.abs(state.x + 16) < 0.01 && Math.abs(state.y - 4) < 0.01, JSON.stringify(state));
  move(0, -0.05, 640);
  assert.ok(Math.abs(state.z + 16) < 0.01 && Math.abs(state.y - 4) < 0.01, JSON.stringify(state));
  move(0.05, 0, 320);
  assert.ok(Math.abs(state.x) < 0.01 && Math.abs(state.y) < 0.01, JSON.stringify(state));
  state = { x: -32, y: 0, z: 0, vy: 0 };
  move(0.05, 0, 640);
  assert.ok(Math.abs(state.x) < 0.01 && Math.abs(state.y) < 0.01, JSON.stringify(state));
  // A closed side cannot become an unplanned passage; the foundation is hazardous.
  state = { x: 0, y: 0, z: 16, vy: 0 };
  move(0, 0.05, 160);
  assert.ok(state.z < 20, JSON.stringify(state));
  assert.equal(world.floor(7, 7, 0), -8.5);
  assert.equal(world.dangerous(7, 7, -8.5), true);
});

test('graph declarations cannot hide overlapping rooms, incidental connections or steep stairs', () => {
  const duplicate = planCopy(); duplicate.areas[1].id = 'entry';
  assert.throws(() => validateSpatialPlan(duplicate), /ID/);
  const missing = planCopy(); missing.connections[0].to = 'missing';
  assert.throws(() => validateSpatialPlan(missing), /接続先/);
  const diagonal = planCopy(); diagonal.areas[1].gx = 2;
  assert.throws(() => validateSpatialPlan(diagonal), /斜め/);
  const overlap = planCopy(); overlap.areas.find(a => a.id === 'west').gx = -1;
  assert.throws(() => buildSpatialStage(overlap));
  const shortcut = planCopy(); shortcut.connections.push({ from: 'entry', to: 'goal', width: 4, enclosure: 'open' });
  assert.throws(() => buildSpatialStage(shortcut), /横切/);
  const stair = planCopy(); stair.areas.forEach(a => { a.width = 12; a.depth = 12; });
  assert.throws(() => buildSpatialStage(stair), /急すぎ/);
  const disconnected = planCopy(); disconnected.connections = disconnected.connections.filter(c => c.to !== 'west');
  assert.throws(() => validateSpatialPlan(disconnected), /接続されていない/);
  const bottleneck = planCopy(); bottleneck.connections = bottleneck.connections.filter(c => !(c.from === 'entry' && ['high_s', 'east_s'].includes(c.to)));
  assert.equal(independentRouteCount(bottleneck.areas, bottleneck.connections), 1);
  assert.throws(() => validateSpatialPlan(bottleneck), /独立経路/);
  assert.throws(() => buildSpatialStage(DEFAULT_SPATIAL_PLAN, 'combat'), /自由制作/);
});

test('real obstruction and sightline failures are detected after changing geometry', () => {
  const stage = buildSpatialStage();
  const lowCeiling = { id: 'ceiling', name: '頭上の障害', role: 'wall', type: 'box', pos: [-16, 1.6, 0], size: [8, 0.3, 8], rot: [0, 0, 0] };
  const report = inspectSpatialStage({ ...stage, objects: [...stage.objects, lowCeiling] });
  assert.ok(report.issues.some(s => s.includes('sp_marker_under')));
  const invisible = planCopy(); invisible.requirements.sightlines[0].relation = 'hidden';
  assert.ok(inspectSpatialStage(buildSpatialStage(invisible)).issues.some(s => s.includes('high_s→centre')));
  const revealed = planCopy(); revealed.areas.filter(a => a.id.startsWith('east')).forEach(a => { a.enclosure = 'open'; });
  revealed.connections.forEach(c => { c.enclosure = 'open'; });
  assert.ok(inspectSpatialStage(buildSpatialStage(revealed)).issues.some(s => s.includes('east_mid')));
});

test('yaw-aware sightline ray handles parallel, grazing, elevated and reversed segments', () => {
  const wall = { pos: [0, 1, 0], size: [0.25, 2, 8], rot: [0, Math.PI / 4, 0] };
  assert.equal(segmentHitsBox([-5, 1, 0], [5, 1, 0], wall), true);
  assert.equal(segmentHitsBox([5, 1, 0], [-5, 1, 0], wall), true);
  assert.equal(segmentHitsBox([-5, 3, 0], [5, 3, 0], wall), false);
  assert.equal(segmentHitsBox([6, 1, -5], [6, 1, 5], wall), false);
});

test('failed conditions trigger bounded plan repair; cancelled work never installs a stage', async () => {
  let calls = 0;
  const result = await generatePlannedSpatialStage({ mode: 'free', prompt: '中庭が見える高台', signal: new AbortController().signal,
    requestPlan: async prompt => {
      const plan = planCopy();
      if (++calls === 1) plan.areas.find(a => a.id === 'high_s').enclosure = 'walled';
      else assert.match(prompt, /high_s→centre/);
      return plan;
    }, validateStage: () => [],
  });
  assert.equal(calls, 2);
  assert.equal(result.design_rationale.spatial_design.validation.navigation, 'checked');
  assert.equal(result.design_rationale.spatial_design.validation.sightlines.length, 2);
  calls = 0;
  await assert.rejects(generatePlannedSpatialStage({ mode: 'free', prompt: '', signal: new AbortController().signal,
    requestPlan: async () => {
      const plan = planCopy();
      if (++calls === 1) plan.areas.find(a => a.id === 'high_s').enclosure = 'walled';
      else plan.requirements = { minimumRoutes: 1, sightlines: [] };
      return plan;
    }, validateStage: () => [],
  }), /元の指定条件/);
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(generatePlannedSpatialStage({ mode: 'free', prompt: '', signal: new AbortController().signal,
    requestPlan: async () => {
      const plan = planCopy();
      if (++calls === 1) plan.connections = plan.connections.filter(c => !(c.from === 'entry' && ['high_s', 'east_s'].includes(c.to)));
      else plan.requirements.minimumRoutes = 1;
      return plan;
    }, validateStage: () => [],
  }), /元の指定条件/);
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(generatePlannedSpatialStage({ mode: 'free', prompt: '', signal: new AbortController().signal,
    requestPlan: async () => { calls++; return { ...planCopy(), areas: [] }; }, validateStage: () => [],
  }));
  assert.equal(calls, 3);
  const controller = new AbortController();
  await assert.rejects(generatePlannedSpatialStage({ mode: 'free', prompt: '', signal: controller.signal,
    requestPlan: async () => { controller.abort(); return planCopy(); }, validateStage: () => assert.fail('cancelled'),
  }), { name: 'AbortError' });
});

test('spatial plan and validation persist with editable geometry through import and recovery', () => {
  const sample = createSampleProject(STARTER_SCENES.find(s => s.id === 'spatial'));
  const imported = validateProjectImport(JSON.parse(JSON.stringify(sample.project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.deepEqual(imported.objects, sample.project.objects);
  const saved = createDraftSnapshot(sample.project, sample.editor);
  const restored = validateDraft({ id: 'spatial', savedAt: new Date().toISOString(), ...saved });
  assert.deepEqual(restored.project.metadata.design_rationale.spatial_design, sample.project.metadata.design_rationale.spatial_design);
  const corrupt = structuredClone(sample.project);
  corrupt.metadata.design_rationale.spatial_design.validation.sightlines = [null];
  assert.throws(() => validateProjectImport(corrupt, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), /検証記録/);
});

test('spatial viewpoints start on actual floors and high view overlooks the courtyard', () => {
  const stage = buildSpatialStage();
  const views = spatialWalkingViews(stage.objects, stage.plan);
  assert.equal(views.length, 4);
  const vista = views.find(v => v.kind === 'vista');
  const world = createSpatialWorld(stage.objects);
  assert.equal(vista.feet[1], 4);
  assert.equal(world.floor(vista.feet[0], vista.feet[2], 4), 4);
  assert.ok(Math.hypot(vista.feet[0] + 16, vista.feet[2] - 16) <= 4);
  assert.equal(vista.target[1], 1.65);
  assert.ok(Math.hypot(vista.target[0], vista.target[2]) <= 4);
  assert.ok(!world.parts.some(o => segmentHitsBox(vista.position, vista.target, o)));
  assert.equal(spatialWalkingViews(stage.objects.filter(o => o.id !== 'sp_marker_high_s'), stage.plan).some(v => v.kind === 'vista'), false);
});
