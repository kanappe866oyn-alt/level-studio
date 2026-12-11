import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { DEFAULT_SPATIAL_PLAN } from '../src/core/spatialPlan.js';
import { generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

// Controlled plan for isolating assembly/validation from the cloud provider.
// This fixture is explicitly not an AI-generated result.
const request = '入口から奥の広場へ独立した2経路を作る。中央に中庭、西に高さ4mの高台を置く。中庭を通る近道と、高台を通る迂回路を作る。高台から中庭が見える。東側の経路は不要。階段で高台へ上がり、奥の広場へ下りられるようにする。';
const plan = structuredClone(DEFAULT_SPATIAL_PLAN);
plan.areas = plan.areas.filter(a => !a.id.startsWith('east'));
plan.areas.find(a => a.id === 'centre').name = '中央中庭';
plan.connections = plan.connections.filter(c => !c.from.startsWith('east') && !c.to.startsWith('east'));
plan.requirements.minimumRoutes = 2;
plan.requirements.sightlines = plan.requirements.sightlines.filter(s => s.relation === 'visible');
plan.intent = '中央の中庭を通る近道と、西の高さ4mの高台を通る迂回路の2経路。高台から中庭が見える。東側の経路は配置しない。';
plan.limitations = ['検証用にプログラムが設計した構成です。実AIの生成結果ではありません。', 'ジャンプ・特殊移動・競技バランスは今回の検証に含みません。'];
const stage = await generatePlannedSpatialStage({ userPrompt: request, prompt: '検証用の固定設計', mode: 'free', signal: new AbortController().signal,
  requestPlan: async () => structuredClone(plan), validateStage: () => [] });
const report = recheckSpatialStage(stage.objects, stage.design_rationale.spatial_design);
assert.deepEqual(report.issues, []);
assert.equal(report.routes, 2);
assert.equal(report.checks.length, 3);
assert.ok(report.checks.every(c => c.passed));
assert.ok(stage.plan.areas.every(a => a.gx <= 0));
assert.ok(report.routeViews.some(r => r.areas.some(a => a.id === 'centre')));
assert.ok(report.routeViews.some(r => r.areas.some(a => a.id === 'high_s')));
const project = { metadata: { game_mode: 'free', theme: '2経路の検証用マップ（実AI生成ではありません）', generator: 'procedural-spatial', design_rationale: stage.design_rationale },
  objects: stage.objects, logs: createEmptyLogs(), aiReview: null };
validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
writeFileSync(new URL('../output/spatial-map-two-routes-check.json', import.meta.url), JSON.stringify(project, null, 2));
writeFileSync(new URL('../output/spatial-two-routes-validation.json', import.meta.url), JSON.stringify({ origin: 'controlled-procedural-plan', request, areas: stage.areas.length, connections: stage.connections.length, report }, null, 2));
console.log(JSON.stringify({ origin: 'controlled-procedural-plan', areas: stage.areas.length, connections: stage.connections.length, routes: report.routes, conditionChecks: report.checks, visibleSamples: report.sightlines[0].visibleSamples, objects: stage.objects.length }));
