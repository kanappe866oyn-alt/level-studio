// Inspect files exported by the actual editor's GLB button, including its images.
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { Box3, Group, PropertyBinding } from 'three';
import { loadGLBGeometry } from './load_glb_geometry.mjs';
import { measureVisibleModel, getNativeModelTransform } from '../src/core/modelSizing.js';

const reports = [];
for (const id of ['lounge', 'workshop']) {
  const project = JSON.parse(await readFile(`output/native-models/${id}.project.json`, 'utf8'));
  const bytes = await readFile(`output/native-models/exports/${id}.scene.glb`), json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
  assert.ok(json.images.length && json.textures.length && json.materials.length);
  assert.ok(json.images.every(image => image.bufferView !== undefined && json.bufferViews[image.bufferView].byteLength > 0));
  const scene = await loadGLBGeometry(bytes), models = project.objects.filter(o => o.role === 'prop'), checked = [];
  for (const o of models) {
    const exported = scene.getObjectByName(PropertyBinding.sanitizeNodeName(`[prop]_${o.name}`)); assert.ok(exported, o.id);
    const original = await loadGLBGeometry(await readFile(`public/prop/${o.variant}.glb`));
    const bounds = measureVisibleModel(original), transform = getNativeModelTransform(o.size, bounds, true);
    const inner = new Group(); inner.scale.fromArray(transform.scale); inner.position.fromArray(transform.position); inner.add(original);
    const expected = new Group(); expected.position.fromArray(o.pos); expected.rotation.fromArray([...o.rot, 'XYZ']); expected.add(inner);
    const a = new Box3().setFromObject(expected), b = new Box3().setFromObject(exported);
    assert.ok(a.min.distanceTo(b.min) < 1e-4 && a.max.distanceTo(b.max) < 1e-4, `${o.id}: exported native bounds`);
    checked.push({ id: o.id, variant: o.variant });
    original.traverse(child => { if (child.isMesh) { child.geometry.dispose(); child.material.dispose(); } });
  }
  reports.push({ id, passed: true, bytes: bytes.length, models: checked, images: json.images.length, textures: json.textures.length, materials: json.materials.length });
}
await writeFile('output/native-models/export-verification.json', JSON.stringify({ passed: true, source: '実際のエディタ画面のGLB出力ボタンで作成したファイル', reports, scope: '全実モデルの位置と外接寸法をGLTFLoaderで再読込して元GLBと比較。画像・テクスチャ・材質の埋め込み参照も検査。再読込後のピクセル単位の見た目比較は行っていない。' }, null, 2));
console.log(JSON.stringify(reports.map(r => ({ id: r.id, models: r.models.length, images: r.images, bytes: r.bytes }))));
