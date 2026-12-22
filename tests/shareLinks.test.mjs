// (2026-12-22, ch.94) Share links (functions/_lib/shareLinks.js): anyone signed in makes one, anyone with it reads, the owner stops it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createTestDB } from './helpers/d1Stub.mjs';
import { upsertUser, createSession } from '../functions/_lib/session.js';
import { handleShareCreate, handleShareList, handleShareRead, handleShareDelete, SHARE_LIMITS } from '../functions/_lib/shareLinks.js';
import { handleDelete } from '../functions/_lib/stages.js';
import { shareIdFrom, shareUrl } from '../src/core/shareCloud.js';

const SITE = 'https://level-studio.pages.dev';
const NOW = Date.UTC(2026, 11, 22, 12);
const gz = text => Buffer.from(gzipSync(text)).toString('base64');

async function addUser(db, sub, email) {
  const user = await upsertUser(db, { sub, email, name: 'N' }, NOW);
  const s = await createSession(db, user.id, 'desktop', NOW);
  return { user, bearer: `Bearer ${s.token}` };
}
const seedStage = (db, userId, id) => db.raw.exec(`INSERT INTO stages (id, user_id, title, bytes, chunks, created_at, updated_at) VALUES ('${id}','${userId}','t',1,0,1,1)`);
const req = (method, path, { body, headers = {}, bearer } = {}) => new Request(`${SITE}${path}`, { method, headers: { ...headers, ...(bearer ? { authorization: bearer } : {}), ...(method !== 'GET' ? { origin: SITE } : {}) }, body });
const ctx = (db, request, params = {}) => ({ request, env: { DB: db }, params });
const make = (db, who, stage, { title = '雪の町', body = gz('{"objects":[]}') } = {}) =>
  handleShareCreate(ctx(db, req('POST', '/api/share', { bearer: who.bearer, body, headers: { 'x-share-stage': stage, 'x-share-title': encodeURIComponent(title) } })), { now: NOW });

test('a personal account makes a link; anyone reads it without signing in; the owner stops it', async () => {
  const db = createTestDB();
  const me = await addUser(db, 'google:1', 'me@gmail.com');
  seedStage(db, me.user.id, 's1');
  const res = await make(db, me, 's1');
  assert.equal(res.status, 200);
  const { link } = await res.json();
  assert.match(link.id, /^[0-9a-f-]{36}$/);
  const read = await handleShareRead(ctx(db, req('GET', `/api/share/${link.id}`), { id: link.id }));
  assert.equal(read.status, 200);
  assert.equal(await read.text(), gz('{"objects":[]}'));
  assert.equal(decodeURIComponent(read.headers.get('x-share-title')), '雪の町');
  assert.equal(read.headers.get('cache-control'), 'no-store');
  // the same stage again: the same link, new content
  const again = await (await make(db, me, 's1', { body: gz('{"objects":[1]}') })).json();
  assert.equal(again.link.id, link.id);
  const list = await (await handleShareList(ctx(db, req('GET', '/api/share', { bearer: me.bearer })))).json();
  assert.deepEqual(list.links.map(l => l.stageId), ['s1']);
  // someone else cannot stop it
  const other = await addUser(db, 'google:2', 'o@gmail.com');
  assert.equal((await handleShareDelete(ctx(db, req('DELETE', `/api/share/${link.id}`, { bearer: other.bearer }), { id: link.id }))).status, 404);
  assert.equal((await handleShareDelete(ctx(db, req('DELETE', `/api/share/${link.id}`, { bearer: me.bearer }), { id: link.id }))).status, 200);
  assert.equal((await handleShareRead(ctx(db, req('GET', `/api/share/${link.id}`), { id: link.id }))).status, 404);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM share_chunks').get().n, 0);
});

test('only own saved stages, signed in; limits per person and for the site', async () => {
  const db = createTestDB();
  const me = await addUser(db, 'google:1', 'me@gmail.com');
  const other = await addUser(db, 'google:2', 'o@gmail.com');
  seedStage(db, other.user.id, 'theirs');
  assert.equal((await make(db, me, 'theirs')).status, 404);
  const anon = await handleShareCreate(ctx(db, req('POST', '/api/share', { body: gz('{}'), headers: { 'x-share-stage': 'theirs', 'x-share-title': 'a' } })), { now: NOW });
  assert.equal(anon.status, 401);
  for (let n = 0; n < SHARE_LIMITS.perUser; n++) { seedStage(db, me.user.id, `s${n}`); assert.equal((await make(db, me, `s${n}`)).status, 200); }
  seedStage(db, me.user.id, 'one-more');
  assert.equal((await make(db, me, 'one-more')).status, 413);
  db.raw.exec(`UPDATE share_links SET bytes = ${SHARE_LIMITS.siteBytes}`);
  seedStage(db, other.user.id, 'big');
  assert.equal((await make(db, other, 'big')).status, 507);
  assert.equal((await handleShareRead(ctx(db, req('GET', '/api/share/not-an-id'), { id: 'not-an-id' }))).status, 404);
});

test('deleting the saved stage stops its link', async () => {
  const db = createTestDB();
  const me = await addUser(db, 'google:1', 'me@gmail.com');
  seedStage(db, me.user.id, 's1');
  const { link } = await (await make(db, me, 's1')).json();
  assert.equal((await handleDelete(ctx(db, req('DELETE', '/api/stages/s1', { bearer: me.bearer }), { id: 's1' }))).status, 200);
  assert.equal((await handleShareRead(ctx(db, req('GET', `/api/share/${link.id}`), { id: link.id }))).status, 404);
});

test('the link address and reading it back', () => {
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
  assert.equal(shareUrl(id, SITE), `${SITE}/?share=${id}`);
  assert.equal(shareIdFrom(`?share=${id}`), id);
  assert.equal(shareIdFrom('?share=../x'), null);
  assert.equal(shareIdFrom(''), null);
});
