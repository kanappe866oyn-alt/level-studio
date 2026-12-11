// Deterministic (no AI call) check: the second set of originals survives placement, navigation and all saved forms.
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

const dims = JSON.parse(await readFile('src/data/model_dimensions.json', 'utf8'));
const project = JSON.parse(await readFile('output/claude-model-expansion/generated.project.json', 'utf8'));
const place = (id, name, variant, x, z, rot = 0) => { const { size } = dims[`/prop/${variant}.glb`];
  return { id, type: 'box', role: 'prop', variant, material: 0, customModelUrl: null, prefab_name: 'Prefab_Prop', pos: [x, size[1] / 2, z], size, rot: [0, rot, 0], color: null, name, modelDimensions: { path: `/prop/${variant}.glb`, size, defaultScale: 1 } }; };
const added = [place('lamp_west', 'Street Lamp', 69, -7.5, -6), place('lamp_east', 'Street Lamp', 69, 7.5, -6), place('market_goods', 'Market Goods', 70, 3.2, -4.6), place('well', 'Stone Well', 71, 6.5, 4.5)];
const objects = [...project.objects, ...added];
const p = { ...project, objects }, snapshot = createDraftSnapshot(p, { inputText: '', dummyPos: [0, 0, 5], showDummy: true, isPartialEdit: false });
const forms = [objects, validateObjects(objects), validateObjects(JSON.parse(serializeSceneForAI(objects))),
  validateProjectImport(p, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects,
  validateDraft({ id: 'batch2', savedAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(snapshot)) }).project.objects];
for (const saved of forms) {
  assert.deepEqual(inspectNativeModelSelection(saved).issues, []); assert.deepEqual(inspectNativeModelPlacement(saved), []);
  assert.deepEqual(inspectGeneratedNavigation(saved).issues, []);
  for (const before of added) {
    const after = saved.find(o => o.id === before.id);
    assert.ok(after && !after.surface && !after.spatialAppearance);
    for (const key of ['role', 'variant', 'size', 'pos', 'rot', 'color', 'material', 'modelDimensions']) assert.deepEqual(after[key], before[key], `${before.id}.${key}`);
  }
}
await writeFile('output/claude-model-expansion/batch2/placement-check.json', JSON.stringify({ passed: true, aiCall: false, models: [69, 70, 71], savedFormats: forms.length, added: added.map(o => o.id) }, null, 2));
await writeFile('output/claude-model-expansion/batch2/placed.project.json', JSON.stringify(p, null, 2));
console.log('PASS: prop/69-71 placement, navigation and', forms.length, 'saved forms (no AI call).');
