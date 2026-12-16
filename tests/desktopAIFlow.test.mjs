// (2026-12-14, ch.79) AI proxy calls from the desktop main process (desktop/aiFlow.mjs) with a fake fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAIFlow } from '../desktop/aiFlow.mjs';

const SERVER = 'https://level-studio.pages.dev';
const flowWith = (fetch, token = async () => 'TOK', extra = {}) => createAIFlow({ server: SERVER, fetch, token, ...extra });
const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status });
const USAGE = { used: 1, limit: 20, resetAt: 1790000000000 };

test('adds the Bearer token, posts JSON and drops unknown fields', async () => {
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url, init }); return jsonResponse({ text: 'ans', model: 'gemini-3.5-flash-lite', usage: USAGE }); };
  const result = await flowWith(fetch).ask({ kind: 'edit', text: '橋', selected: '広場', unitHint: 'm', apiKey: 'SECRET', Authorization: 'x', extra: 1 });
  assert.deepEqual(result, { ok: true, text: 'ans', model: 'gemini-3.5-flash-lite', usage: USAGE });
  assert.equal(calls[0].url, `${SERVER}/api/ai/ask`);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer TOK');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].init.body), { kind: 'edit', text: '橋', selected: '広場', unitHint: 'm' });
});

test('keeps every known field for blueprint and review', async () => {
  const bodies = [];
  const fetch = async (url, init) => { bodies.push(JSON.parse(init.body)); return jsonResponse({ text: 't', model: 'm', usage: USAGE }); };
  await flowWith(fetch).ask({ kind: 'blueprint', text: 'a', mode: 'fps' });
  await flowWith(fetch).ask({ kind: 'review', mode: 'fps', rationale: 'r', scene: [{ id: 1 }] });
  assert.deepEqual(bodies, [{ kind: 'blueprint', text: 'a', mode: 'fps' }, { kind: 'review', mode: 'fps', rationale: 'r', scene: [{ id: 1 }] }]);
});

test('no token → signed_out without calling fetch', async () => {
  let called = 0;
  const flow = flowWith(async () => { called++; return jsonResponse({}); }, async () => null);
  assert.deepEqual(await flow.ask({ kind: 'blueprint', text: 'x' }), { ok: false, code: 'signed_out' });
  assert.deepEqual(await flow.usage(), { ok: false, code: 'signed_out' });
  assert.equal(called, 0);
});

test('unknown kind is bad_request without calling fetch', async () => {
  let called = 0;
  const flow = flowWith(async () => { called++; return jsonResponse({}); });
  for (const request of [undefined, {}, { kind: 'usage' }, { kind: 'hack' }]) assert.deepEqual(await flow.ask(request), { ok: false, code: 'bad_request' });
  assert.equal(called, 0);
});

test('error responses pass code and usage; 401 is signed_out', async () => {
  assert.deepEqual(await flowWith(async () => jsonResponse({ error: 'site_limit', usage: USAGE }, 429)).ask({ kind: 'blueprint', text: 'x' }), { ok: false, code: 'site_limit', usage: USAGE });
  assert.deepEqual(await flowWith(async () => jsonResponse({ error: 'signed_out' }, 401)).ask({ kind: 'blueprint', text: 'x' }), { ok: false, code: 'signed_out' });
  assert.deepEqual(await flowWith(async () => new Response('x', { status: 502 })).usage(), { ok: false, code: 'http_502' });
});

test('network failure and a slow server', async () => {
  assert.deepEqual(await flowWith(async () => { throw new TypeError('x'); }).ask({ kind: 'blueprint', text: 'x' }), { ok: false, code: 'network' });
  const slow = flowWith(() => new Promise(() => {}), undefined, { waitMs: { blueprint: 20, edit: 20, review: 20, usage: 20 } });
  assert.deepEqual(await slow.ask({ kind: 'edit', text: 'x' }), { ok: false, code: 'timeout' });
  assert.deepEqual(await slow.usage(), { ok: false, code: 'timeout' });
});

test('usage is a GET with the Bearer token and returns plain data without the token', async () => {
  const calls = [];
  const result = await flowWith(async (url, init) => { calls.push({ url, init }); return jsonResponse({ ready: true, ...USAGE }); }).usage();
  assert.deepEqual(result, { ok: true, ready: true, ...USAGE });
  assert.equal(calls[0].url, `${SERVER}/api/ai/usage`);
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer TOK');
  const ask = await flowWith(async () => jsonResponse({ text: 't', model: 'm', usage: USAGE })).ask({ kind: 'review', mode: 'fps' });
  assert.ok(!JSON.stringify([result, ask]).includes('TOK'));
});

test('a 200 without text is bad_response', async () => {
  assert.deepEqual(await flowWith(async () => jsonResponse({ model: 'm' })).ask({ kind: 'blueprint', text: 'x' }), { ok: false, code: 'bad_response' });
});

test('keeps via and ownKey on answers, ownKey on errors, ownKey on usage', async () => {
  const ok = await flowWith(async () => jsonResponse({ text: 't', model: 'm', via: 'owner', ownKey: 'limit', usage: USAGE })).ask({ kind: 'blueprint', text: 'x' });
  assert.deepEqual(ok, { ok: true, text: 't', model: 'm', usage: USAGE, via: 'owner', ownKey: 'limit' });
  const own = await flowWith(async () => jsonResponse({ text: 't', model: 'm', via: 'own', usage: USAGE })).ask({ kind: 'blueprint', text: 'x' });
  assert.deepEqual(own, { ok: true, text: 't', model: 'm', usage: USAGE, via: 'own' });
  const err = await flowWith(async () => jsonResponse({ error: 'user_limit', via: 'owner', ownKey: 'invalid', usage: USAGE }, 429)).ask({ kind: 'edit', text: 'x' });
  assert.deepEqual(err, { ok: false, code: 'user_limit', usage: USAGE, via: 'owner', ownKey: 'invalid' });
  // (ch.80 final fixes) via on errors too; a bad via is dropped
  const ownErr = await flowWith(async () => jsonResponse({ error: 'ai_timeout', via: 'own', usage: USAGE }, 504)).ask({ kind: 'edit', text: 'x' });
  assert.deepEqual(ownErr, { ok: false, code: 'ai_timeout', usage: USAGE, via: 'own' });
  const odd = await flowWith(async () => jsonResponse({ error: 'ai_timeout', via: 5 }, 504)).ask({ kind: 'edit', text: 'x' });
  assert.deepEqual(odd, { ok: false, code: 'ai_timeout' });
  const usage = await flowWith(async () => jsonResponse({ ready: true, used: 1, limit: 20, resetAt: 5, ownKey: { last4: 'a1B2' } })).usage();
  assert.deepEqual(usage, { ok: true, ready: true, used: 1, limit: 20, resetAt: 5, ownKey: { last4: 'a1B2' } });
});
