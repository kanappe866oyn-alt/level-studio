import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SPATIAL_PLAN, SPATIAL_PLAN_SCHEMA, validateSpatialPlan, spatialPlanningPrompt } from '../src/core/spatialPlan.js';
import { buildSpatialStage, inspectConnectionWalking, generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { readSpatialRequest, spatialRequestProblems, inspectSpatialRequest, validateSpatialRequestRecord } from '../src/core/spatialRequest.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

function terracedPlan(height = 6) {
  const prototype = DEFAULT_SPATIAL_PLAN.areas[0];
  const plan = { intent: '坂で中段に上り、踊り場から高台へ階段で進む。', foundation: 'terrain',
    areas: [['entry', '入口', 'entry', 2, 0], ['landing', '踊り場', 'room', 1, 0.5], ['high', '高台', 'high', 0, height / 4], ['goal', '目的地', 'goal', -1, height / 4]]
      .map(([id, name, kind, gz, level]) => ({ ...prototype, id, name, kind, gx: 0, gz, level })),
    connections: [['entry', 'landing'], ['landing', 'high'], ['high', 'goal']].map(([from, to], i) => ({ from, to, width: 4, enclosure: 'open', ...(i === 0 ? { traversal: 'ramp' } : {}) })),
    requirements: { minimumRoutes: 1, sightlines: [] }, limitations: [] };
  return plan;
}

test('two-metre levels are explicit in the AI schema and unsupported heights cannot be rounded silently', () => {
  assert.deepEqual(SPATIAL_PLAN_SCHEMA.properties.areas.items.properties.level.enum, [0, 0.5, 1, 1.5, 2]);
  assert.match(spatialPlanningPrompt('', ''), /2mの中段の下/);
  for (const level of [-0.5, 0.25, 0.75, 2.5, NaN, '0.5']) {
    const plan = terracedPlan(); plan.areas[1].level = level;
    assert.throws(() => validateSpatialPlan(plan), /階層/);
  }
  const tooHigh = terracedPlan(); tooHigh.areas[1].level = 0; tooHigh.connections[0].traversal = 'stairs';
  assert.throws(() => validateSpatialPlan(tooHigh), /踊り場/);
  for (const height of ['2m', '200cm', '6m', '6000mm']) assert.deepEqual(spatialRequestProblems(readSpatialRequest(`高さ${height}の高台`)), []);
  assert.ok(spatialRequestProblems(readSpatialRequest('高さ3mの高台')).length);
});

test('actual controller ascends and descends intermediate terraces, including rotated and raised starts', () => {
  for (const [turn, shift] of [[0, 0], [1, 0], [2, 0.5], [3, 0.5]]) {
    const plan = terracedPlan();
    plan.areas.forEach(a => { a.level += shift; for (let i = 0; i < turn; i++) [a.gx, a.gz] = [-a.gz || 0, a.gx]; });
    const stage = buildSpatialStage(plan), world = createSpatialWorld(stage.objects);
    assert.ok(inspectConnectionWalking(stage).every(c => c.forward && c.backward));
    for (const reverse of [false, true]) {
      const points = reverse ? [...stage.areas].reverse() : stage.areas;
      let state = { x: points[0].x, y: points[0].y, z: points[0].z, vy: 0 };
      for (let j = 1; j < points.length; j++) {
        const a = points[j - 1], b = points[j], steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05);
        for (let i = 0; i < steps; i++) state = advanceWalker(world, state, (b.x - a.x) / steps, (b.z - a.z) / steps, 0.01);
        for (let i = 0; i < 40; i++) state = advanceWalker(world, state, 0, 0, 0.01);
        assert.ok(Math.hypot(state.x - b.x, state.y - b.y, state.z - b.z) < 0.04, JSON.stringify({ turn, shift, reverse, state, target: b }));
      }
    }
  }
});

test('six-metre requests persist through planning, saved projects, recovery and rechecking', async () => {
  let requests = 0;
  const stage = await generatePlannedSpatialStage({ userPrompt: '入口から目的地まで1経路。高さ6mの高台を作る。', mode: 'free', prompt: '',
    signal: new AbortController().signal, finish: false,
    requestPlan: async () => { requests++; return terracedPlan(); }, validateStage: () => [] });
  assert.equal(requests, 1, 'mock planner only; no external request');
  assert.equal(stage.areas.find(a => a.id === 'high').y, 6);
  const contract = stage.design_rationale.spatial_design.request_contract;
  assert.ok(inspectSpatialRequest(stage.plan, contract).rows.every(c => c.passed));
  validateSpatialRequestRecord(contract);
  const project = { objects: stage.objects, logs: createEmptyLogs(), metadata: { game_mode: 'free', design_rationale: stage.design_rationale } };
  const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  assert.ok(recheckSpatialStage(imported.objects, project.metadata.design_rationale.spatial_design).passed);
  const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 32], showDummy: true, isPartialEdit: true });
  const restored = validateDraft({ id: 'terraces', savedAt: new Date().toISOString(), ...snapshot });
  assert.ok(recheckSpatialStage(restored.project.objects, restored.project.metadata.design_rationale.spatial_design).passed);
  const moved = imported.objects.map(o => o.id === 'sp_area_landing' ? { ...o, pos: [o.pos[0], o.pos[1] + 0.5, o.pos[2]] } : o);
  assert.equal(recheckSpatialStage(moved, stage.design_rationale.spatial_design).passed, false);
});

test('a two-metre bridge over a lower route remains rejected for insufficient clearance', () => {
  const plan = structuredClone(DEFAULT_SPATIAL_PLAN); plan.foundation = 'terrain';
  plan.areas.filter(a => a.kind === 'high').forEach(a => { a.level = 0.5; });
  assert.throws(() => buildSpatialStage(plan), /横切|交差|重複/);
});
