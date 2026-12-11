import fs from 'node:fs';
import assert from 'node:assert/strict';
import { isRockMountain } from '../src/core/terrainRockMountains.js';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
const read = name => JSON.parse(fs.readFileSync(`output/${name}.json`));
const comparable = v => typeof v === 'number' ? Math.round(v * 1e8) / 1e8 : Array.isArray(v) ? v.map(comparable) :
  v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'detectedColorCount').map(([k, x]) => [k, comparable(x)])) : v;
const project = read('mountain-foot-browser'), expected = read('mountain-foot-normal-8'), before = read('rock-strata-normal-8');
assert.deepEqual(comparable(project.objects), comparable(expected.objects));
assert.equal(project.metadata.design_rationale.spatial_design.variation.version, 32);
assert.equal(project.objects.length, 1986);
assert.equal(project.objects.filter(isRockMountain).length, 2);
const original = p => p.objects.filter(o => !isRockMountain(o) && !isOuterGardenModel(o));
assert.deepEqual(comparable(original(project)), comparable(original(before)));
const matrix = read('mountain-foot-matrix'), exported = read('mountain-foot-export-report');
assert.equal(matrix.passed, true); assert.equal(matrix.rows.length, 4);
for (const row of matrix.rows) {
  assert.equal(row.joins.length, 2);
  for (const join of row.joins) { assert.ok(join.samples >= 10); assert.ok(join.beforeMaxDeficit > 5); assert.ok(join.afterMaxDeficit <= 0.35); }
}
assert.equal(exported.checked.length, 74); assert.equal(exported.wallCourses.length, 225); assert.equal(exported.railings.length, 1042);
for (const mountain of project.objects.filter(isRockMountain)) assert.ok(exported.checked.some(o => o.id === mountain.id));
assert.equal(exported.bytes, fs.statSync('output/mountain-foot-browser.glb').size);
for (const phase of ['generate', 'restore']) {
  const native = read(`mountain-foot-desktop-${phase}-report`);
  assert.equal(native.passed, true); assert.equal(native.objects, 1986); assert.ok(native.bundleRoot.includes('0.1.31'));
  assert.equal(native.blockedExternalRequests, 0);
}
assert.match(fs.readFileSync('output/mountain-foot-tests.log', 'utf8'), /ℹ pass 16\r?\nℹ fail 0/);
fs.writeFileSync('output/mountain-foot-delivery-report.json', JSON.stringify({ passed: true, rule: 32, desktop: '0.1.31', relatedCases: 16,
  families: matrix.rows, browserSavedProjectMatchesNormalGeneration: true, originalSoilBuildingsFloorsUnchanged: true,
  nativeGenerateRestorePassed: true, browserGlb: { bytes: exported.bytes, terrainMeshes: 74, walls: 225, railings: 1042 },
  scope: 'Raise mountain foot only; inspect formerly low toe points along actual soil perimeter sampled at <=0.25 m. Four-family controller paths, entrances, sightlines and rule 31 replay; browser save/full GLB and bundled Windows save/restart. Not exhaustive manual traversal, watertight union, final art quality or competitive balance.' }, null, 2));
console.log('PASS rule 32: mountain foot joins, four families, 16 related cases, browser GLB and Windows 0.1.31 save/restart.');
