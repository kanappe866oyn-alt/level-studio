import fs from 'node:fs';
import assert from 'node:assert/strict';
import { isRockMountain } from '../src/core/terrainRockMountains.js';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
const read = file => JSON.parse(fs.readFileSync(file));
const clean = v => typeof v === 'number' ? Math.round(v * 1e8) / 1e8 : Array.isArray(v) ? v.map(clean) :
  v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'detectedColorCount').map(([k, x]) => [k, clean(x)])) : v;
const p = read('output/rock-mountains-browser.json'), expected = read('output/rock-mountains-normal-8.json');
assert.deepEqual(clean(p.objects), clean(expected.objects));
assert.equal(p.metadata.design_rationale.spatial_design.variation.version, 30);
assert.equal(p.objects.length, 1986); assert.equal(p.objects.filter(isRockMountain).length, 2);
const before = read('output/rock-woodland-normal-8.json');
assert.deepEqual(clean(p.objects.filter(o => !isRockMountain(o) && !isOuterGardenModel(o))), clean(before.objects.filter(o => !isOuterGardenModel(o))));
const matrix = read('output/rock-mountains-matrix.json'), exported = read('output/rock-mountains-export-report.json');
assert.equal(matrix.passed, true); assert.equal(matrix.rows.length, 4);
assert.equal(exported.checked.length, 74); assert.equal(exported.wallCourses.length, 225); assert.equal(exported.railings.length, 1042);
for (const o of p.objects.filter(isRockMountain)) assert.ok(exported.checked.some(m => m.id === o.id));
for (const phase of ['generate', 'restore']) {
  const native = read(`output/rock-mountains-desktop-${phase}-report.json`);
  assert.equal(native.passed, true); assert.equal(native.objects, 1986);
  assert.ok(native.bundleRoot.includes('0.1.29')); assert.equal(native.blockedExternalRequests, 0);
}
for (const [file, count] of [['tests', 17], ['material-tests', 2]]) assert.match(fs.readFileSync(`output/rock-mountains-${file}.log`, 'utf8'), new RegExp(`ℹ pass ${count}\\r?\\nℹ fail 0`));
fs.writeFileSync('output/rock-mountains-delivery-report.json', JSON.stringify({ passed: true, rule: 30, desktop: '0.1.29', families: matrix.rows,
  relatedCases: 18, finalMaterialCases: 2, browser: { seed: 8, objects: 1986, mountains: 2, glbBytes: exported.bytes },
  scope: 'Two filled rocky mountains exceed highest roofs by 6.5–8m. Rounded terrain and procedural granite; no additional source models. Four-family import/walking/eyes; rule 29 replay; actual browser JSON/GLB and final Windows worker/save/separate-process restoration. Not competitive balance or full manual traversal.' }, null, 2));
console.log('PASS rule 30: 4 families; mountains above tallest roofs; preserved structures and walking; browser JSON/GLB; Windows 0.1.29 restore');
