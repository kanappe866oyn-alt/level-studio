// (2026-12-14, ch.79) the editor's own proxy code, run from App.jsx's source (as finalFix74 does): kept usage that
// says no is asked again, a day that is over is not used, the areas loop stops at a limit, and a rebuild says why
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { requestReadingViaProxy, blueprintFailure, reusableBlueprint, pressKeepsLocal, PROXY_NOT_ASKED } from '../src/diorama/ai.js';
import { chooseAIRoute, proxyCanRead, proxyBlockKind, PROXY_STOP_KINDS } from '../src/core/aiRoute.js';
import { failureNote, proxyReason, reviewFailureNote } from '../src/core/aiUsageText.js';

const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const noop = () => {};
function handler(name, next, context) {
  const start = app.indexOf(`const ${name} = `) + `const ${name} = `.length;
  const end = app.indexOf(next, start);
  return vm.runInNewContext(`(${app.slice(start, end).trim().replace(/;$/, '')})`, context);
}
const now = Date.now();
const usedUp = { ready: true, used: 20, limit: 20, resetAt: now + 3600e3 };
const fakeProxy = (answer, usage = { ok: true, ...usedUp }) => {
  const seen = { asks: 0, usages: 0 };
  return { seen, ask: async () => { seen.asks++; return answer; }, usage: async () => { seen.usages++; return usage; } };
};
const usageFor = (proxy, proxyUsage) => {
  const context = { aiProxy: proxy, proxyUsage, proxyCanRead, refreshAccount: noop, setAiUsage: noop };
  context.askProxyUsage = handler('askProxyUsage', '  // before a reading through the proxy', context);
  return handler('proxyUsageFor', '\n  const [cloudSave', context);
};

test('kept usage that says no is asked again; a day that is over or the own key asks nothing', async () => {
  const fresh = { ok: true, ready: true, used: 0, limit: 20, resetAt: now + 86400e3 };
  let proxy = fakeProxy(null, fresh);
  assert.equal(JSON.stringify(await usageFor(proxy, usedUp)('proxy')), JSON.stringify({ ready: true, used: 0, limit: 20, resetAt: fresh.resetAt }));
  assert.equal(proxy.seen.usages, 1);
  const stale = { ...usedUp, resetAt: now - 1 };
  proxy = fakeProxy(null, fresh);
  assert.equal(await usageFor(proxy, stale)('proxy'), stale);
  assert.equal(proxyCanRead(stale), true);
  assert.equal(proxy.seen.usages, 0);
  assert.equal(await usageFor(proxy, usedUp)('own'), usedUp);
  assert.equal(proxy.seen.usages, 0);
  proxy = fakeProxy(null, { ok: false, code: 'network' });
  assert.equal(await usageFor(proxy, usedUp)('proxy'), usedUp);
});

const generateContext = (proxy, usage, areas) => {
  const captured = {};
  return { captured, context: {
    dioramaBusy: false, objectsRef: { current: [] }, dioramaControllerRef: { current: null }, AbortController,
    aiMode: 'gemini', userApiKey: '', API_KEY: '', window: {}, cloudModel: 'test', signedIn: true,
    chooseAIRoute, proxyCanRead, proxyBlockKind, PROXY_STOP_KINDS, requestReadingViaProxy, blueprintFailure, failureNote,
    aiProxy: proxy, proxyUsageFor: async () => usage, takeAIUsage: noop, noteProxyFailure: noop, countAiCall: noop,
    explainAIError: () => '', setDioramaBusy: noop, setDioramaStatus: noop, setTimeout: cb => cb(), editorSeed: () => 1,
    joinAreas: () => ({ areas }), dioramaSession: null, reusableBlueprint, pressKeepsLocal, fidelityScore: () => 0,
    townWanted: () => false, generateNovel: () => null, readPrints: () => [], stageFingerprint: () => ({}), stageCell: () => '', recordPrint: () => false,
    generateDiorama: request => ({ report: {}, request }), generateJoined: request => ({ report: { joined: {} }, request }),
    aiFailedNotice: (kind, error) => { captured.noticeUsage = error?.usage; return ''; },
    applyDioramaResult: (result, request) => { captured.request = request; },
  } };
};
const run = context => handler('handleDioramaGenerate', '// (2026-11-24, docs chapter 48) the AI did not answer', context)({ text: '森と町と城', mode: 'auto', useAI: true });

test('the areas loop stops asking the proxy after a limit', async () => {
  const proxy = fakeProxy({ ok: false, code: 'user_limit', usage: usedUp });
  const { captured, context } = generateContext(proxy, null, ['森', '町', '城']);
  await run(context);
  assert.equal(proxy.seen.asks, 1);
  assert.equal(captured.request.aiFailed, 'limit');
  assert.equal(JSON.stringify(captured.request.blueprints), '[null,null,null]');
});

test('usage that already says used up builds locally with the reason, without asking', async () => {
  const proxy = fakeProxy({ ok: true, text: '{}', model: 'm' });
  const { captured, context } = generateContext(proxy, usedUp, ['森']);
  await run(context);
  assert.equal(proxy.seen.asks, 0);
  assert.equal(captured.request.aiFailed, 'limit');
  assert.equal(captured.noticeUsage, usedUp);
});

const editContext = (proxy, usage) => {
  const notes = [];
  return { notes, context: {
    dioramaSession: {}, dioramaBusy: false, readShelfWords: () => null, selectedDioramaPiece: { id: 'test', name: '小屋' },
    dioramaPickRef: { current: null }, readEditLocal: () => ({ action: 'local-edit' }), userApiKey: '', API_KEY: '',
    aiMode: 'gemini', signedIn: true, window: {}, countAiCall: noop, unitWords: () => '',
    chooseAIRoute, proxyCanRead, proxyBlockKind, proxyReason, requestReadingViaProxy, blueprintFailure,
    aiProxy: proxy, proxyUsageFor: async () => usage, takeAIUsage: noop, noteProxyFailure: noop,
    currentChecks: () => null, setDioramaBusy: noop, setDioramaEditNote: note => notes.push(note), setTimeout: cb => cb(),
    objects: [], dioramaSerialRef: { current: 0 }, applyEdit: () => ({ ok: false, reason: '空きがありません' }),
  } };
};
const edit = context => handler('handleDioramaRegenerate', '// (2026-12-02, docs chapter 60 stage 4)', context)('木を増やす');

test('a rebuild the proxy did not read says why', async () => {
  for (const [answer, words] of [
    [{ ok: false, code: 'user_limit', usage: usedUp }, /使い切りました・.+に戻ります/],
    [{ ok: false, code: 'ai_busy' }, /AIが混み合っていました/],
    [{ ok: false, code: 'signed_out' }, /ログインが切れました/],
  ]) {
    const { notes, context } = editContext(fakeProxy(answer), null);
    await edit(context);
    assert.match(notes.at(-1).message, /手元の読み取り。/);
    assert.match(notes.at(-1).message, words);
  }
});

test('a rebuild skipped because the proxy is not ready says so, without asking', async () => {
  const proxy = fakeProxy({ ok: true, text: '{}', model: 'm' });
  const { notes, context } = editContext(proxy, { ready: false, used: 0, limit: 20, resetAt: now + 3600e3 });
  await edit(context);
  assert.equal(proxy.seen.asks, 0);
  assert.match(notes.at(-1).message, /AIの中継は準備中です/);
});

// (I2) a press from the sentence box whose AI switch was worked out from a day that is over
const runFrom = (context, request) => handler('handleDioramaGenerate', '// (2026-11-24, docs chapter 48) the AI did not answer', context)({ text: '森と町と城', mode: 'auto', ...request });
const blueprintAnswer = { ok: true, text: JSON.stringify({ mode: 'free', theme: 'forest', mood: 'day', layout: 'auto', modules: [], title: '森' }), model: 'm' };

test('a sentence-box press with a stale AI switch asks the proxy again (its usage is looked at now)', async () => {
  const proxy = fakeProxy(blueprintAnswer);
  const stale = { ...usedUp, resetAt: now - 1 };
  const { captured, context } = generateContext(proxy, stale, ['森']);
  await runFrom(context, { useAI: false, fromPanel: true });
  assert.equal(proxy.seen.asks, 1);
  assert.equal(captured.request.aiFailed, undefined);
  assert.ok(captured.request.blueprint);
});

test('a sentence-box press while really used up builds locally and says why', async () => {
  const proxy = fakeProxy(blueprintAnswer);
  const { captured, context } = generateContext(proxy, usedUp, ['森']);
  await runFrom(context, { useAI: false, fromPanel: true });
  assert.equal(proxy.seen.asks, 0);
  assert.equal(captured.request.aiFailed, 'limit');
});

test('useAI false from elsewhere (a catalog stage, a card switch) still reads locally', async () => {
  const proxy = fakeProxy(blueprintAnswer);
  const { captured, context } = generateContext(proxy, null, ['森']);
  await runFrom(context, { useAI: false });
  assert.equal(proxy.seen.asks, 0);
  assert.equal(captured.request.aiFailed, undefined);
});

test('App drops the kept usage at its reset time and marks sentence-box presses', () => {
  assert.match(app, /React\.useEffect\(\(\) => expireUsageAtReset\(aiUsage, setAiUsage\), \[aiUsage\]\)/);
  assert.match(app, /<DioramaGenerator onGenerate=\{request => handleDioramaGenerate\(\{ \.\.\.request, fromPanel: true \}\)\}/);
});

// (M3) joined areas: a press after the proxy said no asks again, a press after a sentence failure keeps the readings
test('a joined-areas press after a proxy limit asks again; after another failure it keeps the readings', async () => {
  for (const [aiFailed, asks] of [['limit', 3], ['not_ready', 3], ['signed_out', 3], ['busy', 0]]) {
    const proxy = fakeProxy(blueprintAnswer);
    const { captured, context } = generateContext(proxy, null, ['森', '町', '城']);
    context.dioramaSession = { request: { text: '森と町と城', areas: ['森', '町', '城'], blueprints: [null, null, null], aiFailed }, report: { seed: 1 } };
    await runFrom(context, { useAI: true, variation: true });
    assert.equal(proxy.seen.asks, asks, aiFailed);
    if (!asks) assert.equal(captured.request.aiFailed, aiFailed);
  }
});

// (M6) scoring through the proxy counts a call only when the server may have asked Google
test('scoring counts an AI call only when the server may have asked Google', async () => {
  for (const [answer, counted] of [
    [{ ok: true, text: '{"score":1}', model: 'm' }, 1],
    [{ ok: false, code: 'ai_busy' }, 1],
    [{ ok: false, code: 'ai_failed' }, 1],
    [{ ok: false, code: 'network' }, 1],
    ...PROXY_NOT_ASKED.map(code => [{ ok: false, code }, 0]),
  ]) {
    let calls = 0;
    const alerts = [];
    const context = {
      objects: [{ id: 'a' }], alert: text => alerts.push(text), chooseAIRoute, aiMode: 'gemini', userApiKey: '', API_KEY: '', signedIn: true,
      setIsEvaluating: noop, aiProxy: fakeProxy(answer), generationMode: 'free', designRationale: {}, serializeSceneForAI: () => '[]',
      PROXY_NOT_ASKED, countAiCall: () => calls++, takeAIUsage: noop, setAiReview: noop, blueprintFailure, noteProxyFailure: noop, reviewFailureNote,
    };
    await handler('handleAIEvaluation', '  // One sentence -> whole diorama stage', context)();
    assert.equal(calls, counted, answer.code || 'ok');
    if (answer.code === 'too_big') assert.equal(alerts[0], 'ステージが大きすぎて採点できませんでした');
  }
});
