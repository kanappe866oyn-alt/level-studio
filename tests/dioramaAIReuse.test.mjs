// 「別の配置で作る」 keeps the last AI reading when the sentence and mode are unchanged (2026-11-15: AI budget),
// and requestBlueprint takes a temperature (editor 0.3, measuring tools 0).
import test from 'node:test';
import assert from 'node:assert/strict';
import { reusableBlueprint, requestBlueprint, EDITOR_TEMPERATURE, pressKeepsLocal, blueprintFailure, BLUEPRINT_FALLBACK_MODEL, BLUEPRINT_TIMEOUT_MS } from '../src/diorama/ai.js';

const blueprint = { mode: 'athletic', theme: 'forest' };
const session = { request: { text: '森のアスレチック', mode: 'auto', blueprint } };

test('variation with the same sentence and mode reuses the last AI reading', () => {
  assert.equal(reusableBlueprint(session, { text: '森のアスレチック', mode: 'auto', variation: true }), blueprint);
});

test('a changed sentence or mode, a plain 生成, or no kept reading asks again', () => {
  assert.equal(reusableBlueprint(session, { text: '砂漠のアスレチック', mode: 'auto', variation: true }), null);
  assert.equal(reusableBlueprint(session, { text: '森のアスレチック', mode: 'fps', variation: true }), null);
  assert.equal(reusableBlueprint(session, { text: '森のアスレチック', mode: 'auto', variation: false }), null);
  assert.equal(reusableBlueprint({ request: { ...session.request, blueprint: null } }, { text: '森のアスレチック', mode: 'auto', variation: true }), null);
  assert.equal(reusableBlueprint(null, { text: '森のアスレチック', mode: 'auto', variation: true }), null);
});

test('requestBlueprint uses 0.3 by default and the given temperature for measuring', async () => {
  const seen = [];
  class FakeAI {
    getGenerativeModel({ generationConfig }) {
      seen.push(generationConfig.temperature);
      return { generateContent: async () => ({ response: { text: () => JSON.stringify({ mode: 'free', theme: 'forest', mood: 'day', layout: 'auto', modules: [], title: 't' }) } }) };
    }
  }
  await requestBlueprint({ GoogleGenerativeAI: FakeAI, apiKey: 'x', model: 'm', text: 'a', mode: 'auto' });
  await requestBlueprint({ GoogleGenerativeAI: FakeAI, apiKey: 'x', model: 'm', text: 'a', mode: 'auto', temperature: 0 });
  await requestBlueprint({ GoogleGenerativeAI: FakeAI, apiKey: 'x', model: 'm', text: 'a', mode: 'auto', temperature: undefined });
  assert.deepEqual(seen, [EDITOR_TEMPERATURE, 0, EDITOR_TEMPERATURE]);
  assert.equal(EDITOR_TEMPERATURE, 0.3);
});

// (2026-11-24, docs chapter 48) the AI is often busy: one try, then another model, all within one time limit
const answer = { response: { text: () => JSON.stringify({ mode: 'free', theme: 'forest_village', mood: 'day', layout: 'auto', modules: [], title: 't' }) } };
const busy = () => Object.assign(new Error('[GoogleGenerativeAI Error]: [503 Service Unavailable] The model is overloaded.'), { status: 503 });
function fakeAI(plan) {
  const used = [];
  return { used, AI: class { getGenerativeModel({ model }) { return { generateContent: async (_, { signal }) => { used.push(model); const step = plan[used.length - 1]; if (step === 'busy') throw busy(); if (step === 'hang') return new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))); return answer; } }; } } };
}

test('a 503 on the chosen model is tried once on another free model, and the answer says which model read it', async () => {
  const f = fakeAI(['busy', 'ok']);
  let calls = 0;
  const bp = await requestBlueprint({ GoogleGenerativeAI: f.AI, apiKey: 'x', model: 'gemini-3.5-flash-lite', text: 'a', mode: 'auto', onCall: () => calls++ });
  assert.deepEqual(f.used, ['gemini-3.5-flash-lite', BLUEPRINT_FALLBACK_MODEL]);
  assert.notEqual(BLUEPRINT_FALLBACK_MODEL, 'gemini-3.5-flash-lite');
  assert.equal(bp.readBy, BLUEPRINT_FALLBACK_MODEL);
  assert.equal(calls, 2);
  assert.ok(BLUEPRINT_TIMEOUT_MS <= 12000);
});

test('two busy answers fail as busy, and a hanging AI ends within the time limit as no answer (timeout)', async () => {
  const f = fakeAI(['busy', 'busy']);
  await assert.rejects(requestBlueprint({ GoogleGenerativeAI: f.AI, apiKey: 'x', model: 'm', text: 'a', mode: 'auto' }), e => blueprintFailure(e) === 'busy');
  const h = fakeAI(['hang', 'hang']);
  const t = Date.now();
  await assert.rejects(requestBlueprint({ GoogleGenerativeAI: h.AI, apiKey: 'x', model: 'm', text: 'a', mode: 'auto', timeoutMs: 2000, firstTryMs: 600 }), e => blueprintFailure(e) === 'timeout');
  assert.ok(Date.now() - t <= 2200, `waited ${Date.now() - t} ms`);
  assert.equal(h.used.length, 2);
  // a key problem is not tried again
  const k = { used: [], AI: class { getGenerativeModel() { return { generateContent: async () => { k.used.push(1); throw Object.assign(new Error('API key not valid'), { status: 400 }); } }; } } };
  await assert.rejects(requestBlueprint({ GoogleGenerativeAI: k.AI, apiKey: 'x', model: 'm', text: 'a', mode: 'auto' }), e => blueprintFailure(e) === 'other');
  assert.equal(k.used.length, 1);
});

test('after the AI failed, a press of 「別の配置で作る」 stays local; 「AIでもう一度読む」 asks again', () => {
  const failed = { request: { text: '火山', mode: 'auto', blueprint: null, aiFailed: 'busy' } };
  assert.equal(pressKeepsLocal(failed, { text: '火山', mode: 'auto', variation: true }), true);
  assert.equal(pressKeepsLocal(failed, { text: '火山', mode: 'auto', variation: true, retryAI: true }), false);
  assert.equal(pressKeepsLocal(failed, { text: '火山', mode: 'auto', variation: false }), false);
  assert.equal(pressKeepsLocal(failed, { text: '砂漠', mode: 'auto', variation: true }), false);
  assert.equal(pressKeepsLocal({ request: { text: '火山', mode: 'auto', blueprint: null } }, { text: '火山', mode: 'auto', variation: true }), false);
});
