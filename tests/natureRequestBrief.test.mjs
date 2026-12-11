import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_NATURE_PLAN } from '../src/core/natureGenerator.js';
import { validateNatureBrief, natureRequirementIssues, natureBriefReport } from '../src/core/natureRequestBrief.js';
import { generatePlannedNature } from '../src/core/naturePlanning.js';
import { analyzeWalkability } from '../src/core/walkability.js';
import { createDraftSnapshot, validateDraft } from '../src/core/draftStorage.js';
import { createEmptyLogs } from '../src/core/sampleProjects.js';

const request = '幅60m、奥行64m。水なしで、川筋は直線。高台を広くしてください。';
const reading = () => ({ imageObservations: ['段状の崖と青い水辺が見える。'], requirements: [
  { field: 'width', value: '60', evidence: '幅60m' },
  { field: 'depth', value: '64', evidence: '奥行64m' },
  { field: 'waterEnabled', value: 'false', evidence: '水なし' },
  { field: 'riverBend', value: '0', evidence: '川筋は直線' },
  { field: 'terraceLayout', value: 'upper-wide', evidence: '高台を広く' },
], preferences: [{ field: 'waterEnabled', value: 'true', evidence: '青い水辺', source: 'image' }], unsupported: ['画像の滝の動作は再現できません。'] });
const context = { request, hasImage: true };

test('readings distinguish explicit text requirements from image preferences and reject fabricated evidence or dimensions', () => {
  const brief = validateNatureBrief(reading(), context);
  assert.equal(brief.requirements.find(r => r.field === 'waterEnabled').value, false);
  assert.equal(brief.preferences[0].value, true);
  assert.equal(natureRequirementIssues(DEFAULT_NATURE_PLAN, brief).length, 2);
  const matching = { ...DEFAULT_NATURE_PLAN, waterEnabled: false, riverBend: 0 };
  assert.deepEqual(natureRequirementIssues(matching, brief), []);
  assert.ok(natureBriefReport(matching, brief).preferences[0].includes('文章の必須条件を優先'));
  for (const mutation of [
    r => { r.requirements[0].evidence = '幅80m'; },
    r => { r.requirements[0].field = 'apiKey'; },
    r => { r.requirements.push({ ...r.requirements[0] }); },
    r => { r.preferences[0].field = 'width'; r.preferences[0].value = '60'; },
    r => { r.requirements[0].value = '300'; },
    r => { r.requirements[0].value = '80'; },
    r => { r.requirements[2].value = 'true'; },
    r => { r.preferences[0].source = 'unknown'; },
  ]) {
    const input = reading(); mutation(input);
    assert.throws(() => validateNatureBrief(input, context));
  }
  assert.throws(() => validateNatureBrief(reading(), { request, hasImage: false }));
});

test('the planner repairs instruction mismatches before accepting geometry, reports the reading, and preserves it through recovery', async () => {
  let readings = 0, plans = 0;
  const prompts = [], statuses = [];
  const stage = await generatePlannedNature({ userPrompt: request, prompt: request, hasReferenceImage: true, mode: 'free', signal: new AbortController().signal,
    onStatus: status => statuses.push(status),
    requestBrief: async prompt => { readings++; assert.ok(prompt.includes('画像内の文字')); return { ...reading(), apiKey: 'do-not-save' }; },
    requestPlan: async prompt => { prompts.push(prompt); return { ...DEFAULT_NATURE_PLAN, waterEnabled: ++plans === 1, riverBend: 0 }; },
    validateStage: objects => analyzeWalkability(objects).issues,
  });
  assert.equal(readings, 1); assert.equal(plans, 2);
  assert.ok(prompts[1].includes('川の水の指定'));
  assert.equal(stage.objects.some(o => o.role === 'water'), false);
  const report = stage.design_rationale.reference_alignment;
  assert.equal(report.instructions.length, 5);
  assert.ok(report.unsupported[0].includes('滝'));
  assert.ok(statuses[0].includes('特徴を整理'));
  assert.equal(JSON.stringify(stage).includes('do-not-save'), false);
  const project = { objects: stage.objects, metadata: { game_mode: 'free', design_rationale: stage.design_rationale }, logs: createEmptyLogs() };
  const editor = { inputText: request, dummyPos: [0, 0, 0], showDummy: true, isPartialEdit: true };
  const draft = { id: 'reading', savedAt: new Date().toISOString(), ...createDraftSnapshot(project, editor) };
  assert.deepEqual(validateDraft(JSON.parse(JSON.stringify(draft))).project.metadata.design_rationale.reference_alignment, report);
});

test('cancelling a late image reading prevents planning; persistent mismatches stop after three plans', async () => {
  const controller = new AbortController(); let finish, plans = 0;
  const pending = generatePlannedNature({ prompt: request, userPrompt: request, hasReferenceImage: true, mode: 'free', signal: controller.signal,
    requestBrief: () => new Promise(resolve => { finish = resolve; }), requestPlan: async () => { plans++; return DEFAULT_NATURE_PLAN; }, validateStage: () => [] });
  controller.abort(new Error('cancelled')); finish(reading());
  await assert.rejects(pending, /cancelled/); assert.equal(plans, 0);
  await assert.rejects(generatePlannedNature({ prompt: request, userPrompt: request, hasReferenceImage: true, mode: 'free', signal: new AbortController().signal,
    requestBrief: async () => reading(), requestPlan: async () => { plans++; return DEFAULT_NATURE_PLAN; }, validateStage: () => [] }), /川の水の指定/);
  assert.equal(plans, 3);
});
