import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const source = 'output/spatial-map-ai-two-routes-2026-10-15.json';
const original = JSON.parse(readFileSync(new URL(`../${source}`, import.meta.url), 'utf8'));
const oldDesign = original.metadata.design_rationale.spatial_design;
const request = oldDesign.request_contract.request.replace('高台から中庭が見える', '高台から中庭を広く見渡せる');
let planCalls = 0;
const stage = await generatePlannedSpatialStage({ userPrompt: request, prompt: '保存済みAI設計の再生による検証', mode: 'free',
  signal: new AbortController().signal, requestPlan: async () => { planCalls++; return structuredClone(oldDesign.plan); }, validateStage: () => [] });
assert.equal(planCalls, 1);
assert.deepEqual(stage.plan, oldDesign.plan);
const project = { ...original, objects: stage.objects, aiReview: null, metadata: { ...original.metadata,
  theme: '手すりの自動調整を確認する検証マップ（追加AI通信なし）', design_rationale: stage.design_rationale,
  validation_fixture: { origin: 'controlled-replay-of-saved-ai-plan', source, planCalls, newProviderCalls: 0 } } };
const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
const report = recheckSpatialStage(imported.objects, stage.design_rationale.spatial_design);
assert.ok(report.passed);
assert.equal(report.routes, 2);
assert.equal(report.checks.length, 3);
assert.ok(report.sightlines[0].ratio >= 0.5);
const before = recheckSpatialStage(original.objects, oldDesign);
assert.deepEqual(report.routeViews.map(r => r.distance), before.routeViews.map(r => r.distance));
writeFileSync(new URL('../output/spatial-map-vista-auto-adjustment.json', import.meta.url), JSON.stringify(project, null, 2));
writeFileSync(new URL('../output/spatial-vista-auto-adjustment-report.json', import.meta.url), JSON.stringify({
  ...project.metadata.validation_fixture, request, report, adjustment: stage.design_rationale.spatial_design.vista_adjustment,
}, null, 2));
console.log(JSON.stringify({ planCalls, newProviderCalls: 0, routes: report.routes, samples: report.sightlines[0].visibleSamples,
  distances: report.routeViews.map(r => r.distance), boundarySamples: stage.design_rationale.spatial_design.vista_adjustment.boundarySamples }));
