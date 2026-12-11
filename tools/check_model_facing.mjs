import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import LIBRARY from '../src/data/model_library.json' with { type: 'json' };
import ASSETS from '../src/assets.json' with { type: 'json' };
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { inspectNativeModelSelection } from '../src/core/modelLibrary.js';
import { inspectNativeModelPlacement } from '../src/core/nativeModelPlacement.js';
import { getNativeModelOrientation } from '../src/core/nativeModelFacing.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';

const root = 'output/model-facing', reports = [];
await mkdir(root, { recursive: true });
for (const [id, response] of [['living', '3-repair.json'], ['dining', '1-design.json']]) {
  const source = `output/requested-town/model-facing-${id}`, project = JSON.parse(await readFile(`${source}/project.json`, 'utf8'));
  const reply = JSON.parse(await readFile(`${source}/${response}`, 'utf8')), raw = (reply.stage || reply).objects;
  const snapshot = createDraftSnapshot({ ...project, logs: project.logs || createEmptyLogs() }, { inputText: '', dummyPos: [0, 0, 3], showDummy: true, isPartialEdit: false });
  const restored = validateDraft({ id, savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
  const versions = [project.objects, validateObjects(project.objects), validateObjects(JSON.parse(serializeSceneForAI(project.objects))), validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, restored.project.objects];
  const relations = raw.filter(o => o.facingTargetId).map(o => ({ id: o.id, targetId: o.facingTargetId }));
  assert.ok(relations.length >= 2);
  for (const objects of versions) {
    assert.deepEqual(inspectNativeModelSelection(objects).issues, []); assert.deepEqual(inspectNativeModelPlacement(objects), []); assert.deepEqual(inspectGeneratedNavigation(objects).issues, []);
    const byId = new Map(objects.map(o => [o.id, o]));
    for (const o of objects.filter(o => o.role === 'prop')) {
      assert.ok(LIBRARY[`prop/${o.variant}`] && !o.spatialAppearance && o.modelDimensions?.path === `/prop/${o.variant}.glb`);
      const before = project.objects.find(p => p.id === o.id);
      for (const key of ['variant', 'size', 'pos', 'rot', 'color', 'material', 'modelDimensions', 'modelGrounding']) assert.deepEqual(o[key], before[key]);
    }
    for (const relation of relations) {
      const o = byId.get(relation.id), target = byId.get(relation.targetId), front = getNativeModelOrientation(o.role, o.variant).frontYaw + o.rot[1];
      const dx = target.pos[0] - o.pos[0], dz = target.pos[2] - o.pos[2];
      assert.ok((Math.sin(front) * dx + Math.cos(front) * dz) / Math.hypot(dx, dz) > 1 - 1e-6);
    }
  }
  await copyFile(`${source}/project.json`, `${root}/${id}.project.json`);
  const provider = JSON.parse(await readFile(`${source}/report.json`, 'utf8'));
  reports.push({ id, source, liveCalls: provider.liveCalls, objects: project.objects.length, nativeModels: project.objects.filter(o => o.role === 'prop').length, relations, savedFormats: versions.length, passed: true });
}
const report = { passed: true, reports, liveCalls: reports.reduce((n, r) => n + r.liveCalls, 0), notes: ['最終配置は実AIの応答から組み立てたもの。作例の手動配置修正はしていない。', 'livingは設計1・修正2・レビュー1。diningは設計1・レビュー1。', '方向の自動計算は正面を確認できた6モデルだけ。その他はAIまたは編集者が回転を指定。', '保存・支持・主要床の歩行・モデルと向きの保持の検査であり、室内全体の美観や細部の完成を保証しない。'] };
await writeFile(`${root}/verification.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ passed: true, liveCalls: report.liveCalls, scenes: reports.map(({ id, objects, nativeModels, relations }) => ({ id, objects, nativeModels, facingRelations: relations.length })) }));
