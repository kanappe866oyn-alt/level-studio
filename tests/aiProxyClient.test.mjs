// (2026-12-14, ch.79) The page's AI proxy client (src/core/aiProxy.js) with a fake fetch and a fake desktop bridge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAIProxy } from '../src/core/aiProxy.js';

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status });
const USAGE = { used: 3, limit: 20, resetAt: 1790000000000 };
const web = (fetchImpl, waitMs) => createAIProxy({ fetchImpl, desktop: null, ...(waitMs ? { waitMs } : {}) });

test('web: success returns text, model and usage; request is same-origin JSON', async () => {
  const calls = [];
  const client = web(async (url, init) => { calls.push({ url, init }); return jsonResponse({ text: '{"a":1}', model: 'gemini-3.5-flash-lite', usage: USAGE }); });
  const result = await client.ask({ kind: 'blueprint', text: '雪の城', mode: 'fps' });
  assert.deepEqual(result, { ok: true, text: '{"a":1}', model: 'gemini-3.5-flash-lite', usage: USAGE });
  assert.equal(calls[0].url, '/api/ai/ask');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.credentials, 'same-origin');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].init.body), { kind: 'blueprint', text: '雪の城', mode: 'fps' });
});

test('web: 429 passes the code and usage through', async () => {
  const client = web(async () => jsonResponse({ error: 'user_limit', usage: USAGE }, 429));
  assert.deepEqual(await client.ask({ kind: 'edit', text: 'x' }), { ok: false, code: 'user_limit', usage: USAGE });
});

test('web: other server codes pass through; unknown body becomes http_<status>', async () => {
  assert.deepEqual(await web(async () => jsonResponse({ error: 'ai_timeout' }, 504)).ask({ kind: 'review' }), { ok: false, code: 'ai_timeout' });
  assert.deepEqual(await web(async () => new Response('oops', { status: 500 })).ask({ kind: 'review' }), { ok: false, code: 'http_500' });
});

test('web: 401 is signed_out', async () => {
  assert.deepEqual(await web(async () => jsonResponse({ error: 'signed_out' }, 401)).ask({ kind: 'blueprint', text: 'x' }), { ok: false, code: 'signed_out' });
  assert.deepEqual(await web(async () => jsonResponse({ error: 'signed_out' }, 401)).usage(), { ok: false, code: 'signed_out' });
});

test('web: fetch throwing is network; 200 without text is bad_response', async () => {
  assert.deepEqual(await web(async () => { throw new TypeError('fail'); }).ask({ kind: 'blueprint', text: 'x' }), { ok: false, code: 'network' });
  assert.deepEqual(await web(async () => jsonResponse({ model: 'm' })).ask({ kind: 'blueprint', text: 'x' }), { ok: false, code: 'bad_response' });
});

test('web: abort via signal resolves aborted at once, even if fetch ignores the signal', async () => {
  const controller = new AbortController();
  const client = web(() => new Promise(() => {}));
  const pending = client.ask({ kind: 'review' }, { signal: controller.signal });
  controller.abort();
  assert.deepEqual(await pending, { ok: false, code: 'aborted' });
  assert.deepEqual(await client.ask({ kind: 'review' }, { signal: controller.signal }), { ok: false, code: 'aborted' });
});

test('web: a slow server is timeout, using the per-kind limit', async () => {
  const client = web(() => new Promise(() => {}), { blueprint: 20, edit: 20, review: 20, usage: 20 });
  assert.deepEqual(await client.ask({ kind: 'edit', text: 'x' }), { ok: false, code: 'timeout' });
  assert.deepEqual(await client.usage(), { ok: false, code: 'timeout' });
});

test('web: usage reads the server answer', async () => {
  const client = web(async url => { assert.equal(url, '/api/ai/usage'); return jsonResponse({ ready: true, ...USAGE }); });
  assert.deepEqual(await client.usage(), { ok: true, ready: true, ...USAGE });
});

test('desktop: goes through the bridge; no fetch; bad answers become bad_response; abort stops waiting', async () => {
  let fetched = 0;
  const seen = [];
  const bridge = {
    ask: async request => { seen.push(request); return { ok: true, text: 't', model: 'm', usage: USAGE }; },
    usage: async () => ({ ok: true, ready: true, ...USAGE }),
  };
  const client = createAIProxy({ fetchImpl: async () => { fetched++; }, desktop: bridge });
  assert.deepEqual(await client.ask({ kind: 'blueprint', text: 'x', mode: 'fps' }), { ok: true, text: 't', model: 'm', usage: USAGE });
  assert.deepEqual(seen, [{ kind: 'blueprint', text: 'x', mode: 'fps' }]);
  assert.deepEqual(await client.usage(), { ok: true, ready: true, ...USAGE });
  assert.equal(fetched, 0);
  assert.deepEqual(await createAIProxy({ desktop: { ask: async () => 'junk', usage: async () => null } }).ask({ kind: 'edit' }), { ok: false, code: 'bad_response' });
  assert.deepEqual(await createAIProxy({ desktop: { ask: async () => { throw new Error('x'); }, usage: async () => null } }).ask({ kind: 'edit' }), { ok: false, code: 'network' });
  const controller = new AbortController();
  const hanging = createAIProxy({ desktop: { ask: () => new Promise(() => {}), usage: async () => null } }).ask({ kind: 'review' }, { signal: controller.signal });
  controller.abort();
  assert.deepEqual(await hanging, { ok: false, code: 'aborted' });
});

test('web: via and ownKey pass through on success; ownKey passes on errors and usage', async () => {
  const ok = await web(async () => jsonResponse({ text: 't', model: 'm', via: 'owner', ownKey: 'limit', usage: USAGE })).ask({ kind: 'blueprint', text: 'x' });
  assert.deepEqual(ok, { ok: true, text: 't', model: 'm', usage: USAGE, via: 'owner', ownKey: 'limit' });
  const own = await web(async () => jsonResponse({ text: 't', model: 'm', via: 'own', usage: USAGE })).ask({ kind: 'blueprint', text: 'x' });
  assert.deepEqual(own, { ok: true, text: 't', model: 'm', usage: USAGE, via: 'own' });
  const err = await web(async () => jsonResponse({ error: 'ai_failed', via: 'owner', ownKey: 'invalid', usage: USAGE }, 502)).ask({ kind: 'edit', text: 'x' });
  assert.deepEqual(err, { ok: false, code: 'ai_failed', usage: USAGE, via: 'owner', ownKey: 'invalid' });
  // (ch.80 final fixes) via on errors too; a bad via is dropped
  const ownErr = await web(async () => jsonResponse({ error: 'ai_timeout', via: 'own', usage: USAGE }, 504)).ask({ kind: 'edit', text: 'x' });
  assert.deepEqual(ownErr, { ok: false, code: 'ai_timeout', usage: USAGE, via: 'own' });
  const odd = await web(async () => jsonResponse({ error: 'ai_timeout', via: 5 }, 504)).ask({ kind: 'edit', text: 'x' });
  assert.deepEqual(odd, { ok: false, code: 'ai_timeout' });
  const usage = await web(async () => jsonResponse({ ready: true, used: 1, limit: 20, resetAt: 5, ownKey: { last4: 'a1B2' } })).usage();
  assert.deepEqual(usage, { ok: true, ready: true, used: 1, limit: 20, resetAt: 5, ownKey: { last4: 'a1B2' } });
  const none = await web(async () => jsonResponse({ ready: true, used: 1, limit: 20, resetAt: 5, ownKey: null })).usage();
  assert.equal(none.ownKey, null);
});

test('desktop bridge results keep via and ownKey as given', async () => {
  const result = { ok: true, text: 't', model: 'm', usage: USAGE, via: 'owner', ownKey: 'invalid' };
  assert.deepEqual(await createAIProxy({ desktop: { ask: async () => result, usage: async () => ({ ok: true, ownKey: null }) } }).ask({ kind: 'edit', text: 'x' }), result);
});
