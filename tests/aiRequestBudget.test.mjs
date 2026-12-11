import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAIRequestBudget } from '../src/core/aiRequestBudget.js';
import { shouldRetryAIError, explainAIError } from '../src/core/aiSettings.js';
import { generatePlannedStage } from '../src/core/plannedGeneration.js';

test('plan repairs and outer 503 retries share one three-request allowance', async () => {
  const budget = createAIRequestBudget(3), signal = new AbortController().signal;
  let calls = 0, accepted = false, stopped;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await generatePlannedStage({ prompt: '', mode: 'free', signal, label: '検証', assemblyMessage: '検証',
        requestPlan: () => budget.run(async () => {
          calls++;
          if (calls === 2) throw Object.assign(new Error('503'), { status: 503 });
          return { valid: false };
        }, signal),
        buildStage: plan => { if (!plan.valid) throw new Error('経路を修正してください'); return { objects: [] }; }, validateStage: () => [],
      });
      accepted = true;
    } catch (error) {
      if (shouldRetryAIError(error)) continue;
      stopped = error;
      break;
    }
  }
  assert.equal(calls, 3);
  assert.equal(accepted, false);
  assert.equal(stopped.code, 'AI_REQUEST_LIMIT');
  assert.equal(shouldRetryAIError(stopped), false);
  assert.match(explainAIError(stopped), /3回.*停止.*保持/);
});

test('429 is one failed request and cancellation consumes no request', async () => {
  const budget = createAIRequestBudget(3), controller = new AbortController();
  let calls = 0;
  await assert.rejects(budget.run(async () => { calls++; throw Object.assign(new Error('429'), { status: 429 }); }, controller.signal), e => !shouldRetryAIError(e));
  assert.equal(calls, 1);
  controller.abort();
  await assert.rejects(budget.run(() => { calls++; }, controller.signal), { name: 'AbortError' });
  assert.equal(calls, 1);
});

test('simultaneous calls reserve slots before awaiting; a new action has its own allowance', async () => {
  const budget = createAIRequestBudget(3), signal = new AbortController().signal;
  let calls = 0;
  const results = await Promise.allSettled(Array.from({ length: 5 }, () => budget.run(async () => { calls++; await Promise.resolve(); return 'ok'; }, signal)));
  assert.equal(calls, 3);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 3);
  assert.ok(results.filter(r => r.status === 'rejected').every(r => r.reason.code === 'AI_REQUEST_LIMIT'));
  assert.equal(await createAIRequestBudget(3).run(() => 'new action', signal), 'new action');
});

test('the budget reports how many requests were actually started', async () => {
  const { createAIRequestBudget } = await import('../src/core/aiRequestBudget.js');
  const budget = createAIRequestBudget(2), signal = new AbortController().signal;
  assert.equal(budget.used, 0);
  await budget.run(async () => 'a', signal);
  await budget.run(async () => 'b', signal);
  assert.equal(budget.used, 2);
  await assert.rejects(budget.run(async () => 'c', signal), /2回までに制限/);
  assert.equal(budget.used, 2);
});
