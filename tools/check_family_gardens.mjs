import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const read = p => JSON.parse(fs.readFileSync(p));
const p = read('output/family-gardens-browser.json'), expected = read('output/family-gardens-normal-8.json');
const old = read('output/all-family-screens/normal-8.json');
const clean = o => { const { detectedColorCount: _count, ...rest } = o; return rest; };
function same(a, b, path = 'objects') {
  if (typeof a === 'number' && typeof b === 'number') { assert.ok(Math.abs(a - b) < 1e-9, path); return; }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), path);
    for (const key of Object.keys(a)) same(a[key], b[key], `${path}.${key}`);
  } else assert.equal(a, b, path);
}
same(p.objects.map(clean), expected.objects.map(clean));
for (const o of old.objects) same(clean(p.objects.find(n => n.id === o.id)), clean(o), o.id);
assert.equal(p.objects.length, 1756);
assert.deepEqual(validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, p.objects);
const d = p.metadata.design_rationale.spatial_design;
assert.equal(d.variation.version, 20); assert.equal(d.variation.seed, 8);
assert.equal(d.terrain_gardens.models, 17);
assert.equal(p.objects.filter(o => o.id.startsWith('sp_garden_cluster_') && o.role === 'tree').length, 4);
const r = recheckSpatialStage(p.objects, d);
assert.ok(r.passed, r.issues.join('\n')); assert.equal(r.routes, 3);
assert.equal(r.terrainJoins.walking.passedDirections, 240);
assert.equal(r.buildingApproaches.filter(b => b.passed).length, 9);
assert.deepEqual(r.sightlines.map(s => s.visibleSamples), [62]);
const matrix = read('output/family-gardens-matrix.json');
assert.ok(matrix.passed); assert.equal(matrix.rows.length, 16);
const glb = read('output/family-gardens-export-report.json');
assert.equal(glb.checked.length, 51); assert.equal(glb.pathScreens.length, 24);
const phases = read('output/family-gardens-desktop-report.json').phases;
for (const phase of phases) { assert.ok(phase.passed && phase.bundleRoot.includes('0.1.8')); assert.equal(phase.objects, 1756); }
assert.equal(phases[0].geometryWorker.portalDirections, 240);
const exe = 'releases/0.1.8/LevelStudio-win32-x64/LevelStudio.exe';
fs.writeFileSync('output/family-gardens-desktop-report.json', JSON.stringify({ version: '0.1.8', exe,
  sha256: createHash('sha256').update(fs.readFileSync(exe)).digest('hex'), phases }, null, 2));
fs.writeFileSync('output/family-gardens-summary.json', JSON.stringify({ date: new Date().toISOString(), passed: true, version: 20, seed: 8,
  objects: p.objects.length, originalObjectsRetained: old.objects.length, gardenModels: 17, trees: 4,
  matrix: { cases: matrix.rows.length, portalDirections: matrix.rows.reduce((sum, row) => sum + row.portalDirections, 0),
    entrances: matrix.rows.reduce((sum, row) => sum + row.entrances, 0) }, recheck: r, providerRequests: 0 }, null, 2));
console.log('4 families × 4 orientations; 17 fitted garden models / 4 trees; all 1739 old objects retained; 3 routes / 9 entrances / 240 directions; Windows 0.1.8 passed');
