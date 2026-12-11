import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const read = path => JSON.parse(fs.readFileSync(path));
const matrix = read('output/all-family-screens/summary.json');
assert.ok(matrix.passed); assert.equal(matrix.results.length, 16);
const p = read('output/all-family-screens-browser.json'), expected = read('output/all-family-screens/normal-8.json');
const clean = objects => objects.map(o => { const { detectedColorCount: _count, ...rest } = o; return rest; });
// Browser and Node may round trigonometric placements a few ulps apart.
// Keep every key/string exact and allow only sub-nanometre numeric differences.
function same(a, b, path = 'objects') {
  if (typeof a === 'number' && typeof b === 'number') { assert.ok(Math.abs(a - b) < 1e-9, path); return; }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), path);
    for (const key of Object.keys(a)) same(a[key], b[key], `${path}.${key}`);
  } else assert.equal(a, b, path);
}
same(clean(p.objects), clean(expected.objects));
assert.deepEqual(validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, p.objects);
const d = p.metadata.design_rationale.spatial_design;
assert.equal(d.variation.version, 19); assert.equal(d.variation.seed, 8); assert.equal(p.objects.length, 1739);
assert.equal(d.long_sight_screens.beforeLongRays, 332); assert.equal(d.long_sight_screens.afterLongRays, 222);
const report = recheckSpatialStage(p.objects, d);
assert.ok(report.passed, report.issues.join('\n')); assert.equal(report.routes, 3);
assert.equal(report.terrainJoins.walking.passedDirections, 240);
assert.equal(report.buildingApproaches.filter(b => b.passed).length, 9);
assert.deepEqual(report.sightlines.map(s => s.visibleSamples), [62]);
const desktopRecord = read('output/all-family-screens-desktop-report.json');
const phases = desktopRecord.phases;
assert.equal(phases.length, 2);
for (const r of phases) { assert.ok(r.passed && r.bundleRoot.includes('0.1.6')); assert.equal(r.objects, 1317); }
const exe = 'releases/0.1.6/LevelStudio-win32-x64/LevelStudio.exe';
fs.writeFileSync('output/all-family-screens-desktop-report.json', JSON.stringify({ version: '0.1.6', exe,
  sha256: createHash('sha256').update(fs.readFileSync(exe)).digest('hex'), phases }, null, 2));
fs.writeFileSync('output/all-family-screens-delivery-report.json', JSON.stringify({ passed: true, version: 19, seed: 8,
  objects: p.objects.length, matrices: matrix.results.length, portalDirections: matrix.results.reduce((sum, r) => sum + r.portals, 0),
  entrances: matrix.results.reduce((sum, r) => sum + r.entrances, 0), recheck: report, providerRequests: 0 }, null, 2));
console.log('4 families × 4 orientations; saved browser project matches normal generation; 3 routes / 9 entrances / 240 directions; Windows 0.1.6 generation and restore passed');
