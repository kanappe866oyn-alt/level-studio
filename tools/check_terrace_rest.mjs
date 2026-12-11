import fs from 'node:fs';
import assert from 'node:assert/strict';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const project = JSON.parse(fs.readFileSync('output/terrace-rest-browser.json'));
const previous = JSON.parse(fs.readFileSync('output/terrain-district-colors-browser.json'));
const imported = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
assert.deepEqual(imported.objects, project.objects);
const withoutDetection = ({ detectedColorCount: _detected, ...object }) => object;
for (const o of previous.objects) assert.deepEqual(withoutDetection(project.objects.find(p => p.id === o.id)), withoutDetection(o), o.id);
const design = project.metadata.design_rationale.spatial_design;
assert.equal(design.variation.version, 15);
const groups = design.plaza_furniture.groups.filter(g => g.rest);
assert.equal(groups.length, 2);
const parts = project.objects.filter(o => o.id.startsWith('sp_plaza_street_rest_'));
assert.equal(parts.length, 34);
const glb = fs.readFileSync('output/terrace-rest.glb');
assert.equal(glb.readUInt32LE(0), 0x46546c67);
const gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
for (const part of parts) {
  const candidates = gltf.nodes.filter(n => n.name === `[wall]_${part.name}` &&
    part.pos.every((p, i) => Math.abs(p - (n.matrix ? n.matrix[12 + i] : n.translation[i])) < 0.00001));
  assert.equal(candidates.length, 1, part.id);
  const mesh = gltf.meshes[candidates[0].mesh];
  for (const primitive of mesh.primitives) {
    const bounds = gltf.accessors[primitive.attributes.POSITION];
    assert.ok(part.size.every((size, i) => Math.abs(size - bounds.max[i] + bounds.min[i]) < 0.00001), part.id);
  }
}
const report = recheckSpatialStage(imported.objects, design);
assert.ok(report.passed, report.issues.join('\n'));
assert.equal(report.routes, 3);
assert.equal(report.terrainJoins.walking.passedDirections, 192);
assert.equal(report.buildingApproaches.filter(b => b.passed).length, 10);
const result = { date: '2026-10-18', version: 15, seed: 43, objects: project.objects.length,
  previousObjectsPreserved: previous.objects.length, excludedComparisonProperty: 'detectedColorCount (asynchronous material inspection)',
  shelters: groups, exportedShelterParts: parts.length, glbBytes: glb.length, recheck: report, providerRequests: 0 };
fs.writeFileSync('output/terrace-rest-summary.json', JSON.stringify(result, null, 2));
console.log(`${parts.length} exported shelter parts match; ${previous.objects.length} existing objects retained; 3 routes / 10 entrances / 192 portal directions passed`);
