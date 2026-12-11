import fs from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const read = path => JSON.parse(fs.readFileSync(path));
const p = read('output/family-wayfinding-browser.json'), expected = read('output/family-wayfinding-normal-8.json');
const old = read('output/family-gardens-normal-8.json');
function same(a, b, path = 'objects') {
  if (typeof a === 'number' && typeof b === 'number') { assert.ok(Math.abs(a - b) < 1e-9, path); return; }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), path);
    for (const key of Object.keys(a)) same(a[key], b[key], `${path}.${key}`);
  } else assert.equal(a, b, path);
}
const clean = ({ detectedColorCount: _c, ...o }) => o;
const geometry = ({ color: _a, color2: _b, color3: _c, detectedColorCount: _d, ...o }) => o;
same(p.objects.map(clean), expected.objects.map(clean));
same(p.objects.map(geometry), old.objects.map(geometry));
assert.equal(p.objects.length, 1756);
assert.deepEqual(validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, p.objects);
const d = p.metadata.design_rationale.spatial_design;
assert.equal(d.variation.version, 21); assert.equal(d.variation.seed, 8);
assert.equal(d.terrain_wayfinding.districts.length, 3);
assert.deepEqual(d.terrain_wayfinding.districts.map(d => d.paintedObjects), [188, 346, 345]);
const r = recheckSpatialStage(p.objects, d);
assert.ok(r.passed, r.issues.join('\n')); assert.equal(r.routes, 3);
assert.equal(r.terrainJoins.walking.passedDirections, 240);
assert.equal(r.buildingApproaches.filter(b => b.passed).length, 9);
assert.deepEqual(r.sightlines.map(s => s.visibleSamples), [62]);
const matrix = read('output/family-wayfinding-matrix.json'); assert.ok(matrix.passed); assert.equal(matrix.rows.length, 16);
const glb = read('output/family-wayfinding-export-report.json'); assert.equal(glb.checked.length, 51);
const archive = 'output/family-wayfinding-desktop-report.json';
const phases = fs.existsSync(archive) ? read(archive).phases : ['generate', 'restore'].map(phase => read(`output/desktop-smoke-${phase}-report.json`));
for (const phase of phases) { assert.ok(phase.passed && phase.bundleRoot.includes('0.1.9')); assert.equal(phase.objects, 1756); }
assert.equal(phases[0].geometryWorker.portalDirections, 240);
const exe = 'releases/0.1.9/LevelStudio-win32-x64/LevelStudio.exe';
fs.writeFileSync('output/family-wayfinding-desktop-report.json', JSON.stringify({ version: '0.1.9', exe,
  sha256: createHash('sha256').update(fs.readFileSync(exe)).digest('hex'), phases }, null, 2));
fs.writeFileSync('output/family-wayfinding-summary.json', JSON.stringify({ date: new Date().toISOString(), passed: true, version: 21, seed: 8,
  objects: p.objects.length, geometryAndModelsPreserved: true, districts: d.terrain_wayfinding.districts,
  matrixCases: matrix.rows.length, recheck: r, providerRequests: 0 }, null, 2));
console.log('879 objects painted in 3 districts; all 1756 objects retain exact geometry; 3 routes / 9 entrances / 240 directions; Windows 0.1.9 passed');
