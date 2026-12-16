// (2026-12-15, ch.80) The my page client (src/core/accountPage.js) with a fake fetch and a fake desktop bridge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccountPage, MY_PAGE_TEXT, keyMessage, keyRegisteredText, deleteConfirmText } from '../src/core/accountPage.js';

const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status });
const web = fetchImpl => createAccountPage({ fetchImpl, desktop: null });
const INFO = { user: { name: 'a', email: 'a@example.com', picture: '' }, key: { last4: 'a1B2', createdAt: 1, usable: true }, keyReady: true, stages: 3 };

test('web get: GET /api/account, same-origin, body spread into the result', async () => {
  const calls = [];
  const result = await web(async (url, init) => { calls.push({ url, init }); return jsonResponse(INFO); }).get();
  assert.deepEqual(result, { ok: true, ...INFO });
  assert.equal(calls[0].url, '/api/account');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.credentials, 'same-origin');
});

test('web setKey: POST /api/account/key with { key }', async () => {
  const calls = [];
  const result = await web(async (url, init) => { calls.push({ url, init }); return jsonResponse({ key: { last4: 'a1B2', createdAt: 5 } }); }).setKey('AIza-key');
  assert.deepEqual(result, { ok: true, key: { last4: 'a1B2', createdAt: 5 } });
  assert.equal(calls[0].url, '/api/account/key');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.credentials, 'same-origin');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].init.body), { key: 'AIza-key' });
});

test('web deleteKey: DELETE /api/account/key', async () => {
  const calls = [];
  const result = await web(async (url, init) => { calls.push({ url, init }); return jsonResponse({ key: null }); }).deleteKey();
  assert.deepEqual(result, { ok: true, key: null });
  assert.equal(calls[0].url, '/api/account/key');
  assert.equal(calls[0].init.method, 'DELETE');
  assert.equal(calls[0].init.credentials, 'same-origin');
});

test('web deleteAccount: DELETE /api/account with { confirm }', async () => {
  const calls = [];
  const result = await web(async (url, init) => { calls.push({ url, init }); return jsonResponse({ deleted: true }); }).deleteAccount('削除');
  assert.deepEqual(result, { ok: true, deleted: true });
  assert.equal(calls[0].url, '/api/account');
  assert.equal(calls[0].init.method, 'DELETE');
  assert.deepEqual(JSON.parse(calls[0].init.body), { confirm: '削除' });
});

test('web: 4xx/5xx bodies become { ok: false, code }; the key is not echoed', async () => {
  for (const [code, status] of [['bad_key', 400], ['key_rejected', 400], ['not_ready', 503], ['check_failed', 502], ['bad_request', 400], ['bad_origin', 403]]) {
    assert.deepEqual(await web(async () => jsonResponse({ error: code }, status)).setKey('k'), { ok: false, code });
  }
  assert.deepEqual(await web(async () => new Response('oops', { status: 500 })).get(), { ok: false, code: 'http_500' });
});

test('web: 401 is signed_out even without a body', async () => {
  assert.deepEqual(await web(async () => new Response('', { status: 401 })).get(), { ok: false, code: 'signed_out' });
});

test('web: fetch throwing is network; 200 that is not JSON is bad_response; abort is timeout', async () => {
  assert.deepEqual(await web(async () => { throw new TypeError('fail'); }).get(), { ok: false, code: 'network' });
  assert.deepEqual(await web(async () => new Response('x', { status: 200 })).get(), { ok: false, code: 'bad_response' });
  assert.deepEqual(await web(async () => { throw new DOMException('t', 'TimeoutError'); }).get(), { ok: false, code: 'timeout' });
});

test('desktop: the bridge is used (no fetch) and its plain data passes through', async () => {
  const seen = [];
  const desktop = {
    get: async () => { seen.push(['get']); return { ok: true, ...INFO }; },
    setKey: async key => { seen.push(['setKey', key]); return { ok: false, code: 'key_rejected' }; },
    deleteKey: async () => { seen.push(['deleteKey']); return { ok: true, key: null }; },
    deleteAccount: async confirm => { seen.push(['deleteAccount', confirm]); return { ok: true, deleted: true }; },
  };
  const client = createAccountPage({ fetchImpl: async () => { throw new Error('no fetch'); }, desktop });
  assert.deepEqual(await client.get(), { ok: true, ...INFO });
  assert.deepEqual(await client.setKey('K'), { ok: false, code: 'key_rejected' });
  assert.deepEqual(await client.deleteKey(), { ok: true, key: null });
  assert.deepEqual(await client.deleteAccount('削除'), { ok: true, deleted: true });
  assert.deepEqual(seen, [['get'], ['setKey', 'K'], ['deleteKey'], ['deleteAccount', '削除']]);
});

test('desktop: a throwing or malformed bridge never throws', async () => {
  const boom = createAccountPage({ desktop: { get: async () => { throw new Error('x'); }, setKey: async () => 'odd', deleteKey: async () => null, deleteAccount: async () => undefined } });
  assert.deepEqual(await boom.get(), { ok: false, code: 'network' });
  assert.deepEqual(await boom.setKey('k'), { ok: false, code: 'bad_response' });
  assert.deepEqual(await boom.deleteKey(), { ok: false, code: 'bad_response' });
  assert.deepEqual(await boom.deleteAccount('削除'), { ok: false, code: 'bad_response' });
});

test('keyMessage: the four known codes, anything else is a generic line', () => {
  assert.equal(keyMessage('key_rejected'), 'このキーは使えませんでした');
  assert.equal(keyMessage('check_failed'), '確かめられませんでした。少したってからもう一度');
  assert.equal(keyMessage('not_ready'), 'キーの登録は準備中です');
  assert.equal(keyMessage('bad_key'), 'キーの形が違います');
  assert.match(keyMessage('network'), /時間をおいて/);
  assert.match(keyMessage('toString'), /時間をおいて/);
});

test('copy: fixed texts from the spec, including the unusable-key line', () => {
  assert.equal(MY_PAGE_TEXT.keyUnusable, '登録したキーが使えなくなりました。登録し直してください');
  assert.equal(MY_PAGE_TEXT.keyNotReady, 'キーの登録は準備中です');
  assert.equal(MY_PAGE_TEXT.notCounted, '登録したキーで使う分は数えません');
  assert.equal(keyRegisteredText('a1B2', new Date(2026, 11, 15, 12).getTime()), '登録済み（末尾 …a1B2・12月15日）');
  assert.match(deleteConfirmText(3), /作品3個・登録したキー・AIの記録・ログインの記録がすべて消え、元に戻せません。消すには『削除』と入力してください。/);
});
