import fs from 'node:fs';
import assert from 'node:assert/strict';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const p = JSON.parse(fs.readFileSync('output/terrace-sights-browser.json'));
const old = JSON.parse(fs.readFileSync('output/terrace-spaces-browser.json'));
const design = p.metadata.design_rationale.spatial_design;
assert.equal(design.variation.version, 17); assert.equal(design.variation.seed, 43);
const imported = validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
assert.deepEqual(imported.objects, p.objects);
const floors = old.objects.filter(o => o.role === 'landform' && /^sp_(area|link)_/.test(o.id));
for (const before of floors) {
  const after = p.objects.find(o => o.id === before.id); assert.ok(after, before.id);
  for (const key of ['pos', 'size', 'rot']) assert.deepEqual(after[key], before[key], `${before.id}.${key}`);
  const profile = o => { const { surfaceMaterial: _material, ...rest } = o.terrainProfile; return rest; };
  assert.deepEqual(profile(after), profile(before), before.id);
}
const report = recheckSpatialStage(imported.objects, design);
assert.ok(report.passed, report.issues.join('\n')); assert.equal(report.routes, 3);
assert.equal(report.buildingApproaches.filter(b => b.passed).length, 10);
assert.equal(report.terrainJoins.walking.passedDirections, 192);
assert.deepEqual(report.sightlines.map(s => s.visibleSamples), [39, 61, 0, 0]);
assert.ok(report.sightlines.every(s => s.passed));
fs.writeFileSync('output/terrace-sights-summary.json', JSON.stringify({ date: '2026-10-19', version: 17, seed: 43,
  objects: p.objects.length, walkingFloorsPreserved: floors.length,
  shelters: design.plaza_furniture.groups.filter(g => g.rest).length, gardens: design.terrain_gardens.models,
  providerRequests: 0, recheck: report }, null, 2));
console.log(`${floors.length} walking floors retained; 3 routes / 10 entrances / 192 portal directions; sight samples 39, 61, 0, 0 passed`);
