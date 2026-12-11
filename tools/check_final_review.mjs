import fs from 'node:fs';
import assert from 'node:assert/strict';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { spatialWalkingViews } from '../src/core/stageViews.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const rows = [];
for (const [family, seed] of [['market', 0], ['terraces', 1], ['bridge', 2], ['cloister', 8]]) {
  const project = read(`output/final-review-${family}.json`);
  const design = project.metadata.design_rationale.spatial_design;
  assert.equal(design.variation.version, 27); assert.equal(design.variation.seed, seed);
  const imported = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
  const views = spatialWalkingViews(imported.objects, design.plan);
  assert.deepEqual(views.map(v => v.kind), ['entry', 'rest', 'vista', 'lane']);
  const report = recheckSpatialStage(imported.objects, design);
  assert.ok(report.passed, `${family}: ${report.issues.join('\n')}`);
  const screenshots = ['overview', 'entry', 'court', 'high', 'lane'].map(view => `docs/final-review-${family}-${view}.png`);
  for (const file of screenshots) assert.ok(fs.statSync(file).size > 1000, file);
  rows.push({ family, seed, objects: imported.objects.length, routes: report.routes,
    entrances: report.buildingApproaches.filter(b => b.passed).length,
    portalDirections: report.terrainJoins.walking.passedDirections, views: views.map(v => v.kind), screenshots });
  console.log(`PASS ${family} seed ${seed}: ${rows.at(-1).objects} objects, ${report.routes} routes`);
}
for (const phase of ['generate', 'restore']) {
  const report = read(`output/final-review-desktop-${phase}-report.json`);
  assert.equal(report.passed, true); assert.ok(report.bundleRoot.includes('0.1.22'));
  assert.equal(report.objects, 1941); assert.equal(report.blockedExternalRequests, 0);
}
assert.match(fs.readFileSync('output/final-review-view-tests.log', 'utf8'), /ℹ pass 9\r?\nℹ fail 0/);
const glb = fs.readFileSync('output/final-review-cloister.glb');
assert.equal(glb.toString('utf8', 0, 4), 'glTF'); assert.equal(glb.readUInt32LE(4), 2);
assert.equal(glb.readUInt32LE(8), glb.length);
fs.writeFileSync('output/final-review-report.json', JSON.stringify({ passed: true, rule: 27, desktop: '0.1.22',
  cases: rows, relatedTests: 9, providerRequests: 0, glb: { version: 2, bytes: glb.length },
  scope: '4 representative normal generations, JSON import and geometry recheck, 20 actual browser views, targeted view regression tests, bundled Windows generation/save and separate-process restore. Visual inspection records remaining art limitations; not full manual route traversal or competitive balance approval.' }, null, 2));
