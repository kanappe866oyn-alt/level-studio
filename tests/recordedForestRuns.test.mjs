import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { generateFaithfulStage } from '../src/core/generationFidelity.js';
import { createPairedStageDesigner } from '../src/core/pairedStageDesign.js';
import { inspectDraft } from '../src/core/generationQuality.js';
import { validateObjects } from '../src/core/rules.js';
import { analyzeWalkability } from '../src/core/walkability.js';
import { inspectGeneratedNavigation } from '../src/core/generatedStageInspection.js';
import { footprintContains } from '../src/core/spatialGeometry.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { moveNatureOutOfRivers } from '../src/core/generationAssembly.js';

// A real text-only generation from 2026-10-29 ("森の中に川と橋がある自然のステージ", gemini-3.5-flash-lite) that the app
// delivered as a bare meadow: the decoration measured the diagonal river by its bounding box and refused every tree, two of
// the model's own trees stood in the river, and the bridge was a plain slab. Replayed with the app's own checks; no AI is called.
const validateStage = (draft, raw) => {
  const issues = inspectDraft(draft, 'free', { includeCollisions: false, includeNavigation: !raw });
  if (!raw && !issues.length && draft.some(o => o.role === 'spawn') && draft.some(o => ['goal', 'checkpoint', 'exit', 'objective'].includes(o.role))) issues.push(...analyzeWalkability(draft).issues);
  return issues;
};

async function replay() {
  const run = JSON.parse(await readFile(new URL('./fixtures/recorded-forest-runs/forest_river.json', import.meta.url), 'utf8'));
  const take = step => run.calls.filter(c => c.step === step).map(c => c.result);
  const designs = take('設計'), repairs = take('修復'), reviews = take('レビュー');
  const paired = createPairedStageDesigner({ basePrompt: '', requestDesign: async () => designs.shift(), requestRepair: async () => repairs.shift() });
  return generateFaithfulStage({ request: run.request, theme: '', mode: 'free', hasImage: false, signal: new AbortController().signal, basePrompt: '',
    normalize: validateObjects, validateStage, requestBrief: paired.requestBrief, requestDraft: paired.requestDraft, requestReview: async () => reviews.shift() });
}

test('a requested forest is grown densely, in green trees, around the winding river', async () => {
  const result = await replay();
  const dressing = result.design_rationale.terrain_dressing;
  assert.equal(dressing.forest, true);
  assert.ok(!dressing.withheld, dressing.reason);
  const trees = result.objects.filter(o => o.role === 'tree'), ground = result.objects.find(o => o.role === 'ground');
  // Canopies cover at least a quarter of the ground (the open meadow it replaced had a handful of trees).
  const cover = trees.reduce((sum, o) => sum + o.size[0] * o.size[2], 0) / (ground.size[0] * ground.size[2]);
  assert.ok(trees.length >= 80 && cover >= 0.25, `trees: ${trees.length}, canopy cover ${cover.toFixed(2)}`);
  assert.ok(result.objects.filter(o => o.role === 'plant').length >= 60);
  // Only leafy broadleaves, birch and pines: no red (6, 8) foliage, dead birches (9, 10) or mushrooms (11, 12) in a wood.
  assert.deepEqual(trees.filter(o => /^dress/.test(o.id) && ![1, 2, 3, 4, 5].includes(o.variant)).map(o => o.id), []);
  const river = result.objects.find(o => o.role === 'water');
  assert.deepEqual(result.objects.filter(o => ['tree', 'plant', 'rock'].includes(o.role) && footprintContains(river, o.pos[0], o.pos[2])).map(o => o.id), []);
  assert.deepEqual(inspectGeneratedNavigation(result.objects).issues, []);
});

test('the straight river winds, a trail leads through the bridge, the banks have stones and bushes, and the bridge is wooden', async () => {
  const result = await replay();
  const changes = result.design_rationale.generation_assembly.changes;
  assert.ok(changes.some(c => c.kind === 'riverMeandered'));
  assert.ok(changes.some(c => c.kind === 'bridgeTrailAdded' && c.bridge === 'br1'));
  const river = result.objects.find(o => o.role === 'water');
  assert.ok(river.riverProfile.sections.length > 8, 'drawn as a smooth curve');
  // The bridge still spans the river after it was bent.
  assert.ok(footprintContains(river, 0, 0));
  const banks = result.design_rationale.terrain_dressing.riverbank;
  assert.ok(banks.rocks >= 8 && banks.plants >= 8, JSON.stringify(banks));
  // Stones are grey, not the near-white model or the catalogue's near-black default.
  for (const rock of result.objects.filter(o => o.role === 'rock')) assert.ok(['#8e8a80', '#7d8274'].includes(rock.color), `${rock.id} ${rock.color}`);
  const bridge = result.objects.find(o => o.id === 'br1');
  assert.equal(bridge.bridgeStyle, 'wood');
  const rails = result.objects.filter(o => o.id.startsWith('br1_rail_'));
  assert.equal(rails.length, 2);
  // The fence model repeats along its own x axis: the rail is long in x and turned to follow the deck (which runs along z).
  for (const rail of rails) { assert.ok(rail.size[0] > 8 && rail.size[2] < 0.5); assert.ok(Math.abs(rail.rot[1] - Math.PI / 2) < 1e-3); }
  // The wooden deck survives the editor's autosave.
  const draft = { id: 'd', savedAt: new Date(0).toISOString(), ...createDraftSnapshot({ metadata: { game_mode: 'free' }, objects: result.objects, logs: { participantId: 'User_01', aiGenerateCount: 1, manualEditCount: 0, undoCount: 0, redoCount: 0, generationTimes: [], promptHistory: [] } }, { inputText: '', dummyPos: [0, 0, 0], showDummy: false, isPartialEdit: false }) };
  assert.equal(validateDraft(draft).project.objects.find(o => o.id === 'br1').bridgeStyle, 'wood');
});

test('a tree, bush or rock standing in a river is moved to the nearest dry bank and seated on the ground', () => {
  const ground = { id: 'g', role: 'ground', type: 'box', pos: [0, -0.5, 0], size: [40, 1, 40], rot: [0, 0, 0] };
  const river = { id: 'w', role: 'water', type: 'box', pos: [0, -0.2, 0], size: [6, 0.4, 40], rot: [0, 0, 0] };
  const tree = { id: 't', role: 'tree', type: 'box', pos: [0.5, 2, 5], size: [3, 4, 3], rot: [0, 0, 0] };
  const away = { id: 'k', role: 'rock', type: 'box', pos: [12, 0.5, 0], size: [1, 1, 1], rot: [0, 0, 0] };
  const { objects, changes } = moveNatureOutOfRivers([ground, river, tree, away]);
  const moved = objects.find(o => o.id === 't');
  assert.ok(!footprintContains(river, moved.pos[0], moved.pos[2]) && Math.abs(moved.pos[0]) > 3);
  assert.equal(moved.pos[1], 2);
  assert.deepEqual(objects.find(o => o.id === 'k'), away);
  assert.equal(changes.length, 1);
  // Placed by the request relative to another object: left where it is.
  assert.equal(moveNatureOutOfRivers([ground, river, tree], { requirements: [{ kind: 'leftOf', role: 'tree', targetRole: 'rock' }] }).changes.length, 0);
});
