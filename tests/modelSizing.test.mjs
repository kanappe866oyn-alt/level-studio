import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Box3, BoxGeometry, Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { measureVisibleModel, applyNativeModelSize, getNativeModelTransform } from '../src/core/modelSizing.js';
import { CHARACTER_HEIGHT, PLAYER_EYE_HEIGHT, getCharacterTransform } from '../src/core/worldScale.js';
import { getModelDefault } from '../src/core/modelCatalog.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, `${a} != ${b}`);
const buildingScale = getModelDefault('building', 1).scale;

test('Empty child transforms, native dimensions, contact and subsequent resizing', () => {
  const root = new Group();
  root.scale.setScalar(0.5);
  const mesh = new Mesh(new BoxGeometry(10, 12, 14));
  mesh.position.set(4, 6, -2);
  root.add(mesh);
  const hidden = new Mesh(new BoxGeometry(100, 100, 100));
  hidden.visible = false;
  root.add(hidden);
  const measured = measureVisibleModel(root);
  assert.deepEqual(measured.size, [5, 6, 7]);
  const obj = { pos: [8, 1, 9], size: [2, 2, 2] };
  const updated = applyNativeModelSize(obj, '/building/1.glb', measured.size);
  assert.deepEqual(updated.size, [5, 6, 7]);
  assert.deepEqual(updated.pos, [8, 3, 9]);
  assert.equal(applyNativeModelSize(updated, '/building/1.glb', measured.size), updated);
  const transform = getNativeModelTransform(updated.size, measured, true);
  assert.deepEqual(transform.scale, [1, 1, 1]);
  near(updated.pos[1] + transform.position[1] + measured.minY, 0);
  const resized = getNativeModelTransform([10, 12, 14], measured, true);
  assert.deepEqual(resized.scale, [2, 2, 2]);
  const switched = applyNativeModelSize(updated, '/building/2.glb', [9, 10, 11]);
  near(switched.pos[1] - switched.size[1] / 2, 0);
});

// Load actual geometry with the standard loader; omit images to run without a browser.
async function loadGeometry(path) {
  const file = await readFile(path);
  assert.equal(file.readUInt32LE(0), 0x46546c67);
  const jsonLength = file.readUInt32LE(12);
  const json = JSON.parse(file.subarray(20, 20 + jsonLength).toString());
  delete json.images;
  delete json.textures;
  delete json.materials;
  for (const mesh of json.meshes || []) {
    for (const primitive of mesh.primitives) delete primitive.material;
  }
  const text = Buffer.from(JSON.stringify(json));
  const padded = Buffer.alloc(Math.ceil(text.length / 4) * 4, 0x20);
  text.copy(padded);
  const remaining = file.subarray(20 + jsonLength);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + padded.length + remaining.length, 8);
  header.writeUInt32LE(padded.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  const glb = Buffer.concat([header, padded, remaining]);
  const result = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
  return result.scene;
}

test('reference character GLB is 1.8m tall, grounded, with eye height inside body', async () => {
  const scene = await loadGeometry(new URL('../public/dummy.glb', import.meta.url));
  const bounds = measureVisibleModel(scene);
  assert.ok(bounds);
  const transform = getCharacterTransform(bounds);
  const wrapper = new Group();
  wrapper.position.fromArray(transform.position);
  wrapper.scale.setScalar(transform.scale);
  wrapper.add(scene);
  wrapper.updateMatrixWorld(true);
  const actual = new Box3().setFromObject(wrapper, true);
  near(actual.getSize(new Vector3()).y, CHARACTER_HEIGHT);
  near(actual.min.y, 0);
  assert.ok(PLAYER_EYE_HEIGHT > 0 && PLAYER_EYE_HEIGHT < CHARACTER_HEIGHT);
});

for (const variant of [1, 2, 3]) {
  test(`building ${variant}: actual GLB retains dimensions and sits on its base`, async () => {
    const scene = await loadGeometry(new URL(`../public/building/${variant}.glb`, import.meta.url));
    const measured = measureVisibleModel(scene);
    assert.ok(measured);
    const obj = applyNativeModelSize({ pos: [0, 1, 0], size: [2, 2, 2] }, `/${variant}`, measured.size, buildingScale);
    const transform = getNativeModelTransform(obj.size, measured, true);
    const wrapper = new Group();
    wrapper.scale.fromArray(transform.scale);
    wrapper.position.fromArray(transform.position).add(new Vector3(...obj.pos));
    wrapper.add(scene);
    wrapper.updateMatrixWorld(true);
    const actual = new Box3().setFromObject(wrapper, true);
    const size = actual.getSize(new Vector3()).toArray();
    size.forEach((value, axis) => near(value, measured.size[axis] * buildingScale));
    near(actual.min.y, 0);
    console.log(`Building ${variant} dimensions: ${size.map(value => value.toFixed(3)).join(' x ')}`);
  });
}

test('existing buildings enlarge once, preserving the base and manual size ratios', () => {
  const original = { pos: [0, 3, 0], size: [5, 6, 7], modelDimensions: { path: '/building/1.glb', size: [5, 6, 7] } };
  const updated = applyNativeModelSize(original, '/building/1.glb', [5, 6, 7], 1.5);
  assert.deepEqual(updated.size, [7.5, 9, 10.5]);
  near(updated.pos[1] - updated.size[1] / 2, 0);
  assert.equal(applyNativeModelSize(updated, '/building/1.glb', [5, 6, 7], 1.5), updated);
  const adjusted = applyNativeModelSize(updated, '/building/1.glb', [5, 6, 7], buildingScale);
  adjusted.size.forEach((value, axis) => near(value, original.size[axis] * buildingScale));
  near(adjusted.pos[1] - adjusted.size[1] / 2, 0);
  assert.equal(applyNativeModelSize(adjusted, '/building/1.glb', [5, 6, 7], buildingScale), adjusted);
});
