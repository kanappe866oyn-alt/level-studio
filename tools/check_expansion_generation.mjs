import { readFile, writeFile, copyFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import ASSETS from '../src/assets.json' with { type: 'json' };
import LIBRARY from '../src/data/model_library.json' with { type: 'json' };
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { inspectNativeModelSelection } from '../src/core/modelLibrary.js';
import { inspectNativeModelPlacement } from '../src/core/nativeModelPlacement.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';

const cases = [
  ['camp', 'expansion-camp', ['prop/51', 'prop/52', 'prop/53', 'prop/54', 'tree/13', 'tree/14', 'plant/7', 'plant/10']],
  ['suburban', 'expansion-suburban-fence', ['building/7', 'building/8', 'building/10', 'prop/58', 'prop/60', 'plant/8', 'tree/13']],
  ['space', 'expansion-space-reading', ['prop/61', 'prop/62', 'prop/63', 'prop/64', 'prop/65', 'vehicle/3', 'rock/7']],
];
const projects = [];
for (const [id, run, requiredModels] of cases) {
  const directory = `output/requested-town/${run}`, project = JSON.parse(await readFile(`${directory}/project.json`, 'utf8'));
  const objects = project.objects, snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: false });
  const draft = validateDraft({ id, savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
  const versions = [objects, validateObjects(objects), validateObjects(JSON.parse(serializeSceneForAI(objects))), validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, draft.project.objects];
  for (const saved of versions) {
    assert.deepEqual(inspectNativeModelSelection(saved).issues, []);
    assert.deepEqual(inspectNativeModelPlacement(saved), []);
    assert.deepEqual(inspectGeneratedNavigation(saved).issues, []);
    const keys = new Set(saved.filter(o => !o.spatialAppearance && !o.surface && !o.customModelUrl).map(o => `${o.role}/${o.variant}`));
    for (const key of requiredModels) assert.ok(keys.has(key), `${id}: missing native ${key}`);
    for (const o of saved) {
      const before = objects.find(p => p.id === o.id);
      for (const key of ['role', 'variant', 'size', 'pos', 'rot', 'color', 'material', 'modelDimensions', 'modelGrounding']) assert.deepEqual(o[key], before[key], `${id}/${o.id}/${key}`);
    }
  }
  await copyFile(`${directory}/project.json`, `output/model-expansion/${id}.project.json`);
  projects.push({ id, run, objects: objects.length, requiredModels, savedFormats: versions.length, nativeModelInstances: objects.filter(o => LIBRARY[`${o.role}/${o.variant}`]?.intakeKey && !o.spatialAppearance).length });
}
const providerRuns = [];
for (const run of ['expansion-camp', 'expansion-suburban', 'expansion-space', 'expansion-suburban-fixed', 'expansion-suburban-fence', 'expansion-space-reading']) {
  const report = JSON.parse(await readFile(`output/requested-town/${run}/report.json`, 'utf8'));
  providerRuns.push({ run, passedThen: report.passed, liveCalls: report.liveCalls, ...(report.reusedDesign ? { reusedDesign: report.reusedDesign } : {}), ...(report.code ? { code: report.code } : {}) });
}
const result = { passed: true, registeredModels: Object.keys(LIBRARY).length, addedModels: Object.values(LIBRARY).filter(m => m.intakeKey).length,
  projects, providerRuns, liveCalls: providerRuns.reduce((n, run) => n + run.liveCalls, 0), manuallyEditedProjects: false,
  limitations: ['建物5点は外観専用。正面・入口は未登録。', '小物・植生の歩行衝突は外接箱による近似。設備に操作機能はない。', 'モデルの追加や検査の合格は、全ての指示で景観の品質を保証するものではない。'] };
await writeFile('output/model-expansion/verification.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
