// (2026-12-15, ch.80) My page calls from the desktop main process (desktop/accountPageFlow.mjs) with a fake fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccountPageFlow } from '../desktop/accountPageFlow.mjs';

const SERVER = 'https://level-studio.pages.dev';
const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status });
const make = (fetch, extra = {}) => createAccountPageFlow({ server: SERVER, fetch, token: async () => 'TOK', ...extra });
const ACCOUNT = { user: { id: 'u1' }, key: { last4: 'abcd', createdAt: 1, usable: true }, keyReady: true, stages: 2 };

test('get sends the Bearer token and returns plain data without the token', async () => {
  const calls = [];
  const result = await make(async (url, init) => { calls.push({ url, init }); return jsonResponse(ACCOUNT); }).get();
  assert.deepEqual(result, { ok: true, ...ACCOUNT });
  assert.equal(calls[0].url, `${SERVER}/api/account`);
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer TOK');
  assert.doesNotMatch(JSON.stringify(result), /TOK/);
});

test('setKey posts only the key; deleteKey is DELETE', async () => {
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url, init }); return jsonResponse({ key: init.method === 'POST' ? { last4: 'wxyz', createdAt: 2 } : null }); };
  const flow = make(fetch);
  assert.deepEqual(await flow.setKey('K'.repeat(30)), { ok: true, key: { last4: 'wxyz', createdAt: 2 } });
  assert.deepEqual(await flow.deleteKey(), { ok: true, key: null });
  assert.equal(calls[0].url, `${SERVER}/api/account/key`);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer TOK');
  assert.deepEqual(JSON.parse(calls[0].init.body), { key: 'K'.repeat(30) });
  assert.equal(calls[1].init.method, 'DELETE');
  assert.equal(calls[1].url, `${SERVER}/api/account/key`);
});

test('non-string key or confirm is bad_request without calling fetch', async () => {
  let called = 0;
  const flow = make(async () => { called++; return jsonResponse({}); });
  for (const value of [undefined, null, 5, {}, ['a']]) {
    assert.deepEqual(await flow.setKey(value), { ok: false, code: 'bad_request' });
    assert.deepEqual(await flow.deleteAccount(value), { ok: false, code: 'bad_request' });
  }
  assert.equal(called, 0);
});

test('no token → signed_out without calling fetch', async () => {
  let called = 0;
  const flow = make(async () => { called++; return jsonResponse({}); }, { token: async () => null });
  assert.deepEqual(await flow.get(), { ok: false, code: 'signed_out' });
  assert.deepEqual(await flow.setKey('x'), { ok: false, code: 'signed_out' });
  assert.deepEqual(await flow.deleteKey(), { ok: false, code: 'signed_out' });
  assert.deepEqual(await flow.deleteAccount('削除'), { ok: false, code: 'signed_out' });
  assert.equal(called, 0);
});

test('error codes pass through; 401 is signed_out; other statuses are http_N', async () => {
  for (const code of ['bad_key', 'not_ready', 'key_rejected', 'check_failed']) {
    assert.deepEqual(await make(async () => jsonResponse({ error: code }, 400)).setKey('x'), { ok: false, code });
  }
  assert.deepEqual(await make(async () => jsonResponse({ error: 'signed_out' }, 401)).get(), { ok: false, code: 'signed_out' });
  assert.deepEqual(await make(async () => new Response('x', { status: 502 })).get(), { ok: false, code: 'http_502' });
  assert.deepEqual(await make(async () => new Response('{', { status: 200 })).get(), { ok: false, code: 'bad_response' });
});

test('network failure, slow server (key check has its own limit)', async () => {
  assert.deepEqual(await make(async () => { throw new TypeError('x'); }).get(), { ok: false, code: 'network' });
  const slow = make(() => new Promise(() => {}), { waitMs: 20, keyWaitMs: 20 });
  assert.deepEqual(await slow.get(), { ok: false, code: 'timeout' });
  assert.deepEqual(await slow.setKey('x'), { ok: false, code: 'timeout' });
});

test('deleteAccount sends the confirm word and calls onDeleted once on success only', async () => {
  const calls = [];
  let deleted = 0;
  const flow = make(async (url, init) => { calls.push({ url, init }); return jsonResponse({ deleted: true }); }, { onDeleted: async () => { deleted++; } });
  assert.deepEqual(await flow.deleteAccount('削除'), { ok: true, deleted: true });
  assert.equal(calls[0].url, `${SERVER}/api/account`);
  assert.equal(calls[0].init.method, 'DELETE');
  assert.deepEqual(JSON.parse(calls[0].init.body), { confirm: '削除' });
  assert.equal(deleted, 1);
  for (const response of [jsonResponse({ error: 'bad_request' }, 400), jsonResponse({ error: 'signed_out' }, 401), new Response('x', { status: 500 })]) {
    assert.equal((await make(async () => response, { onDeleted: async () => { deleted++; } }).deleteAccount('x')).ok, false);
  }
  assert.equal(deleted, 1);
});

test('a failing onDeleted does not turn a deleted account into an error', async () => {
  const flow = make(async () => jsonResponse({ deleted: true }), { onDeleted: async () => { throw new Error('disk'); } });
  assert.deepEqual(await flow.deleteAccount('削除'), { ok: true, deleted: true });
});
