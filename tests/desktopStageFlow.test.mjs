// (2026-12-13, ch.78) Stage calls from the desktop main process (desktop/stageFlow.mjs) with a fake fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStageFlow } from '../desktop/stageFlow.mjs';

const SERVER = 'https://level-studio.pages.dev';
const flowWith = (fetch, token = async () => 'TOK', extra = {}) => createStageFlow({ server: SERVER, fetch, token, ...extra });
const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('adds the Bearer token and the title header', async () => {
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url, init }); return jsonResponse({ stage: { id: 's1' } }); };
  const result = await flowWith(fetch).save({ title: '日本語 ステージ', bytes: new Uint8Array([0x1f, 0x8b, 8, 1]) });
  assert.deepEqual(result, { ok: true, stage: { id: 's1' } });
  assert.equal(calls[0].url, `${SERVER}/api/stages`);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer TOK');
  assert.equal(calls[0].init.headers['X-Stage-Title'], encodeURIComponent('日本語 ステージ'));
  // (ch.78) the page hands bytes; the main process sends their base64 text
  assert.equal(calls[0].init.body, Buffer.from([0x1f, 0x8b, 8, 1]).toString('base64'));
  assert.ok(calls[0].init.body.startsWith('H4sI'));
  assert.equal(calls[0].init.headers['Content-Type'], 'text/plain; charset=us-ascii');
  await flowWith(fetch).save({ id: 'abc', title: 't', base: 123, bytes: new Uint8Array([0x1f, 0x8b]) });
  assert.equal(calls[1].url, `${SERVER}/api/stages/abc`);
  assert.equal(calls[1].init.method, 'PUT');
  assert.equal(calls[1].init.headers['X-Stage-Base'], '123');
});

test('no token → signed_out without calling fetch', async () => {
  let called = 0;
  const flow = flowWith(async () => { called++; return jsonResponse({}); }, async () => null);
  for (const run of [() => flow.list(), () => flow.save({ title: 't', bytes: new Uint8Array(2) }), () => flow.open('a'), () => flow.rename('a', 't'), () => flow.remove('a')]) {
    assert.deepEqual(await run(), { ok: false, code: 'signed_out' });
  }
  assert.equal(called, 0);
});

test('a server 401 is signed_out and the token is left alone', async () => {
  const result = await flowWith(async () => jsonResponse({ error: 'signed_out' }, 401)).list();
  assert.deepEqual(result, { ok: false, code: 'signed_out' });
});

test('a server that never answers ends as timeout', async () => {
  const flow = flowWith(() => new Promise(() => {}), async () => 'TOK', { shortMs: 100, longMs: 100 });
  assert.deepEqual(await flow.list(), { ok: false, code: 'timeout' });
  assert.deepEqual(await flow.save({ title: 't', bytes: new Uint8Array(2) }), { ok: false, code: 'timeout' });
});

test('a network failure is network', async () => {
  assert.deepEqual(await flowWith(async () => { throw new TypeError('offline'); }).remove('a'), { ok: false, code: 'network' });
});

test('open returns the bytes with title and updatedAt', async () => {
  const fetch = async () => new Response(Buffer.from([0x1f, 0x8b, 9]).toString('base64'), { status: 200, headers: { 'X-Stage-Title': encodeURIComponent('池'), 'X-Stage-Updated': '42' } });
  const result = await flowWith(fetch).open('a');
  assert.equal(result.ok, true);
  assert.ok(result.bytes instanceof Uint8Array);
  assert.deepEqual([...result.bytes], [0x1f, 0x8b, 9]);
  assert.equal(result.title, '池');
  assert.equal(result.updatedAt, 42);
});

test('error codes from the server come through', async () => {
  for (const [status, code] of [[409, 'newer_on_server'], [413, 'too_many'], [404, 'not_found'], [507, 'server_full']]) {
    assert.deepEqual(await flowWith(async () => jsonResponse({ error: code }, status)).open('a'), { ok: false, code });
  }
  assert.deepEqual(await flowWith(async () => new Response('<html>', { status: 502 })).list(), { ok: false, code: 'http_502' });
});

test('list, rename and remove', async () => {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    if (init.method === 'GET') return jsonResponse({ stages: [], usage: { count: 0, bytes: 0 }, limits: { count: 30, bytes: 1 } });
    if (init.method === 'PATCH') return jsonResponse({ stage: { id: 'a', title: 'n' } });
    return jsonResponse({ ok: true });
  };
  const flow = flowWith(fetch);
  assert.deepEqual(await flow.list(), { ok: true, stages: [], usage: { count: 0, bytes: 0 }, limits: { count: 30, bytes: 1 } });
  assert.deepEqual(await flow.rename('a', 'n'), { ok: true, stage: { id: 'a', title: 'n' } });
  assert.deepEqual(await flow.remove('a'), { ok: true });
  assert.equal(calls[1].init.headers['Content-Type'], 'application/json');
  assert.equal(calls[1].init.body, JSON.stringify({ title: 'n' }));
  assert.equal(calls[2].init.method, 'DELETE');
});
