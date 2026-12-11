import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { generateFaithfulStage } from '../src/core/generationFidelity.js';
import { createPairedStageDesigner } from '../src/core/pairedStageDesign.js';
import { inspectDraft } from '../src/core/generationQuality.js';
import { validateObjects } from '../src/core/rules.js';
import { firstJsonArray } from './helpers/firstJsonArray.mjs';

// Two real generations in the arena mode (the editor's former default) that stopped before any stage was built:
// the reader repeated the mode's own cover/spawn/tower minimums as if the user had asked for them, the mode refused the
// river and rock the app itself builds, and a tower guessed 1.35 m above a hill was not seated. Replayed, no AI called.
for (const [file, label] of [['arena_reading.json', 'reading of mode minimums'], ['arena_tower.json', 'unseated tower']]) {
  test(`recorded arena generation (${label}) is built on its first design`, async () => {
    const run = JSON.parse(await readFile(new URL(`./fixtures/recorded-mode-runs/${file}`, import.meta.url), 'utf8'));
    const designs = run.calls.filter(c => c.step === '設計').map(c => c.result);
    let repairs = 0, reviewed = false;
    const paired = createPairedStageDesigner({ basePrompt: '', requestDesign: async () => designs.shift(), requestRepair: async () => { repairs++; throw new Error('repair requested'); } });
    const result = await generateFaithfulStage({ request: run.request, theme: '', mode: 'combat', hasImage: false, signal: new AbortController().signal, basePrompt: '',
      normalize: validateObjects, validateStage: (draft, raw) => inspectDraft(draft, 'combat', { includeCollisions: false, includeNavigation: !raw }),
      requestBrief: paired.requestBrief, requestDraft: paired.requestDraft,
      requestReview: async prompt => { reviewed = true; const goals = firstJsonArray(prompt); return { checks: goals.map((_, index) => ({ index, passed: true, objectIds: ['__generated_terrain'], detail: '再生用' })), omissions: [] }; } });
    assert.equal(repairs, 0);
    assert.ok(reviewed);
    assert.ok(result.objects.some(o => o.role === 'water') && result.objects.some(o => o.role === 'bridge'));
    assert.ok(!result.brief.requirements.some(r => ['cover', 'spawn', 'tower'].includes(r.role)), 'mode minimums are not read as the user\'s conditions');
  });
}
