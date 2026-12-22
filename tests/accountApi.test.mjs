// (2026-12-15, ch.80) My page endpoints (functions/_lib/account.js) called directly with Request objects and a fake Google.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDB } from './helpers/d1Stub.mjs';
import { base64Url } from '../functions/_lib/crypto.js';
import { upsertUser, createSession } from '../functions/_lib/session.js';
import { handleAccount, handleSetKey, handleDeleteKey, handleDeleteAccount } from '../functions/_lib/account.js';
import { saveKey } from '../functions/_lib/userKeys.js';

const SITE = 'https://level-studio.pages.dev';
const NOW = Date.UTC(2026, 11, 15, 12, 0, 0);
const SECRET = base64Url(new Uint8Array(32).fill(7));
const KEY = 'AIzaSy' + 'b'.repeat(33);
const CHECK_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite';

async function addUser(db, sub) {
  const user = await upsertUser(db, { sub, email: `${sub}@example.com`, name: sub }, NOW);
  const web = await createSession(db, user.id, 'web', NOW);
  const desktop = await createSession(db, user.id, 'desktop', NOW);
  return { user, cookie: `__Host-ls_session=${web.token}`, bearer: `Bearer ${desktop.token}` };
}

async function setup() {
  const db = createTestDB();
  const a = await addUser(db, 'a');
  return { db, ...a, a, env: { DB: db, USER_KEY_SECRET: SECRET } };
}

const req = (method, path, body, { cookie, bearer, origin = SITE } = {}) => {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (bearer) headers.authorization = bearer;
  if (origin && method !== 'GET') headers.origin = origin;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return new Request(`${SITE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
};

const reply = status => new Response('{}', { status, headers: { 'content-type': 'application/json' } });
function fakeGoogle(script = () => reply(200)) {
  const calls = [];
  return { calls, fetchImpl: async (url, init) => { calls.push({ url, init }); return script(init); } };
}

// the key check logs only its status; captured here so no test prints it and none can leak the key
const logs = [];
const original = { warn: console.warn, log: console.log, error: console.error, info: console.info };
test.before(() => { for (const name of Object.keys(original)) console[name] = (...args) => logs.push(args.map(String).join(' ')); });
test.after(() => { Object.assign(console, original); });

const setKey = (s, body, { google = fakeGoogle(), env = s.env, timeoutMs, cookie = s.cookie, bearer, origin } = {}) =>
  handleSetKey({ request: req('POST', '/api/account/key', body, { cookie, bearer, origin }), env }, { now: NOW, fetchImpl: google.fetchImpl, ...(timeoutMs ? { timeoutMs } : {}) });
const count = (s, table, column = 'user_id', id = s.user.id) => s.db.raw.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`).get(id).n;

test('signed out is 401 for all four', async () => {
  const s = await setup();
  const ctx = (method, path, body) => ({ request: req(method, path, body), env: s.env });
  for (const res of [
    await handleAccount(ctx('GET', '/api/account'), { now: NOW }),
    await handleSetKey(ctx('POST', '/api/account/key', { key: KEY }), { now: NOW, fetchImpl: fakeGoogle().fetchImpl }),
    await handleDeleteKey(ctx('DELETE', '/api/account/key'), { now: NOW }),
    await handleDeleteAccount(ctx('DELETE', '/api/account', { confirm: '削除' }), { now: NOW }),
  ]) {
    assert.equal(res.status, 401);
    assert.equal((await res.json()).error, 'signed_out');
  }
  assert.equal(s.db.raw.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
});

test('cookie from another site is 403 for writes; bearer needs no origin', async () => {
  const s = await setup();
  const google = fakeGoogle();
  const bad = 'https://evil.example';
  let res = await setKey(s, { key: KEY }, { google, origin: bad });
  assert.equal(res.status, 403);
  assert.equal((await res.json()).error, 'bad_origin');
  res = await handleDeleteKey({ request: req('DELETE', '/api/account/key', undefined, { cookie: s.cookie, origin: bad }), env: s.env }, { now: NOW });
  assert.equal(res.status, 403);
  res = await handleDeleteAccount({ request: req('DELETE', '/api/account', { confirm: '削除' }, { cookie: s.cookie, origin: bad }), env: s.env }, { now: NOW });
  assert.equal(res.status, 403);
  assert.equal(google.calls.length, 0);
  assert.equal(count(s, 'users', 'id'), 1);
  res = await setKey(s, { key: KEY }, { google, cookie: undefined, bearer: s.bearer, origin: null });
  assert.equal(res.status, 200);
});

test('POST key: bad shape is 400 bad_key and Google is not called', async () => {
  const s = await setup();
  const google = fakeGoogle();
  for (const body of [{ key: 'short' }, { key: 'a b'.repeat(10) }, { key: 123 }, {}, { key: 'x'.repeat(201) }]) {
    const res = await setKey(s, body, { google });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'bad_key');
  }
  const res = await handleSetKey({ request: new Request(`${SITE}/api/account/key`, { method: 'POST', headers: { cookie: s.cookie, origin: SITE }, body: 'not json' }), env: s.env }, { now: NOW, fetchImpl: google.fetchImpl });
  assert.equal(res.status, 400);
  assert.equal(google.calls.length, 0);
  assert.equal(count(s, 'user_keys'), 0);
});

test('POST key: no or broken secret is 503 not_ready, Google not called', async () => {
  const s = await setup();
  for (const USER_KEY_SECRET of [undefined, 'tooshort']) {
    const google = fakeGoogle();
    const res = await setKey(s, { key: KEY }, { google, env: { DB: s.db, USER_KEY_SECRET } });
    assert.equal(res.status, 503);
    assert.equal((await res.json()).error, 'not_ready');
    assert.equal(google.calls.length, 0);
  }
  assert.equal(count(s, 'user_keys'), 0);
});

test('POST key: Google 400/403 is 400 key_rejected, no row', async () => {
  for (const status of [400, 401, 403]) {
    const s = await setup();
    const res = await setKey(s, { key: KEY }, { google: fakeGoogle(() => reply(status)) });
    assert.equal(res.status, 400);
    assert.equal((await res.json()).error, 'key_rejected');
    assert.equal(count(s, 'user_keys'), 0);
  }
});

test('POST key: 429, 503, a throw or a timeout is 502 check_failed, no row', async () => {
  const hang = init => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
  const cases = [() => reply(429), () => reply(503), () => { throw new Error('network'); }, hang];
  for (const script of cases) {
    const s = await setup();
    const res = await setKey(s, { key: KEY }, { google: fakeGoogle(script), timeoutMs: 20 });
    assert.equal(res.status, 502);
    assert.equal((await res.json()).error, 'check_failed');
    assert.equal(count(s, 'user_keys'), 0);
  }
});

test('POST key: 200 saves the row and answers last4 only; Google gets the key in the header', async () => {
  const s = await setup();
  const google = fakeGoogle();
  const res = await setKey(s, { key: KEY }, { google });
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.deepEqual(JSON.parse(text), { key: { last4: KEY.slice(-4), createdAt: NOW } });
  assert.ok(!text.includes(KEY));
  assert.equal(count(s, 'user_keys'), 1);
  assert.equal(google.calls.length, 1);
  assert.ok(google.calls[0].url.endsWith('models/gemini-3.5-flash-lite'));
  assert.equal(google.calls[0].url, CHECK_URL);
  assert.equal(google.calls[0].init.headers['x-goog-api-key'], KEY);
  const row = s.db.raw.prepare('SELECT * FROM user_keys WHERE user_id = ?').get(s.user.id);
  assert.ok(!JSON.stringify(row).includes(KEY));
  assert.ok(!logs.some(line => line.includes(KEY)));
});

test('POST key: a key with surrounding spaces is stored trimmed', async () => {
  const s = await setup();
  const google = fakeGoogle();
  const res = await setKey(s, { key: `  ${KEY}\n` }, { google });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).key.last4, KEY.slice(-4));
  assert.equal(google.calls[0].init.headers['x-goog-api-key'], KEY);
  assert.equal(s.db.raw.prepare('SELECT last4 FROM user_keys WHERE user_id = ?').get(s.user.id).last4, KEY.slice(-4));
});

test('POST key again replaces the old key (one row)', async () => {
  const s = await setup();
  const other = 'AIzaSy' + 'c'.repeat(33);
  await setKey(s, { key: KEY });
  const res = await setKey(s, { key: other });
  assert.equal((await res.json()).key.last4, other.slice(-4));
  assert.equal(count(s, 'user_keys'), 1);
  assert.equal(s.db.raw.prepare('SELECT last4 FROM user_keys WHERE user_id = ?').get(s.user.id).last4, 'cccc');
});

test('GET account: no key is null; with key last4 only; stages counted; keyReady follows the secret', async () => {
  const s = await setup();
  const get = (env = s.env) => handleAccount({ request: req('GET', '/api/account', undefined, { cookie: s.cookie }), env }, { now: NOW });
  let body = await (await get()).json();
  // (2026-12-22) plus the linked sign-ins (none yet), the main provider and whether it is a school account
  assert.deepEqual(body, { user: { name: 'a', email: 'a@example.com', picture: '' }, key: null, keyReady: true, stages: 0, main: 'google', school: false, logins: [] });
  await saveKey(s.db, SECRET, s.user.id, KEY, NOW);
  s.db.raw.exec(`INSERT INTO stages (id, user_id, title, bytes, chunks, created_at, updated_at) VALUES ('s1','${s.user.id}','t',1,0,1,1), ('s2','${s.user.id}','t',1,0,1,1)`);
  const res = await get();
  const text = await res.text();
  body = JSON.parse(text);
  assert.deepEqual(body.key, { last4: KEY.slice(-4), createdAt: NOW, usable: true });
  assert.equal(body.stages, 2);
  assert.ok(!text.includes(KEY));
  body = await (await get({ DB: s.db })).json();
  assert.equal(body.keyReady, false);
  assert.ok(body.key);
});

test('DELETE key answers { key: null }, removes the row, and again is 200', async () => {
  const s = await setup();
  await saveKey(s.db, SECRET, s.user.id, KEY, NOW);
  const del = () => handleDeleteKey({ request: req('DELETE', '/api/account/key', undefined, { cookie: s.cookie }), env: s.env }, { now: NOW });
  let res = await del();
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { key: null });
  assert.equal(count(s, 'user_keys'), 0);
  res = await del();
  assert.equal(res.status, 200);
});

const TABLES = [['user_keys', 'user_id'], ['ai_user_usage', 'user_id'], ['stages', 'user_id'], ['sessions', 'user_id'], ['desktop_codes', 'user_id'], ['gallery_profiles', 'user_id'], ['gallery_items', 'user_id'], ['gallery_daily', 'user_id'], ['users', 'id']];

async function fill(s, who, tag) {
  const { db } = s;
  const id = who.user.id;
  await saveKey(db, SECRET, id, KEY, NOW);
  db.raw.exec(`INSERT INTO ai_user_usage (day, user_id, calls) VALUES ('2026-12-14','${id}',3), ('2026-12-15','${id}',4)`);
  for (const n of [1, 2]) {
    db.raw.exec(`INSERT INTO stages (id, user_id, title, bytes, chunks, created_at, updated_at) VALUES ('${tag}${n}','${id}','t',1,1,1,1)`);
    db.raw.exec(`INSERT INTO stage_chunks (stage_id, n, data) VALUES ('${tag}${n}',0,'x')`);
  }
  db.raw.exec(`INSERT INTO desktop_codes (code_hash, user_id, challenge, expires_at) VALUES ('${tag}code','${id}','c',${NOW + 1000})`);
  // (2026-12-22) school gallery: profile, items with chunks, and the per-day count records
  db.raw.exec(`INSERT INTO gallery_profiles (user_id, nickname, updated_at) VALUES ('${id}','nick',1)`);
  for (const n of [1, 2]) {
    db.raw.exec(`INSERT INTO gallery_items (id, user_id, school, stage_id, sentence, sentence_key, title, bytes, chunks, thumb, created_at, updated_at) VALUES ('${tag}g${n}','${id}','tid','s${tag}${n}','s','k','t',1,1,'x',1,1)`);
    db.raw.exec(`INSERT INTO gallery_chunks (item_id, n, data) VALUES ('${tag}g${n}',0,'x')`);
  }
  db.raw.exec(`INSERT INTO gallery_daily (target, kind, user_id, day) VALUES ('${tag}g1','walk','${id}','2026-12-22'), ('k','compare','${id}','2026-12-22')`);
}

const tally = (s, who, tag) => ({
  ...Object.fromEntries(TABLES.map(([table, column]) => [table, count(s, table, column, who.user.id)])),
  stage_chunks: s.db.raw.prepare('SELECT COUNT(*) AS n FROM stage_chunks WHERE stage_id LIKE ?').get(`${tag}%`).n,
  gallery_chunks: s.db.raw.prepare('SELECT COUNT(*) AS n FROM gallery_chunks WHERE item_id LIKE ?').get(`${tag}g%`).n,
});

test('DELETE account needs the exact confirm word', async () => {
  const s = await setup();
  await fill(s, s.a, 'a');
  const before = tally(s, s.a, 'a');
  for (const body of [undefined, {}, { confirm: 'delete' }, { confirm: '削除する' }, { confirm: true }]) {
    const res = await handleDeleteAccount({ request: req('DELETE', '/api/account', body, { cookie: s.cookie }), env: s.env }, { now: NOW });
    assert.equal(res.status, 400);
  }
  assert.deepEqual(tally(s, s.a, 'a'), before);
});

test('DELETE account removes everything of that user and nothing of the other', async () => {
  const s = await setup();
  const b = await addUser(s.db, 'b');
  await fill(s, s.a, 'a');
  await fill(s, b, 'b');
  s.db.raw.exec("INSERT INTO ai_model_usage (day, model, calls) VALUES ('2026-12-15','gemini-3.5-flash-lite',9)");
  const bBefore = tally(s, b, 'b');
  const res = await handleDeleteAccount({ request: req('DELETE', '/api/account', { confirm: '削除' }, { cookie: s.cookie }), env: s.env }, { now: NOW });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { deleted: true });
  assert.match(res.headers.get('set-cookie'), /Max-Age=0/);
  const after = tally(s, s.a, 'a');
  for (const value of Object.values(after)) assert.equal(value, 0);
  assert.deepEqual(tally(s, b, 'b'), bBefore);
  assert.ok(Object.values(bBefore).every(n => n > 0));
  assert.equal(s.db.raw.prepare('SELECT calls FROM ai_model_usage').get().calls, 9);
  const again = await handleAccount({ request: req('GET', '/api/account', undefined, { cookie: s.cookie }), env: s.env }, { now: NOW });
  assert.equal(again.status, 401);
});

test('GET account: key.usable follows whether the stored key decrypts with the present secret; the key is never in the body', async () => {
  const s = await setup();
  const get = env => handleAccount({ request: req('GET', '/api/account', undefined, { cookie: s.cookie }), env }, { now: NOW });
  await saveKey(s.db, SECRET, s.user.id, KEY, NOW);
  let text = await (await get(s.env)).text();
  assert.equal(JSON.parse(text).key.usable, true);
  assert.ok(!text.includes(KEY));
  const other = base64Url(new Uint8Array(32).fill(9));
  text = await (await get({ DB: s.db, USER_KEY_SECRET: other })).text();
  assert.equal(JSON.parse(text).key.usable, false);
  assert.equal(JSON.parse(text).keyReady, true);
  assert.ok(!text.includes(KEY));
  text = await (await get({ DB: s.db })).text();
  assert.equal(JSON.parse(text).key.usable, false);
  assert.equal(JSON.parse(text).keyReady, false);
});
