import fs from 'node:fs';
import assert from 'node:assert/strict';
import { isOuterGardenModel } from '../src/core/terrainOuterGardens.js';
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const p = read('output/rock-woodland-browser.json'), expected = read('output/rock-woodland-normal-8.json');
const comparable = v => typeof v === 'number' ? Math.round(v * 1e8) / 1e8 : Array.isArray(v) ? v.map(comparable) :
  v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'detectedColorCount').map(([k, x]) => [k, comparable(x)])) : v;
assert.deepEqual(comparable(p.objects), comparable(expected.objects));
assert.equal(p.objects.length, 1988);
assert.equal(p.metadata.design_rationale.spatial_design.variation.version, 29);
const before = read('output/outer-gardens-normal-8.json');
const structure = objects => objects.filter(o => !isOuterGardenModel(o)).map(o => o.id === 'sp_terrain_surround' ? { ...o, color: '#708868', color2: '#6d7974' } : o);
assert.deepEqual(comparable(structure(p.objects)), comparable(structure(before.objects)));
const matrix = read('output/rock-woodland-matrix.json'), exported = read('output/rock-woodland-export-report.json');
assert.equal(matrix.passed, true); assert.equal(matrix.rows.length, 4);
assert.equal(exported.checked.length, 72); assert.equal(exported.wallCourses.length, 225); assert.equal(exported.railings.length, 1042);
for (const o of p.objects.filter(isOuterGardenModel)) assert.ok(exported.nativeModels.some(m => m.id === o.id), o.id);
for (const phase of ['generate', 'restore']) {
  const native = read(`output/rock-woodland-desktop-${phase}-report.json`);
  assert.equal(native.passed, true); assert.equal(native.objects, 1988); assert.ok(native.bundleRoot.includes('0.1.27'));
  assert.equal(native.blockedExternalRequests, 0);
}
for (const [name, count] of [['tests', 17], ['final-tests', 4]]) assert.match(fs.readFileSync(`output/rock-woodland-${name}.log`, 'utf8'), new RegExp(`ℹ pass ${count}\\r?\\nℹ fail 0`));
fs.writeFileSync('output/rock-woodland-delivery-report.json', JSON.stringify({ passed: true, rule: 29, desktop: '0.1.27',
  families: matrix.rows, relatedCases: 17, finalLandscapingCases: 4, browser: { seed: 8, objects: 1988, rocks: 12, trees: 35, glbBytes: exported.bytes },
  scope: 'Native public rocks and woodland on existing terrain. Only surrounding terrain colours change; floor geometry, buildings and paths retained. Four-family controller checks, JSON import, actual browser JSON/GLB and final Windows generation/storage/separate-process restoration. Not complete manual traversal or competitive balance.' }, null, 2));
console.log('PASS rule 29 / Windows 0.1.27: 4 families; representative 12 rock outcrops and 35 trees; browser JSON/GLB and native restore');
