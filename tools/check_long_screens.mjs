import fs from 'node:fs';
import assert from 'node:assert/strict';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { placeTerrainLongSightScreens } from '../src/core/terrainLongSightScreens.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const p = JSON.parse(fs.readFileSync('output/long-screens-browser.json'));
const old = JSON.parse(fs.readFileSync('output/terrace-sights-browser.json'));
const design = p.metadata.design_rationale.spatial_design;
assert.equal(design.variation.version, 18); assert.equal(design.variation.seed, 43);
assert.equal(p.objects.length, 1317);
assert.deepEqual(validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, p.objects);
const clean = o => { const { detectedColorCount: _count, ...rest } = o; return rest; };
for (const o of old.objects) assert.deepEqual(clean(p.objects.find(n => n.id === o.id)), clean(o), o.id);
const record = design.long_sight_screens;
assert.equal(record.groups.length, 6); assert.equal(record.addedObjects, 24);
assert.equal(record.beforeLongRays, 187); assert.equal(record.afterLongRays, 142);
const stage = { objects: p.objects, design_rationale: p.metadata.design_rationale, plan: design.plan,
  areas: design.plan.areas.map(a => ({ ...a, x: a.gx * 16, z: a.gz * 16, y: a.level * 4 })) };
const measured = placeTerrainLongSightScreens(stage).design_rationale.spatial_design.long_sight_screens;
assert.deepEqual(measured, record);
const report = recheckSpatialStage(p.objects, design);
assert.ok(report.passed, report.issues.join('\n')); assert.equal(report.routes, 3);
assert.equal(report.buildingApproaches.filter(b => b.passed).length, 10);
assert.equal(report.terrainJoins.walking.passedDirections, 192);
assert.deepEqual(report.sightlines.map(s => s.visibleSamples), [39, 61, 0, 0]);
const desktopRecord = JSON.parse(fs.readFileSync('output/long-screens-desktop-report.json'));
for (const phase of ['generate', 'restore']) {
  const desktop = desktopRecord.phases.find(r => r.phase === phase);
  assert.ok(desktop.passed && desktop.bundleRoot.includes('0.1.5')); assert.equal(desktop.objects, 1317);
}
fs.writeFileSync('output/long-screens-summary.json', JSON.stringify({ date: '2026-10-19', version: 18, seed: 43,
  objects: p.objects.length, retainedObjects: old.objects.length, screens: record, providerRequests: 0, recheck: report }, null, 2));
console.log('1317 objects / 1293 retained / 6 screens; 187 → 142 long rays; 3 routes / 10 entrances / 192 portal directions; desktop 0.1.5 passed');
