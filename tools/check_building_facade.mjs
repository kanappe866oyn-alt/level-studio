import fs from 'node:fs';
import assert from 'node:assert/strict';
import { validateProjectImport } from '../src/core/projectImport.js';
import { recheckSpatialStage } from '../src/core/spatialRecheck.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const project = read('output/building-facade-browser.json'), previous = read('output/wall-finish-browser.json');
const clean = objects => objects.map(({ detectedColorCount: _annotation, ...o }) => o);
assert.deepEqual(clean(project.objects), clean(previous.objects));
assert.deepEqual(project.metadata.design_rationale, previous.metadata.design_rationale);
assert.equal(project.metadata.game_mode, 'free');
const imported = validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
const report = recheckSpatialStage(imported.objects, project.metadata.design_rationale.spatial_design);
assert.ok(report.passed, report.issues.join('\n'));
assert.equal(report.routes, 3); assert.equal(report.terrainJoins.walking.passedDirections, 240);
assert.equal(report.buildingApproaches.filter(b => b.passed).length, 10);
const glb = fs.readFileSync('output/building-facade.glb'), jsonLength = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString()), binaryStart = 28 + jsonLength;
const textures = gltf.textures.map((t, i) => ({ ...t, index: i })).filter(t => t.name?.startsWith('building:facade:'));
assert.equal(textures.length, 14);
const materials = new Set();
gltf.materials.forEach((material, i) => {
  if (!textures.some(t => t.index === material.pbrMetallicRoughness?.baseColorTexture?.index)) return;
  assert.ok(!material.alphaMode || material.alphaMode === 'OPAQUE'); materials.add(i);
});
let facadeMeshes = 0;
for (const mesh of gltf.meshes) for (const primitive of mesh.primitives) {
  if (!materials.has(primitive.material)) continue;
  facadeMeshes++;
  const uv = gltf.accessors[primitive.attributes.TEXCOORD_0], positions = gltf.accessors[primitive.attributes.POSITION];
  assert.equal(uv.count, positions.count); assert.equal(uv.componentType, 5126);
  const view = gltf.bufferViews[uv.bufferView];
  for (let i = 0; i < uv.count; i++) for (let k = 0; k < 2; k++) {
    const value = glb.readFloatLE(binaryStart + (view.byteOffset || 0) + (uv.byteOffset || 0) + i * (view.byteStride || 8) + k * 4);
    assert.ok(Number.isFinite(value) && value >= 0 && value <= 1);
  }
}
assert.equal(facadeMeshes, 36);
for (const texture of textures) {
  const image = gltf.images[texture.source], view = gltf.bufferViews[image.bufferView];
  assert.equal(image.mimeType, 'image/png');
  const start = binaryStart + (view.byteOffset || 0);
  assert.equal(glb.readUInt32BE(start + 16), 512); assert.equal(glb.readUInt32BE(start + 20), 256);
}
const exported = read('output/building-facade-export-report.json');
assert.equal(exported.detailedFinish, true); assert.equal(exported.checked.length, 72);
assert.equal(exported.wallCourses.length, 225); assert.equal(exported.railings.length, 1042);
for (const phase of ['generate', 'restore']) {
  const result = read(`output/building-facade-desktop-${phase}-report.json`);
  assert.equal(result.passed, true); assert.ok(result.bundleRoot.includes('0.1.24'));
  assert.equal(result.objects, 1941); assert.equal(result.blockedExternalRequests, 0);
}
assert.match(fs.readFileSync('output/building-facade-tests.log', 'utf8'), /ℹ pass 9\r?\nℹ fail 0/);
fs.writeFileSync('output/building-facade-delivery-report.json', JSON.stringify({ passed: true, desktop: '0.1.24', rule: 27,
  objects: imported.objects.length, projectObjectsAndDesignUnchanged: true, routes: 3, entrances: 10, portalDirections: 240,
  relatedTests: 9, facadeMeshes, facadeTextures: textures.length, glbBytes: glb.length,
  scope: 'Three real public kits preserve positions, normals, indices and bounds; actual representative browser save and GLB retain geometry and facade UVs/embedded opaque textures; native bundled generation and separate-process restore. No geometry openings, competitive balance or complete manual traversal.' }, null, 2));
console.log('PASS 36 native facade meshes / 14 embedded textures; unchanged 1941 objects, 3 routes, 10 entrances, 240 directions; Windows 0.1.24');
