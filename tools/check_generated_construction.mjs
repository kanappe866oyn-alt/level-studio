// Audit the actual final AI responses; do not decorate or hand-edit their scenes.
import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { Scene, Mesh, MeshStandardMaterial, Box3 } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { generatedPrimitiveGeometry } from '../src/core/generatedPrimitiveGeometry.js';
import { isGeneratedPrimitive } from '../src/core/generatedSurface.js';
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { inspectRequestedOpenings } from '../src/core/requestedOpenings.js';
import { describeGeneratedComposition, inspectGeneratedSupport } from '../src/core/generatedComposition.js';
import { inspectGeneratedNamedColors } from '../src/core/generatedColors.js';

const root = 'output/generated-construction', reports = [];
await mkdir(root, { recursive: true });
globalThis.FileReader = class { readAsArrayBuffer(blob) { blob.arrayBuffer().then(result => { this.result = result; this.onloadend?.(); }); } };
for (const id of ['machinery', 'arcade', 'observatory']) {
  const source = `output/requested-town/construction-${id}-${id === 'observatory' ? 'complete' : 'final'}`;
  const project = JSON.parse(await readFile(`${source}/project.json`, 'utf8'));
  const request = JSON.parse(await readFile(`${source}/report.json`, 'utf8')).request;
  const objects = project.objects;
  const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 7], showDummy: true, isPartialEdit: false });
  const restored = validateDraft({ id, savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
  const versions = [objects, validateObjects(objects), validateObjects(JSON.parse(serializeSceneForAI(objects))), validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, restored.project.objects];
  for (const saved of versions) {
    assert.deepEqual(inspectGeneratedSupport(saved), []);
    assert.deepEqual(inspectGeneratedNamedColors(saved, request), []);
    assert.deepEqual(inspectRequestedOpenings(saved, request), []);
    assert.deepEqual(inspectGeneratedNavigation(saved).issues, []);
    for (const o of saved.filter(isGeneratedPrimitive)) {
      const before = objects.find(p => p.id === o.id);
      for (const key of ['pos', 'size', 'rot', 'type', 'profile', 'color']) assert.deepEqual(o[key], before[key]);
      assert.equal(o.spatialAppearance.surface, before.spatialAppearance.surface); assert.equal(o.modelDimensions, undefined);
    }
  }
  const scene = new Scene(), resources = [];
  for (const o of objects.filter(o => isGeneratedPrimitive(o) || o.role === 'ground')) {
    const geometry = generatedPrimitiveGeometry(o.type, o.size, o.profile), material = new MeshStandardMaterial({ color: o.color });
    const mesh = new Mesh(geometry, material); mesh.name = o.id; mesh.position.fromArray(o.pos); mesh.rotation.fromArray([...o.rot, 'XYZ']); scene.add(mesh); resources.push(geometry, material);
  }
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true });
  const loaded = (await new GLTFLoader().parseAsync(glb, '')).scene;
  for (const before of scene.children) {
    const after = loaded.getObjectByName(before.name), a = new Box3().setFromObject(before), b = new Box3().setFromObject(after);
    assert.ok(a.min.distanceTo(b.min) < 1e-5 && a.max.distanceTo(b.max) < 1e-5); assert.equal(after.material.color.getHexString(), before.material.color.getHexString());
    assert.equal(after.geometry.attributes.position.count, before.geometry.attributes.position.count);
  }
  await writeFile(`${root}/${id}.geometry.glb`, Buffer.from(glb));
  await copyFile(`${source}/project.json`, `${root}/${id}.project.json`);
  resources.forEach(r => r.dispose());
  reports.push({ id, source, passed: true, objects: objects.length, profiles: objects.filter(o => o.profile).map(({ id, profile }) => ({ id, outlinePoints: profile.outline.length, holes: profile.holes.length })), composition: describeGeneratedComposition(objects), savedFormats: versions.length, glbBytes: glb.byteLength });
}
const runs = ['machinery', 'arcade', 'observatory'].flatMap(id => ['', '-v2', ...(id === 'machinery' ? [] : ['-v3']), '-final', ...(id === 'observatory' ? ['-verified', '-complete'] : [])].map(suffix => `construction-${id}${suffix}`));
const providerRuns = await Promise.all(runs.map(async run => { const report = JSON.parse(await readFile(`output/requested-town/${run}/report.json`, 'utf8')); return { run, passedThen: report.passed, calls: report.liveCalls, ...(report.reusedDesign ? { reusedDesign: report.reusedDesign } : {}), ...(report.reusedStage ? { reusedStage: report.reusedStage } : {}) }; }));
const result = { passed: true, reports, providerRuns, liveCalls: providerRuns.reduce((n, r) => n + r.calls, 0),
  exportScope: '画面と同じ形状関数による生成部材と床のGLB。単色のみ、模様テクスチャとゲーム用マーカーは含めない。画面のGLB出力そのものの検証ではない。',
  limitations: ['支持の検査は外接箱の接触による近似で、接続点の選び方や食い込みをすべて保証しない。', '曲面と断面の歩行判定は直立時に対応。傾けた部材は三軸回転後の外接箱による保守的な判定。', 'AIレビューの合格は見た目・密度・要求の完全達成を保証しない。'] };
await writeFile(`${root}/verification.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify({ passed: true, scenes: reports.map(r => ({ id: r.id, objects: r.objects, profiles: r.profiles.length })), liveCalls: result.liveCalls }));
