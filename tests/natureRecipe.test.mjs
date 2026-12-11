import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildNature, canonicalNaturePlan, DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { NATURE_PALETTES } from '../src/core/naturePalettes.js';
import { createNatureWorkspace } from '../src/core/natureWorkspace.js';
import { createEmptyLogs, createSampleProject } from '../src/core/sampleProjects.js';
import { STARTER_SCENES } from '../src/core/starterScenes.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('palette changes retain geometry and routes, and all four colors survive JSON and draft recovery', () => {
  const geometry = objects => objects.map(({ color, color2, ...object }) => {
    void color; void color2;
    return object;
  });
  const original = buildNature(DEFAULT_NATURE_PLAN);
  for (const { colors } of NATURE_PALETTES) {
    const plan = { ...DEFAULT_NATURE_PLAN, ...colors };
    const stage = buildNature(plan);
    assert.deepEqual(geometry(stage.objects), geometry(original.objects));
    const project = { objects: stage.objects, logs: createEmptyLogs(), metadata: { game_mode: 'free', nature_plan: canonicalNaturePlan(plan) } };
    const file = JSON.parse(JSON.stringify(project));
    const imported = validateProjectImport(file, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG);
    assert.deepEqual(imported.objects, stage.objects);
    const editor = { inputText: '', dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: true };
    const restored = validateDraft({ id: 'palette', savedAt: new Date().toISOString(), ...createDraftSnapshot(project, editor) });
    for (const [key, color] of Object.entries(colors)) assert.equal(restored.project.metadata.nature_plan[key], color);
    assert.equal(stage.objects.find(o => o.role === 'water').color, colors.waterColor);
    assert.equal(stage.objects.find(o => o.role === 'landform').color2, colors.rockColor);
    if (colors.groundColor !== DEFAULT_NATURE_PLAN.groundColor) assert.notEqual(stage.objects.find(o => o.role === 'landform').color, original.objects.find(o => o.role === 'landform').color);
  }
});

test('the saved recipe preserves all generation choices while excluding unrelated response and credential fields', () => {
  const input = { ...DEFAULT_NATURE_PLAN, width: 54.5, depth: 67, rise: 1.8, channelWidth: 7.5, terrainSeed: 314,
    terraceLayout: 'middle-wide', waterEnabled: false, groundColor: '#779955', apiKey: 'do-not-save', image: 'do-not-save', mode: 'free' };
  const recipe = canonicalNaturePlan(input);
  assert.deepEqual(Object.keys(recipe).sort(), Object.keys(DEFAULT_NATURE_PLAN).sort());
  for (const key of Object.keys(DEFAULT_NATURE_PLAN)) assert.equal(recipe[key], input[key]);
  assert.equal(JSON.stringify(recipe).includes('do-not-save'), false);
  const old = { ...input }; delete old.terraceLayout;
  assert.equal(canonicalNaturePlan(old).terraceLayout, 'balanced');
});

test('JSON import and autosave recovery retain the recipe and hand edits without rebuilding the scene', () => {
  const input = { ...DEFAULT_NATURE_PLAN, terraceLayout: 'middle-wide', depth: 80, rise: 3, terrainSeed: 314, waterEnabled: false, density: 'dense' };
  const workspace = createNatureWorkspace(input);
  const tree = workspace.project.objects.find(o => o.role === 'tree');
  tree.pos[0] += 0.15;
  const original = structuredClone(workspace.project.objects);
  const file = JSON.parse(JSON.stringify(workspace.project));
  assert.deepEqual(validateProjectImport(file, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, original);
  assert.deepEqual(file.metadata.nature_plan, canonicalNaturePlan(input));
  workspace.project.metadata.nature_plan.extraCredential = 'do-not-save';
  const snapshot = createDraftSnapshot(workspace.project, workspace.editor);
  assert.equal(JSON.stringify(snapshot).includes('do-not-save'), false);
  const restored = validateDraft(JSON.parse(JSON.stringify({ id: 'recipe', savedAt: new Date().toISOString(), ...snapshot })));
  assert.deepEqual(restored.project.metadata.nature_plan, canonicalNaturePlan(input));
  assert.deepEqual(restored.project.objects, original);
  const alternative = createNatureWorkspace(restored.project.metadata.nature_plan);
  assert.notDeepEqual(alternative.project.objects.find(o => o.id === tree.id).pos, tree.pos);
  assert.deepEqual(restored.project.objects, original);
});

test('natural samples carry their recipe; old scenes remain importable and malformed recipes fail before restoration', () => {
  const sample = createSampleProject(STARTER_SCENES.find(s => s.id === 'nature'));
  assert.deepEqual(sample.project.metadata.nature_plan, canonicalNaturePlan(DEFAULT_NATURE_PLAN));
  const old = structuredClone(sample); delete old.project.metadata.nature_plan;
  assert.deepEqual(validateProjectImport(old.project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, old.project.objects);
  const draft = { id: 'old-scene', savedAt: new Date().toISOString(), ...createDraftSnapshot(old.project, old.editor) };
  assert.equal(validateDraft(draft).project.metadata.nature_plan, undefined);
  for (const recipe of [null, {}, { ...DEFAULT_NATURE_PLAN, width: 300 }, { ...DEFAULT_NATURE_PLAN, terrainSeed: 0.5 }, { ...DEFAULT_NATURE_PLAN, terraceLayout: 'anything' }]) {
    const project = { ...old.project, metadata: { ...old.project.metadata, nature_plan: recipe } };
    assert.throws(() => validateProjectImport(project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG));
    assert.throws(() => validateDraft({ ...draft, project }));
  }
  for (const scene of STARTER_SCENES.filter(s => s.id !== 'nature')) assert.equal(createSampleProject(scene).project.metadata.nature_plan, undefined);
});
