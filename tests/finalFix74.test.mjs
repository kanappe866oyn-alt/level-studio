import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { cloudReadingEnabled, requestBlueprint, requestEditReading, reusableBlueprint, pressKeepsLocal, requestReadingViaProxy } from '../src/diorama/ai.js';
import { chooseAIRoute, proxyCanRead, proxyBlockKind, PROXY_STOP_KINDS } from '../src/core/aiRoute.js';
import { proxyReason } from '../src/core/aiUsageText.js';
import { generationModelChoices } from '../src/core/modelProfiles.js';
import { generateDiorama } from '../src/diorama/generate.js';

const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const noop = () => {};
// (2026-12-14, ch.79) the handlers also choose the AI proxy; signed in, AI settings on 「ローカル」 must still never ask it
const proxyContext = asked => ({
  chooseAIRoute, proxyCanRead, proxyBlockKind, PROXY_STOP_KINDS, proxyReason, requestReadingViaProxy, signedIn: true, proxyUsage: null,
  proxyUsageFor: async () => null,
  aiProxy: { ask: async () => { asked.count++; throw new Error('proxy must stay unused'); } }, takeAIUsage: noop, noteProxyFailure: noop,
});
function handler(name, next, context) {
  const start = app.indexOf(`const ${name} = `) + `const ${name} = `.length;
  const end = app.indexOf(next, start);
  return vm.runInNewContext(`(${app.slice(start, end).trim().replace(/;$/, '')})`, context);
}

test('local selection blocks the Google constructor and call counter at the shared reading boundary', async () => {
  let constructors = 0, calls = 0;
  class GoogleGenerativeAI { constructor() { constructors++; throw new Error('cloud must stay unused'); } }
  for (const read of [requestBlueprint, requestEditReading]) await assert.rejects(read({ aiMode: 'local', apiKey: 'test-only', GoogleGenerativeAI, text: '庭園', onCall: () => calls++ }), /手元の読み取り/);
  assert.equal(constructors, 0); assert.equal(calls, 0);
  for (const apiKey of ['', 'test-only']) for (const useAI of [false, true]) assert.equal(cloudReadingEnabled({ aiMode: 'local', apiKey, useAI }), false);
  assert.equal(cloudReadingEnabled({ aiMode: 'gemini', apiKey: 'test-only' }), true);
  assert.equal(cloudReadingEnabled({ aiMode: 'gemini', apiKey: 'test-only', localReading: true }), false);
});

test('actual generate handler stays local for first build, variation, retry, saved reading and joined areas with a configured key', async () => {
  for (const aiKey of ['test-public-key', '']) for (const action of ['first', 'variation', 'retry', 'rebuild', 'joined', 'joined-retry']) {
    let constructors = 0, calls = 0, result;
    const asked = { count: 0 };
    class GoogleGenerativeAI { constructor() { constructors++; throw new Error('cloud must stay unused'); } }
    const old = { mode: 'free', theme: 'forest_village', title: '以前のAI' };
    const text = '小さな庭園';
    const session = { request: { text, mode: 'free', blueprint: old, areas: [text, '広場'], blueprints: [old, old] }, report: { seed: 1 } };
    const context = {
      ...proxyContext(asked),
      dioramaBusy: false, objectsRef: { current: [] }, dioramaControllerRef: { current: null }, AbortController,
      aiMode: 'local', userApiKey: aiKey, API_KEY: 'test-environment-key', window: {}, cloudModel: 'test',
      GoogleGenerativeAI, countAiCall: () => calls++, requestBlueprint, cloudReadingEnabled,
      setDioramaBusy: noop, setGalleryOrigin: noop, galleryOriginAfter: () => null, setDioramaStatus: noop, setTimeout: cb => cb(), editorSeed: () => 1,
      joinAreas: () => ({ areas: action.startsWith('joined') ? [text, '広場'] : [text] }),
      dioramaSession: session, reusableBlueprint, pressKeepsLocal, fidelityScore: () => 0,
      townWanted: () => false, generateNovel: () => null, readPrints: () => [],
      generateDiorama, generateJoined: request => ({ report: { aiReading: request.blueprints.some(Boolean), joined: {} }, request }),
      stageFingerprint: () => ({}), stageCell: () => '', recordPrint: () => false,
      aiFailedNotice: () => '', applyDioramaResult: r => { result = r; },
    };
    const run = handler('handleDioramaGenerate', '// (2026-11-24, docs chapter 48) the AI did not answer', context);
    await run({ text, mode: 'free', seed: 1, useAI: true, variation: action !== 'first', retryAI: action.includes('retry'), ...(action === 'rebuild' ? { blueprint: old, layout: 'park' } : {}) });
    assert.ok(result, action); assert.ok(!result.report.aiReading, action);
    assert.equal(constructors, 0, action); assert.equal(calls, 0, action); assert.equal(asked.count, 0, action);
  }
});

test('actual selected-place edit handler reads locally with a configured cloud key', async () => {
  let constructors = 0, calls = 0, reading;
  const asked = { count: 0 };
  class GoogleGenerativeAI { constructor() { constructors++; throw new Error('cloud must stay unused'); } }
  const context = {
    ...proxyContext(asked),
    dioramaSession: {}, dioramaBusy: false, readShelfWords: () => null, selectedDioramaPiece: { id: 'test' },
    dioramaPickRef: { current: null }, readEditLocal: () => ({ action: 'local-edit' }), userApiKey: 'test-public-key', API_KEY: '',
    aiMode: 'local', cloudReadingEnabled, window: {}, GoogleGenerativeAI, requestEditReading, countAiCall: () => calls++,
    currentChecks: () => null, setDioramaBusy: noop, setGalleryOrigin: noop, galleryOriginAfter: () => null, setDioramaEditNote: noop, setTimeout: cb => cb(),
    objects: [], dioramaSerialRef: { current: 0 }, applyEdit: args => { reading = args.reading; return { ok: false, reason: '空きがありません' }; },
  };
  await handler('handleDioramaRegenerate', '// (2026-12-02, docs chapter 60 stage 4)', context)('木を増やす');
  assert.equal(reading.action, 'local-edit'); assert.equal(constructors, 0); assert.equal(calls, 0); assert.equal(asked.count, 0);
});

test('model ID choices are unique for defaults, fetched duplicates, and a custom current model', () => {
  for (const models of [[], [{ id: 'gemini-2.5-flash' }, { id: 'gemini-2.5-flash' }, { id: 'custom', label: 'Custom' }]]) for (const current of ['gemini-2.5-flash', 'my-model']) {
    const choices = generationModelChoices(models, current);
    assert.equal(new Set(choices.map(c => c.id)).size, choices.length);
    assert.equal(choices.filter(c => c.id === 'gemini-2.5-flash').length, 1);
    assert.equal(choices.filter(c => c.id === current).length, 1);
  }
});
