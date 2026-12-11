import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { DEFAULT_SPATIAL_PLAN } from '../src/core/spatialPlan.js';
import { generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

// Deterministic plan responses test the request contract and assembly pipeline.
// They do not measure an AI provider's understanding or success rate.
const output = new URL('../output/spatial-request-variants/', import.meta.url);
mkdirSync(output, { recursive: true });
const original = structuredClone(DEFAULT_SPATIAL_PLAN);
const east = structuredClone(original);
east.areas.forEach(a => { a.gx *= -1; a.name = a.name.replace(/[東西]/g, s => s === '東' ? '西' : '東'); });
const upper = structuredClone(original);
upper.areas.forEach(a => a.level++);
const cases = [
  ['standard', original, '3経路を作る。西に高さ4mの高台。高台から中庭が見える、東の裏道は見えない。', 4],
  ['full-width', original, '経路を３本作る。西側の高台は４００cm。中庭は高台から見える。東の裏道は高台から見えない。', 4],
  ['kanji-mm', original, '三つの経路を作る。西の高台は4000mm。高台から見える中庭。高台から東の裏道は見えない。', 4],
  ['bounded', original, '最低3経路、最大3経路。西の高台は4メートル。高台から中庭が見える。高台から東の裏道は見えない。', 5],
  ['east-mirror', east, '入口から奥の広場へ独立した3経路。東側の高台は4m。東の高台から中庭が見える。東の高台から西の裏道は見えない。', 4],
  ['upper-storeys', upper, '3ルートを作る。西の高台は800cm。中庭は高台から見える。東の裏道は高台から見えない。', 4],
  ['connected-visibility', original, '3経路を作る。西の高台は4m。高台から中庭が見えて東の裏道は見えない。', 4],
];
const results = [];
const recheckProject = project => {
  const decoded = JSON.parse(JSON.stringify(project));
  const imported = validateProjectImport(decoded, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  return recheckSpatialStage(imported.objects, decoded.metadata.design_rationale.spatial_design);
};
for (const [id, plan, request, checks] of cases) {
  let planCalls = 0;
  const stage = await generatePlannedSpatialStage({ userPrompt: request, prompt: '固定応答による検証', mode: 'free',
    signal: new AbortController().signal, requestPlan: async () => { planCalls++; return structuredClone(plan); }, validateStage: () => [] });
  assert.equal(planCalls, 1, id);
  const project = { metadata: { game_mode: 'free', theme: `${id}（固定設計による検証・新規AI生成ではありません）`,
    generator: 'procedural-spatial', design_rationale: stage.design_rationale }, objects: stage.objects, logs: createEmptyLogs() };
  const report = recheckProject(project);
  assert.ok(report.passed, `${id}: ${report.issues.join('\n')}`);
  assert.equal(report.checks.length, checks, id);
  assert.ok(report.checks.every(c => c.passed));
  assert.equal(report.routes, 3);
  assert.ok(report.connections.every(c => c.forward && c.backward));
  writeFileSync(new URL(`${id}.json`, output), JSON.stringify(project, null, 2));
  results.push({ id, request, expectation: 'accept', passed: true, planCalls, conditions: report.checks.length,
    report });
}
// Give the pipeline a deliberately wrong first answer, then the intended plan.
// Verify the correction retains the original text contract after serialization.
for (const [index, [id, plan, request, checks]] of cases.entries()) {
  const wrong = structuredClone(plan);
  if (index === 0 || index === 3) wrong.requirements.minimumRoutes = 1;
  else if (index === 1 || index === 5) wrong.areas.filter(a => a.kind === 'high').forEach(a => { a.level = index === 1 ? 2 : 1; });
  else if (index === 2) wrong.requirements.sightlines = wrong.requirements.sightlines.filter(s => s.relation !== 'visible');
  else if (index === 4) wrong.areas.forEach(a => { a.gx *= -1; });
  else wrong.requirements.sightlines = wrong.requirements.sightlines.filter(s => s.relation !== 'hidden');
  let planCalls = 0;
  const stage = await generatePlannedSpatialStage({ userPrompt: request, prompt: '修正処理の固定応答検証', mode: 'free',
    signal: new AbortController().signal, requestPlan: async prompt => {
      planCalls++;
      if (planCalls === 1) return wrong;
      assert.match(prompt, /前回の設計案/);
      assert.match(prompt, /文章から抽出した明示条件・変更禁止/);
      return structuredClone(plan);
    }, validateStage: () => [] });
  assert.equal(planCalls, 2, id);
  const project = { metadata: { game_mode: 'free', theme: `${id}（誤答修正の固定応答検証）`,
    generator: 'procedural-spatial', design_rationale: stage.design_rationale }, objects: stage.objects, logs: createEmptyLogs() };
  const report = recheckProject(project);
  assert.ok(report.passed);
  assert.equal(report.checks.length, checks);
  assert.ok(report.checks.every(c => c.passed));
  assert.equal(stage.design_rationale.spatial_design.request_contract.request, request);
  assert.deepEqual(stage.design_rationale.spatial_design.plan, plan);
  writeFileSync(new URL(`repaired-${id}.json`, output), JSON.stringify(project, null, 2));
  results.push({ id: `repaired-${id}`, request, expectation: 'repair-first-answer', passed: true, planCalls, report });
}
// A declaration alone cannot satisfy an exact count: this plan declares two
// routes while its geometry still has three. Never return it after retries.
{
  let planCalls = 0;
  const wrong = structuredClone(original);
  wrong.requirements.minimumRoutes = 2;
  await assert.rejects(generatePlannedSpatialStage({ userPrompt: '2経路を作る。', prompt: '', mode: 'free',
    signal: new AbortController().signal, requestPlan: async () => { planCalls++; return structuredClone(wrong); }, validateStage: () => [] }),
  e => e.code === 'SPATIAL_VALIDATION' && /独立経路 3本/.test(e.message));
  assert.equal(planCalls, 3);
  results.push({ id: 'persistent-wrong-geometry', expectation: 'reject-after-three-plans', passed: true, planCalls });
}
{
  let planCalls = 0, built = false;
  const controller = new AbortController();
  await assert.rejects(generatePlannedSpatialStage({ userPrompt: '3経路を作る。', prompt: '', mode: 'free',
    signal: controller.signal, requestPlan: async () => { planCalls++; controller.abort(); return structuredClone(original); },
    validateStage: () => { built = true; return []; } }), { name: 'AbortError' });
  assert.equal(planCalls, 1);
  assert.equal(built, false);
  results.push({ id: 'cancel-before-assembly', expectation: 'abort-without-adoption', passed: true, planCalls });
}
for (const [id, request] of [
  ['conflicting-west-height', '西の高台は4m。西側の高台は8m。'],
  ['conflicting-sight', '高台から中庭が見える。高台から中庭は見えない。'],
  ['conflicting-vista', '西側の高台から中庭が見渡せる。中庭は西の高台から見えない。'],
  ['conflicting-range', '最低3経路、最大2経路。'],
]) {
  let planCalls = 0, reason;
  await assert.rejects(generatePlannedSpatialStage({ userPrompt: request, prompt: '', mode: 'free', signal: new AbortController().signal,
    requestPlan: async () => { planCalls++; return structuredClone(original); }, validateStage: () => [] }), e => {
    reason = e.message; return e.code === 'SPATIAL_VALIDATION';
  });
  assert.equal(planCalls, 0);
  results.push({ id, request, expectation: 'reject-before-planning', passed: true, planCalls, reason });
}
writeFileSync(new URL('summary.json', output), JSON.stringify({ generatedAt: new Date().toISOString(),
  origin: 'controlled-request-variants', newProviderCalls: 0,
  scope: '限定表現の抽出・誤答修正・修正上限・中断・仕上げ・保存後の照合。固定応答で検証し、新規AIの指示追従率は未測定。',
  passed: true, results }, null, 2));
console.log(JSON.stringify({ passed: results.length, positive: cases.length, repaired: cases.length,
  rejectedBeforePlanning: results.filter(r => r.expectation === 'reject-before-planning').length,
  stoppedAfterRetries: 1, cancelled: 1, newProviderCalls: 0 }));
