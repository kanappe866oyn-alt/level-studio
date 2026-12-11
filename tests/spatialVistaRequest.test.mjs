import { fixture } from './support/fixtures.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readSpatialRequest, inspectSpatialRequest, validateSpatialRequestRecord, spatialSightPassed } from '../src/core/spatialRequest.js';
import { buildSpatialStage, finishSpatialStage, generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const read = file => JSON.parse(readFileSync(fixture(`output/${file}`), 'utf8'));
const narrow = read('spatial-map-ai-two-routes-2026-10-15.json');
const broad = read('spatial-map-two-routes-vista-refined.json');
const request = '入口から奥の広場へ独立した2経路を作る。西に高さ4mの高台。高台から中庭を広く見渡せる。';
const designFor = project => {
  const design = structuredClone(project.metadata.design_rationale.spatial_design);
  const brief = readSpatialRequest(request);
  design.request_contract = { ...brief, checks: inspectSpatialRequest(design.plan, brief).rows };
  return design;
};

test('overlooking wording has a stronger measured requirement than seeing, including inherited references', () => {
  for (const text of ['高台から中庭が見渡せる', '高台から中庭を広く見渡す', '中庭は高台から広く見渡せる', '高台から広く見渡せる中庭']) {
    const [condition] = readSpatialRequest(text).conditions;
    assert.equal(condition?.relation, 'visible', text);
    assert.equal(condition.minVisibleRatio, 0.5, text);
  }
  const brief = readSpatialRequest('高台から中庭が見渡せる、裏道は見えない。');
  assert.equal(brief.conditions[1].relation, 'hidden');
  assert.equal(brief.conditions[1].minVisibleRatio, undefined);
  assert.equal(readSpatialRequest('高台から中庭が見える').conditions[0].minVisibleRatio, undefined);
  assert.equal(spatialSightPassed({ relation: 'visible', minVisibleRatio: 0.5 }, { passed: true, ratio: 40 / 81 }), false);
  assert.equal(spatialSightPassed({ relation: 'visible', minVisibleRatio: 0.5 }, { passed: true, ratio: 41 / 81 }), true);
  assert.equal(spatialSightPassed({ relation: 'hidden' }, { passed: true, ratio: 0.01, visibleSamples: 1 }), false);
});

test('rechecking real geometry distinguishes 18 from 54 clear eye pairs and keeps legacy records readable', () => {
  const failed = recheckSpatialStage(narrow.objects, designFor(narrow));
  assert.equal(failed.sightlines[0].visibleSamples, 18);
  assert.equal(failed.sightlines[0].passed, true); // Basic visibility alone still passes.
  assert.equal(failed.checks.at(-1).passed, false);
  assert.equal(failed.passed, false);
  assert.equal(failed.locations.filter(l => l.kind === 'sight' && l.from === 'high_west' && l.to === 'courtyard').length, 1);
  assert.match(failed.checks.at(-1).detail, /50%/);
  const passed = recheckSpatialStage(broad.objects, designFor(broad));
  assert.equal(passed.sightlines[0].visibleSamples, 54);
  assert.equal(passed.checks.at(-1).passed, true);
  assert.equal(passed.passed, true);
  assert.equal(recheckSpatialStage(narrow.objects, narrow.metadata.design_rationale.spatial_design).passed, true);
  const edited = { ...buildSpatialStage(designFor(narrow).plan), objects: narrow.objects,
    design_rationale: { ...narrow.metadata.design_rationale, spatial_design: designFor(narrow) } };
  assert.throws(() => finishSpatialStage(edited), /50%/);
});

test('generation fixes a weak view locally before requesting another AI plan', async () => {
  let calls = 0;
  const stage = await generatePlannedSpatialStage({ userPrompt: request, prompt: '検証', mode: 'free', signal: new AbortController().signal,
    requestPlan: async prompt => {
      assert.match(prompt, /minVisibleRatio/);
      calls++;
      return structuredClone(narrow.metadata.design_rationale.spatial_design.plan);
    }, validateStage: () => [] });
  assert.equal(calls, 1);
  assert.deepEqual(stage.plan, narrow.metadata.design_rationale.spatial_design.plan);
  assert.equal(stage.design_rationale.spatial_design.vista_adjustment.boundarySamples, 19);
  assert.ok(stage.design_rationale.spatial_design.vista_adjustment.after[0].ratio >= 0.5);
  assert.ok(recheckSpatialStage(stage.objects, stage.design_rationale.spatial_design).passed);
  assert.equal(stage.design_rationale.spatial_design.request_contract.conditions.at(-1).minVisibleRatio, 0.5);
  const project = { ...broad, objects: stage.objects, metadata: { ...broad.metadata, design_rationale: stage.design_rationale } };
  validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const corrupt = structuredClone(stage.design_rationale.spatial_design.request_contract);
  corrupt.conditions.at(-1).minVisibleRatio = 0.1;
  assert.throws(() => validateSpatialRequestRecord(corrupt), /視界の基準/);
  let failures = 0;
  await assert.rejects(generatePlannedSpatialStage({ userPrompt: request, prompt: '', mode: 'free', signal: new AbortController().signal,
    requestPlan: async () => {
      failures++;
      const plan = structuredClone(narrow.metadata.design_rationale.spatial_design.plan);
      plan.areas.find(a => a.kind === 'high').enclosure = 'walled';
      return plan;
    }, validateStage: () => [] }), { code: 'SPATIAL_VALIDATION' });
  assert.equal(failures, 3);
});

test('solid high rooms are not opened automatically and still request a repaired plan', async () => {
  let calls = 0;
  const stage = await generatePlannedSpatialStage({ userPrompt: request, prompt: '', mode: 'free', signal: new AbortController().signal,
    requestPlan: async prompt => {
      const plan = structuredClone(narrow.metadata.design_rationale.spatial_design.plan);
      if (++calls === 1) plan.areas.find(a => a.kind === 'high').enclosure = 'walled';
      else assert.match(prompt, /50%/);
      return plan;
    }, validateStage: () => [] });
  assert.equal(calls, 2);
  assert.ok(recheckSpatialStage(stage.objects, stage.design_rationale.spatial_design).passed);
});

test('automatic rails handle all cardinal directions and leave ordinary visibility alone', async () => {
  for (let turns = 0; turns < 4; turns++) {
    const plan = structuredClone(narrow.metadata.design_rationale.spatial_design.plan);
    for (const a of plan.areas) for (let i = 0; i < turns; i++) [a.gx, a.gz] = [-a.gz, a.gx];
    const stage = await generatePlannedSpatialStage({ userPrompt: '2経路。高さ4mの高台。高台から中庭が見渡せる。', prompt: '', mode: 'free',
      signal: new AbortController().signal, requestPlan: async () => structuredClone(plan), validateStage: () => [] });
    assert.deepEqual(stage.plan, plan);
    assert.ok(stage.design_rationale.spatial_design.vista_adjustment, `rotation ${turns}`);
    assert.ok(recheckSpatialStage(stage.objects, stage.design_rationale.spatial_design).passed);
  }
  const stage = await generatePlannedSpatialStage({ userPrompt: '2経路。高台から中庭が見える。', prompt: '', mode: 'free',
    signal: new AbortController().signal, requestPlan: async () => structuredClone(narrow.metadata.design_rationale.spatial_design.plan), validateStage: () => [] });
  assert.equal(stage.design_rationale.spatial_design.vista_adjustment, undefined);
  assert.equal(recheckSpatialStage(stage.objects, stage.design_rationale.spatial_design).sightlines[0].visibleSamples, 18);
});
