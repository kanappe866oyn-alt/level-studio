import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Box3 } from 'three';
import { buildingFacadePixels, finishNativeBuildingFacades, disposeNativeBuildingFacades, isNativeFacadeWall } from '../src/core/buildingFacadeFinish.js';
import { finishBuildingMaterial } from '../src/core/buildingAppearance.js';

async function load(variant) {
  const bytes = readFileSync(new URL(`../public/building/${variant}.glb`, import.meta.url));
  return (await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')).scene;
}
const colors = ['#d8c7a7', '#a56c52', '#497b78'];
test('actual public kits gain opaque rear and left facade finishes without changing a single position, normal or native bound', async () => {
  for (const variant of [1, 2, 3]) {
    const source = await load(variant), originalBounds = new Box3().setFromObject(source), clone = source.clone();
    clone.traverse(mesh => { if (mesh.isMesh) { mesh.material = mesh.material.clone(); finishBuildingMaterial(mesh.material, colors); } });
    assert.equal(finishNativeBuildingFacades(clone, { role: 'building', variant }, colors), variant === 1 ? 6 : 2);
    assert.deepEqual(new Box3().setFromObject(clone), originalBounds);
    let targets = 0;
    clone.traverse(mesh => {
      if (!mesh.isMesh) return;
      const authored = source.getObjectByName(mesh.name);
      assert.deepEqual(mesh.geometry.attributes.position.array, authored.geometry.attributes.position.array);
      assert.deepEqual(mesh.geometry.attributes.normal.array, authored.geometry.attributes.normal.array);
      assert.deepEqual(mesh.geometry.index?.array, authored.geometry.index?.array);
      if (isNativeFacadeWall(mesh)) {
        targets++;
        assert.notStrictEqual(mesh.geometry, authored.geometry);
        assert.ok(mesh.material.map.name.startsWith('building:facade:'));
        assert.equal(mesh.material.transparent, false);
        assert.ok([...mesh.geometry.attributes.uv.array].every(n => Number.isFinite(n) && n >= 0 && n <= 1));
        assert.equal(authored.material.map, null);
        assert.equal(authored.geometry.attributes.uv, undefined);
      } else assert.strictEqual(mesh.geometry, authored.geometry);
    });
    assert.equal(targets, variant === 1 ? 6 : 2);
    disposeNativeBuildingFacades(clone);
  }
});

test('uploaded models, other roles and user material overrides retain authored meshes and textures', async () => {
  const source = await load(1);
  for (const [object, options] of [[{ role: 'building', variant: 1, customModelUrl: '/custom.glb' }, {}], [{ role: 'building', variant: 4 }, {}], [{ role: 'tree', variant: 1 }, {}], [{ role: 'building', variant: 1 }, { overridden: true }]]) {
    const clone = source.clone();
    assert.equal(finishNativeBuildingFacades(clone, object, colors, options), 0);
    clone.traverse(mesh => { if (mesh.isMesh) assert.strictEqual(mesh.geometry, source.getObjectByName(mesh.name).geometry); });
  }
});

test('painted facades are deterministic, opaque, colour responsive and share texture resources within one native instance', async () => {
  const first = buildingFacadePixels(colors[0], colors[2], 3);
  assert.equal(first.length, 512 * 256 * 4);
  assert.deepEqual(first, buildingFacadePixels(colors[0], colors[2], 3));
  assert.notDeepEqual(first, buildingFacadePixels('#ccaa99', colors[2], 3));
  for (let i = 3; i < first.length; i += 4) assert.equal(first[i], 255);
  const source = await load(1), clone = source.clone();
  clone.traverse(mesh => { if (mesh.isMesh) mesh.material = mesh.material.clone(); });
  finishNativeBuildingFacades(clone, { role: 'building', variant: 1 }, colors);
  const targets = []; clone.traverse(mesh => { if (isNativeFacadeWall(mesh)) targets.push(mesh); });
  assert.ok(new Set(targets.map(mesh => mesh.material.map)).size < targets.length);
  let textureDisposals = 0, sourceDisposals = 0;
  for (const texture of new Set(targets.map(mesh => mesh.material.map))) texture.addEventListener('dispose', () => textureDisposals++);
  source.traverse(mesh => { if (mesh.isMesh) mesh.geometry.addEventListener('dispose', () => sourceDisposals++); });
  disposeNativeBuildingFacades(clone); disposeNativeBuildingFacades(clone);
  assert.ok(textureDisposals > 0); assert.equal(sourceDisposals, 0);
});
