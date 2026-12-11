import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSpatialStage, finishSpatialStageWithReport, inspectSpatialStage, inspectConnectionWalking, generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { createTerrainSpatialPlan, createUrbanSpatialPlan } from '../src/core/spatialPlan.js';

function oneRoute() {
  const plan = createTerrainSpatialPlan();
  plan.areas = plan.areas.filter(a => ['entry', 'centre', 'goal'].includes(a.id));
  plan.connections = plan.connections.slice(0, 2);
  plan.requirements = { minimumRoutes: 1, sightlines: [] };
  return plan;
}

test('the final inspection returned with terrain and urban finishes equals a new inspection', () => {
  for (const plan of [createTerrainSpatialPlan(), createUrbanSpatialPlan()]) {
    const result = finishSpatialStageWithReport(buildSpatialStage(plan));
    assert.deepEqual(result.report, inspectSpatialStage(result.stage));
    assert.deepEqual(result.report.issues, []);
    assert.ok(inspectConnectionWalking(result.stage).every(c => c.forward && c.backward));
  }
});

test('later inspections see edits to the same finished stage instead of retaining a cached success', () => {
  const { stage, report } = finishSpatialStageWithReport(buildSpatialStage(oneRoute()));
  assert.deepEqual(report.issues, []);
  const goal = stage.objects.find(o => o.id === 'sp_area_goal');
  goal.pos[1] += 4;
  const edited = inspectSpatialStage(stage);
  assert.ok(edited.issues.length > 0);
  assert.ok(inspectConnectionWalking(stage).some(c => !c.forward || !c.backward));
  assert.deepEqual(report.issues, [], 'the original result describes only its original inspection');
});

test('repair attempts use their own final report and unfinished generation still performs validation', async () => {
  const seen = [];
  let plans = 0;
  const alternate = oneRoute();
  for (const [id, gz] of [['east_s', 1], ['east_n', -1]]) alternate.areas.push({ ...alternate.areas[1], id, name: id, kind: 'room', gx: 1.5, gz });
  alternate.connections.push(...[['entry', 'east_s'], ['east_s', 'east_n'], ['east_n', 'goal']].map(([from, to]) => ({ from, to, width: 4, enclosure: 'open' })));
  const stage = await generatePlannedSpatialStage({ mode: 'free', prompt: '', signal: new AbortController().signal,
    requestPlan: async () => ++plans === 1 ? oneRoute() : alternate,
    validateStage: (objects, stage) => {
      assert.strictEqual(objects, stage.objects);
      seen.push(stage.design_rationale.spatial_design.validation.independentRoutes);
      return seen.length === 1 ? ['検証用の設計やり直し'] : [];
    } });
  assert.equal(plans, 2); assert.deepEqual(seen, [1, 2]);
  assert.equal(stage.design_rationale.spatial_design.validation.independentRoutes, 2);
  let checked = false;
  const unfinished = await generatePlannedSpatialStage({ mode: 'free', prompt: '', finish: false, signal: new AbortController().signal,
    requestPlan: async () => oneRoute(), validateStage: (_objects, stage) => { checked = true; assert.equal(stage.design_rationale.spatial_design.validation.navigation, 'checked'); return []; } });
  assert.ok(checked); assert.equal(unfinished.design_rationale.spatial_design.terrain_models, undefined);
});
