import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import LIBRARY from '../src/data/model_library.json' with { type: 'json' };
import ASSETS from '../src/assets.json' with { type: 'json' };
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { inspectNativeModelSelection } from '../src/core/modelLibrary.js';
import { inspectNativeModelPlacement } from '../src/core/nativeModelPlacement.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';

const root = 'output/native-models', reports = [];
await mkdir(`${root}/exports`, { recursive: true });
for (const [id, run] of [['lounge', 'native-lounge-final'], ['workshop', 'native-workshop-verified']]) {
  const source = `output/requested-town/${run}`, project = JSON.parse(await readFile(`${source}/project.json`, 'utf8'));
  const objects = project.objects, snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 5], showDummy: true, isPartialEdit: false });
  const restored = validateDraft({ id, savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
  const versions = [objects, validateObjects(objects), validateObjects(JSON.parse(serializeSceneForAI(objects))), validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, restored.project.objects];
  for (const saved of versions) {
    assert.deepEqual(inspectNativeModelSelection(saved).issues, []); assert.deepEqual(inspectNativeModelPlacement(saved), []); assert.deepEqual(inspectGeneratedNavigation(saved).issues, []);
    for (const o of saved) {
      const before = objects.find(p => p.id === o.id);
      for (const key of ['variant', 'size', 'pos', 'rot', 'color', 'modelDimensions', 'modelGrounding']) assert.deepEqual(o[key], before[key]);
    }
  }
  const models = objects.filter(o => o.role === 'prop');
  assert.ok(models.length >= 7 && models.every(o => LIBRARY[`prop/${o.variant}`] && !o.spatialAppearance && o.modelDimensions?.path === `/prop/${o.variant}.glb`));
  if (id === 'lounge') assert.equal(models.filter(o => o.modelGrounding).length, 3);
  await copyFile(`${source}/project.json`, `${root}/${id}.project.json`);
  reports.push({ id, source, objects: objects.length, savedFormats: versions.length, models: models.map(o => ({ id: o.id, model: LIBRARY[`prop/${o.variant}`].label, variant: o.variant, ...(o.modelGrounding ? { support: o.modelGrounding.surfaceId } : {}) })) });
}
const runs = ['native-lounge', 'native-lounge-retry', 'native-lounge-verified', 'native-lounge-final', 'native-workshop', 'native-workshop-verified'];
const providerRuns = await Promise.all(runs.map(async run => { const r = JSON.parse(await readFile(`output/requested-town/${run}/report.json`, 'utf8')); return { run, passedThen: r.passed, calls: r.liveCalls, ...(r.reusedDesign ? { reusedDesign: r.reusedDesign } : {}), ...(r.code ? { code: r.code } : {}) }; }));
const result = { passed: true, registeredModels: Object.keys(LIBRARY).length, reports, providerRuns, liveCalls: providerRuns.reduce((n, r) => n + r.calls, 0),
  notes: ['元の実AIの配置を手で編集せず使用。モデルの追加だけではなく実生成での選択・接地・保存を確認。', '既存の2つのpropモデルは番号を維持。新しいモデルは3〜50。', '机上配置はGLBから抽出した天板の三角形で判定。歩行時の家具・機械の衝突は外接箱による近似。'] };
await writeFile(`${root}/verification.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify({ passed: true, registeredModels: result.registeredModels, projects: reports.map(r => ({ id: r.id, objects: r.objects, models: r.models.length })), liveCalls: result.liveCalls }));
