import fs from 'node:fs';
import assert from 'node:assert/strict';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { hasSpatialWallPanels, hasMutedRailingPosts } from '../src/core/spatialWallGeometry.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const before = read('output/final-review-cloister.json'), after = read('output/wall-finish-browser.json');
const clean = objects => objects.map(({ detectedColorCount: _detected, ...object }) => object);
assert.deepEqual(clean(after.objects), clean(before.objects));
assert.deepEqual(after.metadata.design_rationale, before.metadata.design_rationale);
assert.equal(after.metadata.game_mode, 'free');
assert.equal(after.metadata.design_rationale.spatial_design.variation.version, 27);
const imported = validateProjectImport(after, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
const checked = recheckSpatialStage(imported.objects, after.metadata.design_rationale.spatial_design);
assert.ok(checked.passed, checked.issues.join('\n'));
assert.equal(checked.routes, 3); assert.equal(checked.terrainJoins.walking.passedDirections, 240);
assert.equal(checked.buildingApproaches.filter(b => b.passed).length, 10);
const exported = read('output/wall-finish-export-report.json');
assert.equal(exported.detailedFinish, true);
assert.equal(exported.checked.length, 72); assert.equal(exported.railings.length, 1042);
assert.equal(exported.wallCourses.length, 225);
for (const phase of ['generate', 'restore']) {
  const report = read(`output/wall-finish-desktop-${phase}-report.json`);
  assert.equal(report.passed, true); assert.ok(report.bundleRoot.includes('0.1.23'));
  assert.equal(report.objects, 1941); assert.equal(report.blockedExternalRequests, 0);
}
for (const [log, count] of [['regression', 6], ['tests', 9], ['final-tests', 3]]) {
  const text = fs.readFileSync(`output/wall-finish-${log}.log`, 'utf8');
  assert.match(text, new RegExp(`ℹ pass ${count}\\r?\\nℹ fail 0`));
}
fs.writeFileSync('output/wall-finish-delivery-report.json', JSON.stringify({ passed: true, desktop: '0.1.23', rule: 27,
  mode: 'free', objects: imported.objects.length, unchangedProjectObjects: true, routes: 3, entrances: 10, portalDirections: 240,
  panelWalls: imported.objects.filter(hasSpatialWallPanels).length, mutedRailings: imported.objects.filter(hasMutedRailingPosts).length,
  relatedCases: 15, finalColourRerunCases: 3, exported: { terrain: 72, walls: 225, railings: 1042, bytes: exported.bytes },
  scope: 'Saved representative cloister, exact object and design preservation, walking/entrance/sight recheck, actual browser screenshots and GLB attributes, Windows bundled generation and separate-process restore. No competitive rules or full manual route traversal; native building back facades remain unchanged.' }, null, 2));
console.log('PASS free-mode representative retains 1941 objects, 3 routes, 10 entrances and 240 portal directions; detailed walls and rails match GLB; Windows 0.1.23 generation and restore');
