import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestNatureJSON } from '../src/core/natureAIRequest.js';
import { explainAIError } from '../src/core/aiSettings.js';

test('complete JSON is used, receipt is reported once, and malformed responses fail', async () => {
  const statuses = [];
  const model = { generateContent: async (parts, { signal }) => {
    assert.deepEqual(parts, ['reading prompt']); assert.equal(signal.aborted, false);
    return { response: { text: () => '{"waterEnabled":true}' } };
  } };
  const result = await requestNatureJSON({ model, parts: ['reading prompt'], signal: new AbortController().signal, step: 'reading', onProgress: s => statuses.push(s) });
  assert.deepEqual(result, { waterEnabled: true }); assert.equal(statuses.length, 1); assert.ok(statuses[0].includes('受信'));
  model.generateContent = async () => ({ response: { text: () => 'incomplete' } });
  await assert.rejects(requestNatureJSON({ model, parts: [], signal: new AbortController().signal, step: 'planning' }), error => error.code === 'AI_RESPONSE_FORMAT' && error.natureStep === 'planning');
});

test('stage deadline and user cancellation abort the request without accepting late output', async () => {
  let requestSignal;
  const model = { generateContent: (_parts, options) => { requestSignal = options.signal; return new Promise(() => {}); } };
  await assert.rejects(requestNatureJSON({ model, parts: [], signal: new AbortController().signal, step: 'reading', timeoutMs: 10 }), error => {
    assert.equal(error.code, 'AI_STEP_TIMEOUT'); assert.equal(requestSignal.aborted, true);
    assert.ok(explainAIError(error).includes('読み取り')); return true;
  });
  const controller = new AbortController();
  const pending = requestNatureJSON({ model, parts: [], signal: controller.signal, step: 'planning' });
  await Promise.resolve(); controller.abort(new Error('cancelled'));
  await assert.rejects(pending, /cancelled/); assert.equal(requestSignal.aborted, true);
});

test('cancellation after receipt discards the response and pre-cancelled work never starts', async () => {
  const controller = new AbortController();
  const model = { generateContent: async () => ({ response: { text: () => '{"complete":true}' } }) };
  const pending = requestNatureJSON({ model, parts: [], signal: controller.signal, step: 'reading', onProgress: () => controller.abort(new Error('cancelled after receipt')) });
  await assert.rejects(pending, /cancelled after receipt/);
  const aborted = new AbortController(); aborted.abort(new Error('already cancelled'));
  let requests = 0;
  await assert.rejects(requestNatureJSON({ model: { generateContent: () => { requests++; } }, parts: [], signal: aborted.signal, step: 'planning' }), /already cancelled/);
  assert.equal(requests, 0);
});

test('a busy provider (503/504) is asked again twice inside the step; other failures, a cancel and a third busy answer are not', async () => {
  const busy = status => Object.assign(new Error('The model is overloaded'), { status });
  const ok = { response: { text: () => '{"complete":true}' } };
  const run = (model, extra = {}) => requestNatureJSON({ model, parts: [], signal: new AbortController().signal, step: 'drafting', retryDelaysMs: [1, 1], ...extra });
  // two busy answers, then success; each wait is reported, and the receipt is still reported once
  let calls = 0; const statuses = [];
  const result = await run({ generateContent: async () => { calls++; if (calls < 3) throw busy(503); return ok; } }, { onProgress: s => statuses.push(s) });
  assert.deepEqual(result, { complete: true }); assert.equal(calls, 3);
  assert.equal(statuses.filter(s => s.includes('混み合って')).length, 2); assert.equal(statuses.filter(s => s.includes('受信')).length, 1);
  // 504 counts too; a third busy answer is the error the caller sees
  calls = 0;
  await assert.rejects(run({ generateContent: async () => { calls++; throw busy(504); } }), error => error.status === 504 && error.natureStep === 'drafting');
  assert.equal(calls, 3, 'one request and two retries');
  // a bad request, a refused key and a quota are sent once
  for (const status of [400, 401, 403, 429]) { calls = 0; await assert.rejects(run({ generateContent: async () => { calls++; throw busy(status); } }), error => error.status === status); assert.equal(calls, 1, String(status)); }
  // a cancel during the wait stops it without another request
  const controller = new AbortController(); calls = 0;
  const pending = requestNatureJSON({ model: { generateContent: async () => { calls++; throw busy(503); } }, parts: [], signal: controller.signal, step: 'drafting', retryDelaysMs: [60_000], onProgress: () => controller.abort(new Error('cancelled while waiting')) });
  await assert.rejects(pending, /cancelled while waiting/); assert.equal(calls, 1);
});
