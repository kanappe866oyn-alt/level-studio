import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { MeshStandardMaterial, Texture } from 'three';
import { finishNatureModelMaterial } from '../src/core/natureModelFinish.js';

test('the shipped shrub leaf texture retains its detail and opacity while accepting the foliage palette', async () => {
  const file = await readFile(new URL('../public/plant/5.glb', import.meta.url));
  const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
  const source = gltf.materials[0];
  assert.ok(source.pbrMetallicRoughness.baseColorTexture);
  const map = new Texture();
  const material = new MeshStandardMaterial({ name: source.name, map, transparent: true, opacity: 0.85, alphaTest: 0.4 });
  for (const color of ['#528664', '#bc743e']) {
    finishNatureModelMaterial(material, 'plant', color);
    assert.equal(material.color.getHexString(), color.slice(1));
    assert.equal(material.map, map);
    assert.equal(material.opacity, 0.85);
    assert.equal(material.alphaTest, 0.4);
    assert.equal(material.emissive.getHexString(), '000000');
    assert.equal(material.emissiveIntensity, 0);
    // The renderer's material is also used directly by the GLB exporter.
    assert.equal(material.toJSON().color, Number.parseInt(color.slice(1), 16));
  }
  material.dispose(); map.dispose();
});

test('natural finishing preserves trunk, unpainted leaves and existing Colorable slot colors', () => {
  for (const [role, name, requested] of [['tree', 'Colorable_2', '#ff0000'], ['plant', 'Leaves_TwistedTree', null], ['plant', 'Colorable', '#ff0000'], ['rock', 'Colorable', '#ff0000']]) {
    const material = new MeshStandardMaterial({ name, color: '#6b5841', emissive: '#ffffff', emissiveIntensity: 0.2 });
    finishNatureModelMaterial(material, role, requested);
    assert.equal(material.color.getHexString(), '6b5841');
    assert.equal(material.emissiveIntensity, 0);
    assert.equal(material.roughness, 0.92);
    assert.equal(material.metalness, 0);
    material.dispose();
  }
});

test('the shipped rounded tree uses the foliage palette and separate bark without its decorative pattern', async () => {
  const file = await readFile(new URL('../public/tree/11.glb', import.meta.url));
  const gltf = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString());
  const names = gltf.materials.map(m => m.name).sort();
  assert.deepEqual(names, ['Colorable_1', 'Colorable_2']);
  for (const name of names) {
    const map = new Texture(), material = new MeshStandardMaterial({ name, map });
    finishNatureModelMaterial(material, 'tree', '#528664', 11);
    assert.equal(material.map, null);
    assert.equal(material.color.getHexString(), name === 'Colorable_1' ? '528664' : '725641');
    finishNatureModelMaterial(material, 'tree', '#779955', 11, '#885a33');
    assert.equal(material.color.getHexString(), name === 'Colorable_1' ? '779955' : '885a33');
    assert.equal(material.emissiveIntensity, 0);
    material.dispose(); map.dispose();
  }
  const map = new Texture(), pine = new MeshStandardMaterial({ name: 'Colorable_1', map });
  finishNatureModelMaterial(pine, 'tree', '#528664', 1);
  assert.equal(pine.map, map, 'Pine leaf texture must remain intact');
  pine.dispose(); map.dispose();
});
