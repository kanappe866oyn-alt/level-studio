import { fixture } from './support/fixtures.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { readSpatialRequest, spatialRequestProblems, inspectSpatialRequest, validateSpatialRequestRecord } from '../src/core/spatialRequest.js';
import { DEFAULT_SPATIAL_PLAN } from '../src/core/spatialPlan.js';
import { generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const request = '入口から奥の広場へ独立した3経路を作る。中央に中庭、西に高さ4mの高台と高架、東に壁に囲まれた裏道。高台から中庭が見え、東の裏道は見えないようにする。';
test('explicit numbers, directions and inherited visibility become separate stable conditions', () => {
  const brief = readSpatialRequest(request);
  assert.equal(brief.conditions.length, 4);
  assert.equal(brief.conditions[0].value, 3);
  assert.equal(brief.conditions[1].scope, '西');
  assert.equal(brief.conditions[3].from, '高台');
  assert.equal(brief.conditions[3].relation, 'hidden');
  assert.deepEqual(spatialRequestProblems(brief), []);
  assert.deepEqual(inspectSpatialRequest(DEFAULT_SPATIAL_PLAN, brief, { geometry: true }).issues, []);
  const reversed = readSpatialRequest('中庭は高台から見える。裏道は高台から見えない。');
  assert.deepEqual(reversed.conditions.map(c => [c.from, c.to, c.relation]), [['高台', '中庭', 'visible'], ['高台', '裏道', 'hidden']]);
});

test('full-width and kanji counts, exact and bounded routes, preferences and local counts are distinguished', () => {
  assert.equal(readSpatialRequest('経路を２本作る').conditions[0].value, 2);
  assert.equal(readSpatialRequest('三つの経路を作る').conditions[0].value, 3);
  assert.equal(readSpatialRequest('経路数は2').conditions[0].value, 2);
  assert.equal(readSpatialRequest('高さ400cmの高台').conditions[0].value, 4);
  assert.equal(readSpatialRequest('高台を高さ4000mmにする').conditions[0].value, 4);
  assert.equal(readSpatialRequest('百三経路を作る').conditions.length, 0);
  assert.equal(readSpatialRequest('最低2経路を作る').conditions[0].operator, 'atLeast');
  assert.equal(readSpatialRequest('最大2経路を作る').conditions[0].operator, 'atMost');
  for (const text of ['できれば2経路にする', '例えば3経路にする', '高台は6mではなく4m', '入口から中庭へ2経路を作る', '最短の経路は1本にする']) {
    const brief = readSpatialRequest(text);
    assert.equal(brief.conditions.length, 0, text);
    assert.ok(brief.notes.length, text);
  }
  assert.ok(spatialRequestProblems(readSpatialRequest('最低3経路、最大2経路')).some(s => s.includes('矛盾')));
});

test('connected visibility clauses retain both rules, source switches and original evidence', () => {
  for (const [text, relations] of [
    ['高台から中庭が見えて東の裏道は見えない', ['visible', 'hidden']],
    ['高台から東の裏道は見えず中庭が見える', ['hidden', 'visible']],
    ['高台から中庭が見えるが東の裏道は見えない', ['visible', 'hidden']],
    ['高台から中庭が見えるし東の裏道は見えない', ['visible', 'hidden']],
    ['高台から中庭が見渡せるが東の裏道は見えない', ['visible', 'hidden']],
    ['中庭は高台から見えるが東の裏道は高台から見えない', ['visible', 'hidden']],
  ]) {
    const brief = readSpatialRequest(text);
    assert.equal(brief.conditions.length, 2, text);
    assert.deepEqual(brief.conditions.map(c => c.relation), relations);
    assert.ok(brief.conditions.every(c => c.from === '高台' && text.includes(c.evidence)));
    assert.deepEqual(brief.notes, []);
    if (text.includes('見渡せる')) assert.equal(brief.conditions[0].minVisibleRatio, 0.5);
  }
  const switched = readSpatialRequest('西の高台から中庭が見えるが東の高台から裏道は見えない');
  assert.deepEqual(switched.conditions.map(c => c.from), ['西の高台', '東の高台']);
  for (const text of ['できれば高台から中庭が見えて裏道は見えない', '高台から中庭が見えるが裏道は見えないようにしないで']) {
    assert.equal(readSpatialRequest(text).conditions.length, 0, text);
  }
  const optionalTail = readSpatialRequest('高台から中庭が見えてできれば裏道は見えない');
  assert.equal(optionalTail.conditions.length, 0); // Preference scope remains conservative.
  const conflict = readSpatialRequest('高台から中庭が見えるが中庭は見えない');
  assert.equal(conflict.conditions.length, 2);
  assert.ok(spatialRequestProblems(conflict).some(s => s.includes('矛盾')));
});

test('unsupported and conflicting sizes stop before any AI request and preserve cancellation', async () => {
  for (const text of ['高さ3mの高台を作る', '高さ300cmの高台を作る', '高台の高さは5m', '4経路を作る', '2経路、3経路', '高台は4m、西の高台は8m']) {
    await assert.rejects(generatePlannedSpatialStage({ userPrompt: text, prompt: '', mode: 'free', signal: new AbortController().signal,
      requestPlan: () => assert.fail('unsupported request must not consume API'), validateStage: () => [],
    }), { code: 'SPATIAL_VALIDATION' });
  }
  const controller = new AbortController(); controller.abort();
  await assert.rejects(generatePlannedSpatialStage({ userPrompt: request, signal: controller.signal }), { name: 'AbortError' });
});

test('contradictory scoped heights and visibility stop before planning without rejecting different targets', async () => {
  for (const text of [
    '西の高台は4m。西の高台は8m。',
    '東側の高台は400cm、東の高台は8000mm。',
    '高台から中庭が見える。高台から中庭は見えない。',
    '西側の高台から中庭が見渡せる。中庭は西の高台から見えない。',
  ]) {
    let calls = 0;
    await assert.rejects(generatePlannedSpatialStage({ userPrompt: text, prompt: '', mode: 'free', signal: new AbortController().signal,
      requestPlan: async () => { calls++; return structuredClone(DEFAULT_SPATIAL_PLAN); }, validateStage: () => [],
    }), e => e.code === 'SPATIAL_VALIDATION' && /異なる必須値|矛盾/.test(e.message));
    assert.equal(calls, 0, text);
  }
  for (const text of [
    '西の高台は4m。東の高台は8m。',
    '西の高台は4m。西側の高台は400cm。',
    '高台から中庭が見える。高台から裏道は見えない。',
    '西の高台から中庭が見える。東の高台から中庭は見えない。',
    '高台から中庭が見える。高台から中庭が見渡せる。',
  ]) assert.deepEqual(spatialRequestProblems(readSpatialRequest(text)), [], text);
});

test('wrong first draft is repaired against the human request instead of freezing its mistaken choices', async () => {
  let calls = 0;
  const stage = await generatePlannedSpatialStage({ userPrompt: request, prompt: '設計', mode: 'free', finish: false, signal: new AbortController().signal,
    requestPlan: async prompt => {
      assert.match(prompt, /文章から抽出した明示条件/);
      const plan = structuredClone(DEFAULT_SPATIAL_PLAN);
      if (++calls === 1) { plan.requirements.minimumRoutes = 1; plan.requirements.sightlines = []; }
      else assert.match(prompt, /東の裏道/);
      return plan;
    }, validateStage: () => [],
  });
  assert.equal(calls, 2);
  assert.equal(stage.design_rationale.spatial_design.request_contract.checks.length, 4);
  assert.ok(stage.design_rationale.spatial_design.request_contract.checks.every(c => c.passed));
});

test('labels cannot substitute another height, wrong direction or reversed visibility', () => {
  const brief = readSpatialRequest(request), wrong = structuredClone(DEFAULT_SPATIAL_PLAN);
  wrong.areas.find(a => a.id === 'high_s').level = 2;
  assert.ok(inspectSpatialRequest(wrong, brief).issues.some(s => s.includes('8m')));
  const renamed = structuredClone(DEFAULT_SPATIAL_PLAN);
  renamed.areas.filter(a => a.kind === 'high').forEach(a => { a.gx = 1; a.name = '西の高台'; });
  assert.ok(inspectSpatialRequest(renamed, brief).issues.some(s => s.includes('対象の高台')));
  wrong.requirements.sightlines[1].relation = 'visible';
  assert.ok(inspectSpatialRequest(wrong, brief).issues.some(s => s.includes('見えない')));
  assert.ok(inspectSpatialRequest(DEFAULT_SPATIAL_PLAN, readSpatialRequest('2経路にする'), { geometry: true }).issues.length);
});

test('real generated plan matches all four human conditions; records survive import and autosave', () => {
  const p = JSON.parse(readFileSync(fixture('output/spatial-map-harbor-buildings.json'), 'utf8'));
  const brief = readSpatialRequest(p.logs.promptHistory.at(-1));
  const report = inspectSpatialRequest(p.metadata.design_rationale.spatial_design.plan, brief, { geometry: true });
  assert.deepEqual(report.issues, []);
  const record = { ...brief, checks: report.rows };
  validateSpatialRequestRecord(record);
  p.metadata.design_rationale.spatial_design.request_contract = record;
  p.logs = createEmptyLogs();
  validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const draft = createDraftSnapshot(p, { inputText: request, dummyPos: [0, 0, 16], showDummy: true, isPartialEdit: true });
  const restored = validateDraft({ id: 'request', savedAt: new Date().toISOString(), ...draft });
  assert.deepEqual(restored.project.metadata.design_rationale.spatial_design.request_contract, record);
  const corrupt = structuredClone(record); corrupt.checks[0] = null;
  assert.throws(() => validateSpatialRequestRecord(corrupt));
  const fake = structuredClone(record); fake.conditions[0].evidence = '存在しない指示';
  assert.throws(() => validateSpatialRequestRecord(fake));
});
