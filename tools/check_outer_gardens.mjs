import fs from 'node:fs';
import assert from 'node:assert/strict';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const p = read('output/outer-gardens-browser.json'), expected = read('output/outer-gardens-normal-8.json');
const comparable = value => typeof value === 'number' ? Math.round(value * 1e8) / 1e8 : Array.isArray(value) ? value.map(comparable) :
  value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'detectedColorCount').map(([key, v]) => [key, comparable(v)])) : value;
assert.deepEqual(comparable(p.objects), comparable(expected.objects));
assert.equal(p.metadata.design_rationale.spatial_design.variation.version, 28);
assert.equal(p.metadata.design_rationale.spatial_design.variation.seed, 8);
assert.equal(p.objects.length, 1966); assert.equal(p.objects.filter(isOuterGardenModel).length, 25);
const baseline = read('output/building-facade-browser.json');
assert.deepEqual(comparable(p.objects.filter(o => !isOuterGardenModel(o))), comparable(baseline.objects));
const imported = validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG), design = p.metadata.design_rationale.spatial_design;
const report = recheckSpatialStage(imported.objects, design);
assert.ok(report.passed, report.issues.join('\n')); assert.equal(report.routes, 3);
assert.equal(report.terrainJoins.walking.passedDirections, 240); assert.equal(report.buildingApproaches.filter(b => b.passed).length, 10);
const matrix = read('output/outer-gardens-matrix.json'); assert.equal(matrix.passed, true); assert.equal(matrix.rows.length, 4);
const exported = read('output/outer-gardens-export-report.json');
assert.equal(exported.checked.length, 72); assert.equal(exported.wallCourses.length, 225); assert.equal(exported.railings.length, 1042);
for (const object of p.objects.filter(isOuterGardenModel)) assert.ok(exported.nativeModels.some(m => m.id === object.id));
for (const phase of ['generate', 'restore']) {
  const native = read(`output/outer-gardens-desktop-${phase}-report.json`);
  assert.equal(native.passed, true); assert.ok(native.bundleRoot.includes('0.1.26'));
  assert.equal(native.objects, 1966); assert.equal(native.blockedExternalRequests, 0);
}
for (const [name, count] of [['tests', 10], ['legacy-tests', 3], ['guard-tests', 2]]) {
  assert.match(fs.readFileSync(`output/outer-gardens-${name}.log`, 'utf8'), new RegExp(`ℹ pass ${count}\\r?\\nℹ fail 0`));
}
fs.writeFileSync('output/outer-gardens-delivery-report.json', JSON.stringify({ passed: true, rule: 28, desktop: '0.1.26',
  matrices: matrix.rows, relatedCases: 13, guardRerunCases: 2, browser: { seed: 8, objects: 1966, added: 25, groups: 12,
    previousObjectsPreserved: true, routes: 3, entrances: 10, portalDirections: 240, glbBytes: exported.bytes },
  scope: 'Four family normal generations and old-rule comparison, bounded deterministic planting, supported roots and protected walking/eyes, actual browser save/GLB mesh verification, final Windows generation/save and separate-process restore. Ground geometry remains unchanged; not competitive balance or full manual traversal.' }, null, 2));
console.log('PASS rule 28: four normal families; 12 outer groups / 25 added models in representative; all 1941 old objects retained; final Windows 0.1.26');
