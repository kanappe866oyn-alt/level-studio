import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const source = 'output/spatial-map-urban-layout-before-landmarks.json';
const before = JSON.parse(readFileSync(source, 'utf8'));
const after = JSON.parse(readFileSync('output/spatial-map-urban-layout.json', 'utf8'));
const geometry = o => ({ id: o.id, role: o.role, type: o.type, variant: o.variant, pos: o.pos, size: o.size, rot: o.rot });
for (const o of before.objects) assert.deepEqual(geometry(after.objects.find(p => p.id === o.id)), geometry(o));
const prior = recheckSpatialStage(before.objects, before.metadata.design_rationale.spatial_design);
const imported = validateProjectImport(after, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
const report = recheckSpatialStage(imported.objects, after.metadata.design_rationale.spatial_design);
assert.ok(report.passed);
assert.deepEqual(report.connections, prior.connections);
assert.deepEqual(report.sightlines, prior.sightlines);
assert.deepEqual(report.routeViews, prior.routeViews);
const added = after.objects.filter(o => !before.objects.some(p => p.id === o.id));
assert.ok(added.length > 0 && added.every(o => o.spatialAppearance?.category === 'building'));
const result = { source, newProviderCalls: 0, originalGeometryUnchanged: true, before: before.objects.length,
  after: after.objects.length, added: added.length, report };
writeFileSync('output/spatial-landmarks-report.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify({ originalGeometryUnchanged: true, added: added.length, routes: report.routes, checks: report.checks.length }));
