// (2026-12-14, ch.79) the editor's own proxy code, run from App.jsx's source (as finalFix74 does): kept usage that
// says no is asked again, a day that is over is not used, the areas loop stops at a limit, and a rebuild says why
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { requestReadingViaProxy, blueprintFailure, reusableBlueprint, pressKeepsLocal, PROXY_NOT_ASKED } from '../src/diorama/ai.js';
import { chooseAIRoute, proxyCanRead, proxyBlockKind, PROXY_STOP_KINDS, usageFrom, ownKeyOutcome } from '../src/core/aiRoute.js';
import { failureNote, proxyReason, reviewFailureNote, ownKeyNote, withOwnKeyFailNote } from '../src/core/aiUsageText.js';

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
  const context = { aiProxy: proxy, proxyUsage, proxyCanRead, usageFrom, refreshAccount: noop, setAiUsage: noop };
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
    explainAIError: () => '', setDioramaBusy: noop, setGalleryOrigin: noop, galleryOriginAfter: () => null, setDioramaStatus: noop, setTimeout: cb => cb(), editorSeed: () => 1,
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
    chooseAIRoute, proxyCanRead, proxyBlockKind, proxyReason, requestReadingViaProxy, blueprintFailure, ownKeyNote, withOwnKeyFailNote,
    aiProxy: proxy, proxyUsageFor: async () => usage, takeAIUsage: noop, noteProxyFailure: noop,
    currentChecks: () => null, setDioramaBusy: noop, setGalleryOrigin: noop, galleryOriginAfter: () => null, setDioramaEditNote: note => notes.push(note), setTimeout: cb => cb(),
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
  assert.match(app, /React\.useEffect\(\(\) => expireUsageAtReset\(aiUsage, setAiUsage, \{ onExpire: refreshAIUsage \}\), \[aiUsage, refreshAIUsage\]\)/);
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
      PROXY_NOT_ASKED, countAiCall: () => calls++, takeAIUsage: noop, setAiReview: noop, blueprintFailure, noteProxyFailure: noop, reviewFailureNote, ownKeyNote, withOwnKeyFailNote,
      ownKeyOutcome, proxyUsage: null,
    };
    await handler('handleAIEvaluation', '  // One sentence -> whole diorama stage', context)();
    assert.equal(calls, counted, answer.code || 'ok');
    if (answer.code === 'too_big') assert.equal(alerts[0], 'ステージが大きすぎて採点できませんでした');
  }
});

// (2026-12-15, ch.80) the registered key: the page never blocks on the owner-key count when it is registered, and the
// notices say when the owner key made the answer (ownKeyNote) or when the registered key failed too (ownKeyFailNote)
const ownUsage = { ready: true, used: 6, limit: 20, resetAt: now + 3600e3 };

test('a registered key is used whatever the owner-key count says', () => {
  assert.equal(proxyBlockKind({ ...usedUp, ownKey: { last4: 'a1B2' } }), null);
  assert.equal(proxyBlockKind({ ...usedUp, ready: false, ownKey: { last4: 'a1B2' } }), null);
  assert.equal(proxyBlockKind({ ...usedUp, ownKey: null }), 'limit');
});

test('the usage asked again keeps the registered key', async () => {
  const fresh = { ok: true, ready: true, used: 0, limit: 20, resetAt: now + 86400e3, ownKey: { last4: 'a1B2' } };
  const got = await usageFor(fakeProxy(null, fresh), usedUp)('proxy');
  assert.deepEqual(got.ownKey, { last4: 'a1B2' });
  assert.match(app, /aiProxy\.usage\(\)\.then\(result => \{ if \(live && result\.ok\) setAiUsage\(usageFrom\(result\)\); \}\)/);
  assert.match(app, /const fresh = usageFrom\(result\);/);
});

test('withOwnKeyFailNote puts the note before the closing 。', () => {
  assert.equal(withOwnKeyFailNote('混み合っていました。', 'limit'), '混み合っていました（登録したキーも使えませんでした）。');
  assert.equal(withOwnKeyFailNote('混み合っていました', 'invalid'), '混み合っていました（登録したキーも使えませんでした）');
  assert.equal(withOwnKeyFailNote('混み合っていました。', undefined), '混み合っていました。');
  assert.equal(withOwnKeyFailNote('', 'limit'), '');
});

const editAnswer = { action: 'remove', unit: 'auto', value: 'none', amount: 'none', dir: 'none', look: 'none' };
test('a rebuild made with the owner key says so; one where both keys failed says that too', async () => {
  let { notes, context } = editContext(fakeProxy({ ok: true, text: JSON.stringify(editAnswer), model: 'm', usage: ownUsage, via: 'owner', ownKey: 'limit' }), null);
  Object.assign(context, { ownKeyNote, withOwnKeyFailNote });
  await edit(context);
  assert.ok(notes.at(-1).message.includes(`AIの読み取り。${ownKeyNote('limit', ownUsage)}`), notes.at(-1).message);
  ({ notes, context } = editContext(fakeProxy({ ok: false, code: 'ai_busy', usage: ownUsage, ownKey: 'invalid' }), null));
  Object.assign(context, { ownKeyNote, withOwnKeyFailNote });
  await edit(context);
  assert.match(notes.at(-1).message, /AIが混み合っていました（登録したキーも使えませんでした）/);
});

test('a stage made with the owner key says so in the notice that stays', async () => {
  const proxy = fakeProxy({ ...blueprintAnswer, usage: ownUsage, via: 'owner', ownKey: 'invalid' });
  const { captured, context } = generateContext(proxy, null, ['森']);
  context.ownKeyNote = ownKeyNote;
  context.aiFailedNotice = () => '';
  context.applyDioramaResult = (result, request, text, started, controller, notice) => { captured.notice = notice; };
  await runFrom(context, { useAI: true });
  assert.equal(captured.notice, `${ownKeyNote('invalid', ownUsage)}。`);
  const joined = generateContext(fakeProxy({ ...blueprintAnswer, usage: ownUsage, via: 'owner', ownKey: 'limit' }), null, ['森', '町']);
  Object.assign(joined.context, { ownKeyNote, aiFailedNotice: () => '', applyDioramaResult: (r, q, t, s, c, notice) => { joined.captured.notice = notice; } });
  await runFrom(joined.context, { useAI: true });
  assert.equal(joined.captured.notice, `${ownKeyNote('limit', ownUsage)}。`);
});

test('the stage notice adds 「登録したキーも使えませんでした」 when both keys failed', () => {
  const notice = handler('aiFailedNotice', '  // a built stage (one', { failureNote, explainAIError: () => 'x', withOwnKeyFailNote });
  assert.equal(notice('busy', { code: 'AI_PROXY', ownKey: 'limit' }, false), 'AIが混み合っているので、手元の読み取りで作りました（「AIでもう一度読む」で読み直せます）（登録したキーも使えませんでした）。');
  assert.match(notice('not_ready', { code: 'AI_PROXY', usage: ownUsage, ownKey: 'invalid' }, false), /AIの中継は準備中です（手元の読み取りで作ります）（登録したキーも使えませんでした）。$/);
  assert.equal(notice('busy', { code: 'AI_PROXY' }, false), 'AIが混み合っているので、手元の読み取りで作りました（「AIでもう一度読む」で読み直せます）。');
  assert.equal(notice(null, null, false), '');
});

test('scoring with the owner key says so; scoring that failed with both keys says that too', async () => {
  for (const [answer, expected] of [
    [{ ok: true, text: '{"score":1}', model: 'm', usage: ownUsage, via: 'owner', ownKey: 'limit' }, ownKeyNote('limit', ownUsage)],
    [{ ok: true, text: '{"score":1}', model: 'm', usage: ownUsage, via: 'own' }, undefined],
    [{ ok: false, code: 'ai_busy', usage: ownUsage, ownKey: 'invalid' }, withOwnKeyFailNote(reviewFailureNote('busy', ownUsage), 'invalid')],
  ]) {
    const alerts = [];
    const context = {
      objects: [{ id: 'a' }], alert: text => alerts.push(text), chooseAIRoute, aiMode: 'gemini', userApiKey: '', API_KEY: '', signedIn: true,
      setIsEvaluating: noop, aiProxy: fakeProxy(answer), generationMode: 'free', designRationale: {}, serializeSceneForAI: () => '[]',
      PROXY_NOT_ASKED, countAiCall: noop, takeAIUsage: noop, setAiReview: noop, blueprintFailure, noteProxyFailure: noop, reviewFailureNote,
      ownKeyNote, withOwnKeyFailNote, ownKeyOutcome, proxyUsage: null,
    };
    await handler('handleAIEvaluation', '  // One sentence -> whole diorama stage', context)();
    assert.equal(alerts[0], expected);
    if (!answer.ok) assert.ok(alerts[0].includes('（登録したキーも使えませんでした）'));
  }
});

// fix round 1: an owner-key call is counted, so its note is never dropped
test('a rebuild whose owner-key reading was not kept (unknown) still says the owner key was used', async () => {
  const unknown = { action: 'unknown', unit: 'auto', value: 'none', amount: 'none', dir: 'none', look: 'none' };
  const { notes, context } = editContext(fakeProxy({ ok: true, text: JSON.stringify(unknown), model: 'm', usage: ownUsage, via: 'owner', ownKey: 'limit' }), null);
  await edit(context);
  assert.ok(notes.at(-1).message.includes(`（手元の読み取り。${ownKeyNote('limit', ownUsage)}）`), notes.at(-1).message);
});

test('several areas: area 1 by the owner key and area 2 failed shows both notices', async () => {
  const answers = [{ ...blueprintAnswer, usage: ownUsage, via: 'owner', ownKey: 'limit' }, { ok: false, code: 'ai_busy', usage: ownUsage }];
  const proxy = { seen: { asks: 0 }, ask: async () => answers[proxy.seen.asks++], usage: async () => ({ ok: false }) };
  const { captured, context } = generateContext(proxy, null, ['森', '町']);
  const realNotice = handler('aiFailedNotice', '  // a built stage (one', { failureNote, explainAIError: () => 'x', withOwnKeyFailNote });
  Object.assign(context, { ownKeyNote, aiFailedNotice: realNotice, applyDioramaResult: (r, q, t, s, c, notice) => { captured.notice = notice; } });
  await runFrom(context, { useAI: true });
  assert.equal(proxy.seen.asks, 2);
  const failed = realNotice('busy', { code: 'AI_PROXY' }, false);
  assert.ok(failed);
  assert.equal(captured.notice, `${failed}${ownKeyNote('limit', ownUsage)}。`);
});

// (2026-12-15, ch.80 final fixes) a registered key the server no longer has: the kept usage drops it, and the owner-key
// call made instead says so; an owner-key answer that cannot be read still says the owner key was used
const keptOwn = { ...ownUsage, ownKey: { last4: 'a1B2' } };
const reviewContext = (answer, proxyUsage, alerts, took = []) => ({
  objects: [{ id: 'a' }], alert: text => alerts.push(text), chooseAIRoute, aiMode: 'gemini', userApiKey: '', API_KEY: '', signedIn: true,
  setIsEvaluating: noop, aiProxy: fakeProxy(answer), generationMode: 'free', designRationale: {}, serializeSceneForAI: () => '[]',
  PROXY_NOT_ASKED, countAiCall: noop, takeAIUsage: (...args) => took.push(args), setAiReview: noop, blueprintFailure, noteProxyFailure: noop, reviewFailureNote,
  ownKeyNote, withOwnKeyFailNote, ownKeyOutcome, proxyUsage,
});
const review = context => handler('handleAIEvaluation', '  // One sentence -> whole diorama stage', context)();

test('App keeps the registered key in its usage only while answers come via own', () => {
  assert.match(app, /const takeAIUsage = useCallback\(\(usage, via\) => setAiUsage\(prev => usageAfterAsk\(prev, usage, via\)\), \[\]\);/);
  assert.equal((app.match(/ownKeyExpected: !!(usageNow|editUsage)\?\.ownKey/g) || []).length, 2);
});

test('a rebuild where the page showed a registered key but the owner key read it says the key was not found', async () => {
  const { notes, context } = editContext(fakeProxy({ ok: true, text: JSON.stringify(editAnswer), model: 'm', usage: ownUsage, via: 'owner' }), keptOwn);
  await edit(context);
  assert.ok(notes.at(-1).message.includes(ownKeyNote('missing', ownUsage)), notes.at(-1).message);
});

test('a rebuild whose owner-key answer could not be read still says the owner key was used', async () => {
  const { notes, context } = editContext(fakeProxy({ ok: true, text: 'not json', model: 'm', usage: ownUsage, via: 'owner', ownKey: 'limit' }), null);
  await edit(context);
  assert.ok(notes.at(-1).message.includes(ownKeyNote('limit', ownUsage)), notes.at(-1).message);
  assert.ok(!notes.at(-1).message.includes('登録したキーも使えませんでした'));
});

test('a stage where the page showed a registered key but the owner key read it says the key was not found', async () => {
  const { captured, context } = generateContext(fakeProxy({ ...blueprintAnswer, usage: ownUsage, via: 'owner' }), keptOwn, ['森']);
  Object.assign(context, { ownKeyNote, aiFailedNotice: () => '', applyDioramaResult: (r, q, t, st, c, notice) => { captured.notice = notice; } });
  await runFrom(context, { useAI: true });
  assert.equal(captured.notice, `${ownKeyNote('missing', ownUsage)}。`);
});

test('scoring: an unreadable owner-key answer says the owner key was used (never 「登録したキーも」); a missing key is said; usage gets via', async () => {
  let alerts = [];
  await review(reviewContext({ ok: true, text: 'not json', model: 'm', usage: ownUsage, via: 'owner', ownKey: 'limit' }, null, alerts));
  assert.equal(alerts.length, 1);
  assert.ok(alerts[0].includes(reviewFailureNote('other', ownUsage)), alerts[0]);
  assert.ok(alerts[0].includes(ownKeyNote('limit', ownUsage)), alerts[0]);
  assert.ok(!alerts[0].includes('登録したキーも使えませんでした'));
  alerts = [];
  const took = [];
  await review(reviewContext({ ok: true, text: '{"score":1}', model: 'm', usage: ownUsage, via: 'owner' }, keptOwn, alerts, took));
  assert.deepEqual(alerts, [ownKeyNote('missing', ownUsage)]);
  assert.deepEqual(took, [[ownUsage, 'owner']]);
  alerts = [];
  await review(reviewContext({ ok: false, code: 'ai_busy', usage: ownUsage, via: 'owner' }, keptOwn, alerts));
  assert.equal(alerts[0], withOwnKeyFailNote(reviewFailureNote('busy', ownUsage), 'missing'));
});
