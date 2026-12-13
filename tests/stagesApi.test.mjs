// (ch.78) The stage-saving API (functions/_lib/stages.js) called directly with Request objects.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { randomBytes } from 'node:crypto';
import { createTestDB } from './helpers/d1Stub.mjs';
import { upsertUser, createSession } from '../functions/_lib/session.js';
import { LIMITS, checkTitle, handleList, handleCreate, handleRead, handleReplace, handleRename, handleDelete } from '../functions/_lib/stages.js';

const SITE = 'https://level-studio.pages.dev';
const NOW = Date.UTC(2026, 11, 13, 12, 0, 0);

async function setup(sub = 's1') {
  const db = createTestDB();
  return { db, ...(await addUser(db, sub)) };
}
async function addUser(db, sub) {
  const user = await upsertUser(db, { sub, email: `${sub}@example.com` }, NOW);
  const web = await createSession(db, user.id, 'web', NOW);
  const desktop = await createSession(db, user.id, 'desktop', NOW);
  return { user, cookie: `__Host-ls_session=${web.token}`, bearer: `Bearer ${desktop.token}` };
}
// (ch.78) bodies travel as base64 text of the gzip bytes; sizes and limits are in gzip bytes
const b64 = bytes => Buffer.from(bytes).toString('base64');
const gz = text => b64(gzipSync(text));
const fakeGzipBytes = size => Buffer.concat([Buffer.from([0x1f, 0x8b, 0x08]), randomBytes(size - 3)]);
const fakeGzip = size => b64(fakeGzipBytes(size));
const readText = async res => res.text();
const req = (method, path, { body, title, base, json, cookie, bearer, origin = SITE, contentLength } = {}) => {
  const headers = {};
  if (contentLength !== undefined) headers['content-length'] = String(contentLength);
  if (cookie) headers.cookie = cookie;
  if (bearer) headers.authorization = bearer;
  if (origin && method !== 'GET') headers.origin = origin;
  if (title !== undefined) headers['x-stage-title'] = encodeURIComponent(title);
  if (base !== undefined) headers['x-stage-base'] = String(base);
  let payload = body;
  if (json !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(json); }
  return new Request(`${SITE}${path}`, { method, headers, body: payload });
};
const create = async (env, who, body = gz('{"a":1}'), title = '作品', now = NOW) =>
  handleCreate({ request: req('POST', '/api/stages', { body, title, cookie: who.cookie }), env }, { now });
const seed = (db, userId, id, bytes) => db.raw.exec(`INSERT INTO stages (id, user_id, title, bytes, chunks, created_at, updated_at) VALUES ('${id}','${userId}','t',${bytes},0,1,1)`);
const chunkCount = (db, id) => db.raw.prepare('SELECT COUNT(*) AS n FROM stage_chunks WHERE stage_id = ?').get(id).n;
const gzipBytesOf = text => Buffer.from(text, 'base64').length;

test('create, list, read round-trip', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  const body = gz('{"hello":"world"}');
  const res = await create(env, who, body, '最初の作品');
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const { stage } = await res.json();
  assert.deepEqual(Object.keys(stage).sort(), ['bytes', 'createdAt', 'id', 'title', 'updatedAt']);
  assert.equal(stage.title, '最初の作品');
  assert.equal(stage.bytes, gzipBytesOf(body), 'bytes are gzip bytes, not base64 characters');
  const list = await (await handleList({ request: req('GET', '/api/stages', { cookie: who.cookie }), env })).json();
  assert.equal(list.stages.length, 1);
  assert.equal(list.stages[0].id, stage.id);
  assert.deepEqual(list.usage, { count: 1, bytes: gzipBytesOf(body) });
  assert.deepEqual(list.limits, { count: 30, bytes: 20971520 });
  const read = await handleRead({ request: req('GET', `/api/stages/${stage.id}`, { cookie: who.cookie }), env, params: { id: stage.id } });
  assert.equal(read.status, 200);
  assert.equal(read.headers.get('content-type'), 'text/plain; charset=us-ascii');
  assert.equal(read.headers.get('cache-control'), 'no-store');
  assert.equal(decodeURIComponent(read.headers.get('x-stage-title')), '最初の作品');
  assert.equal(read.headers.get('x-stage-updated'), String(NOW));
  assert.equal(await readText(read), body);
  // (ch.78) chunks are stored as TEXT strings, never BLOBs (D1 in a Worker turns BLOBs into slow number arrays)
  assert.equal(db.raw.prepare("SELECT typeof(data) AS t FROM stage_chunks WHERE stage_id = ?").get(stage.id).t, 'text');
});

test('list is newest first', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  const a = (await (await create(env, who, gz('a'), 'A', NOW)).json()).stage;
  const b = (await (await create(env, who, gz('b'), 'B', NOW + 1000)).json()).stage;
  const list = await (await handleList({ request: req('GET', '/api/stages', { cookie: who.cookie }), env })).json();
  assert.deepEqual(list.stages.map(s => s.id), [b.id, a.id]);
});

test('chunk edges round-trip', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  // LIMITS.chunk is in base64 characters: 750,000 gzip bytes = exactly 1,000,000 characters
  for (const [size, chunks] of [[750000, 1], [750001, 2], [2500000, 4]]) {
    const body = fakeGzip(size);
    const { stage } = await (await create(env, who, body)).json();
    assert.equal(stage.bytes, size);
    assert.equal(chunkCount(db, stage.id), chunks);
    const read = await handleRead({ request: req('GET', `/api/stages/${stage.id}`, { cookie: who.cookie }), env, params: { id: stage.id } });
    assert.equal(await readText(read), body);
  }
});

test('replace overwrites and drops old chunks', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  const { stage } = await (await create(env, who, fakeGzip(2500000), '長い', NOW)).json();
  assert.ok(chunkCount(db, stage.id) >= 3);
  const small = fakeGzip(10000);
  const res = await handleReplace({ request: req('PUT', `/api/stages/${stage.id}`, { body: small, title: '短い', base: stage.updatedAt, cookie: who.cookie }), env, params: { id: stage.id } }, { now: NOW + 5000 });
  assert.equal(res.status, 200);
  const next = (await res.json()).stage;
  assert.equal(next.title, '短い');
  assert.equal(next.bytes, 10000);
  assert.equal(next.createdAt, stage.createdAt);
  assert.ok(next.updatedAt > stage.updatedAt);
  assert.equal(chunkCount(db, stage.id), 1);
  const read = await handleRead({ request: req('GET', `/api/stages/${stage.id}`, { cookie: who.cookie }), env, params: { id: stage.id } });
  assert.equal(await readText(read), small);
});

test('replace with an old base is 409 newer_on_server; force wins', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  const { stage } = await (await create(env, who, gz('x'), 'T', NOW)).json();
  const put = (base, body) => handleReplace({ request: req('PUT', `/api/stages/${stage.id}`, { body, title: 'T2', base, cookie: who.cookie }), env, params: { id: stage.id } }, { now: NOW + 9000 });
  const stale = await put(stage.updatedAt - 1, gz('y'));
  assert.equal(stale.status, 409);
  assert.deepEqual(await stale.json(), { error: 'newer_on_server' });
  assert.equal((await put('force', gz('z'))).status, 200);
});

test('rename: ok, and a bad title is 400 bad_title', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  const { stage } = await (await create(env, who)).json();
  const patch = json => handleRename({ request: req('PATCH', `/api/stages/${stage.id}`, { json, cookie: who.cookie }), env, params: { id: stage.id } }, { now: NOW + 1000 });
  const ok = await patch({ title: '新しい名前' });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).stage.title, '新しい名前');
  const bad = await patch({ title: '   ' });
  assert.equal(bad.status, 400);
  assert.deepEqual(await bad.json(), { error: 'bad_title' });
  assert.equal((await patch({})).status, 400);
});

test('delete removes the stage and its chunks', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  const { stage } = await (await create(env, who, fakeGzip(1500000))).json();
  assert.equal(chunkCount(db, stage.id), 2); // 2,000,000 base64 characters
  const del = await handleDelete({ request: req('DELETE', `/api/stages/${stage.id}`, { cookie: who.cookie }), env, params: { id: stage.id } });
  assert.equal(del.status, 200);
  const read = await handleRead({ request: req('GET', `/api/stages/${stage.id}`, { cookie: who.cookie }), env, params: { id: stage.id } });
  assert.equal(read.status, 404);
  assert.equal(chunkCount(db, stage.id), 0);
});

test("another person's stage is 404 for read, replace, rename, delete", async () => {
  const { db, ...owner } = await setup('s1');
  const other = await addUser(db, 's2');
  const env = { DB: db };
  const { stage } = await (await create(env, owner)).json();
  const params = { id: stage.id };
  const c = other.cookie;
  const results = [
    await handleRead({ request: req('GET', `/api/stages/${stage.id}`, { cookie: c }), env, params }),
    await handleReplace({ request: req('PUT', `/api/stages/${stage.id}`, { body: gz('x'), title: 'T', base: 'force', cookie: c }), env, params }, { now: NOW }),
    await handleRename({ request: req('PATCH', `/api/stages/${stage.id}`, { json: { title: 'T' }, cookie: c }), env, params }, { now: NOW }),
    await handleDelete({ request: req('DELETE', `/api/stages/${stage.id}`, { cookie: c }), env, params }),
  ];
  assert.deepEqual(results.map(r => r.status), [404, 404, 404, 404]);
  assert.equal(chunkCount(db, stage.id), 1);
  const list = await (await handleList({ request: req('GET', '/api/stages', { cookie: c }), env })).json();
  assert.deepEqual(list.stages, []);
});

test('signed out is 401 everywhere', async () => {
  const { db } = await setup();
  const env = { DB: db };
  const params = { id: 'nope' };
  const results = [
    await handleList({ request: req('GET', '/api/stages'), env }),
    await handleCreate({ request: req('POST', '/api/stages', { body: gz('x'), title: 'T' }), env }, { now: NOW }),
    await handleRead({ request: req('GET', '/api/stages/nope'), env, params }),
    await handleReplace({ request: req('PUT', '/api/stages/nope', { body: gz('x'), title: 'T', base: 'force' }), env, params }, { now: NOW }),
    await handleRename({ request: req('PATCH', '/api/stages/nope', { json: { title: 'T' } }), env, params }, { now: NOW }),
    await handleDelete({ request: req('DELETE', '/api/stages/nope'), env, params }),
  ];
  assert.deepEqual(results.map(r => r.status), [401, 401, 401, 401, 401, 401]);
  assert.deepEqual(await results[0].json(), { error: 'signed_out' });
});

test('cookie writes from another origin are 403; bearer writes need no origin', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  const evil = await handleCreate({ request: req('POST', '/api/stages', { body: gz('x'), title: 'T', cookie: who.cookie, origin: 'https://evil.example' }), env }, { now: NOW });
  assert.equal(evil.status, 403);
  assert.deepEqual(await evil.json(), { error: 'bad_origin' });
  const none = await handleCreate({ request: req('POST', '/api/stages', { body: gz('x'), title: 'T', cookie: who.cookie, origin: null }), env }, { now: NOW });
  assert.equal(none.status, 403);
  const ok = await handleCreate({ request: req('POST', '/api/stages', { body: gz('x'), title: 'T', bearer: who.bearer, origin: null }), env }, { now: NOW });
  assert.equal(ok.status, 200);
  const list = await handleList({ request: req('GET', '/api/stages', { bearer: who.bearer }), env });
  assert.equal((await list.json()).stages.length, 1);
});

test('title limits', () => {
  assert.equal(checkTitle('a'.repeat(60)), 'a'.repeat(60));
  assert.equal(checkTitle('a'.repeat(61)), null);
  assert.equal(checkTitle('🌲'.repeat(60)), '🌲'.repeat(60));
  assert.equal(checkTitle('🌲'.repeat(61)), null);
  assert.equal(checkTitle(''), null);
  assert.equal(checkTitle('   '), null);
  assert.equal(checkTitle('a\nb'), null);
  assert.equal(checkTitle('  森の道  '), '森の道');
  assert.equal(checkTitle(undefined), null);
  assert.equal(checkTitle(5), null);
});

test('a bad title header is 400 bad_title', async () => {
  const { db, ...who } = await setup();
  const res = await handleCreate({ request: req('POST', '/api/stages', { body: gz('x'), title: 'a\nb', cookie: who.cookie }), env: { DB: db } }, { now: NOW });
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'bad_title' });
});

test('not gzip is 400 not_gzip', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  // not starting with "H4sI" (base64 of 1f 8b 08), too short, or a length that is not a multiple of 4
  for (const body of ['{"plain":"json"}', '', 'H4s', b64(Buffer.from('{"plain":"json!"}')), fakeGzip(12) + 'A', gz('x').slice(0, -1)]) {
    const res = await create(env, who, body);
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'not_gzip' });
  }
});

test('limits: 30 stages, 20 MB per person, 300 MB per site', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  for (let i = 0; i < LIMITS.count; i++) assert.equal((await create(env, who)).status, 200);
  const many = await create(env, who);
  assert.equal(many.status, 413);
  assert.deepEqual(await many.json(), { error: 'too_many' });

  const big = await setup();
  seed(big.db, big.user.id, 'full', LIMITS.bytes - 10);
  const over = await create({ DB: big.db }, big, gz('{"a":1}'.repeat(10)));
  assert.equal(over.status, 413);
  assert.deepEqual(await over.json(), { error: 'too_big' });
  const exact = await create({ DB: big.db }, big, fakeGzip(10));
  assert.equal(exact.status, 200);

  const site = await setup('s5');
  const neighbour = await addUser(site.db, 's6');
  seed(site.db, neighbour.user.id, 'huge', LIMITS.siteBytes);
  const full = await create({ DB: site.db }, site);
  assert.equal(full.status, 507);
  assert.deepEqual(await full.json(), { error: 'server_full' });
});

test('a replace that shrinks a stage is allowed even when the site is full', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  const { stage } = await (await create(env, who, fakeGzip(5000), 'T', NOW)).json();
  const neighbour = await addUser(db, 's2');
  seed(db, neighbour.user.id, 'huge', LIMITS.siteBytes);
  const put = body => handleReplace({ request: req('PUT', `/api/stages/${stage.id}`, { body, title: 'T', base: 'force', cookie: who.cookie }), env, params: { id: stage.id } }, { now: NOW + 1000 });
  assert.equal((await put(fakeGzip(2000))).status, 200);
  const grow = await put(fakeGzip(9000));
  assert.equal(grow.status, 507);
  assert.deepEqual(await grow.json(), { error: 'server_full' });
});

test('a single stage over 20 MB is too_big', async () => {
  const { db, ...who } = await setup();
  const res = await create({ DB: db }, who, fakeGzip(LIMITS.bytes + 1));
  assert.equal(res.status, 413);
  assert.deepEqual(await res.json(), { error: 'too_big' });
});

test('gzip size counts the = padding of the base64 body', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  for (const size of [12, 13, 14]) { // 0, 2 and 1 trailing '='
    const body = fakeGzip(size);
    assert.equal(body.length % 4, 0);
    const { stage } = await (await create(env, who, body)).json();
    assert.equal(stage.bytes, size);
  }
});

test('the Content-Length precheck uses the base64 size of 20 MB', async () => {
  const { db, ...who } = await setup();
  const env = { DB: db };
  const most = Math.ceil(LIMITS.bytes / 3) * 4;
  const post = contentLength => handleCreate({ request: req('POST', '/api/stages', { body: gz('x'), title: 'T', cookie: who.cookie, contentLength }), env }, { now: NOW });
  const over = await post(most + 1);
  assert.equal(over.status, 413);
  assert.deepEqual(await over.json(), { error: 'too_big' });
  assert.equal((await post(most)).status, 200, 'a declared size of exactly 20 MB in base64 is not refused early');
});

test('the site cap is 300 MB of gzip bytes (about 400 MB stored as base64, under D1 500 MB)', () => {
  assert.equal(LIMITS.siteBytes, 300 * 1024 * 1024);
  assert.equal(LIMITS.chunk, 1000000);
});
