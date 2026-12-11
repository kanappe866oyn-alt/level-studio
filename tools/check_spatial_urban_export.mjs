import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { spatialLabelKind } from '../src/core/spatialAppearance.js';

const source = 'output/spatial-map-urban-layout.glb';
const buffer = readFileSync(source);
assert.equal(buffer.readUInt32LE(0), 0x46546c67);
const length = buffer.readUInt32LE(12), binaryStart = 20 + length + 8;
const gltf = JSON.parse(buffer.subarray(20, 20 + length).toString());
const project = JSON.parse(readFileSync('output/spatial-map-urban-layout.json', 'utf8'));
function value(accessorId, index, component = 0) {
  const a = gltf.accessors[accessorId], view = gltf.bufferViews[a.bufferView];
  const size = a.componentType === 5123 ? 2 : 4;
  const components = a.type === 'VEC3' ? 3 : a.type === 'VEC2' ? 2 : 1;
  const offset = binaryStart + (view.byteOffset || 0) + (a.byteOffset || 0) + index * (view.byteStride || size * components) + component * size;
  return a.componentType === 5126 ? buffer.readFloatLE(offset) : size === 2 ? buffer.readUInt16LE(offset) : buffer.readUInt32LE(offset);
}
function imageSize(materialId) {
  const texture = gltf.materials[materialId].pbrMetallicRoughness?.baseColorTexture;
  if (!texture) return null;
  const image = gltf.images[gltf.textures[texture.index].source], view = gltf.bufferViews[image.bufferView];
  const start = binaryStart + (view.byteOffset || 0);
  return { width: buffer.readUInt32BE(start + 16), height: buffer.readUInt32BE(start + 20) };
}
const labels = [];
for (const floor of project.objects.filter(o => spatialLabelKind(o) === 'floor')) {
  const node = gltf.nodes.find(n => n.name === `[bridge]_${floor.name}`);
  assert.ok(node);
  const primitives = gltf.meshes[node.mesh].primitives;
  const labelled = primitives.filter(p => { const image = imageSize(p.material); return image?.width === 512 && image?.height === 512; });
  assert.equal(labelled.length, 1, `${floor.name}: only one top-face label`);
  for (const p of labelled) {
    const count = gltf.accessors[p.indices].count;
    for (let i = 0; i < count; i++) assert.ok(value(p.attributes.NORMAL, value(p.indices, i), 1) > 0.99, 'floor label must never be on the underside or side');
  }
  labels.push({ name: floor.name, topFaceOnly: true });
}
const modules = project.objects.filter(o => o.spatialAppearance?.moduleId);
const signs = modules.filter(o => o.spatialAppearance.category === 'building' && o.spatialAppearance.label);
for (const sign of signs) {
  const node = gltf.nodes.find(n => n.name === `[wall]_${sign.name}`);
  assert.ok(node);
  const primitives = gltf.meshes[node.mesh].primitives;
  assert.ok(primitives.some(p => { const image = imageSize(p.material); return image?.width === 512 && image?.height === 96; }), sign.name);
}
const expected = new Map();
modules.forEach(o => expected.set(`[wall]_${o.name}`, (expected.get(`[wall]_${o.name}`) || 0) + 1));
for (const [name, count] of expected) assert.ok(gltf.nodes.filter(n => n.name === name && Number.isInteger(n.mesh)).length >= count, name);
const report = { source, bytes: buffer.length, images: gltf.images.length, moduleObjects: modules.length, wayfindingSigns: signs.length,
  landmarkParts: modules.filter(o => o.id.includes('_landmark_')).length, labels,
  newProviderCalls: 0, scope: '実画面から書き出したGLBの建築部材と、床のラベルが上面にのみ入ることを検証。' };
writeFileSync('output/spatial-urban-export-report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
