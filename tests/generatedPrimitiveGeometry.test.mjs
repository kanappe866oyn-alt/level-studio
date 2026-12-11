import test from 'node:test';
import assert from 'node:assert/strict';
import { Scene, Mesh, MeshStandardMaterial, Box3, Vector3 } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { generatedPrimitiveGeometry } from '../src/core/generatedPrimitiveGeometry.js';
import { validateObjects } from '../src/core/rules.js';
import { assembleGeneration } from '../src/core/generationAssembly.js';
import { inspectDraft } from '../src/core/generationQuality.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

const types = ['box', 'cylinder', 'sphere', 'cone'];
const ground = { id: 'g', role: 'ground', type: 'box', name: '床', pos: [0, -.5, 0], size: [30, 1, 30], rot: [0, 0, 0], variant: 1, material: 1 };
const part = type => ({ id: type, name: '指定形状の部材', role: 'prop', type, pos: [0, 3, 0], size: [1.5, 4, .75], rot: [0, .4, 0], variant: 1, material: 0, surface: 'metal', color: '#336699' });
test('generated box/elliptical cylinder/ellipsoid/cone have the specified three-axis bounds and usable normals/UVs', () => {
  for (const type of types) {
    const geometry = generatedPrimitiveGeometry(type, [1.5, 4, .75]);
    const size = geometry.boundingBox.getSize(new Vector3()).toArray();
    size.forEach((v, i) => assert.ok(Math.abs(v - [1.5, 4, .75][i]) < 1e-6));
    assert.ok([...geometry.attributes.normal.array, ...geometry.attributes.uv.array].every(Number.isFinite));
    if (type !== 'box') assert.ok(geometry.attributes.position.count > 24);
    geometry.dispose();
  }
  for (const [type, size] of [['torus', [1, 1, 1]], ['sphere', [1, 0, 1]], ['cone', [1, NaN, 1]]]) assert.throws(() => generatedPrimitiveGeometry(type, size));
});
test('generated shapes keep their size, type, elevation and material through assembly, repair, import and autosave', () => {
  for (const type of types) {
    const raw = [ground, { ...part(type), surfaceY: 5 }];
    assert.deepEqual(inspectDraft(raw, 'free'), []);
    const assembled = assembleGeneration(raw, validateObjects(raw), { requirements: [] });
    assert.deepEqual(assembled.issues, []);
    const objects = assembled.objects, project = { objects, metadata: { game_mode: 'free', theme: '任意の展示空間' }, logs: createEmptyLogs() };
    const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [5, 0, 5], showDummy: true, isPartialEdit: false });
    const recovered = validateDraft({ id: type, savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
    for (const saved of [validateObjects(objects), validateObjects(JSON.parse(serializeSceneForAI(objects))), validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, recovered.project.objects]) {
      const object = saved.find(o => o.id === type);
      assert.deepEqual(object.size, [1.5, 4, .75]); assert.deepEqual(object.pos, [0, 3, 0]);
      assert.equal(object.type, type); assert.equal(object.spatialAppearance.surface, 'metal'); assert.equal(object.color, '#336699');
      assert.equal(object.modelDimensions, undefined);
    }
    const native = validateObjects([ground, { ...part(type), surface: undefined }]).find(o => o.id === type);
    assert.ok(native.modelDimensions); assert.notDeepEqual(native.size, [1.5, 4, .75]);
  }
  for (const role of ['building', 'tree', 'wall']) assert.ok(inspectDraft([ground, { ...part('sphere'), role }], 'free').some(s => s.includes('surface')));
});
test('actual curved primitive meshes retain geometry, dimensions and colour through binary GLB export and GLTFLoader', async () => {
  const previous = globalThis.FileReader;
  globalThis.FileReader = class {
    readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }); }
  };
  const scene = new Scene(), material = new MeshStandardMaterial({ color: '#336699' }), geometries = [];
  try {
    for (const [i, type] of types.entries()) {
      const geometry = generatedPrimitiveGeometry(type, [1.5, 4, .75]); geometries.push(geometry);
      const mesh = new Mesh(geometry, material); mesh.name = type; mesh.position.set(i * 4, 3, 0); scene.add(mesh);
    }
    const data = await new GLTFExporter().parseAsync(scene, { binary: true });
    const loaded = (await new GLTFLoader().parseAsync(data, '')).scene;
    for (const type of types) {
      const mesh = loaded.getObjectByName(type), size = new Box3().setFromObject(mesh).getSize(new Vector3()).toArray();
      size.forEach((v, i) => assert.ok(Math.abs(v - [1.5, 4, .75][i]) < 1e-5));
      assert.equal(mesh.material.color.getHexString(), '336699');
      if (type !== 'box') assert.ok(mesh.geometry.attributes.position.count > 24);
    }
  } finally { globalThis.FileReader = previous; geometries.forEach(g => g.dispose()); material.dispose(); }
});
