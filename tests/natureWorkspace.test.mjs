import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNatureWorkspace } from '../src/core/natureWorkspace.js';
import { DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createSpatialWorld } from '../src/core/spatialGeometry.js';
import ASSETS from '../src/assets.json' with { type: 'json' };

test('local nature construction returns a restorable workspace without counting an AI request, with a safe play start', () => {
  for (const [mode, waterEnabled, terraceLayout] of [['free', true, 'middle-wide'], ['free', false, 'lower-wide'], ['platforming', true, 'upper-wide']]) {
    const plan = { ...DEFAULT_NATURE_PLAN, width: 48, depth: 64, rise: 3, terrainSeed: 812, mode, waterEnabled, terraceLayout };
    const before = structuredClone(plan);
    const workspace = createNatureWorkspace(plan, mode, 'Test_02');
    assert.deepEqual(plan, before);
    assert.equal(workspace.project.logs.participantId, 'Test_02');
    assert.equal(workspace.project.logs.aiGenerateCount, 0);
    assert.equal(workspace.project.logs.manualEditCount, 0);
    assert.deepEqual(workspace.project.logs.promptHistory, []);
    assert.equal(workspace.project.metadata.generator, 'procedural-nature');
    assert.equal(workspace.project.metadata.game_mode, mode);
    assert.equal(workspace.project.objects.some(o => o.role === 'water'), waterEnabled);
    assert.equal(workspace.project.objects.some(o => o.role === 'landmark'), mode === 'free');
    const [x, y, z] = workspace.editor.dummyPos, world = createSpatialWorld(workspace.project.objects);
    assert.ok(Math.abs(world.floor(x, z, y) - y) < 1e-6);
    assert.equal(world.blocked(x, z, y), false);
    assert.equal(world.dangerous(x, z, y), false);
    assert.equal(workspace.editor.inputText, '');
    assert.deepEqual(validateProjectImport(workspace.project, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG).objects, workspace.project.objects);
    const draft = validateDraft({ id: 'local-nature', savedAt: new Date().toISOString(), ...createDraftSnapshot(workspace.project, workspace.editor) });
    assert.deepEqual(draft.project, workspace.project);
    assert.deepEqual(draft.editor, workspace.editor);
  }
});

test('bad settings cannot produce a replacement workspace, and constructing a new scene leaves the earlier scene untouched', () => {
  const original = createNatureWorkspace(DEFAULT_NATURE_PLAN), before = structuredClone(original);
  for (const change of [{ width: 47 }, { terraceLayout: 'random' }, { terrainSeed: 1.5 }, { terrainSeed: '' }]) {
    assert.throws(() => createNatureWorkspace({ ...DEFAULT_NATURE_PLAN, ...change }));
  }
  assert.throws(() => createNatureWorkspace(DEFAULT_NATURE_PLAN, 'combat'));
  const next = createNatureWorkspace({ ...DEFAULT_NATURE_PLAN, terraceLayout: 'middle-wide' });
  assert.notDeepEqual(next.project.objects, original.project.objects);
  assert.deepEqual(original, before);
});
