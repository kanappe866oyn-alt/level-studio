import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DEFAULT_SPATIAL_PLAN, SPATIAL_GRID } from '../src/core/spatialPlan.js';
import { generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

// No provider calls: these cases measure assembly and checking, not AI accuracy.
const output = new URL('../output/spatial-matrix/', import.meta.url);
mkdirSync(output, { recursive: true });
const results = [];
const copy = () => structuredClone(DEFAULT_SPATIAL_PLAN);
const threeRequest = '入口から奥の広場へ独立した3経路を作る。西に高さ4mの高台。高台から中庭が見え、東の裏道は見えないようにする。';
const one = copy();
one.areas = one.areas.filter(a => ['entry', 'centre', 'goal'].includes(a.id));
one.connections = one.connections.slice(0, 2);
one.requirements = { minimumRoutes: 1, sightlines: [] };
const two = copy();
two.areas = two.areas.filter(a => !a.id.startsWith('east'));
two.connections = two.connections.filter(c => !c.from.startsWith('east') && !c.to.startsWith('east'));
two.requirements = { minimumRoutes: 2, sightlines: [two.requirements.sightlines[0]] };
const upper = copy();
upper.areas.forEach(a => { a.level++; });
const cases = [
  { id: 'one-route', label: '平面の1経路', request: '入口から奥の広場へ独立した1経路を作る。', plan: one, routes: 1, checks: 1 },
  { id: 'two-routes', label: '中庭と高台の2経路', request: '入口から奥の広場へ独立した2経路を作る。西に高さ4mの高台。高台から中庭が見える。', plan: two, routes: 2, checks: 3 },
  { id: 'three-routes-underpass', label: '3経路と高架下', request: threeRequest, plan: copy(), routes: 3, checks: 4 },
  { id: 'upper-storeys', label: '床4m・高台8mの上下構造', request: threeRequest.replace('4m', '8m'), plan: upper, routes: 3, checks: 4 },
];
const stages = new Map();
const write = (name, value) => writeFileSync(new URL(name, output), JSON.stringify(value, null, 2) + '\n');
const summarize = report => ({ routes: report.routes, connections: report.connections.length,
  walkingPassed: report.connections.filter(c => c.passed).length,
  conditions: report.checks.length, conditionsPassed: report.checks.filter(c => c.passed).length,
  sightlines: report.sightlines, issues: report.issues });
const validateImport = project => {
  const decoded = JSON.parse(JSON.stringify(project));
  const validated = validateProjectImport(decoded, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  return { ...decoded, objects: validated.objects };
};

// Use the same controller as test play, independently of the centre-line
// floor/clearance checker. A blocked route must fail rather than teleport.
function walkConnections(objects, plan) {
  const world = createSpatialWorld(objects);
  const areas = new Map(plan.areas.map(a => [a.id, { x: a.gx * SPATIAL_GRID, y: a.level * 4, z: a.gz * SPATIAL_GRID }]));
  const walking = [];
  for (const link of plan.connections) for (const [from, to] of [[link.from, link.to], [link.to, link.from]]) {
    const a = areas.get(from), b = areas.get(to);
    let state = { ...a, vy: 0 }, dangerous = false, steps = 0;
    const limit = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05) + 20;
    while (Math.hypot(b.x - state.x, b.z - state.z) > 0.025 && steps++ < limit) {
      const distance = Math.hypot(b.x - state.x, b.z - state.z), step = Math.min(0.05, distance);
      state = advanceWalker(world, state, (b.x - state.x) / distance * step, (b.z - state.z) / distance * step, 0.01);
      dangerous ||= world.dangerous(state.x, state.z, state.y);
    }
    for (let i = 0; i < 30; i++) state = advanceWalker(world, state, 0, 0, 0.01);
    const error = Math.hypot(b.x - state.x, b.z - state.z, b.y - state.y);
    walking.push({ from, to, steps, finalFeet: [state.x, state.y, state.z], error, dangerous, passed: error < 0.05 && !dangerous });
  }
  return walking;
}

async function record(id, label, origin, expectation, action) {
  try {
    const details = await action();
    results.push({ id, label, origin, expectation, passed: true, ...details });
    console.log(`PASS ${id}`);
  } catch (error) {
    results.push({ id, label, origin, expectation, passed: false, error: error.message });
    console.error(`FAIL ${id}: ${error.message}`);
    process.exitCode = 1;
  }
}

for (const c of cases) await record(c.id, c.label, 'controlled-procedural-plan', 'accept', async () => {
  const stage = await generatePlannedSpatialStage({ userPrompt: c.request, prompt: '検証用の固定設計', mode: 'free',
    signal: new AbortController().signal, requestPlan: async () => structuredClone(c.plan), validateStage: () => [] });
  const project = { metadata: { game_mode: 'free', theme: `${c.label}（検証用・実AI生成ではありません）`,
    generator: 'procedural-spatial', design_rationale: stage.design_rationale }, objects: stage.objects, logs: createEmptyLogs(), aiReview: null };
  const imported = validateImport(project);
  const report = recheckSpatialStage(imported.objects, imported.metadata.design_rationale.spatial_design);
  assert.deepEqual(report.issues, []);
  assert.equal(report.routes, c.routes);
  assert.equal(report.checks.length, c.checks); // Empty/omitted conditions cannot pass vacuously.
  assert.ok(report.checks.every(row => row.passed));
  assert.ok(report.connections.every(link => link.forward && link.backward && link.passed));
  const walking = walkConnections(imported.objects, c.plan);
  assert.ok(walking.every(w => w.passed), JSON.stringify(walking.filter(w => !w.passed)));
  stages.set(c.id, { stage, report });
  write(`${c.id}.json`, project);
  write(`${c.id}-report.json`, report);
  write(`${c.id}-controller.json`, walking);
  return { request: c.request, file: `${c.id}.json`, objects: stage.objects.length, controllerDirections: walking.length,
    controllerPassed: walking.filter(w => w.passed).length, ...summarize(report) };
});

await record('blocked-main-route', '通路を塞ぐと経路が減る', 'controlled-mutation', 'detect-failure', () => {
  const { stage } = stages.get('three-routes-underpass');
  const wall = { id: 'matrix_blocker', name: '検証用の通路閉塞', role: 'wall', type: 'box', pos: [0, 1.5, 8], size: [8, 3, 1], rot: [0, 0, 0] };
  const report = recheckSpatialStage([...stage.objects, wall], stage.design_rationale.spatial_design);
  assert.equal(report.passed, false);
  assert.equal(report.routes, 2);
  assert.ok(report.checks.some(c => !c.passed));
  write('blocked-main-route-report.json', report);
  return summarize(report);
});

await record('low-underpass-ceiling', '高架下の頭上不足を検出する', 'controlled-mutation', 'detect-failure', () => {
  const { stage } = stages.get('three-routes-underpass');
  const ceiling = { id: 'matrix_ceiling', name: '検証用の低い天井', role: 'wall', type: 'box', pos: [-16, 1.6, 0], size: [8, 0.3, 8], rot: [0, 0, 0] };
  const report = recheckSpatialStage([...stage.objects, ceiling], stage.design_rationale.spatial_design);
  assert.equal(report.passed, false);
  assert.ok(report.connections.some(c => (c.from === 'under' || c.to === 'under') && !c.passed));
  assert.ok(report.connections.find(c => c.from === 'high_s' && c.to === 'high_n')?.passed);
  const walking = walkConnections([...stage.objects, ceiling], stage.design_rationale.spatial_design.plan);
  assert.ok(walking.some(w => (w.from === 'under' || w.to === 'under') && !w.passed));
  assert.ok(walking.filter(w => ['high_s', 'high_n'].includes(w.from) && ['high_s', 'high_n'].includes(w.to)).every(w => w.passed));
  write('low-underpass-ceiling-controller.json', walking);
  write('low-underpass-ceiling-report.json', report);
  return summarize(report);
});

await record('unsupported-height', '非対応の3mを生成前に停止する', 'controlled-request', 'reject-before-planning', async () => {
  let planCalls = 0;
  await assert.rejects(generatePlannedSpatialStage({ userPrompt: '高さ3mの高台を作る。', prompt: '', mode: 'free',
    signal: new AbortController().signal, requestPlan: async () => { planCalls++; return copy(); }, validateStage: () => [] }), { code: 'SPATIAL_VALIDATION' });
  assert.equal(planCalls, 0);
  return { planCalls };
});

await record('saved-ai-three-routes', '保存済み実AI作品を再検査する', 'saved-ai-result', 'accept', () => {
  const project = validateImport(JSON.parse(readFileSync(new URL('../output/spatial-map-request-checked.json', import.meta.url), 'utf8')));
  const report = recheckSpatialStage(project.objects, project.metadata.design_rationale.spatial_design);
  assert.deepEqual(report.issues, []);
  assert.equal(report.routes, 3);
  assert.equal(report.checks.length, 4);
  assert.ok(report.checks.every(c => c.passed));
  write('saved-ai-three-routes-report.json', report);
  return { source: 'output/spatial-map-request-checked.json', newProviderCall: false, ...summarize(report) };
});

write('summary.json', { version: 1, generatedAt: new Date().toISOString(),
  scope: '固定設計の組み立て・仕上げ・JSON再読込・再検査・実際の移動処理による全接続の往復。保存済みAI作品は再検査のみ。新規AIの指示追従率や自由移動全般は測定していません。',
  passed: results.every(r => r.passed), results });
console.log(`${results.filter(r => r.passed).length}/${results.length} checks passed; output/spatial-matrix/summary.json`);
