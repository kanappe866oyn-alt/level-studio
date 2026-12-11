import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { readSpatialRequest, inspectSpatialRequest } from '../src/core/spatialRequest.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

// Demonstration fixtures: apply a new inspection requirement to saved geometry.
// Neither fixture is evidence of a new live AI generation with that requirement.
const request = '入口から奥の広場へ独立した2経路を作る。西に高さ4mの高台。高台から中庭を広く見渡せる。';
const results = [];
for (const [id, file, expected, samples] of [
  ['narrow', 'spatial-map-ai-two-routes-2026-10-15.json', false, 18],
  ['broad', 'spatial-map-two-routes-vista-refined.json', true, 54],
]) {
  const project = JSON.parse(readFileSync(new URL(`../output/${file}`, import.meta.url), 'utf8'));
  const design = project.metadata.design_rationale.spatial_design;
  const brief = readSpatialRequest(request);
  design.request_contract = { ...brief, checks: inspectSpatialRequest(design.plan, brief).rows };
  const report = recheckSpatialStage(project.objects, design);
  assert.equal(report.passed, expected);
  assert.equal(report.sightlines[0].visibleSamples, samples);
  assert.equal(report.checks.at(-1).passed, expected);
  design.request_contract.checks = report.checks;
  project.metadata.theme = `見渡せる条件の検証用・${expected ? '合格' : '視界不足'}（新規AI生成ではありません）`;
  project.metadata.validation_fixture = { source: `output/${file}`, request, origin: 'saved-geometry-with-new-inspection-condition' };
  project.aiReview = null;
  validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  writeFileSync(new URL(`../output/spatial-vista-requirement-${id}.json`, import.meta.url), JSON.stringify(project, null, 2));
  results.push({ id, source: file, expected, report });
}
writeFileSync(new URL('../output/spatial-vista-requirement-report.json', import.meta.url), JSON.stringify({
  origin: 'saved-geometry-with-new-inspection-condition', newProviderCalls: 0, request, results,
}, null, 2));
console.log(JSON.stringify(results.map(r => ({ id: r.id, passed: r.report.passed, checks: r.report.checks.map(c => c.passed), samples: r.report.sightlines[0].visibleSamples }))));
