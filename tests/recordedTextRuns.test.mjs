import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { generateFaithfulStage } from '../src/core/generationFidelity.js';
import { createPairedStageDesigner } from '../src/core/pairedStageDesign.js';
import { inspectDraft } from '../src/core/generationQuality.js';
import { validateObjects } from '../src/core/rules.js';
import { analyzeWalkability } from '../src/core/walkability.js';
import { validateProjectImport } from '../src/core/projectImport.js';
import ASSETS from '../src/assets.json' with { type: 'json' };
import { firstJsonArray } from './helpers/firstJsonArray.mjs';

// Four real text-only generations from the 2026-10-27 check (gemini-3.5-flash-lite, the same request each time).
// Each failed in the app before the shared assembly was fixed: a review 503 turned into a stage repair, generated terrace
// floors echoed back to the model and built twice, a building across two terrace levels, a building and a plateau in the
// river, a south plaza never drawn, a bridge deck left a ledge above its banks, a plaza slab named on the sunken ground box,
// ground_size [w,h,d] that could not be reopened. Replayed here with the app's own checks; no AI is called.
const validateStage = (draft, raw) => {
  const issues = inspectDraft(draft, 'free', { includeCollisions: false, includeNavigation: !raw });
  if (!raw && !issues.length && draft.some(o => o.role === 'spawn') && draft.some(o => ['goal', 'checkpoint', 'exit', 'objective'].includes(o.role) || (o.role === 'spawn' && draft.filter(q => q.role === 'spawn').length > 1))) {
    const navigation = analyzeWalkability(draft);
    issues.push(...navigation.issues);
    if (navigation.status !== 'checked') issues.push('歩行経路を検証できる範囲へ調整してください。');
  }
  return [...new Set(issues)];
};

async function replay(file) {
  const run = JSON.parse(await readFile(new URL(`./fixtures/recorded-text-runs/${file}`, import.meta.url), 'utf8'));
  const designs = run.calls.filter(c => c.step === '設計').map(c => c.result), repairs = run.calls.filter(c => c.step === '修復').map(c => c.result);
  const repairPrompts = [];
  const paired = createPairedStageDesigner({ basePrompt: '',
    requestDesign: async () => designs.shift(),
    requestRepair: async prompt => { repairPrompts.push(prompt); if (!repairs.length) throw new Error('NO_RECORDED_REPAIR'); return repairs.shift(); } });
  // Every goal is passed so the replay can reach delivery; this tests the assembly, not the model's review.
  const requestReview = async prompt => {
    const goals = firstJsonArray(prompt);
    return { checks: goals.map((_, index) => ({ index, passed: true, objectIds: ['__generated_terrain'], detail: '再生用' })), omissions: [] };
  };
  const result = await generateFaithfulStage({ request: run.request, theme: '', mode: 'free', hasImage: false, signal: new AbortController().signal, basePrompt: '',
    normalize: validateObjects, validateStage, requestBrief: paired.requestBrief, requestDraft: paired.requestDraft, requestReview });
  return { result, repairPrompts };
}

for (const [file, repairsNeeded] of [['text_run1.json', 2], ['text_run2.json', 1], ['text_run3.json', 0], ['text_run4.json', 0], ['text_run6_v040.json', 0], ['text_run7_v040.json', 0]]) {
  test(`recorded text-only generation ${file} is assembled into a walkable stage`, async () => {
    const { result, repairPrompts } = await replay(file);
    assert.equal(repairPrompts.length, repairsNeeded);
    // The model is shown only what it designed: no floors, stairs or water built from its terraces and rivers.
    for (const prompt of repairPrompts) assert.doesNotMatch(prompt.slice(prompt.indexOf('【前回の配置を修正】')), /terrace_\d+_(floor|stairs)|"from":"terrace"/);
    const roles = result.objects.reduce((n, o) => ({ ...n, [o.role]: (n[o.role] || 0) + 1 }), {});
    assert.equal(roles.building, 2);
    assert.equal(roles.bridge, 1);
    assert.ok(roles.water >= 1 && roles.climb >= 2);
    assert.equal(result.design_rationale.generation_navigation.issues.length, 0);
    // No building stands in the river or on a terrace stair.
    const river = result.objects.find(o => o.role === 'water');
    for (const b of result.objects.filter(o => o.role === 'building')) assert.ok(Math.abs(b.pos[0] - river.pos[0]) > river.size[0] / 2 + b.size[0] / 2 - 0.01, `${b.id} stands over the river`);
    // The south entrance plaza exists as flat ground.
    assert.ok(result.design_rationale.terrain_compilation.source.pads.some(p => p.z > 0 && p.width >= 4 && p.depth >= 4));
    // A generated stage saved as a project opens again.
    assert.deepEqual(result.design_rationale.ground_size, [60, 60]);
    assert.doesNotThrow(() => validateProjectImport({ metadata: { game_mode: 'free', design_rationale: result.design_rationale }, objects: result.objects }, ASSETS.SEMANTIC_PREFABS, ASSETS.MODE_CONFIG));
  });
}

test('a provider failure during the review is passed up, not turned into a stage repair', async () => {
  const run = JSON.parse(await readFile(new URL('./fixtures/recorded-text-runs/text_run3.json', import.meta.url), 'utf8'));
  const design = run.calls[0].result;
  let repairs = 0;
  const paired = createPairedStageDesigner({ basePrompt: '', requestDesign: async () => structuredClone(design), requestRepair: async () => { repairs++; return structuredClone(design.stage); } });
  const unavailable = Object.assign(new Error('[503 ] This model is currently experiencing high demand.'), { status: 503 });
  await assert.rejects(generateFaithfulStage({ request: run.request, theme: '', mode: 'free', hasImage: false, signal: new AbortController().signal, basePrompt: '',
    normalize: validateObjects, validateStage, requestBrief: paired.requestBrief, requestDraft: paired.requestDraft, requestReview: async () => { throw unavailable; } }), error => error === unavailable);
  assert.equal(repairs, 0);
});
