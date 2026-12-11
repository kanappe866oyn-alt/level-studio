import fs from 'node:fs';
import assert from 'node:assert/strict';
import { isRockMountain } from '../src/core/terrainRockMountains.js';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
import { isLandscapeDetail } from '../src/core/terrainLandscapeFinish.js';
const read = name => JSON.parse(fs.readFileSync(`output/${name}.json`));
const comparable = v => typeof v === 'number' ? Math.round(v * 1e8) / 1e8 : Array.isArray(v) ? v.map(comparable) :
  v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'detectedColorCount').map(([k, x]) => [k, comparable(x)])) : v;
const project = read('landscape-finish-browser'), expected = read('landscape-finish-normal-8'), before = read('mountain-ridge-normal-8');
assert.deepEqual(comparable(project.objects), comparable(expected.objects));
assert.equal(project.metadata.design_rationale.spatial_design.variation.version, 34);
assert.equal(project.objects.length, 2061);
assert.equal(project.objects.filter(isLandscapeDetail).length, 75);
const keep = p => p.objects.filter(o => !['sp_ground', 'sp_void'].includes(o.id) && !isRockMountain(o) && !isOuterGardenModel(o) && !isLandscapeDetail(o));
assert.deepEqual(comparable(keep(project)), comparable(keep(before)));
assert.equal(project.objects.find(o => o.id === 'sp_ground').role, 'landform');
const matrix = read('landscape-finish-matrix'), exported = read('landscape-finish-export-report');
assert.equal(matrix.passed, true); assert.equal(matrix.rows.length, 4);
assert.deepEqual(matrix.rows.map(r => r.objects), [1238, 1420, 1350, 2061]);
assert.deepEqual(matrix.rows.map(r => r.details), [100, 100, 100, 75]);
assert.equal(exported.checked.length, 75); assert.equal(exported.wallCourses.length, 225); assert.equal(exported.railings.length, 1042);
for (const m of project.objects.filter(isRockMountain)) {
  assert.equal(m.size[0], 48); assert.equal(m.size[2], 42);
  assert.ok(exported.checked.some(o => o.id === m.id));
}
assert.ok(exported.checked.some(o => o.id === 'sp_ground'));
assert.equal(exported.nativeModels.length, 186);
assert.equal(exported.bytes, fs.statSync('output/landscape-finish-browser.glb').size);
for (const phase of ['generate', 'restore']) {
  const native = read(`landscape-finish-desktop-${phase}-report`);
  assert.equal(native.passed, true); assert.equal(native.objects, 2061); assert.ok(native.bundleRoot.includes('0.1.33'));
  assert.equal(native.blockedExternalRequests, 0);
}
assert.match(fs.readFileSync('output/landscape-finish-tests.log', 'utf8'), /ℹ pass 26\r?\nℹ fail 0/);
fs.writeFileSync('output/landscape-finish-delivery-report.json', JSON.stringify({ passed: true, rule: 34, desktop: '0.1.33', relatedCases: 26,
  families: matrix.rows, browserSavedProjectMatchesNormalGeneration: true, originalSoilBuildingsStreetsUnchanged: true,
  changedFoundationAndHazardExtent: true, nativeGenerateRestorePassed: true,
  browserGlb: { bytes: exported.bytes, terrainMeshes: 75, walls: 225, railings: 1042, nativeModels: 186 },
  scope: 'Real contour-matched rock foundation and internally bounded pit; broad outward mountain masses; rooted plant and stone clusters; app lighting. Four-family controller paths and exact authored sightlines, rule 33 replay, browser save/full GLB and Windows save/restart. Related tests only. No claim of exhaustive manual traversal, baked export lighting, final art quality or competitive balance.' }, null, 2));
console.log('PASS landscape rule 34: four families, 26 related cases, browser GLB and Windows 0.1.33 save/restart.');
