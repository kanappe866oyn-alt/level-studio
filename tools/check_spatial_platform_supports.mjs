import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSpatialStage, finishSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const source = 'output/spatial-map-wayfinding-finish.json';
const original = JSON.parse(readFileSync(source, 'utf8'));
const design = original.metadata.design_rationale.spatial_design;
const before = recheckSpatialStage(original.objects, design);
const stage = finishSpatialStage({ ...buildSpatialStage(design.plan), objects: original.objects, design_rationale: original.metadata.design_rationale });
const geometry = o => ({ id: o.id, role: o.role, type: o.type, variant: o.variant, pos: o.pos, size: o.size, rot: o.rot });
for (const o of original.objects) assert.deepEqual(geometry(stage.objects.find(p => p.id === o.id)), geometry(o));
const columns = stage.objects.filter(o => o.id.startsWith('sp_finish_platform_'));
assert.equal(columns.length, 4);
const report = recheckSpatialStage(stage.objects, stage.design_rationale.spatial_design);
assert.ok(report.passed);
assert.deepEqual(report.sightlines, before.sightlines);
assert.deepEqual(report.connections, before.connections);
assert.deepEqual(report.routeViews, before.routeViews);
assert.deepEqual(finishSpatialStage(stage).objects, stage.objects);
const project = { ...original, objects: stage.objects, metadata: { ...original.metadata,
  theme: '高台の支柱を加えた2経路のマップ', design_rationale: stage.design_rationale,
  refinement: { origin: 'platform-support-refinement-of-saved-map', source, newProviderCalls: 0 } } };
validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
writeFileSync('output/spatial-map-platform-supports.json', JSON.stringify(project, null, 2));
writeFileSync('output/spatial-platform-supports-report.json', JSON.stringify({ source, newProviderCalls: 0,
  originalGeometryUnchanged: true, columns: columns.map(geometry), report }, null, 2));
console.log(JSON.stringify({ columns: columns.length, samples: report.sightlines[0].visibleSamples, routes: report.routes, passed: report.passed }));
