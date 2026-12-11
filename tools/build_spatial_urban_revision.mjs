import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSpatialStage, finishSpatialStage, generatePlannedSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const source = 'output/spatial-map-platform-supports.json';
const original = JSON.parse(readFileSync(source, 'utf8'));
const design = original.metadata.design_rationale.spatial_design;
const before = recheckSpatialStage(original.objects, design);
const stage = finishSpatialStage({ ...buildSpatialStage(design.plan), objects: original.objects, design_rationale: original.metadata.design_rationale });
const geometry = o => ({ id: o.id, role: o.role, type: o.type, variant: o.variant, pos: o.pos, size: o.size, rot: o.rot });
for (const o of original.objects) assert.deepEqual(geometry(stage.objects.find(p => p.id === o.id)), geometry(o));
const report = recheckSpatialStage(stage.objects, stage.design_rationale.spatial_design);
assert.ok(report.passed);
assert.deepEqual(report.connections, before.connections);
assert.deepEqual(report.sightlines, before.sightlines);
assert.deepEqual(report.routeViews, before.routeViews);
assert.ok(stage.design_rationale.spatial_design.finish.buildingModules > 0);
assert.ok(stage.design_rationale.spatial_design.finish.foundationObjects > 0);
const project = { ...original, objects: stage.objects, metadata: { ...original.metadata,
  theme: '街路沿いの建築と基礎を備えた港町', design_rationale: stage.design_rationale,
  refinement: { origin: 'modular-architecture-on-saved-ai-map', source, newProviderCalls: 0 } } };
validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
writeFileSync('output/spatial-map-urban-revision.json', JSON.stringify(project, null, 2));
writeFileSync('output/spatial-urban-revision-report.json', JSON.stringify({ source, newProviderCalls: 0,
  originalGeometryUnchanged: true, objectsBefore: original.objects.length, objectsAfter: stage.objects.length,
  finish: stage.design_rationale.spatial_design.finish, before, report }, null, 2));
console.log(JSON.stringify({ objects: stage.objects.length, finish: stage.design_rationale.spatial_design.finish,
  routes: report.routes, samples: report.sightlines.map(s => s.visibleSamples) }));

// A separate layout revision demonstrates the new footprint vocabulary. The
// original geometry-preserving edition above remains available for comparison.
const plan = structuredClone(design.plan);
plan.areas.forEach(a => {
  if (a.kind === 'entry') { a.width = 12; a.depth = 8; a.footprint = 'inset-corners'; }
  if (a.kind === 'courtyard') { a.width = 12; a.depth = 12; a.footprint = 'inset-corners'; }
  if (a.kind === 'goal') { a.width = 10; a.depth = 10; a.footprint = 'inset-corners'; }
  if (a.kind === 'passage') { a.width = 8; a.depth = 12; }
});
let planCalls = 0;
const request = '入口から奥の広場へ独立した2経路を作る。西に高さ4mの高台。高台から中庭を見渡せる。中央を通る近道と高台を通る迂回路を作る。';
const layout = await generatePlannedSpatialStage({ userPrompt: request, prompt: '保存済み接続構成からの検証用改良', mode: 'free',
  signal: new AbortController().signal, requestPlan: async () => { planCalls++; return structuredClone(plan); }, validateStage: () => [] });
assert.equal(planCalls, 1);
const layoutReport = recheckSpatialStage(layout.objects, layout.design_rationale.spatial_design);
assert.ok(layoutReport.passed);
assert.equal(layoutReport.routes, 2);
assert.equal(layoutReport.checks.length, 3);
assert.ok(layoutReport.checks.every(c => c.passed));
assert.ok(layoutReport.routeViews.some(r => r.areas.some(a => a.id === 'high_west')));
const layoutProject = { ...original, objects: layout.objects, metadata: { ...original.metadata,
  theme: '広場と街路の形を分けた港町', design_rationale: layout.design_rationale,
  refinement: { origin: 'layout-refinement-of-saved-ai-topology', source, newProviderCalls: 0 } } };
validateProjectImport(JSON.parse(JSON.stringify(layoutProject)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
writeFileSync('output/spatial-map-urban-layout.json', JSON.stringify(layoutProject, null, 2));
writeFileSync('output/spatial-urban-layout-report.json', JSON.stringify({ source, newProviderCalls: 0, planCalls,
  plan, finish: layout.design_rationale.spatial_design.finish, report: layoutReport }, null, 2));
console.log(JSON.stringify({ layoutObjects: layout.objects.length, routes: layoutReport.routes, distances: layoutReport.routeViews.map(r => r.distance),
  sightlines: layoutReport.sightlines.map(s => `${s.visibleSamples}/${s.totalSamples}`) }));
