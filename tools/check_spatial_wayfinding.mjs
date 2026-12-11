import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSpatialStage, finishSpatialStage } from '../src/core/spatialStageGenerator.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { spatialLabelKind } from '../src/core/spatialAppearance.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const source = 'output/spatial-map-vista-auto-adjustment.json';
const original = JSON.parse(readFileSync(new URL(`../${source}`, import.meta.url), 'utf8'));
const design = original.metadata.design_rationale.spatial_design;
const before = recheckSpatialStage(original.objects, design);
const stage = finishSpatialStage({ ...buildSpatialStage(design.plan), objects: original.objects, design_rationale: original.metadata.design_rationale });
const geometry = o => ({ id: o.id, role: o.role, type: o.type, variant: o.variant, pos: o.pos, size: o.size, rot: o.rot });
const added = stage.objects.filter(o => !original.objects.some(p => p.id === o.id));
assert.ok(added.every(o => ['support', 'foundation', 'building'].includes(o.spatialAppearance?.category)));
assert.equal(stage.objects.length, original.objects.length + added.length);
for (const o of original.objects) assert.deepEqual(geometry(stage.objects.find(p => p.id === o.id)), geometry(o));
const report = recheckSpatialStage(stage.objects, stage.design_rationale.spatial_design);
assert.ok(report.passed);
assert.deepEqual(report.sightlines, before.sightlines);
assert.deepEqual(report.connections, before.connections);
assert.deepEqual(report.routeViews, before.routeViews);
const labels = stage.objects.filter(o => spatialLabelKind(o) === 'floor');
assert.equal(labels.length, 4);
assert.equal(new Set(labels.map(o => o.color)).size, 4);
assert.ok(labels.some(o => o.spatialAppearance.label === '入口'));
assert.ok(labels.some(o => o.spatialAppearance.label === '目的地'));
const project = { ...original, objects: stage.objects, aiReview: null, metadata: { ...original.metadata,
  theme: '場所の役割を見分けやすくした2経路のマップ', design_rationale: stage.design_rationale,
  refinement: { origin: 'appearance-refinement-of-saved-geometry', source, newProviderCalls: 0 } } };
const imported = validateProjectImport(JSON.parse(JSON.stringify(project)), ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
assert.equal(imported.objects.filter(o => spatialLabelKind(o) === 'floor').length, labels.length);
writeFileSync(new URL('../output/spatial-map-wayfinding-finish.json', import.meta.url), JSON.stringify(project, null, 2));
writeFileSync(new URL('../output/spatial-wayfinding-report.json', import.meta.url), JSON.stringify({ origin: project.metadata.refinement.origin,
  source, newProviderCalls: 0, originalGeometryUnchanged: true, addedSupports: added.length, labels: labels.map(o => ({ id: o.id, label: o.spatialAppearance.label, color: o.color })), report }, null, 2));
console.log(JSON.stringify({ originalGeometryUnchanged: true, addedSupports: added.length, labels: labels.map(o => o.spatialAppearance.label), samples: report.sightlines[0].visibleSamples, routes: report.routes }));
