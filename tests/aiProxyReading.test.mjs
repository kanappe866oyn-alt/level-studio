// (2026-12-14, ch.79) the sentence reading through the proxy: the answer text is read like the own-key answer,
// and every failure throws so the caller builds with the local reading
import test from 'node:test';
import assert from 'node:assert/strict';
import { requestReadingViaProxy, readBlueprint, blueprintFailure, pressKeepsLocal } from '../src/diorama/ai.js';
import { readEditAI } from '../src/diorama/editWords.js';

const sampleBlueprint = { mode: 'free', theme: 'forest', mood: 'day', layout: 'auto', modules: [], title: '森の広場' };
const usage = { used: 3, limit: 20, resetAt: Date.UTC(2026, 11, 14, 8, 0) };
const fakeProxy = answer => {
  const asked = [];
  return { asked, ask: async (request, options) => { asked.push({ request, options }); return typeof answer === 'function' ? answer(request) : answer; } };
};

test('a blueprint answer is read with readBlueprint and says which model read it', async () => {
  const proxy = fakeProxy({ ok: true, text: JSON.stringify(sampleBlueprint), model: 'gemini-3.1-flash-lite', usage });
  const seen = [];
  let calls = 0;
  const signal = new AbortController().signal;
  const result = await requestReadingViaProxy({ proxy, kind: 'blueprint', text: '森の広場', mode: 'auto', signal, onCall: () => calls++, onUsage: u => seen.push(u) });
  assert.deepEqual(result, { ...readBlueprint(sampleBlueprint), readBy: 'gemini-3.1-flash-lite' });
  assert.deepEqual(seen, [usage]);
  assert.equal(calls, 1);
  assert.deepEqual(proxy.asked[0].request, { kind: 'blueprint', text: '森の広場', mode: 'auto' });
  assert.equal(proxy.asked[0].options.signal, signal);
});

test('the edit path sends only the edit fields and reads with readEditAI', async () => {
  const answer = { action: 'remove', unit: 'auto', value: 'none', amount: 'none', dir: 'none', look: 'none' };
  const proxy = fakeProxy({ ok: true, text: JSON.stringify(answer), model: 'gemini-3.5-flash-lite', usage });
  const result = await requestReadingViaProxy({ proxy, kind: 'edit', text: 'これを消して', mode: 'auto', selected: '小屋', unitHint: '' });
  assert.deepEqual(result, { ...readEditAI(answer, 'これを消して'), readBy: 'gemini-3.5-flash-lite' });
  assert.deepEqual(proxy.asked[0].request, { kind: 'edit', text: 'これを消して', selected: '小屋', unitHint: '' });
});

test('user limit throws and is said as limit, with its usage', async () => {
  const seen = [];
  let calls = 0;
  const proxy = fakeProxy({ ok: false, code: 'user_limit', usage: { ...usage, used: 20 } });
  const error = await requestReadingViaProxy({ proxy, kind: 'blueprint', text: 'a', mode: 'auto', onCall: () => calls++, onUsage: u => seen.push(u) }).then(() => null, e => e);
  assert.equal(calls, 0, 'a refused request is not an AI call');
  assert.equal(error.code, 'AI_PROXY');
  assert.equal(error.proxyCode, 'user_limit');
  assert.equal(error.usage.used, 20);
  assert.equal(blueprintFailure(error), 'limit');
  assert.equal(seen.length, 1);
});

test('proxy signed_out falls back', async () => {
  const seen = [];
  const proxy = fakeProxy({ ok: false, code: 'signed_out' });
  const error = await requestReadingViaProxy({ proxy, kind: 'blueprint', text: 'a', mode: 'auto', onUsage: u => seen.push(u) }).then(() => null, e => e);
  assert.equal(blueprintFailure(error), 'signed_out');
  assert.equal(seen.length, 0);
});

test('each proxy code maps to one notice kind', () => {
  const kind = code => blueprintFailure(Object.assign(new Error(code), { code: 'AI_PROXY', proxyCode: code }));
  assert.equal(kind('site_limit'), 'site_limit');
  assert.equal(kind('not_ready'), 'not_ready');
  assert.equal(kind('ai_timeout'), 'timeout');
  assert.equal(kind('timeout'), 'timeout');
  assert.equal(kind('ai_busy'), 'busy');
  assert.equal(kind('ai_failed'), 'other');
  assert.equal(kind('network'), 'other');
  assert.equal(kind('too_big'), 'too_big');
  assert.equal(kind('bad_request'), 'other');
});

test('an answer that is not JSON throws (the caller falls back)', async () => {
  const proxy = fakeProxy({ ok: true, text: 'not json', model: 'gemini-3.5-flash-lite', usage });
  await assert.rejects(requestReadingViaProxy({ proxy, kind: 'blueprint', text: 'a', mode: 'auto' }));
});

test('AI calls are counted only when the server may have asked Google', async () => {
  for (const [code, counted] of [['signed_out', 0], ['not_ready', 0], ['site_limit', 0], ['too_big', 0], ['ai_busy', 1], ['ai_failed', 1], ['ai_timeout', 1], ['network', 1], ['timeout', 1]]) {
    let calls = 0;
    await requestReadingViaProxy({ proxy: fakeProxy({ ok: false, code }), kind: 'blueprint', text: 'a', mode: 'auto', onCall: () => calls++ }).catch(() => {});
    assert.equal(calls, counted, code);
  }
});

test('a press after the proxy said no (not about the sentence) asks again', () => {
  for (const aiFailed of ['limit', 'site_limit', 'not_ready', 'signed_out']) {
    assert.equal(pressKeepsLocal({ request: { text: 'a', mode: 'auto', aiFailed } }, { text: 'a', mode: 'auto', variation: true }), false, aiFailed);
  }
  assert.equal(pressKeepsLocal({ request: { text: 'a', mode: 'auto', aiFailed: 'busy' } }, { text: 'a', mode: 'auto', variation: true }), true);
});

test('too big is not about what the sentence says: a press asks again', () => {
  assert.equal(pressKeepsLocal({ request: { text: 'a', mode: 'auto', aiFailed: 'too_big' } }, { text: 'a', mode: 'auto', variation: true }), false);
});

test('the edit path cuts the piece name to 60 and the unit hint to 40 code points before sending', async () => {
  const answer = { action: 'remove', unit: 'auto', value: 'none', amount: 'none', dir: 'none', look: 'none' };
  const proxy = fakeProxy({ ok: true, text: JSON.stringify(answer), model: 'm', usage });
  await requestReadingViaProxy({ proxy, kind: 'edit', text: '消して', selected: '🏯'.repeat(70), unitHint: '建'.repeat(50) });
  assert.equal(proxy.asked[0].request.selected, '🏯'.repeat(60));
  assert.equal(proxy.asked[0].request.unitHint, '建'.repeat(40));
  await requestReadingViaProxy({ proxy, kind: 'edit', text: '消して', selected: '小屋', unitHint: '' });
  assert.equal(proxy.asked[1].request.selected, '小屋');
  assert.equal(proxy.asked[1].request.unitHint, '');
});

// (2026-12-15, ch.80) which key answered: the registered key skipped for the owner's key is told to onOwnKey; a failure keeps it
test('an answer made with the owner key after the registered key was skipped calls onOwnKey with its usage', async () => {
  const proxy = fakeProxy({ ok: true, text: JSON.stringify(sampleBlueprint), model: 'm', usage, via: 'owner', ownKey: 'limit' });
  const seen = [];
  const result = await requestReadingViaProxy({ proxy, kind: 'blueprint', text: '森', mode: 'auto', onOwnKey: (ownKey, u) => seen.push([ownKey, u]) });
  assert.deepEqual(result, { ...readBlueprint(sampleBlueprint), readBy: 'm' }, 'the reading itself carries nothing new');
  assert.deepEqual(seen, [['limit', usage]]);
  const plain = [];
  await requestReadingViaProxy({ proxy: fakeProxy({ ok: true, text: JSON.stringify(sampleBlueprint), model: 'm', usage, via: 'own' }), kind: 'blueprint', text: '森', mode: 'auto', onOwnKey: (...a) => plain.push(a) });
  assert.deepEqual(plain, []);
});

test('a failure after the registered key was tried keeps ownKey on the error', async () => {
  const error = await requestReadingViaProxy({ proxy: fakeProxy({ ok: false, code: 'ai_busy', usage, ownKey: 'invalid' }), kind: 'blueprint', text: 'a', mode: 'auto' }).then(() => null, e => e);
  assert.equal(error.ownKey, 'invalid');
  const plain = await requestReadingViaProxy({ proxy: fakeProxy({ ok: false, code: 'ai_busy' }), kind: 'blueprint', text: 'a', mode: 'auto' }).then(() => null, e => e);
  assert.equal('ownKey' in plain, false);
});

// (2026-12-15, ch.80 final fixes) the owner key answered: its notice is told before the answer is read, so an
// unreadable answer (a counted call) still says so; a kept registered key the server did not use is 'missing'
test('onOwnKey hears before the answer is read, even when the answer cannot be read', async () => {
  for (const text of ['not json', '{"mode":']) {
    const seen = [];
    const error = await requestReadingViaProxy({ proxy: fakeProxy({ ok: true, text, model: 'm', usage, via: 'owner', ownKey: 'limit' }), kind: 'blueprint', text: '森', mode: 'auto', onOwnKey: (ownKey, u) => seen.push([ownKey, u]) }).then(() => null, e => e);
    assert.ok(error, text);
    assert.notEqual(error.code, 'AI_PROXY');
    assert.equal('ownKey' in error, false, 'not 「登録したキーも使えませんでした」: the owner key did answer');
    assert.deepEqual(seen, [['limit', usage]], text);
  }
});

test('a kept registered key the owner key replaced: onOwnKey missing; a failure carries missing', async () => {
  const seen = [];
  await requestReadingViaProxy({ proxy: fakeProxy({ ok: true, text: JSON.stringify(sampleBlueprint), model: 'm', usage, via: 'owner' }), kind: 'blueprint', text: '森', mode: 'auto', ownKeyExpected: true, onOwnKey: (ownKey, u) => seen.push([ownKey, u]) });
  assert.deepEqual(seen, [['missing', usage]]);
  await requestReadingViaProxy({ proxy: fakeProxy({ ok: true, text: JSON.stringify(sampleBlueprint), model: 'm', usage, via: 'owner' }), kind: 'blueprint', text: '森', mode: 'auto', onOwnKey: (ownKey, u) => seen.push([ownKey, u]) });
  await requestReadingViaProxy({ proxy: fakeProxy({ ok: true, text: JSON.stringify(sampleBlueprint), model: 'm', usage, via: 'own' }), kind: 'blueprint', text: '森', mode: 'auto', ownKeyExpected: true, onOwnKey: (ownKey, u) => seen.push([ownKey, u]) });
  assert.equal(seen.length, 1);
  const error = await requestReadingViaProxy({ proxy: fakeProxy({ ok: false, code: 'user_limit', usage, via: 'owner' }), kind: 'blueprint', text: 'a', mode: 'auto', ownKeyExpected: true }).then(() => null, e => e);
  assert.equal(error.ownKey, 'missing');
});

test('onUsage hears which key path the usage came from', async () => {
  const seen = [];
  await requestReadingViaProxy({ proxy: fakeProxy({ ok: true, text: JSON.stringify(sampleBlueprint), model: 'm', usage, via: 'owner' }), kind: 'blueprint', text: '森', mode: 'auto', onUsage: (u, via) => seen.push([u, via]) });
  await requestReadingViaProxy({ proxy: fakeProxy({ ok: false, code: 'ai_timeout', usage, via: 'own' }), kind: 'blueprint', text: '森', mode: 'auto', onUsage: (u, via) => seen.push([u, via]) }).catch(() => {});
  assert.deepEqual(seen, [[usage, 'owner'], [usage, 'own']]);
});
