// Audit actual, unedited AI outputs and their normal saved forms.
import assert from 'node:assert/strict';
import { readFile, writeFile, copyFile } from 'node:fs/promises';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { describeGeneratedComposition } from '../src/core/generatedComposition.js';
import { inspectNativeModelSelection } from '../src/core/modelLibrary.js';
import { inspectNativeModelPlacement } from '../src/core/nativeModelPlacement.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';

const cases = [['garden', 'composition-garden-verified'], ['studio', 'composition-studio-placements'], ['space', 'composition-space'], ['sparse', 'composition-sparse-verified'], ['counted', 'composition-counted-fixed']];
const reports = [];
for (const [id, run] of cases) {
  const directory = `output/requested-town/${run}`, project = JSON.parse(await readFile(`${directory}/project.json`, 'utf8'));
  const rationale = project.metadata.design_rationale, groups = rationale.composition_groups;
  assert.ok(Array.isArray(groups) && groups.length > 0); assert.ok(rationale.generation_composition);
  const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 5], showDummy: true, isPartialEdit: false });
  const restored = validateDraft({ id, savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) });
  assert.deepEqual(restored.project.metadata.design_rationale.composition_groups, groups);
  assert.deepEqual(restored.project.metadata.design_rationale.generation_composition, rationale.generation_composition);
  const forms = [project.objects, validateObjects(project.objects), validateObjects(JSON.parse(serializeSceneForAI(project.objects))),
    validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, restored.project.objects];
  for (const objects of forms) {
    assert.deepEqual(inspectNativeModelSelection(objects).issues, []);
    assert.deepEqual(inspectNativeModelPlacement(objects), []);
    assert.deepEqual(inspectGeneratedNavigation(objects).issues, []);
    for (const o of objects) {
      const before = project.objects.find(b => b.id === o.id);
      for (const key of ['role', 'variant', 'pos', 'size', 'rot', 'color', 'material', 'modelDimensions', 'modelGrounding']) assert.deepEqual(o[key], before[key], `${id}/${o.id}/${key}`);
    }
    const report = describeGeneratedComposition(objects, { groups });
    assert.ok(report.groups.every(group => group.missingIds.length === 0));
    assert.equal(report.passed, undefined, 'Composition measurements are not a beauty score');
  }
  if (id === 'garden') for (const variant of [67, 68, 54, 60, 3]) assert.ok(project.objects.some(o => o.role === 'prop' && o.variant === variant && !o.spatialAppearance));
  if (id === 'sparse') { assert.equal(project.objects.length, 2); assert.ok(project.objects.some(o => o.role === 'prop' && o.variant === 66)); }
  if (id === 'counted') { assert.equal(project.objects.length, 13); assert.equal(project.objects.filter(o => o.role === 'plant' && o.variant === 8).length, 12); }
  assert.ok(project.objects.every(o => o.placements === undefined), 'Saved projects contain ordinary expanded instances');
  const composition = describeGeneratedComposition(project.objects, { groups });
  const provider = JSON.parse(await readFile(`${directory}/report.json`, 'utf8')); assert.equal(provider.passed, true);
  await copyFile(`${directory}/project.json`, `output/composition/${id}.project.json`);
  reports.push({ id, run, objects: project.objects.length, savedFormats: forms.length, groups: groups.map(g => ({ label: g.label, objectIds: g.object_ids })), composition, liveCalls: provider.liveCalls });
}
const names = ['composition-garden', 'composition-studio', 'composition-space', 'composition-sparse', 'composition-garden-fixed',
  'composition-garden-clusters', 'composition-garden-placements', 'composition-studio-placements', 'composition-counted',
  'composition-counted-fixed', 'composition-garden-final', 'composition-sparse-final', 'composition-sparse-verified', 'composition-garden-verified'];
const runs = await Promise.all(names.map(async run => { const report = JSON.parse(await readFile(`output/requested-town/${run}/report.json`, 'utf8')); return { run, passed: report.passed, calls: report.liveCalls, ...(report.reusedDesign ? { reusedDesign: report.reusedDesign } : {}), ...(report.code ? { code: report.code } : {}) }; }));
const result = { passed: true, manuallyEditedProjects: false, templateSubstitution: false, liveCalls: runs.reduce((n, run) => n + run.calls, 0), runs, reports,
  limitations: ['配置・保存・要求のAI照合の検査。全経路の手動歩行、FPS、全テーマの美観を保証しない。', '用途のまとまりの説明や占有率だけでは見た目の合格としない。', 'モデル衝突は既存の外接箱等による近似。'] };
await writeFile('output/composition/verification.json', JSON.stringify(result, null, 2));
console.log(JSON.stringify({ passed: true, liveCalls: result.liveCalls, projects: reports.map(r => ({ id: r.id, objects: r.objects, groups: r.groups.length, savedFormats: r.savedFormats })) }));
