import fs from 'node:fs';
import assert from 'node:assert/strict';
import { isRockMountain } from '../src/core/terrainRockMountains.js';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
const read = name => JSON.parse(fs.readFileSync(`output/${name}.json`));
const comparable = v => typeof v === 'number' ? Math.round(v * 1e8) / 1e8 : Array.isArray(v) ? v.map(comparable) :
  v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'detectedColorCount').map(([k, x]) => [k, comparable(x)])) : v;
const project = read('mountain-ridge-browser'), expected = read('mountain-ridge-normal-8'), before = read('mountain-foot-normal-8');
assert.deepEqual(comparable(project.objects), comparable(expected.objects));
assert.equal(project.metadata.design_rationale.spatial_design.variation.version, 33);
assert.equal(project.objects.length, 1986);
assert.equal(project.objects.filter(isRockMountain).length, 2);
const original = p => p.objects.filter(o => !isRockMountain(o) && !isOuterGardenModel(o));
assert.deepEqual(comparable(original(project)), comparable(original(before)));
const silhouettes = project.objects.filter(isRockMountain).map(mountain => {
  const old = before.objects.find(o => o.id === mountain.id);
  assert.deepEqual(mountain.pos, old.pos); assert.deepEqual(mountain.size, old.size);
  const upper = o => o.terrainProfile.surfaceGrid.heights.filter(h => h >= 0.75).length;
  assert.ok(upper(mountain) < upper(old) * 0.35);
  return { id: mountain.id, beforeUpperVertices: upper(old), afterUpperVertices: upper(mountain) };
});
const matrix = read('mountain-ridge-matrix'), exported = read('mountain-ridge-export-report');
assert.equal(matrix.passed, true); assert.equal(matrix.rows.length, 4);
for (const row of matrix.rows) {
  assert.equal(row.joins.length, 2);
  for (const join of row.joins) { assert.ok(join.samples >= 10); assert.ok(join.beforeMaxDeficit > 5); assert.ok(join.afterMaxDeficit <= 0.35); }
}
assert.equal(exported.checked.length, 74); assert.equal(exported.wallCourses.length, 225); assert.equal(exported.railings.length, 1042);
for (const mountain of project.objects.filter(isRockMountain)) assert.ok(exported.checked.some(o => o.id === mountain.id));
assert.equal(exported.bytes, fs.statSync('output/mountain-ridge-browser.glb').size);
for (const phase of ['generate', 'restore']) {
  const native = read(`mountain-ridge-desktop-${phase}-report`);
  assert.equal(native.passed, true); assert.equal(native.objects, 1986); assert.ok(native.bundleRoot.includes('0.1.32'));
  assert.equal(native.blockedExternalRequests, 0);
}
assert.match(fs.readFileSync('output/mountain-ridge-tests.log', 'utf8'), /ℹ pass 16\r?\nℹ fail 0/);
fs.writeFileSync('output/mountain-ridge-delivery-report.json', JSON.stringify({ passed: true, rule: 33, desktop: '0.1.32', relatedCases: 16,
  families: matrix.rows, silhouettes, browserSavedProjectMatchesNormalGeneration: true, originalSoilBuildingsFloorsUnchanged: true,
  nativeGenerateRestorePassed: true, browserGlb: { bytes: exported.bytes, terrainMeshes: 74, walls: 225, railings: 1042 },
  scope: 'Taper three unequal ridges within unchanged mountain bounds; retain joined foot; inspect formerly low toe points along actual soil perimeter sampled at <=0.25 m. Four-family controller paths, entrances, sightlines and rule 32 replay; browser save/full GLB and bundled Windows save/restart. Not exhaustive manual traversal, watertight union, final art quality or competitive balance.' }, null, 2));
console.log('PASS rule 33: tapered mountain ridges, four families, 16 related cases, browser GLB and Windows 0.1.32 save/restart.');
