import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdir, readFile } from 'node:fs/promises';
import { Group, Vector3 } from 'three';
import { MODEL_PREVIEW_ENTRIES, createSizePreviewObject, getModelDefault, usesNativeSizing } from '../src/core/modelCatalog.js';
import { measureVisibleModel, getNativeModelTransform } from '../src/core/modelSizing.js';
import { loadGeometry } from './loadModelGeometry.mjs';
import { validateObjects } from '../src/core/rules.js';
import { getStairLayout } from '../src/core/assemblySizing.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, `${a} != ${b}`);

test('every shipped GLB has a preview entry', async () => {
  const paths = [];
  for (const folder of await readdir(new URL('../public/', import.meta.url), { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    // (2026-12-01, docs chapter 58) public/vegetation-lite holds drawing-only light copies of models that are already in
    // the preview (tree/16-19, plant/N); they are never picked or placed, so they are checked against their originals below
    if (folder.name === 'vegetation-lite') continue;
    for (const file of await readdir(new URL(`../public/${folder.name}/`, import.meta.url))) {
      if (file.endsWith('.glb')) paths.push(`${folder.name}/${file.replace('.glb', '')}`);
    }
  }
  assert.deepEqual(MODEL_PREVIEW_ENTRIES.map(item => item.key).sort(), paths.sort());
  // each light copy stands for an original that has a preview entry
  const keys = new Set(MODEL_PREVIEW_ENTRIES.map(item => item.key));
  const lite = (await readdir(new URL('../public/vegetation-lite/', import.meta.url))).filter(f => f.endsWith('.glb'));
  assert.ok(lite.length >= 13);
  // (ch.58) deadtreeN come straight from the MegaKit archive (no preview original); their source is in the README
  const readme = await readFile(new URL('../public/vegetation-lite/README.txt', import.meta.url), 'utf8');
  for (const f of lite) {
    const m = f.match(/^(tree|plant)(\d+)\.glb$/);
    if (m) assert.ok(keys.has(`${m[1]}/${m[2]}`), f);
    else assert.match(readme, new RegExp(f.replace('.glb', '')), f);
  }
});

test('switching models creates fresh defaults without carrying edited dimensions', () => {
  const edited = createSizePreviewObject('building', 1);
  edited.size[1] *= 3;
  const fresh = createSizePreviewObject('building', 1);
  near(fresh.size[1], getModelDefault('building', 1).size[1]);
  const vehicle = createSizePreviewObject('vehicle', 2);
  near(vehicle.pos[1] - vehicle.size[1] / 2, 0);
  assert.notEqual(vehicle.size[1], edited.size[1]);
  assert.equal(usesNativeSizing('tower', 2), true);
  assert.equal(usesNativeSizing('terrain', 2), false);
  assert.equal(usesNativeSizing('barrier', 2), false);
});

test('generated objects use native dimensions before rendering; platforms keep requested dimensions', () => {
  const objects = validateObjects([
    { role: 'vehicle', variant: 2, size: [2, 2, 2], pos: [0, 1, 0] },
    { role: 'building', variant: 1, size: [2, 2, 2], pos: [9, 1, 0] },
    { role: 'platform', variant: 1, size: [8, 0.5, 9], pos: [0, 3, 0] },
  ]);
  for (const role of ['vehicle', 'building']) {
    const obj = objects.find(item => item.role === role);
    assert.deepEqual(obj.size, getModelDefault(role, obj.variant).size);
    near(obj.pos[1] - obj.size[1] / 2, 0);
  }
  assert.deepEqual(objects.find(item => item.role === 'platform').size, [8, 0.5, 9]);
});

test('stairs end at requested height and depth, including preview adjustments', () => {
  for (const size of [[2, 2, 4], [2.2, 2.2, 4.4], [4, 3.7, 8.2]]) {
    const { count, stepHeight, stepDepth } = getStairLayout(size);
    near(count * stepHeight, size[1]);
    near(count * stepDepth, size[2]);
  }
});

test('calibration composes with building scale and halves the assembled ladder preview', () => {
  near(getModelDefault('building', 1).scale, 1.6 * 1.3);
  const ladder = createSizePreviewObject('climb', 2);
  assert.deepEqual(ladder.size, [getModelDefault('climb', 2).size[0], 2, getModelDefault('climb', 2).size[2]]);
  near(getModelDefault('climb', 2).size[1], 1);
  assert.match(getModelDefault('platform', 1).note, /中央に木/);
  assert.match(getModelDefault('cover', 9).note, /土嚢/);
  const defaults = validateObjects([{ role: 'terrain', variant: 2 }, { role: 'platform', variant: 3 }]);
  for (const role of ['terrain', 'platform']) {
    const obj = defaults.find(item => item.role === role);
    assert.deepEqual(obj.size, getModelDefault(role, obj.variant).size);
  }
});

for (const entry of MODEL_PREVIEW_ENTRIES) {
  test(`${entry.key}: catalog matches actual GLB; scaled geometry matches dimensions and ground`, async () => {
    const scene = await loadGeometry(new URL(`../public/${entry.key}.glb`, import.meta.url));
    const bounds = measureVisibleModel(scene);
    assert.ok(bounds);
    const model = getModelDefault(entry.role, entry.variant);
    bounds.size.forEach((v, axis) => near(v, model.bounds.size[axis]));
    const transform = getNativeModelTransform(model.size, bounds, true);
    const wrapper = new Group();
    wrapper.scale.fromArray(transform.scale);
    wrapper.position.fromArray(transform.position).add(new Vector3(0, model.size[1] / 2, 0));
    wrapper.add(scene);
    wrapper.updateMatrixWorld(true);
    // measureVisibleModel uses the same collider exclusion as production.
    const rendered = measureVisibleModel(wrapper);
    rendered.size.forEach((v, axis) => near(v, model.size[axis]));
    near(rendered.minY, 0);
    const resized = getNativeModelTransform(model.size.map(v => v * 1.2), bounds, true);
    wrapper.scale.fromArray(resized.scale);
    wrapper.position.fromArray(resized.position).add(new Vector3(0, model.size[1] * 1.2 / 2, 0));
    const newBounds = measureVisibleModel(wrapper);
    near(newBounds.minY, 0);
    newBounds.size.forEach((v, axis) => near(v, model.size[axis] * 1.2));
  });
}
