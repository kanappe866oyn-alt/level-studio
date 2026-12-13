// (2026-12-13, ch.78) The page's saved-stages client (src/core/stageCloud.js): web calls go to /api/stages,
// the desktop app goes through window.levelStudioDesktop.stages and never fetches.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createStageCloud, toBase64, fromBase64, STAGE_LIMITS, checkTitle, defaultTitle, formatBytes, formatSavedAt, messageFor } from '../src/core/stageCloud.js';

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const never = () => { throw new Error('fetch must not be called'); };
// (ch.78) on the web the body is the base64 text of the gzip bytes, both ways
const b64 = bytes => Buffer.from(bytes).toString('base64');
const bodyBytes = init => { assert.equal(typeof init.body, 'string'); return new Uint8Array(Buffer.from(init.body, 'base64')); };

test('web list/save/open/rename/remove call the right URLs, methods and headers', async () => {
  const seen = [];
  const project = { name: 'x', objects: [1, 2] };
  const fetchImpl = async (url, init) => {
    seen.push({ url, init });
    if (init.method === 'GET' && url === '/api/stages') return json(200, { stages: [], usage: { count: 0, bytes: 0 }, limits: { count: 30, bytes: 20971520 } });
    if (init.method === 'GET') return new Response(b64(gzipSync(JSON.stringify(project))), { status: 200, headers: { 'X-Stage-Title': encodeURIComponent('森の城'), 'X-Stage-Updated': '1234' } });
    if (init.method === 'DELETE') return json(200, { ok: true });
    return json(200, { stage: { id: 'a b', title: 't', bytes: 1, createdAt: 1, updatedAt: 2 } });
  };
  const cloud = createStageCloud({ fetchImpl, desktop: null });
  const list = await cloud.list();
  assert.equal(list.ok, true);
  assert.deepEqual(list.limits, { count: 30, bytes: 20971520 });
  assert.equal(seen[0].url, '/api/stages');
  assert.equal(seen[0].init.credentials, 'same-origin');

  const created = await cloud.save({ title: '森の城', project });
  assert.equal(created.ok, true);
  assert.equal(seen[1].url, '/api/stages');
  assert.equal(seen[1].init.method, 'POST');
  assert.equal(seen[1].init.headers['X-Stage-Title'], encodeURIComponent('森の城'));
  assert.equal(seen[1].init.headers['Content-Type'], 'text/plain; charset=us-ascii');
  assert.ok(seen[1].init.body.startsWith('H4sI'));
  assert.equal(seen[1].init.headers['X-Stage-Base'], undefined);

  await cloud.save({ id: 'a b', title: 't', base: 99, project });
  assert.equal(seen[2].url, '/api/stages/a%20b');
  assert.equal(seen[2].init.method, 'PUT');
  assert.equal(seen[2].init.headers['X-Stage-Base'], '99');
  await cloud.save({ id: 'a b', title: 't', base: 'force', project });
  assert.equal(seen[3].init.headers['X-Stage-Base'], 'force');

  const opened = await cloud.open('a b');
  assert.deepEqual(opened, { ok: true, project, title: '森の城', updatedAt: 1234 });
  assert.equal(seen[4].url, '/api/stages/a%20b');

  await cloud.rename('a b', '新しい名前');
  assert.equal(seen[5].init.method, 'PATCH');
  assert.deepEqual(JSON.parse(seen[5].init.body), { title: '新しい名前' });
  assert.equal(seen[5].init.headers['Content-Type'], 'application/json');

  assert.equal((await cloud.remove('a b')).ok, true);
  assert.equal(seen[6].init.method, 'DELETE');
  assert.equal(seen[6].url, '/api/stages/a%20b');
});

test('save gzips and open gunzips back to the same project', async () => {
  const project = { name: '日本語🌲', objects: Array.from({ length: 50 }, (_, i) => ({ i })) };
  let sent;
  const fetchImpl = async (url, init) => {
    if (init.method === 'POST') { sent = bodyBytes(init); return json(200, { stage: { id: 's' } }); }
    return new Response(b64(sent), { status: 200, headers: { 'X-Stage-Title': 'x', 'X-Stage-Updated': '5' } });
  };
  const cloud = createStageCloud({ fetchImpl, desktop: null });
  await cloud.save({ title: 'x', project });
  assert.equal(sent[0], 0x1f);
  assert.equal(sent[1], 0x8b);
  assert.deepEqual(JSON.parse(gunzipSync(sent).toString('utf8')), project);
  assert.deepEqual((await cloud.open('s')).project, project);
});

test('open: a body that is not gzip JSON is bad_stage; a missing stage keeps the server code', async () => {
  const cloud = createStageCloud({ desktop: null, fetchImpl: async () => new Response('plain text', { status: 200 }) });
  assert.deepEqual(await cloud.open('s'), { ok: false, code: 'bad_stage' });
  const notJson = createStageCloud({ desktop: null, fetchImpl: async () => new Response(b64(gzipSync('not json')), { status: 200 }) });
  assert.deepEqual(await notJson.open('s'), { ok: false, code: 'bad_stage' });
  // raw gzip bytes (not base64), broken base64, and base64 of something that is not gzip
  for (const body of [gzipSync('{"a":1}'), 'H4sI!!!!', 'H4sIAAAA====', b64(Buffer.from('{"a":1}'))]) {
    const cloud2 = createStageCloud({ desktop: null, fetchImpl: async () => new Response(body, { status: 200 }) });
    assert.deepEqual(await cloud2.open('s'), { ok: false, code: 'bad_stage' });
  }
  assert.deepEqual(await createStageCloud({ desktop: null, fetchImpl: async () => json(404, { error: 'not_found' }) }).open('s'), { ok: false, code: 'not_found' });
});

test('a few MB of gzip goes out as base64 and comes back whole', async () => {
  // hex of random bytes gzips to about half: ~5 MB of text -> ~2.6 MB gzip -> ~3.5 MB of base64
  const project = { blob: Array.from({ length: 40 }, () => Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(65536))).toString('hex')).join('') };
  let sent;
  const fetchImpl = async (url, init) => {
    if (init.method === 'POST') { sent = init.body; return json(200, { stage: { id: 's' } }); }
    return new Response(sent, { status: 200 });
  };
  const cloud = createStageCloud({ fetchImpl, desktop: null });
  assert.equal((await cloud.save({ title: 'x', project })).ok, true);
  assert.ok(sent.length > 2 * 1048576, 'big enough that one String.fromCharCode call would overflow the stack');
  assert.equal(sent, b64(Buffer.from(sent, 'base64')), 'standard base64 with = padding');
  assert.deepEqual((await cloud.open('s')).project, project);
});

test('save refuses over 20MB before sending', async () => {
  // base64 of random bytes still holds 6 bits per character, so 23 MB of it gzips to about 17.5 MB: use 30 MB
  const chunks = [];
  for (let i = 0; i < 450; i++) chunks.push(Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(65536))).toString('base64'));
  const project = { blob: chunks.join('') };
  const cloud = createStageCloud({ fetchImpl: never, desktop: null });
  const result = await cloud.save({ title: 'big', project });
  assert.deepEqual(result, { ok: false, code: 'too_big' });
});

test('save with an id and no base fails fast; an invalid title is bad_title', async () => {
  const cloud = createStageCloud({ fetchImpl: never, desktop: null });
  assert.deepEqual(await cloud.save({ id: 'a', title: 't', project: {} }), { ok: false, code: 'bad_request' });
  assert.deepEqual(await cloud.save({ title: '', project: {} }), { ok: false, code: 'bad_title' });
  assert.deepEqual(await cloud.rename('a', 'x\ny'), { ok: false, code: 'bad_title' });
});

test('save maps 401 to signed_out, and server codes pass through', async () => {
  const code = async (status, body) => (await createStageCloud({ desktop: null, fetchImpl: async () => json(status, body) }).save({ title: 't', project: {} })).code;
  assert.equal(await code(401, { error: 'signed_out' }), 'signed_out');
  assert.equal(await code(401, {}), 'signed_out');
  assert.equal(await code(409, { error: 'newer_on_server' }), 'newer_on_server');
  assert.equal(await code(413, { error: 'too_many' }), 'too_many');
  assert.equal(await code(502, '<html>'), 'http_502');
  const offline = createStageCloud({ desktop: null, fetchImpl: async () => { throw new TypeError('offline'); } });
  assert.deepEqual(await offline.save({ title: 't', project: {} }), { ok: false, code: 'network' });
  assert.deepEqual(await offline.list(), { ok: false, code: 'network' });
});

test('a server that never answers → timeout', async () => {
  const hang = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
  const cloud = createStageCloud({ fetchImpl: hang, desktop: null, timeoutMs: 30, longMs: 30 });
  assert.deepEqual(await cloud.list(), { ok: false, code: 'timeout' });
  assert.deepEqual(await cloud.save({ title: 't', project: {} }), { ok: false, code: 'timeout' });
  assert.deepEqual(await cloud.open('s'), { ok: false, code: 'timeout' });
});

test('desktop client never calls fetch and passes Uint8Array bytes', async () => {
  const project = { name: 'd' };
  const calls = [];
  const desktop = {
    list: async () => { calls.push(['list']); return { ok: true, stages: [], usage: {}, limits: {} }; },
    save: async arg => { calls.push(['save', arg]); return { ok: true, stage: { id: 'n' } }; },
    open: async id => { calls.push(['open', id]); return { ok: true, bytes: new Uint8Array(gzipSync(JSON.stringify(project))), title: 'T', updatedAt: 7 }; },
    rename: async (id, title) => { calls.push(['rename', id, title]); return { ok: true }; },
    remove: async id => { calls.push(['remove', id]); return { ok: true }; },
  };
  const cloud = createStageCloud({ fetchImpl: never, desktop });
  await cloud.list();
  await cloud.save({ id: 'n', title: 't', base: 3, project });
  assert.ok(calls[1][1].bytes instanceof Uint8Array);
  assert.equal(calls[1][1].id, 'n');
  assert.equal(calls[1][1].base, 3);
  assert.deepEqual(JSON.parse(gunzipSync(calls[1][1].bytes).toString('utf8')), project);
  assert.deepEqual(await cloud.open('n'), { ok: true, project, title: 'T', updatedAt: 7 });
  await cloud.rename('n', 'u');
  await cloud.remove('n');
  assert.deepEqual(calls.map(c => c[0]), ['list', 'save', 'open', 'rename', 'remove']);
  const broken = createStageCloud({ fetchImpl: never, desktop: { list: async () => { throw new Error('ipc'); } } });
  assert.deepEqual(await broken.list(), { ok: false, code: 'network' });
});

test('checkTitle / defaultTitle', () => {
  assert.equal(STAGE_LIMITS.count, 30);
  assert.equal(STAGE_LIMITS.bytes, 20971520);
  assert.equal(checkTitle('  森  '), '森');
  assert.equal(checkTitle(''), null);
  assert.equal(checkTitle('a\nb'), null);
  assert.equal(checkTitle('🌲'.repeat(60)).length, 120);
  assert.equal(checkTitle('🌲'.repeat(61)), null);
  assert.equal([...defaultTitle('🌲'.repeat(70))].length, 60);
  assert.equal(defaultTitle('  森の城  \n二行目'), '森の城');
  assert.equal(defaultTitle(''), '無題の作品');
  assert.equal(defaultTitle('  \n  '), '無題の作品');
  assert.equal(defaultTitle(undefined), '無題の作品');
});

test('formatBytes / formatSavedAt', () => {
  assert.equal(formatBytes(120 * 1024), '120KB');
  assert.equal(formatBytes(1.5 * 1024 * 1024), '1.5MB');
  assert.equal(formatBytes(0), '0KB');
  assert.equal(formatBytes(83), '1KB'); // a saved stage never reads as empty
  assert.equal(formatBytes(1536), '2KB');
  assert.equal(formatSavedAt(new Date(2026, 11, 13, 15, 20).getTime(), new Date(2026, 11, 14).getTime()), '12月13日 15:20');
  assert.equal(formatSavedAt(new Date(2026, 0, 5, 9, 3).getTime(), new Date(2026, 11, 14).getTime()), '1月5日 09:03');
});

test('messageFor covers every server code', () => {
  assert.equal(messageFor('too_many'), '保存できる作品は30個までです。いらない作品を消してから保存してください。');
  assert.equal(messageFor('too_big'), 'この作品は大きすぎて保存できません（1人20MBまで）。いらない作品を消すか、「保存」でJSONファイルに残してください。');
  assert.equal(messageFor('server_full'), '今はサーバーがいっぱいで保存できません。「保存」でJSONファイルに残してください。');
  assert.equal(messageFor('signed_out'), 'ログインが切れました。もう一度ログインしてください。作業中の作品はそのまま残っています。');
  assert.equal(messageFor('newer_on_server'), 'この作品は、別の場所でもっと新しく保存されています。上書きしますか？');
  assert.equal(messageFor('bad_title'), '名前は1〜60文字で、改行などは使えません。');
  assert.equal(messageFor('not_found'), 'この作品は見つかりませんでした。消されたかもしれません。');
  assert.equal(messageFor('bad_stage'), 'この作品は開けませんでした。');
  const other = '今は保存できません。時間をおいて試してください。作業中の作品はそのまま残っています。';
  for (const code of ['network', 'timeout', 'bad_request', 'bad_response', 'http_500', 'bad_origin', 'not_gzip', 'whatever', undefined]) assert.equal(messageFor(code), other);
});

test('toBase64 / fromBase64 match Buffer, with or without the built-in Uint8Array base64', () => {
  for (const size of [0, 1, 2, 3, 0x8000, 0x8001, 100000]) {
    const random = globalThis.crypto.getRandomValues(new Uint8Array(Math.min(size, 65536)));
    const pattern = new Uint8Array(size).map((_, i) => (i * 131 + 7) & 255);
    for (const data of [random, pattern]) {
      const text = toBase64(data);
      assert.equal(text, Buffer.from(data).toString('base64'));
      assert.deepEqual([...fromBase64(text)], [...data]);
    }
  }
  assert.throws(() => fromBase64('H4sI!!!!'));
  // when the runtime has the built-ins, they are used
  const own = Object.assign(new Uint8Array([1, 2]), { toBase64: () => 'BUILTIN' });
  assert.equal(toBase64(own), 'BUILTIN');
  const had = Object.getOwnPropertyDescriptor(Uint8Array, 'fromBase64');
  Uint8Array.fromBase64 = () => new Uint8Array([9]);
  try { assert.deepEqual([...fromBase64('AAAA')], [9]); } finally { if (had) Object.defineProperty(Uint8Array, 'fromBase64', had); else delete Uint8Array.fromBase64; }
});
