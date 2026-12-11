import fs from 'node:fs';
import assert from 'node:assert/strict';
import { isRockMountain } from '../src/core/terrainRockMountains.js';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
const read = name => JSON.parse(fs.readFileSync(`output/${name}.json`));
const comparable = v => typeof v === 'number' ? Math.round(v * 1e8) / 1e8 : Array.isArray(v) ? v.map(comparable) :
  v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'detectedColorCount').map(([k, x]) => [k, comparable(x)])) : v;
const p = read('rock-strata-browser'), expected = read('rock-strata-normal-8'), before = read('rock-mountains-normal-8');
assert.deepEqual(comparable(p.objects), comparable(expected.objects));
assert.equal(p.metadata.design_rationale.spatial_design.variation.version, 31);
assert.equal(p.objects.filter(o => o.terrainProfile?.rockStrata).length, 2);
assert.equal(p.objects.length, 1986);
assert.deepEqual(comparable(p.objects.filter(o => !isRockMountain(o) && !isOuterGardenModel(o))), comparable(before.objects.filter(o => !isRockMountain(o) && !isOuterGardenModel(o))));
const matrix = read('rock-strata-matrix'), geometryExport = read('rock-strata-geometry-export-report');
assert.equal(matrix.passed, true); assert.equal(matrix.rows.length, 4); assert.equal(geometryExport.passed, true);
const finalProject = read('rock-strata-export-browser'), finalExport = read('rock-strata-export-report');
assert.deepEqual(comparable(finalProject.objects), comparable(p.objects));
assert.equal(finalExport.checked.length, 74); assert.equal(finalExport.wallCourses.length, 225); assert.equal(finalExport.railings.length, 1042);
for (const object of p.objects.filter(o => o.terrainProfile?.rockStrata)) assert.ok(finalExport.checked.some(o => o.id === object.id));
for (const phase of ['generate', 'restore']) {
  const native = read(`rock-strata-desktop-${phase}-report`);
  assert.equal(native.passed, true); assert.equal(native.objects, 1986); assert.ok(native.bundleRoot.includes('0.1.30'));
  assert.equal(native.blockedExternalRequests, 0);
}
for (const [name, count] of [['tests', 16], ['guard-tests', 1], ['export-tests', 1]]) assert.match(fs.readFileSync(`output/rock-strata-${name}.log`, 'utf8'), new RegExp(`ℹ pass ${count}\\r?\\nℹ fail 0`));
fs.writeFileSync('output/rock-strata-delivery-report.json', JSON.stringify({ implementationChecksPassed: true, rule: 31, desktop: '0.1.30',
  families: matrix.rows, relatedCases: 17, guardRerunCases: 1, browserSavedProjectMatchesNormalGeneration: true,
  nativeGenerateRestorePassed: true, geometryOnlyGlb: geometryExport,
  fullSceneBrowserGlb: { status: 'passed', source: finalExport.source, bytes: finalExport.bytes, terrainMeshes: 74, walls: 225, railings: 1042,
    screenshot: 'docs/rock-strata-export-complete.png', checked: ['all terrain vertices', 'mountain crease normals', 'terrain colors and UV', 'embedded texture references', 'native model bounds', 'finished walls and railings'] },
  scope: 'Faceted mountains with physical crevices, vertex-colour strata and foot blending; four-family walking/eyes and rule 30 replay; actual saved browser scene, full-scene browser GLB verification, and Windows worker/save/restore. No claim of full manual traversal, final art quality or competitive balance.' }, null, 2));
console.log('PASS rule 31: four families, 17 related cases, Windows 0.1.30 restore and full-scene browser GLB including both faceted mountains.');
