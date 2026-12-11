import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import { advanceWalker } from '../src/core/walkingPhysics.js';
import { SPATIAL_GRID } from '../src/core/spatialPlan.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

// Recheck a saved map and its actual movement; never request a new plan.
const source = process.argv[2] || 'output/spatial-map-ai-two-routes-2026-10-15.json';
const project = JSON.parse(readFileSync(new URL(`../${source}`, import.meta.url), 'utf8'));
const { objects } = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
const design = project.metadata.design_rationale.spatial_design;
const report = recheckSpatialStage(objects, design);
assert.deepEqual(report.issues, []);
assert.equal(report.routes, 2);
assert.equal(report.checks.length, 3);
assert.ok(report.checks.every(c => c.passed));
assert.ok(design.plan.areas.every(a => a.gx <= 0), '東側の経路は不要という指定');
const highs = design.plan.areas.filter(a => a.kind === 'high');
assert.ok(highs.length > 0 && highs.every(a => a.gx < 0 && a.level === 1));
assert.ok(report.routeViews.some(r => r.areas.some(a => design.plan.areas.find(p => p.id === a.id).kind === 'courtyard')));
assert.ok(report.routeViews.some(r => r.areas.some(a => highs.some(h => h.id === a.id))));

const world = createSpatialWorld(objects);
const areas = new Map(design.plan.areas.map(a => [a.id, { ...a, x: a.gx * SPATIAL_GRID, y: a.level * 4, z: a.gz * SPATIAL_GRID }]));
const walking = [];
for (const link of design.plan.connections) for (const [from, to] of [[link.from, link.to], [link.to, link.from]]) {
  const a = areas.get(from), b = areas.get(to);
  let state = { x: a.x, y: a.y, z: a.z, vy: 0 };
  const stepLimit = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05) + 20;
  let steps = 0;
  while (Math.hypot(b.x - state.x, b.z - state.z) > 0.025 && steps++ < stepLimit) {
    const distance = Math.hypot(b.x - state.x, b.z - state.z);
    const step = Math.min(0.05, distance);
    state = advanceWalker(world, state, (b.x - state.x) / distance * step, (b.z - state.z) / distance * step, 0.01);
    assert.equal(world.dangerous(state.x, state.z, state.y), false, `${from}→${to}: 落下範囲`);
  }
  // Allow gravity to settle after a descending stair, without horizontal input.
  for (let i = 0; i < 30; i++) state = advanceWalker(world, state, 0, 0, 0.01);
  const error = Math.hypot(b.x - state.x, b.z - state.z, b.y - state.y);
  assert.ok(error < 0.05, `${from}→${to}: 目的地点との差 ${error}m`);
  walking.push({ from, to, steps, finalFeet: [state.x, state.y, state.z], error, passed: true });
}

const result = { origin: project.metadata.refinement?.origin || project.metadata.validation_fixture?.origin || 'saved-live-ai-result', provider: 'gemini', model: 'gemini-flash-latest',
  source, generatedAt: new Date().toISOString(), newProviderCalls: 0,
  request: design.request_contract?.request || project.logs.promptHistory.at(-1), report, walking,
  scope: '保存済み作品のJSON読み込み・形状検査・全接続中心線をテストプレイと同じ移動処理で往復。競技バランスや全自由移動を保証しません。' };
writeFileSync(new URL(`../${process.argv[3] || 'output/spatial-ai-two-routes-validation-2026-10-15.json'}`, import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ routes: report.routes, checks: report.checks.length, walkingDirections: walking.length,
  routeDistances: report.routeViews.map(r => r.distance), sightlines: report.sightlines.map(s => `${s.visibleSamples}/${s.totalSamples}`) }));
