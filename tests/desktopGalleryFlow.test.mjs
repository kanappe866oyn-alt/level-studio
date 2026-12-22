// (2026-12-22) Gallery calls from the desktop main process (desktop/galleryFlow.mjs) with a fake fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGalleryFlow } from '../desktop/galleryFlow.mjs';

const SERVER = 'https://level-studio.pages.dev';
const flowWith = (fetch, token = async () => 'TOK', extra = {}) => createGalleryFlow({ server: SERVER, fetch, token, ...extra });
const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('publish: POST with Bearer and headers, then PUT thumb without the data: prefix', async () => {
  const calls = [];
  const fetch = async (url, init) => { calls.push({ url, init }); return init.method === 'POST' ? jsonResponse({ item: { id: 'g1', updatedAt: 4 } }) : jsonResponse({ ok: true }); };
  const bytes = new Uint8Array([0x1f, 0x8b, 8, 1]);
  const result = await flowWith(fetch).publish({ stageId: 's1', title: '日本語', sentence: '森の城', fromItem: 'x', bytes, thumbDataUrl: 'data:image/jpeg;base64,/9j/AAAA' });
  assert.deepEqual(result, { ok: true, item: { id: 'g1', updatedAt: 4 } });
  assert.equal(calls[0].url, `${SERVER}/api/gallery`);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer TOK');
  assert.equal(calls[0].init.headers['X-Gallery-Stage'], 's1');
  assert.equal(calls[0].init.headers['X-Gallery-Title'], encodeURIComponent('日本語'));
  assert.equal(calls[0].init.headers['X-Gallery-Sentence'], encodeURIComponent('森の城'));
  assert.equal(calls[0].init.headers['X-Gallery-From'], 'x');
  assert.equal(calls[0].init.body, Buffer.from(bytes).toString('base64'));
  assert.equal(calls[1].url, `${SERVER}/api/gallery/g1/thumb`);
  assert.equal(calls[1].init.method, 'PUT');
  assert.equal(calls[1].init.body, '/9j/AAAA');
  assert.equal(calls[1].init.headers.Authorization, 'Bearer TOK');
});

test('publish: a failed POST does not PUT; bad arguments are bad_request', async () => {
  const methods = [];
  const flow = flowWith(async (url, init) => { methods.push(init.method); return jsonResponse({ error: 'too_many' }, 413); });
  const args = { stageId: 's', title: 't', sentence: 'x', bytes: new Uint8Array(2), thumbDataUrl: 'data:image/jpeg;base64,/9j/AAAA' };
  assert.deepEqual(await flow.publish(args), { ok: false, code: 'too_many' });
  assert.deepEqual(methods, ['POST']);
  assert.deepEqual(await flow.publish({ ...args, thumbDataUrl: 'x' }), { ok: false, code: 'bad_request' });
});

test('no token → signed_out without calling fetch', async () => {
  let called = 0;
  const flow = flowWith(async () => { called++; return jsonResponse({}); }, async () => null);
  const bytes = new Uint8Array(2);
  for (const run of [() => flow.list(), () => flow.open('a'), () => flow.thumb('a'), () => flow.publish({ stageId: 's', title: 't', sentence: 'x', bytes, thumbDataUrl: 'data:image/jpeg;base64,/9j/AAAA' }), () => flow.remove('a'), () => flow.profile(), () => flow.setProfile('ねこ'), () => flow.count('walk', 'a')]) {
    assert.deepEqual(await run(), { ok: false, code: 'signed_out' });
  }
  assert.equal(called, 0);
});

test('list builds the query; 403 is not_school; 401 is signed_out', async () => {
  const urls = [];
  const flow = flowWith(async url => { urls.push(url); return jsonResponse({ error: 'not_school' }, 403); });
  assert.deepEqual(await flow.list({ cursor: 9, sentenceKey: 'k', school: 't' }), { ok: false, code: 'not_school' });
  assert.equal(urls[0], `${SERVER}/api/gallery?cursor=9&sentence=k&school=t`);
  assert.deepEqual(await flowWith(async () => jsonResponse({}, 401)).list(), { ok: false, code: 'signed_out' });
});

test('open returns bytes with title and sentence; thumb returns a data URL', async () => {
  const open = await flowWith(async () => new Response(Buffer.from([0x1f, 0x8b, 9]).toString('base64'), { headers: { 'X-Gallery-Title': encodeURIComponent('池'), 'X-Gallery-Sentence': encodeURIComponent('池の家'), 'X-Gallery-Updated': '42' } })).open('a');
  assert.deepEqual([...open.bytes], [0x1f, 0x8b, 9]);
  assert.equal(open.title, '池');
  assert.equal(open.sentence, '池の家');
  assert.equal(open.updatedAt, 42);
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  const thumb = await flowWith(async () => new Response(jpeg, { headers: { 'Content-Type': 'image/jpeg' } })).thumb('a');
  assert.deepEqual(thumb, { ok: true, dataUrl: `data:image/jpeg;base64,${jpeg.toString('base64')}` });
  assert.ok(thumb.dataUrl.startsWith('data:image/jpeg;base64,/9j/'));
});

test('count, profile and remove use the server paths', async () => {
  const calls = [];
  const flow = flowWith(async (url, init) => { calls.push(`${init.method} ${url.replace(SERVER, '')}`); return jsonResponse({ counted: true, nickname: 'ねこ' }); });
  await flow.count('walk', 'g1');
  await flow.count('try', 'g1');
  await flow.count('compare', 'k1');
  assert.deepEqual(await flow.count('bogus', 'x'), { ok: false, code: 'bad_request' });
  await flow.profile();
  await flow.setProfile('ねこ');
  await flow.remove('g1');
  assert.deepEqual(calls, ['POST /api/gallery/g1/walk', 'POST /api/gallery/g1/try', 'POST /api/gallery/sentence/k1/compare', 'GET /api/gallery/profile', 'PUT /api/gallery/profile', 'DELETE /api/gallery/g1']);
});

test('timeout and network failures', async () => {
  assert.deepEqual(await flowWith(() => new Promise(() => {}), async () => 'TOK', { shortMs: 100 }).list(), { ok: false, code: 'timeout' });
  assert.deepEqual(await flowWith(async () => { throw new TypeError('offline'); }).remove('a'), { ok: false, code: 'network' });
});

test('list mine and the admin schools list', async () => {
  const urls = [];
  const flow = flowWith(async url => { urls.push(url); return jsonResponse({ schools: [{ school: 't', label: 'a.ac.jp', items: 1 }], items: [] }); });
  await flow.list({ mine: true });
  assert.deepEqual(await flow.schools(), { ok: true, schools: [{ school: 't', label: 'a.ac.jp', items: 1 }] });
  assert.deepEqual(urls, [`${SERVER}/api/gallery?mine=1`, `${SERVER}/api/gallery/schools`]);
});

test('publish: noSentence sends X-Gallery-No-Sentence: 1 and drops From', async () => {
  const calls = [];
  const fetch = async (url, init) => { calls.push(init); return init.method === 'POST' ? jsonResponse({ item: { id: 'g1', updatedAt: 4 } }) : jsonResponse({ ok: true }); };
  const args = { stageId: 's1', title: '題', sentence: '題', fromItem: 'x', bytes: new Uint8Array([0x1f, 0x8b, 8, 1]), thumbDataUrl: 'data:image/jpeg;base64,/9j/AAAA' };
  await flowWith(fetch).publish({ ...args, noSentence: true });
  assert.equal(calls[0].headers['X-Gallery-No-Sentence'], '1');
  assert.equal('X-Gallery-From' in calls[0].headers, false);
  await flowWith(fetch).publish(args);
  assert.equal('X-Gallery-No-Sentence' in calls[2].headers, false);
  assert.equal(calls[2].headers['X-Gallery-From'], 'x');
});
