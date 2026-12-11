// Real AI projects (output/requested-town/batch2-*) must keep prop/69-71 through placement, navigation and five saved forms.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { validateObjects } from '../src/core/rules.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { serializeSceneForAI } from '../src/core/sceneSerialization.js';
import { inspectNativeModelSelection } from '../src/core/modelLibrary.js';
import { inspectNativeModelPlacement } from '../src/core/nativeModelPlacement.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';

const runs = [{ run: 'batch2-live2', expect: [70, 71] }, { run: 'batch2-lamp', expect: [69, 69, 71] }];
const summary = [];
for (const { run, expect } of runs) {
  const project = JSON.parse(await readFile(`output/requested-town/${run}/project.json`, 'utf8'));
  const report = JSON.parse(await readFile(`output/requested-town/${run}/report.json`, 'utf8'));
  assert.equal(report.passed, true);
  const used = project.objects.filter(o => o.role === 'prop' && o.variant >= 69).map(o => o.variant).sort();
  assert.deepEqual(used, expect);
  const snapshot = createDraftSnapshot(project, { inputText: '', dummyPos: [0, 0, 5], showDummy: true, isPartialEdit: false });
  const forms = [project.objects, validateObjects(project.objects), validateObjects(JSON.parse(serializeSceneForAI(project.objects))),
    validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects,
    validateDraft({ id: run, savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) }).project.objects];
  for (const saved of forms) {
    assert.deepEqual(inspectNativeModelSelection(saved).issues, []); assert.deepEqual(inspectNativeModelPlacement(saved), []);
    assert.deepEqual(inspectGeneratedNavigation(saved).issues, []);
    for (const before of project.objects.filter(o => o.role === 'prop')) {
      const after = saved.find(o => o.id === before.id);
      assert.ok(after && !after.surface);
      for (const key of ['role', 'variant', 'size', 'pos', 'rot', 'color', 'material', 'modelDimensions']) assert.deepEqual(after[key], before[key], `${run} ${before.id}.${key}`);
    }
  }
  summary.push({ run, liveCalls: report.liveCalls, variants: used, savedFormats: forms.length });
}
await writeFile('output/claude-model-expansion/batch2/generation-check.json', JSON.stringify({ passed: true, manuallyEditedProject: false, runs: summary,
  notes: ['batch2-live2は街灯を既存のlight役割で選んだため、prop/69は使われていない（光源が必要な依頼では妥当）。', 'batch2-lampは収録モデルとして街灯を指名した依頼で、prop/69が2本選ばれた。', '全体外接箱の衝突で、井戸の屋根の下や荷の間の歩行は保証しない。'] }, null, 2));
console.log('PASS:', JSON.stringify(summary));
