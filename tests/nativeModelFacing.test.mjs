import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Box3, Vector3, MeshStandardMaterial, Texture, Color } from 'three';
import { loadGLBGeometry } from '../tools/load_glb_geometry.mjs';
import { measureVisibleModel } from '../src/core/modelSizing.js';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { getNativeModelOrientation } from '../src/core/nativeModelFacing.js';
import { validateObjects } from '../src/core/rules.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { inspectNativeModelPlacement } from '../src/core/nativeModelPlacement.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { applyModelTextureOverride } from '../src/core/nativeMaterialAppearance.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const floor = { id: 'g', name: '床', role: 'ground', type: 'box', pos: [0, -.1, 0], size: [20, .2, 20], rot: [0, 0, 0], variant: 1, material: 1 };
const native = (id, variant, x = 0, z = 0) => { const size = getModelDefault('prop', variant).size; return { id, name: id, role: 'prop', type: 'box', variant, material: 0, pos: [x, size[1] / 2, z], size, rot: [0, 0, 0] }; };

test('registered fronts follow the real GLB backs, doors and cup rather than guessing from model names', async () => {
  for (const variant of [4, 5, 6, 7, 26, 29]) {
    const scene = await loadGLBGeometry(await readFile(`public/prop/${variant}.glb`)), bounds = measureVisibleModel(scene);
    assert.equal(getNativeModelOrientation('prop', variant).frontYaw, 0);
    if (variant < 8) {
      const top = [];
      scene.traverse(o => { if (o.isMesh) for (let i = 0; i < o.geometry.attributes.position.count; i++) { const p = new Vector3().fromBufferAttribute(o.geometry.attributes.position, i).applyMatrix4(o.matrixWorld); if (p.y > bounds.minY + bounds.size[1] * .75) top.push(p.z); } });
      assert.ok(top.reduce((a, b) => a + b) / top.length < bounds.center[2] - bounds.size[2] * .1);
    } else {
      const node = scene.getObjectByName(variant === 26 ? 'doorFridge' : 'mug');
      assert.ok(new Box3().setFromObject(node).getCenter(new Vector3()).z > bounds.center[2]);
    }
  }
  assert.equal(getNativeModelOrientation('prop', 23), null);
});

test('chairs and sofas face the actual target in four directions and preserve their native model, material and saved rotation', () => {
  for (const [x, z] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
    const raw = [floor, native('table', 8, x, z), { ...native('seat', 6), facingTargetId: 'table' }];
    const built = assembleGeneration(raw, validateObjects(raw), { requirements: [] }); assert.deepEqual(built.issues, []);
    const seat = built.objects.find(o => o.id === 'seat'), direction = [Math.sin(seat.rot[1]), Math.cos(seat.rot[1])];
    assert.ok(Math.abs(direction[0] - x / 3) < 1e-8 && Math.abs(direction[1] - z / 3) < 1e-8);
    assert.equal(seat.variant, 6); assert.equal(seat.color, null); assert.equal(seat.spatialAppearance, undefined);
    const project = { objects: built.objects, metadata: { game_mode: 'free' }, logs: createEmptyLogs() };
    const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 7], showDummy: true, isPartialEdit: false });
    for (const saved of [validateObjects(built.objects), validateObjects(JSON.parse(serializeSceneForAI(built.objects))), validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, validateDraft({ id: 'test', savedAt: new Date().toISOString(), ...snapshot }).project.objects]) assert.deepEqual(saved.find(o => o.id === 'seat').rot, seat.rot);
    const manuallyRotated = validateObjects(built.objects.map(o => o.id === 'seat' ? { ...o, rot: [0, .123, 0] } : o));
    assert.equal(manuallyRotated.find(o => o.id === 'seat').rot[1], .123);
  }
});

test('invalid facing references and unknown fronts fail instead of aiming an arbitrary GLB; raw repair data keeps the relation', () => {
  for (const [variant, target] of [[6, 'missing'], [6, 'seat'], [23, 'table']]) {
    const raw = [floor, native('table', 8, 3, 0), { ...native('seat', variant), facingTargetId: target }];
    assert.ok(assembleGeneration(raw, validateObjects(raw), { requirements: [] }).issues.some(s => s.includes('facingTargetId')));
    assert.equal(JSON.parse(serializeSceneForAI(raw)).find(o => o.id === 'seat').facingTargetId, target);
  }
});

test('rotating a desktop model rechecks its actual footprint against the tabletop', () => {
  const raw = [floor, native('desk', 11), { ...native('coffee', 29, .5, .1), supportId: 'desk', facingTargetId: 'person' }, { ...floor, id: 'person', role: 'spawn', size: [.1, .1, .1], pos: [5, .05, .1] }];
  const built = assembleGeneration(raw, validateObjects(raw), { requirements: [] }); assert.deepEqual(built.issues, []);
  assert.deepEqual(inspectNativeModelPlacement(built.objects), []);
  const coffee = built.objects.find(o => o.id === 'coffee'); assert.ok(Math.abs(coffee.rot[1] - Math.PI / 2) < .1); assert.equal(coffee.modelGrounding.surfaceId, 'desk');
  const overEdge = { ...coffee, pos: [.85, coffee.pos[1], 0] };
  assert.ok(inspectNativeModelPlacement(built.objects.map(o => o.id === 'coffee' ? overEdge : o)).length);
});

test('authored mapped material colour and emissive survive, while an explicit replacement image resets their tint', () => {
  const nativeTexture = new Texture(), replacement = new Texture();
  const material = new MeshStandardMaterial({ map: nativeTexture, color: '#aabbcc', emissive: '#224466', emissiveIntensity: .7, roughness: .45, metalness: .3 });
  applyModelTextureOverride(material, null);
  assert.equal(material.map, nativeTexture); assert.equal(material.color.getHexString(), 'aabbcc'); assert.equal(material.emissive.getHexString(), '224466'); assert.equal(material.emissiveIntensity, .7);
  applyModelTextureOverride(material, replacement);
  assert.equal(material.map, replacement); assert.ok(material.color.equals(new Color('#ffffff'))); assert.equal(material.emissive.getHexString(), '000000'); assert.equal(material.roughness, .45); assert.equal(material.metalness, .3);
  material.dispose(); nativeTexture.dispose(); replacement.dispose();
});
