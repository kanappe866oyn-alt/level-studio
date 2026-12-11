// Read-only acceptance of Claude's output; never imports or runs proposed code.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { measureVisibleModel } from '../src/core/modelSizing.js';

// CLAUDE_BATCH=batch2 checks the second set of originals in output/claude-model-expansion/batch2.
const batch = process.env.CLAUDE_BATCH;
const root = new URL(batch ? `../output/claude-model-expansion/${batch}/` : '../output/claude-model-expansion/', import.meta.url);
const expected = batch === 'batch2' ? ['iron_street_lamp', 'market_barrel_crate_stack', 'stone_wishing_well'] : ['timber_market_stall', 'stone_courtyard_fountain', 'curved_public_shelter'];
const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'));
assert.equal(manifest.models?.length, 3);
assert.deepEqual(manifest.models.map(m => m.id).sort(), [...expected].sort());
const reports = [];
for (const model of manifest.models) {
  assert.equal(model.path, `${model.id}.glb`); assert.equal(model.role, 'prop');
  assert.equal(model.scale, 1); assert.equal(model.frontYaw, 0);
  assert.equal(model.license?.type, 'project-original'); assert.equal(model.license?.externalAssets, false);
  assert.ok(typeof model.label === 'string' && model.label.trim());
  assert.ok(typeof model.description === 'string' && model.description.trim());
  assert.ok(typeof model.family === 'string' && model.family.trim());
  assert.ok(Array.isArray(model.aliases) && model.aliases.every(a => typeof a === 'string'));
  const bytes = await readFile(new URL(model.path, root));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), model.sha256);
  assert.equal(bytes.readUInt32LE(0), 0x46546c67); assert.equal(bytes.readUInt32LE(4), 2); assert.equal(bytes.readUInt32LE(8), bytes.length);
  const json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  assert.ok(!json.images?.length && !json.textures?.length, 'Original models may not depend on external assets');
  assert.ok(json.buffers.every(b => !b.uri));
  assert.ok(json.materials?.length > 1 && json.materials.length <= 10);
  const scene = (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length), '')).scene;
  const measured = measureVisibleModel(scene), bounds = new Box3().setFromObject(scene, true);
  const close = (v, target, label) => assert.ok(Number.isFinite(v) && Number.isFinite(target) && Math.abs(v - target) < 1e-5, `${model.id} ${label}: ${v} vs ${target}`);
  assert.ok(measured); close(measured.minY, 0, 'ground'); close(measured.center[0], 0, 'centreX'); close(measured.center[2], 0, 'centreZ');
  measured.size.forEach((v, axis) => { close(v, model.size[axis], `size${axis}`); assert.ok(v > .5 && v < 8); });
  bounds.min.toArray().forEach((v, axis) => close(v, model.bounds.min[axis], `min${axis}`));
  bounds.max.toArray().forEach((v, axis) => close(v, model.bounds.max[axis], `max${axis}`));
  let triangles = 0, meshCount = 0, degenerateTriangles = 0;
  const components = [], a = new Vector3(), b = new Vector3(), c = new Vector3();
  scene.traverse(child => {
    if (!child.isMesh) return;
    meshCount++;
    const geometry = child.geometry, position = geometry.attributes.position;
    for (const attribute of Object.values(geometry.attributes)) assert.ok([...attribute.array].every(Number.isFinite), `${model.id}: nonfinite geometry`);
    const count = geometry.index?.count ?? position.count;
    assert.equal(count % 3, 0); triangles += count / 3;
    for (let i = 0; i < count; i += 3) {
      const idx = offset => geometry.index ? geometry.index.getX(i + offset) : i + offset;
      a.fromBufferAttribute(position, idx(0)); b.fromBufferAttribute(position, idx(1)); c.fromBufferAttribute(position, idx(2));
      if (b.sub(a).cross(c.sub(a)).lengthSq() < 1e-18) degenerateTriangles++;
    }
    const box = new Box3().setFromObject(child, true);
    components.push({ name: child.name, min: box.min.toArray(), max: box.max.toArray() });
  });
  assert.ok(meshCount >= 8, `${model.id}: too few construction parts`);
  assert.ok(triangles <= 12000); close(triangles, model.triangles, 'triangles'); close(json.materials.length, model.materials, 'materials');
  assert.equal(degenerateTriangles, 0, `${model.id}: zero-area triangles`);
  reports.push({ id: model.id, label: model.label, size: measured.size, triangles, meshCount, materials: json.materials.length, bytes: bytes.length, sha256: model.sha256, components });
  scene.traverse(child => { if (child.isMesh) { child.geometry.dispose(); for (const material of [].concat(child.material)) material.dispose(); } });
}
const result = { geometryChecksPassed: true, visualReviewRequired: true, registered: false, reports };
await writeFile(new URL('geometry-check.json', root), JSON.stringify(result, null, 2));
console.log(JSON.stringify({ geometryChecksPassed: true, models: reports.map(({ id, size, triangles, meshCount, materials }) => ({ id, size, triangles, meshCount, materials })) }));
