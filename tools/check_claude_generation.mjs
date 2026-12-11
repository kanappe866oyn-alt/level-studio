import assert from 'node:assert/strict';
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { inspectNativeModelSelection } from '../src/core/modelLibrary.js';
import { inspectNativeModelPlacement } from '../src/core/nativeModelPlacement.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';

const work = 'output/claude-model-expansion';
const project = JSON.parse(await readFile('output/requested-town/claude-originals/project.json', 'utf8'));
const versions = objects => {
  const p = { ...project, objects }, snapshot = createDraftSnapshot(p, { inputText: '', dummyPos: [0, 0, 5], showDummy: true, isPartialEdit: false });
  return [objects, validateObjects(objects), validateObjects(JSON.parse(serializeSceneForAI(objects))),
    validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects,
    validateDraft({ id: 'claude-originals', savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) }).project.objects];
};
for (const saved of versions(project.objects)) {
  assert.deepEqual(inspectNativeModelSelection(saved).issues, []); assert.deepEqual(inspectNativeModelPlacement(saved), []);
  assert.deepEqual(inspectGeneratedNavigation(saved).issues, []);
  for (const variant of [66, 67, 68]) {
    const before = project.objects.find(o => o.role === 'prop' && o.variant === variant), after = saved.find(o => o.id === before?.id);
    assert.ok(before && after && !after.spatialAppearance && !after.surface);
    for (const key of ['role', 'variant', 'size', 'pos', 'rot', 'color', 'material', 'modelDimensions']) assert.deepEqual(after[key], before[key]);
  }
}
const resized = project.objects.map(o => o.role !== 'prop' ? o : { ...o, size: o.size.map(v => v * 1.1), pos: [o.pos[0], o.size[1] * 1.1 / 2, o.pos[2]] });
for (const saved of versions(resized)) for (const before of resized.filter(o => o.role === 'prop')) {
  const after = saved.find(o => o.id === before.id);
  for (const key of ['size', 'pos', 'rot', 'modelDimensions']) assert.deepEqual(after[key], before[key]);
}
const report = JSON.parse(await readFile('output/requested-town/claude-originals/report.json', 'utf8'));
assert.equal(report.passed, true);
await copyFile('output/requested-town/claude-originals/project.json', `${work}/generated.project.json`);
await writeFile(`${work}/generation-check.json`, JSON.stringify({ passed: true, manuallyEditedProject: false, models: [66, 67, 68],
  savedFormats: 5, userResizePreserved: true, source: 'output/requested-town/claude-originals', liveCalls: report.liveCalls,
  limitations: ['全体外接箱の衝突。屋台内部や庇の下の歩行は保証しない。', '噴水は水流なしの外観モデル。', '実AIでの選択・配置の確認であり、全テーマの景観品質は保証しない。'] }, null, 2));
console.log('PASS: real AI selected prop/66–68; model identity, dimensions, pose, materials and user resize survive five saved forms; placement/navigation checks passed.');
