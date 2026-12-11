import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateFaithfulStage } from '../src/core/generationFidelity.js';
import { inspectDirectGenerationDraft } from '../src/core/directGenerationValidation.js';
import { finishSparseComposition } from '../src/core/compositionFinishing.js';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { validateObjects } from '../src/core/rules.js';

const request = '手を動かす工房。通路を空けて作業できる場所。';
const bench = getModelDefault('prop', 115).size;
const box = (id, role, pos, size, variant = 1) => ({ id, name: id, role, type: 'box', variant, pos, size, rot: [0, 0, 0], material: 0 });
const objects = [box('floor', 'ground', [0, -.1, 0], [16, .2, 14]), box('way', 'corridor', [0, -.04, 0], [2, .1, 12]),
  { ...box('bench', 'prop', [-4, bench[1] / 2, 0], bench, 115), name: '万力付きの作業台' }];
const brief = { requirements: [], designGoals: [], imageObservations: [], unsupported: [], spatialStrategy: '通路を残す' };
const selection = (x, z, extra = {}) => ({ modelKey: 'prop/130', anchorId: 'bench', supportId: 'floor', purpose: '作業台の脇に工具を収納', x, z, yaw: 0, ...extra });
const options = extra => ({ objects: validateObjects(objects), request, theme: '', mode: 'free', hasImage: false, brief, signal: new AbortController().signal,
  normalize: validateObjects, onStatus: () => {}, validate: () => true, ...extra });

test('the generation path finishes a thin workshop with checked additions and preserves every prior object', async () => {
  const run = requestFinish => generateFaithfulStage({ ...options(), requestFinish, basePrompt: '実寸で配置',
    validateStage: (draft, raw) => inspectDirectGenerationDraft(draft, 'free', raw),
    requestBrief: async () => brief,
    requestDraft: async () => ({ objects, design_rationale: { overall_intent: '作業する工房', key_decisions: [], tradeoffs: [] } }),
    requestReview: async () => ({ checks: [], omissions: [], compositionChecks: [] }),
  });
  const base = await run(undefined);
  let calls = 0;
  const final = await run(async () => {
    calls++;
    return { additions: [selection(-4, 2), selection(-.4, 0), selection(-9, 0), selection(-4, -2, { modelKey: 'wall/1' })] };
  });
  // A second round is asked for while the use is still thin; its repeated proposals overlap what is placed and add nothing.
  assert.equal(calls, 2);
  assert.equal(final.objects.length, base.objects.length + 1);
  assert.deepEqual(final.objects.slice(0, base.objects.length), base.objects);
  assert.deepEqual(final.objects.at(-1).pos.filter((_, i) => i !== 1), [-4, 2]);
  assert.equal(final.design_rationale.generation_finish.status, 'applied');
  assert.equal(final.design_rationale.generation_review_layout.scope, 'before-composition-finish');
});

test('limits and provider failure preserve the usable base and cancellation remains cancellable', async () => {
  for (const request of ['工房。作業台を2 台。', '工房。作業台を二台。', 'ミニマルな工房。', '工房。小物は不要。']) {
    const opts = options({ request, requestFinish: async () => assert.fail('a limited request must not ask for additions') });
    assert.equal((await finishSparseComposition(opts)).objects, opts.objects);
  }
  const opts = options({ requestFinish: async () => { throw Object.assign(new Error('unavailable'), { status: 503 }); } });
  const result = await finishSparseComposition(opts);
  assert.equal(result.objects, opts.objects);
  assert.equal(result.status, 'unavailable');
  const controller = new AbortController();
  await assert.rejects(finishSparseComposition({ ...opts, signal: controller.signal, requestFinish: async () => {
    controller.abort(new Error('cancelled'));
  } }), /cancelled/);
});
