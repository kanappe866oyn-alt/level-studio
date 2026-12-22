// (2026-12-22) School gallery API (functions/_lib/gallery.js) called directly with Request objects.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createTestDB } from './helpers/d1Stub.mjs';
import { sha256Hex } from '../functions/_lib/crypto.js';
import { upsertUser, createSession } from '../functions/_lib/session.js';
import { PERSONAL_TENANT, sentenceKey } from '../functions/_lib/gallery.js';
import {
  handleGalleryList, handleGalleryPublish, handleGalleryRead, handleGalleryThumbGet, handleGalleryThumbPut, handleGalleryDelete,
  handleProfileGet, handleProfilePut, handleProfileAdminDelete, handleGallerySchools,
} from '../functions/_lib/gallery.js';

const SITE = 'https://level-studio.pages.dev';
const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);
const TID_A = 'aaaa-tid';
const TID_B = 'bbbb-tid';

const b64 = bytes => Buffer.from(bytes).toString('base64');
const gz = text => b64(gzipSync(text));
const jpeg = size => '/9j/' + 'A'.repeat(Math.ceil(size / 3) * 4 - 4);

async function addUser(db, sub, email, name = 'N') {
  const user = await upsertUser(db, { sub, email, name }, NOW);
  const web = await createSession(db, user.id, 'web', NOW);
  const desktop = await createSession(db, user.id, 'desktop', NOW);
  return { user, cookie: `__Host-ls_session=${web.token}`, bearer: `Bearer ${desktop.token}` };
}
const school = (db, tid, n, email = `${n}@x.ac.jp`) => addUser(db, `microsoft:${tid}:${n}`, email);
const seedStage = (db, userId, id) => db.raw.exec(`INSERT INTO stages (id, user_id, title, bytes, chunks, created_at, updated_at) VALUES ('${id}','${userId}','t',1,0,1,1)`);

const req = (method, path, { body, headers = {}, cookie, bearer, origin = SITE } = {}) => {
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  if (bearer) h.authorization = bearer;
  if (origin && method !== 'GET') h.origin = origin;
  return new Request(`${SITE}${path}`, { method, headers: h, body });
};
const ctx = (db, request, params = {}, extra = {}) => ({ request, env: { DB: db, ...extra }, params });

async function setNickname(db, who, nickname = 'ゆき') {
  const res = await handleProfilePut(ctx(db, req('PUT', '/api/gallery/profile', { bearer: who.bearer, body: JSON.stringify({ nickname }), headers: { 'content-type': 'application/json' } })));
  assert.equal(res.status, 200);
}
/** Publishes (and puts a thumb) for who. Returns the item id. */
async function publish(db, who, { stage, sentence = '雪の町', title = '作品', from, now = NOW, body = gz('{"a":1}'), thumb = jpeg(1000), extra, noSentence = false } = {}) {
  const headers = { 'x-gallery-stage': stage, 'x-gallery-title': encodeURIComponent(title), 'x-gallery-sentence': encodeURIComponent(sentence) };
  if (from) headers['x-gallery-from'] = from;
  if (noSentence) headers['x-gallery-no-sentence'] = '1';
  const res = await handleGalleryPublish(ctx(db, req('POST', '/api/gallery', { bearer: who.bearer, body, headers }), {}, extra), { now });
  if (res.status !== 200) return { res };
  const { item } = await res.json();
  if (thumb) {
    const put = await handleGalleryThumbPut(ctx(db, req('PUT', `/api/gallery/${item.id}/thumb`, { bearer: who.bearer, body: thumb }), { id: item.id }), { now });
    assert.equal(put.status, 200);
    // the picture moves updatedAt again (the ?v= of its URL)
    item.updatedAt = (await put.json()).updatedAt;
  }
  return { res, item };
}
/** A ready member: school user with nickname and one saved stage. */
async function member(db, tid, n, nickname = n) {
  const who = await school(db, tid, n);
  await setNickname(db, who, nickname);
  seedStage(db, who.user.id, `st-${n}`);
  return who;
}
const list = async (db, who, query = '', extra) => {
  const res = await handleGalleryList(ctx(db, req('GET', `/api/gallery${query}`, { bearer: who.bearer }), {}, extra));
  return { res, data: await res.json() };
};

test('publish by school A shows in A list, not in B list; read is 404 for B', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1', 'ゆき');
  const a2 = await member(db, TID_A, 'a2');
  const b1 = await member(db, TID_B, 'b1');
  const { item } = await publish(db, a1, { stage: 'st-a1', sentence: '雪の町', title: '雪の町を歩く' });
  const seen = await list(db, a2);
  assert.equal(seen.res.status, 200);
  assert.equal(seen.data.items.length, 1);
  const first = seen.data.items[0];
  assert.deepEqual({ id: first.id, title: first.title, sentence: first.sentence, nickname: first.nickname, walks: first.walks, sameCount: first.sameCount, mine: first.mine },
    { id: item.id, title: '雪の町を歩く', sentence: '雪の町', nickname: 'ゆき', walks: 0, sameCount: 0, mine: false });
  assert.equal(first.sentenceKey, await sentenceKey('雪の町'));
  assert.equal((await list(db, a1)).data.items[0].mine, true);
  assert.equal((await list(db, b1)).data.items.length, 0);
  const own = await handleGalleryRead(ctx(db, req('GET', `/api/gallery/${item.id}`, { bearer: a2.bearer }), { id: item.id }));
  assert.equal(own.status, 200);
  assert.equal(own.headers.get('x-gallery-sentence'), encodeURIComponent('雪の町'));
  assert.equal(own.headers.get('x-gallery-title'), encodeURIComponent('雪の町を歩く'));
  assert.equal(await own.text(), gz('{"a":1}'));
  const other = await handleGalleryRead(ctx(db, req('GET', `/api/gallery/${item.id}`, { bearer: b1.bearer }), { id: item.id }));
  assert.equal(other.status, 404);
  const thumbOther = await handleGalleryThumbGet(ctx(db, req('GET', `/api/gallery/${item.id}/thumb`, { bearer: b1.bearer }), { id: item.id }));
  assert.equal(thumbOther.status, 404);
});

test('label is the most common email domain of the school; list has admin flag', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  await school(db, TID_A, 'a2', 'z@other.ac.jp');
  await school(db, TID_A, 'a3', 'q@x.ac.jp');
  const { data } = await list(db, a1);
  assert.deepEqual(data.school, { label: 'x.ac.jp' });
  assert.equal(data.admin, false);
  assert.equal((await list(db, a1, '', { GALLERY_ADMINS: a1.user.id })).data.admin, true);
});

test('non-school accounts get 403 not_school at every entry', async () => {
  const db = createTestDB();
  const accounts = [
    await addUser(db, 'google-1', 'g@x.ac.jp'),
    await addUser(db, `microsoft:${PERSONAL_TENANT}:p`, 'p@x.ac.jp'),
    await addUser(db, 'microsoft:cccc-tid:w', 'w@company.com'),
  ];
  for (const who of accounts) {
    const c = (method, path, params, body) => ctx(db, req(method, path, { bearer: who.bearer, body }), params);
    const calls = [
      handleGalleryList(c('GET', '/api/gallery')),
      handleGalleryPublish(c('POST', '/api/gallery', {}, gz('x'))),
      handleGalleryRead(c('GET', '/api/gallery/x', { id: 'x' })),
      handleGalleryThumbGet(c('GET', '/api/gallery/x/thumb', { id: 'x' })),
      handleGalleryThumbPut(c('PUT', '/api/gallery/x/thumb', { id: 'x' }, jpeg(10))),
      handleGalleryDelete(c('DELETE', '/api/gallery/x', { id: 'x' })),
      handleProfileGet(c('GET', '/api/gallery/profile')),
      handleProfilePut(c('PUT', '/api/gallery/profile', {}, '{"nickname":"a"}')),
      handleProfileAdminDelete(c('DELETE', '/api/gallery/profile/u', { userId: 'u' })),
    ];
    for (const res of await Promise.all(calls)) {
      assert.equal(res.status, 403);
      assert.deepEqual(await res.json(), { error: 'not_school' });
    }
  }
});

test('signed out is 401; cookie writes from another origin are refused', async () => {
  const db = createTestDB();
  const out = await handleGalleryList(ctx(db, req('GET', '/api/gallery')));
  assert.equal(out.status, 401);
  const a = await member(db, TID_A, 'a1');
  const bad = await handleProfilePut(ctx(db, req('PUT', '/api/gallery/profile', { cookie: a.cookie, origin: 'https://evil.example', body: '{"nickname":"x"}' })));
  assert.equal(bad.status, 403);
  assert.deepEqual(await bad.json(), { error: 'bad_origin' });
  const good = await handleProfilePut(ctx(db, req('PUT', '/api/gallery/profile', { cookie: a.cookie, body: '{"nickname":"x"}' })));
  assert.equal(good.status, 200);
});

test('publish without a nickname is 409 no_nickname', async () => {
  const db = createTestDB();
  const who = await school(db, TID_A, 'a1');
  seedStage(db, who.user.id, 'st-a1');
  const { res } = await publish(db, who, { stage: 'st-a1' });
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { error: 'no_nickname' });
});

test("publishing someone else's saved stage is 404", async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const a2 = await member(db, TID_A, 'a2');
  const { res } = await publish(db, a2, { stage: 'st-a1' });
  assert.equal(res.status, 404);
  assert.equal((await list(db, a1)).data.items.length, 0);
});

test('bad title or sentence is 400', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  assert.equal((await publish(db, a1, { stage: 'st-a1', title: ' ' })).res.status, 400);
  assert.equal((await publish(db, a1, { stage: 'st-a1', sentence: '' })).res.status, 400);
  assert.equal((await publish(db, a1, { stage: 'st-a1', sentence: 'あ'.repeat(201) })).res.status, 400);
  assert.equal((await publish(db, a1, { stage: 'st-a1', body: 'plain' })).res.status, 400);
  assert.equal((await publish(db, a1, { stage: 'st-a1', sentence: 'あ'.repeat(200) })).res.status, 200);
});

test('the 11th publication is 413 too_many', async () => {
  const db = createTestDB();
  const who = await member(db, TID_A, 'a1');
  for (let n = 0; n < 10; n++) {
    seedStage(db, who.user.id, `s${n}`);
    assert.equal((await publish(db, who, { stage: `s${n}`, now: NOW + n })).res.status, 200);
  }
  seedStage(db, who.user.id, 's10');
  const { res } = await publish(db, who, { stage: 's10' });
  assert.equal(res.status, 413);
  assert.deepEqual(await res.json(), { error: 'too_many' });
  // republishing one of the ten is still fine
  assert.equal((await publish(db, who, { stage: 's3', now: NOW + 100 })).res.status, 200);
});

test('republish keeps one row, keeps walks and tries, moves updatedAt', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const first = await publish(db, a1, { stage: 'st-a1', title: '一回目' });
  db.raw.prepare('UPDATE gallery_items SET walks = 7, tries = 3 WHERE id = ?').run(first.item.id);
  const second = await publish(db, a1, { stage: 'st-a1', title: '二回目', now: NOW + 5000, body: gz('{"b":2}') });
  assert.equal(second.item.id, first.item.id);
  assert.ok(second.item.updatedAt > first.item.updatedAt);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM gallery_items').get().n, 1);
  const row = db.raw.prepare('SELECT walks, tries, title, created_at FROM gallery_items WHERE id = ?').get(first.item.id);
  assert.deepEqual({ ...row }, { walks: 7, tries: 3, title: '二回目', created_at: NOW });
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM gallery_chunks').get().n, 1);
  const read = await handleGalleryRead(ctx(db, req('GET', `/api/gallery/${first.item.id}`, { bearer: a1.bearer }), { id: first.item.id }));
  assert.equal(await read.text(), gz('{"b":2}'));
  const { data } = await list(db, a1);
  assert.equal(data.items[0].updatedAt, second.item.updatedAt);
  // updatedAt never stands still, even at the same millisecond
  const third = await publish(db, a1, { stage: 'st-a1', now: NOW });
  assert.ok(third.item.updatedAt > second.item.updatedAt);
});

test('an item without a thumb stays out of the list; republish hides it until the new thumb', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const a2 = await member(db, TID_A, 'a2');
  const half = await publish(db, a1, { stage: 'st-a1', thumb: null });
  assert.equal((await list(db, a2)).data.items.length, 0);
  const noThumb = await handleGalleryThumbGet(ctx(db, req('GET', `/api/gallery/${half.item.id}/thumb`, { bearer: a2.bearer }), { id: half.item.id }));
  assert.equal(noThumb.status, 404);
  await handleGalleryThumbPut(ctx(db, req('PUT', `/api/gallery/${half.item.id}/thumb`, { bearer: a1.bearer, body: jpeg(500) }), { id: half.item.id }));
  assert.equal((await list(db, a2)).data.items.length, 1);
  await publish(db, a1, { stage: 'st-a1', now: NOW + 10, thumb: null });
  assert.equal((await list(db, a2)).data.items.length, 0);
});

test('thumb: 150KB limit, /9j/ mark, owner only, served as image/jpeg with cache header', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const a2 = await member(db, TID_A, 'a2');
  const { item } = await publish(db, a1, { stage: 'st-a1', thumb: null });
  const put = body => handleGalleryThumbPut(ctx(db, req('PUT', `/api/gallery/${item.id}/thumb`, { bearer: a1.bearer, body }), { id: item.id }));
  const big = await put(jpeg(153600 + 3));
  assert.equal(big.status, 413);
  assert.deepEqual(await big.json(), { error: 'too_big' });
  assert.equal((await put('AAAA')).status, 400);
  assert.equal((await put('/9j/!!!!')).status, 400);
  assert.equal((await put(jpeg(153600))).status, 200);
  const notOwner = await handleGalleryThumbPut(ctx(db, req('PUT', `/api/gallery/${item.id}/thumb`, { bearer: a2.bearer, body: jpeg(10) }), { id: item.id }));
  assert.equal(notOwner.status, 404);
  assert.equal((await put('/9j/AAAA')).status, 200);
  const got = await handleGalleryThumbGet(ctx(db, req('GET', `/api/gallery/${item.id}/thumb`, { bearer: a2.bearer }), { id: item.id }));
  assert.equal(got.status, 200);
  assert.equal(got.headers.get('content-type'), 'image/jpeg');
  assert.equal(got.headers.get('cache-control'), 'private, max-age=86400');
  assert.deepEqual([...new Uint8Array(await got.arrayBuffer())], [...Buffer.from('/9j/AAAA', 'base64')]);
});

test('the list is newest first, 24 per page, next cursor continues, and carries no thumb', async () => {
  const db = createTestDB();
  const who = await member(db, TID_A, 'a1');
  const other = [];
  for (let n = 0; n < 25; n++) other.push(await member(db, TID_A, `m${n}`));
  for (let n = 0; n < 25; n++) await publish(db, other[n], { stage: `st-m${n}`, title: `t${n}`, now: NOW + n * 1000 });
  const page1 = (await list(db, who)).data;
  assert.equal(page1.items.length, 24);
  assert.equal(page1.items[0].title, 't24');
  assert.equal(page1.items[23].title, 't1');
  assert.equal(page1.next, `${NOW + 1000}:${page1.items[23].id}`);
  assert.ok(page1.items.every(item => !('thumb' in item)));
  const page2 = (await list(db, who, `?cursor=${page1.next}`)).data;
  assert.deepEqual(page2.items.map(item => item.title), ['t0']);
  assert.equal(page2.next, null);
});

test('thumb cache bust: the list carries updatedAt that changes on republish', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const first = await publish(db, a1, { stage: 'st-a1' });
  const before = (await list(db, a1)).data.items[0].updatedAt;
  assert.equal(before, first.item.updatedAt);
  await publish(db, a1, { stage: 'st-a1', now: NOW + 1 });
  assert.ok((await list(db, a1)).data.items[0].updatedAt > before);
});

test('From links to the original sentence key and raises its sameCount; hand-typed same sentence shares the key', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const a2 = await member(db, TID_A, 'a2');
  const a3 = await member(db, TID_A, 'a3');
  const orig = await publish(db, a1, { stage: 'st-a1', sentence: 'ＡＢＣ の町' });
  assert.equal((await list(db, a2)).data.items[0].sameCount, 0);
  const copy = await publish(db, a2, { stage: 'st-a2', sentence: 'abc', from: orig.item.id, now: NOW + 1000 });
  assert.equal(copy.res.status, 200);
  const items = (await list(db, a3)).data.items;
  const original = items.find(item => item.id === orig.item.id);
  const copied = items.find(item => item.id === copy.item.id);
  assert.equal(copied.sentenceKey, original.sentenceKey);
  assert.equal(original.sameCount, 1);
  assert.equal(copied.sameCount, 1);
  assert.equal(db.raw.prepare('SELECT from_item FROM gallery_items WHERE id = ?').get(copy.item.id).from_item, orig.item.id);
  // typed by hand: full-width and padded give the same key
  const typed = await publish(db, a3, { stage: 'st-a3', sentence: '  ABC　の町 ', now: NOW + 2000 });
  const all = (await list(db, a3)).data.items;
  assert.equal(all.find(item => item.id === typed.item.id).sentenceKey, original.sentenceKey);
  assert.equal(all.find(item => item.id === orig.item.id).sameCount, 2);
  // filter by sentence key
  const only = (await list(db, a3, `?sentence=${original.sentenceKey}`)).data.items;
  assert.equal(only.length, 2 + 1);
});

test('From of another school, a missing or a hidden item is ignored: published with its own sentence key, no link', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const a2 = await member(db, TID_A, 'a2');
  const b1 = await member(db, TID_B, 'b1');
  const orig = await publish(db, a1, { stage: 'st-a1', sentence: '雪の町' });
  const fromOf = id => db.raw.prepare('SELECT from_item, sentence_key FROM gallery_items WHERE id = ?').get(id);
  const other = await publish(db, b1, { stage: 'st-b1', sentence: '海の町', from: orig.item.id });
  assert.equal(other.res.status, 200);
  assert.deepEqual({ ...fromOf(other.item.id) }, { from_item: null, sentence_key: await sentenceKey('海の町') });
  const missing = await publish(db, a2, { stage: 'st-a2', sentence: '森の町', from: 'nope' });
  assert.equal(missing.res.status, 200);
  assert.deepEqual({ ...fromOf(missing.item.id) }, { from_item: null, sentence_key: await sentenceKey('森の町') });
  // an item whose thumb has not come yet (out of the lists) is not a From either
  seedStage(db, a1.user.id, 'st-a1b');
  const hidden = await publish(db, a1, { stage: 'st-a1b', sentence: '空の町', thumb: null, now: NOW + 5 });
  const a3 = await member(db, TID_A, 'a3');
  const fromHidden = await publish(db, a3, { stage: 'st-a3', sentence: '川の町', from: hidden.item.id, now: NOW + 6 });
  assert.equal(fromHidden.res.status, 200);
  assert.deepEqual({ ...fromOf(fromHidden.item.id) }, { from_item: null, sentence_key: await sentenceKey('川の町') });
});

test('republish without From keeps the link while the sentence is the same; another sentence drops it', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const a2 = await member(db, TID_A, 'a2');
  const orig = await publish(db, a1, { stage: 'st-a1', sentence: 'ＡＢＣ の町' });
  const row = id => ({ ...db.raw.prepare('SELECT from_item, sentence_key FROM gallery_items WHERE id = ?').get(id) });
  // (the key follows From even when the original's sentence moved on since: here the copy's sentence differs)
  const copy = await publish(db, a2, { stage: 'st-a2', sentence: '海の町', from: orig.item.id, now: NOW + 10 });
  const origKey = row(orig.item.id).sentence_key;
  assert.deepEqual(row(copy.item.id), { from_item: orig.item.id, sentence_key: origKey });
  // the editor forgot the origin (e.g. reopened from the saved stage): same sentence, no From
  await publish(db, a2, { stage: 'st-a2', sentence: ' 海の町 ', now: NOW + 20 });
  assert.deepEqual(row(copy.item.id), { from_item: orig.item.id, sentence_key: origKey });
  // another sentence: the link goes and the key is the new sentence's
  await publish(db, a2, { stage: 'st-a2', sentence: '雪の町', now: NOW + 30 });
  assert.deepEqual(row(copy.item.id), { from_item: null, sentence_key: await sentenceKey('雪の町') });
});

test('a sentence or nickname with invisible format characters (U+202E etc.) is refused', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const res = await publish(db, a1, { stage: 'st-a1', sentence: '雪の\u202E町' });
  assert.equal(res.res.status, 400);
  assert.equal((await res.res.json()).error, 'bad_sentence');
  const put = await handleProfilePut(ctx(db, req('PUT', '/api/gallery/profile', { bearer: a1.bearer, body: JSON.stringify({ nickname: 'ゆ\u202Eき' }), headers: { 'content-type': 'application/json' } })));
  assert.equal(put.status, 400);
});

test('?mine=1 also lists own items whose thumb did not arrive (so they can be withdrawn)', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const half = await publish(db, a1, { stage: 'st-a1', thumb: null });
  assert.deepEqual((await list(db, a1, '?mine=1')).data.items.map(i => i.id), [half.item.id]);
  assert.equal((await list(db, a1)).data.items.length, 0);
});

test('withdraw: owner ok, other user 404, admin ok; chunks go too', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const a2 = await member(db, TID_A, 'a2');
  const admin = await member(db, TID_A, 'adm');
  const b1 = await member(db, TID_B, 'b1');
  const extra = { GALLERY_ADMINS: `x, ${admin.user.id}` };
  const del = (who, id, e) => handleGalleryDelete(ctx(db, req('DELETE', `/api/gallery/${id}`, { bearer: who.bearer }), { id }, e));
  const one = await publish(db, a1, { stage: 'st-a1' });
  assert.equal((await del(a2, one.item.id, extra)).status, 404);
  assert.equal((await del(b1, one.item.id, extra)).status, 404);
  assert.equal((await del(a1, one.item.id, extra)).status, 200);
  assert.equal((await list(db, a2)).data.items.length, 0);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM gallery_chunks').get().n, 0);
  assert.equal((await del(a1, one.item.id, extra)).status, 404);
  const two = await publish(db, a2, { stage: 'st-a2' });
  assert.equal((await del(admin, two.item.id, extra)).status, 200);
  const three = await publish(db, b1, { stage: 'st-b1' });
  assert.equal((await del(admin, three.item.id, extra)).status, 200); // any school
  // without GALLERY_ADMINS nobody is admin
  const four = await publish(db, a2, { stage: 'st-a2' });
  assert.equal((await del(admin, four.item.id, {})).status, 404);
});

test('admin ?school= works; a non-admin ?school= is ignored; schools list is admin only', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const b1 = await member(db, TID_B, 'b1');
  const admin = await member(db, TID_A, 'adm');
  await publish(db, a1, { stage: 'st-a1' });
  await publish(db, b1, { stage: 'st-b1', now: NOW + 1 });
  const extra = { GALLERY_ADMINS: admin.user.id };
  assert.equal((await list(db, admin, '', extra)).data.items.length, 1);
  const viaB = (await list(db, admin, `?school=${TID_B}`, extra)).data;
  assert.equal(viaB.items.length, 1);
  assert.equal(viaB.items[0].nickname, 'b1');
  assert.equal((await list(db, a1, `?school=${TID_B}`, extra)).data.items[0].nickname, 'a1');
  // admin can read and fetch a thumb across schools
  const itemB = viaB.items[0].id;
  assert.equal((await handleGalleryRead(ctx(db, req('GET', `/api/gallery/${itemB}`, { bearer: admin.bearer }), { id: itemB }, extra))).status, 200);
  assert.equal((await handleGalleryThumbGet(ctx(db, req('GET', `/api/gallery/${itemB}/thumb`, { bearer: admin.bearer }), { id: itemB }, extra))).status, 200);
  const schools = await handleGallerySchools(ctx(db, req('GET', '/api/gallery/schools', { bearer: admin.bearer }), {}, extra));
  assert.equal(schools.status, 200);
  assert.deepEqual((await schools.json()).schools.sort((x, y) => x.school.localeCompare(y.school)),
    [{ school: TID_A, label: 'x.ac.jp', items: 1 }, { school: TID_B, label: 'x.ac.jp', items: 1 }]);
  const denied = await handleGallerySchools(ctx(db, req('GET', '/api/gallery/schools', { bearer: a1.bearer }), {}, extra));
  assert.equal(denied.status, 404);
});

test('profile: null at first, put trims, rejects bad names, admin can clear it and items show as no name', async () => {
  const db = createTestDB();
  const a1 = await school(db, TID_A, 'a1');
  seedStage(db, a1.user.id, 'st-a1');
  const get = async () => (await handleProfileGet(ctx(db, req('GET', '/api/gallery/profile', { bearer: a1.bearer })))).json();
  assert.deepEqual(await get(), { nickname: null });
  const put = body => handleProfilePut(ctx(db, req('PUT', '/api/gallery/profile', { bearer: a1.bearer, body: JSON.stringify(body) })));
  const ok = await put({ nickname: '  ゆき ' });
  assert.deepEqual(await ok.json(), { nickname: 'ゆき' });
  assert.equal((await put({ nickname: '' })).status, 400);
  assert.equal((await put({ nickname: 'a\nb' })).status, 400);
  assert.equal((await put({})).status, 400);
  assert.equal((await handleProfilePut(ctx(db, req('PUT', '/api/gallery/profile', { bearer: a1.bearer, body: 'not json' })))).status, 400);
  assert.equal((await put({ nickname: 'かな' })).status, 200);
  assert.deepEqual(await get(), { nickname: 'かな' });
  await publish(db, a1, { stage: 'st-a1' });
  const admin = await member(db, TID_A, 'adm');
  const extra = { GALLERY_ADMINS: admin.user.id };
  const clear = (who, e) => handleProfileAdminDelete(ctx(db, req('DELETE', `/api/gallery/profile/${a1.user.id}`, { bearer: who.bearer }), { userId: a1.user.id }, e));
  assert.equal((await clear(admin, {})).status, 404);
  assert.equal((await clear(a1, extra)).status, 404);
  assert.equal((await clear(admin, extra)).status, 200);
  assert.deepEqual(await get(), { nickname: null });
  assert.equal((await list(db, admin)).data.items[0].nickname, null);
  // an author without a nickname can no longer publish a new one
  seedStage(db, a1.user.id, 'st-new');
  assert.equal((await publish(db, a1, { stage: 'st-new' })).res.status, 409);
});

test('site-wide cap: a new publish over 60 MB is 507 server_full; a republish that keeps or shrinks size still works', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const a2 = await member(db, TID_A, 'a2');
  const first = await publish(db, a1, { stage: 'st-a1' });
  const cap = 60 * 1024 * 1024;
  db.raw.prepare('UPDATE gallery_items SET bytes = ? WHERE id = ?').run(cap - 10, first.item.id);
  const full = await publish(db, a2, { stage: 'st-a2' });
  assert.equal(full.res.status, 507);
  assert.deepEqual(await full.res.json(), { error: 'server_full' });
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM gallery_items').get().n, 1);
  // republishing the same item replaces its bytes instead of adding to them
  assert.equal((await publish(db, a1, { stage: 'st-a1', now: NOW + 5 })).res.status, 200);
  db.raw.prepare('UPDATE gallery_items SET bytes = ? WHERE id = ?').run(cap, first.item.id);
  assert.equal((await publish(db, a1, { stage: 'st-a1', now: NOW + 10 })).res.status, 200);
  assert.equal((await publish(db, a2, { stage: 'st-a2' })).res.status, 200);
});

test('?mine=1 lists only own items with their stageId; nobody else sees a stage id', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const a2 = await member(db, TID_A, 'a2');
  const own = await publish(db, a1, { stage: 'st-a1' });
  await publish(db, a2, { stage: 'st-a2', now: NOW + 1 });
  const mine = (await list(db, a1, '?mine=1')).data.items;
  assert.deepEqual(mine.map(i => [i.id, i.stageId, i.mine]), [[own.item.id, 'st-a1', true]]);
  const all = (await list(db, a1)).data.items;
  assert.equal(all.length, 2);
  for (const item of all) assert.equal('stageId' in item, item.mine, `${item.id}: stageId only on own items`);
  assert.equal(all.find(i => i.mine).stageId, 'st-a1');
  // an admin looking at another school with ?mine=1 still gets only own items
  const extra = { GALLERY_ADMINS: a2.user.id };
  assert.deepEqual((await list(db, a2, `?mine=1&school=${TID_B}`, extra)).data.items.map(i => i.stageId), ['st-a2']);
});

// ---- (2026-12-22) polish round ----

test('title-only works: hasSentence false, a key of their own, never grouped, never a From original', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const a2 = await member(db, TID_A, 'a2');
  const a3 = await member(db, TID_A, 'a3');
  const t1 = await publish(db, a1, { stage: 'st-a1', title: '雪の町', sentence: '雪の町', noSentence: true });
  const t2 = await publish(db, a2, { stage: 'st-a2', title: '雪の町', sentence: '雪の町', noSentence: true, now: NOW + 1 });
  const typed = await publish(db, a3, { stage: 'st-a3', sentence: '雪の町', now: NOW + 2 });
  const items = (await list(db, a1)).data.items;
  const byId = id => items.find(item => item.id === id);
  assert.equal(byId(t1.item.id).hasSentence, false);
  assert.equal(byId(t2.item.id).hasSentence, false);
  assert.equal(byId(typed.item.id).hasSentence, true);
  assert.deepEqual(items.map(item => item.sameCount), [0, 0, 0]);
  assert.equal(new Set(items.map(item => item.sentenceKey)).size, 3);
  assert.equal(byId(t1.item.id).sentenceKey, await sha256Hex(`title:${t1.item.id}`));
  assert.equal(db.raw.prepare('SELECT has_sentence FROM gallery_items WHERE id = ?').get(t1.item.id).has_sentence, 0);
  // a From that points at a title-only work is ignored
  const b = await member(db, TID_A, 'b');
  const fromTitle = await publish(db, b, { stage: 'st-b', sentence: '雪の町', from: t1.item.id, now: NOW + 3 });
  assert.equal(db.raw.prepare('SELECT from_item FROM gallery_items WHERE id = ?').get(fromTitle.item.id).from_item, null);
  assert.equal((await list(db, a1)).data.items.find(item => item.id === typed.item.id).sameCount, 1);
  // republished with a sentence: it joins the group
  await publish(db, a1, { stage: 'st-a1', sentence: '雪の町', now: NOW + 10 });
  const after = (await list(db, a1)).data.items.find(item => item.id === t1.item.id);
  assert.equal(after.hasSentence, true);
  assert.equal(after.sentenceKey, await sentenceKey('雪の町'));
  assert.equal(after.sameCount, 2);
});

test('a title with invisible format characters (U+202E, U+200B) is 400 bad_title', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  for (const title of ['雪\u202Eの町', '雪\u200Bの町']) {
    const { res } = await publish(db, a1, { stage: 'st-a1', title });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'bad_title' });
  }
});

test('paging: works of the same millisecond are neither skipped nor repeated; an old createdAt-only cursor still works', async () => {
  const db = createTestDB();
  const who = await member(db, TID_A, 'a1');
  for (let n = 0; n < 26; n++) {
    const m = await member(db, TID_A, `m${n}`);
    await publish(db, m, { stage: `st-m${n}`, title: `t${n}`, now: n < 2 ? NOW - 1000 : NOW });
  }
  const page1 = (await list(db, who)).data;
  assert.equal(page1.items.length, 24);
  const page2 = (await list(db, who, `?cursor=${encodeURIComponent(page1.next)}`)).data;
  assert.equal(page2.items.length, 2);
  assert.equal(page2.next, null);
  const ids = [...page1.items, ...page2.items].map(item => item.id);
  assert.equal(new Set(ids).size, 26);
  // an old plain createdAt cursor: everything older than that millisecond
  const old = (await list(db, who, `?cursor=${NOW}`)).data;
  assert.deepEqual(old.items.map(item => item.title).sort(), ['t0', 't1']);
  // nonsense is the first page
  assert.equal((await list(db, who, '?cursor=abc')).data.items.length, 24);
});

test('two first publishes of one stage at once: the second becomes a republish, not a 500', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const first = await publish(db, a1, { stage: 'st-a1', title: '一回目' });
  // the second request looked for an existing row before the first one was written
  let hide = true;
  const racing = {
    ...db,
    prepare: sql => {
      const statement = db.prepare(sql);
      if (!sql.includes('WHERE user_id = ? AND stage_id = ?')) return statement;
      return { bind: (...args) => { const bound = statement.bind(...args); return { ...bound, first: async () => (hide ? (hide = false, null) : bound.first()) }; } };
    },
  };
  const headers = { 'x-gallery-stage': 'st-a1', 'x-gallery-title': encodeURIComponent('二回目'), 'x-gallery-sentence': encodeURIComponent('雪の町') };
  const res = await handleGalleryPublish(ctx(racing, req('POST', '/api/gallery', { bearer: a1.bearer, body: gz('{"b":2}'), headers })), { now: NOW + 50 });
  assert.equal(res.status, 200);
  const { item } = await res.json();
  assert.equal(item.id, first.item.id);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM gallery_items').get().n, 1);
  assert.equal(db.raw.prepare('SELECT title FROM gallery_items').get().title, '二回目');
});

test('thumb PUT: moves updatedAt, refuses a too-large declared size unread, caps a body without a size, counts in the site cap', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const { item } = await publish(db, a1, { stage: 'st-a1', thumb: null });
  const put = (body, { headers = {}, now = NOW } = {}) => handleGalleryThumbPut(ctx(db, req('PUT', `/api/gallery/${item.id}/thumb`, { bearer: a1.bearer, body, headers }), { id: item.id }), { now });
  const ok = await put(jpeg(1000), { now: NOW - 5 });
  assert.equal(ok.status, 200);
  const moved = (await ok.json()).updatedAt;
  assert.ok(moved > item.updatedAt);
  const again = await (await put(jpeg(1000), { now: NOW - 5 })).json();
  assert.ok(again.updatedAt > moved);
  // a declared size over the limit: 413 and the body is never read
  let read = false;
  const stream = new ReadableStream({ pull(controller) { read = true; controller.enqueue(new TextEncoder().encode('/9j/AAAA')); controller.close(); } }, { highWaterMark: 0 });
  const declared = await handleGalleryThumbPut(ctx(db, new Request(`${SITE}/api/gallery/${item.id}/thumb`, { method: 'PUT', duplex: 'half', body: stream,
    headers: { authorization: a1.bearer, origin: SITE, 'content-length': String(300000) } }), { id: item.id }));
  assert.equal(declared.status, 413);
  assert.equal(read, false);
  // no size given: read only up to thumbBytes * 1.4, then 413
  const endless = new ReadableStream({ pull(controller) { controller.enqueue(new TextEncoder().encode('A'.repeat(65536))); } });
  const capped = await handleGalleryThumbPut(ctx(db, new Request(`${SITE}/api/gallery/${item.id}/thumb`, { method: 'PUT', duplex: 'half', body: endless,
    headers: { authorization: a1.bearer, origin: SITE } }), { id: item.id }));
  assert.equal(capped.status, 413);
  assert.deepEqual(await capped.json(), { error: 'too_big' });
  // the pictures count in the 60 MB site cap: copies just under it, plus pictures over it
  db.raw.prepare('UPDATE gallery_items SET bytes = ? WHERE id = ?').run(60 * 1024 * 1024 - 500, item.id);
  const full = await put(jpeg(1000));
  assert.equal(full.status, 507);
  const a2 = await member(db, TID_A, 'a2');
  db.raw.prepare('UPDATE gallery_items SET bytes = ?, thumb = ? WHERE id = ?').run(60 * 1024 * 1024 - 2000, jpeg(3000), item.id);
  const { res } = await publish(db, a2, { stage: 'st-a2', thumb: null });
  assert.equal(res.status, 507);
});

test('every JSON reply says no-store, also 401 and 403', async () => {
  const db = createTestDB();
  const out = await handleGalleryList(ctx(db, req('GET', '/api/gallery')));
  assert.equal(out.status, 401);
  assert.equal(out.headers.get('cache-control'), 'no-store');
  const g = await addUser(db, 'google-1', 'g@x.ac.jp');
  const no = await handleGalleryList(ctx(db, req('GET', '/api/gallery', { bearer: g.bearer })));
  assert.equal(no.status, 403);
  assert.equal(no.headers.get('cache-control'), 'no-store');
  const a1 = await member(db, TID_A, 'a1');
  assert.equal((await list(db, a1)).res.headers.get('cache-control'), 'no-store');
});

test("admin ?school= with % or _ matches no other school's label", async () => {
  const db = createTestDB();
  const admin = await member(db, TID_A, 'a1');
  await school(db, TID_B, 'b1', 'b1@b.ac.jp');
  const env = { GALLERY_ADMINS: admin.user.id };
  assert.deepEqual((await list(db, admin, `?school=${TID_B}`, env)).data.school, { label: 'b.ac.jp' });
  assert.deepEqual((await list(db, admin, '?school=%25', env)).data.school, { label: '' });
  assert.deepEqual((await list(db, admin, '?school=bbbb_tid', env)).data.school, { label: '' });
});

test('republish: a kept From whose original is gone, hidden or of another school is dropped and the key is the own sentence', async () => {
  const db = createTestDB();
  const a1 = await member(db, TID_A, 'a1');
  const a2 = await member(db, TID_A, 'a2');
  const orig = await publish(db, a1, { stage: 'st-a1', sentence: 'ＡＢＣ の町' });
  const copy = await publish(db, a2, { stage: 'st-a2', sentence: 'ＡＢＣ の町', from: orig.item.id, now: NOW + 10 });
  const fromOf = () => db.raw.prepare('SELECT from_item, sentence_key FROM gallery_items WHERE id = ?').get(copy.item.id);
  // still there: kept
  await publish(db, a2, { stage: 'st-a2', sentence: 'ＡＢＣ の町', now: NOW + 20 });
  assert.equal(fromOf().from_item, orig.item.id);
  // hidden (no picture): dropped
  db.raw.prepare("UPDATE gallery_items SET thumb = '' WHERE id = ?").run(orig.item.id);
  await publish(db, a2, { stage: 'st-a2', sentence: 'ＡＢＣ の町', now: NOW + 30 });
  assert.equal(fromOf().from_item, null);
  assert.equal(fromOf().sentence_key, await sentenceKey('ＡＢＣ の町'));
  // gone: stays dropped (and a From of another school is never kept either)
  db.raw.prepare("UPDATE gallery_items SET from_item = ?, sentence_key = 'k' WHERE id = ?").run(orig.item.id, copy.item.id);
  db.raw.prepare('UPDATE gallery_items SET school = ? WHERE id = ?').run(TID_B, orig.item.id);
  db.raw.prepare("UPDATE gallery_items SET thumb = ? WHERE id = ?").run(jpeg(100), orig.item.id);
  await publish(db, a2, { stage: 'st-a2', sentence: 'ＡＢＣ の町', now: NOW + 40 });
  assert.equal(fromOf().from_item, null);
  assert.equal(fromOf().sentence_key, await sentenceKey('ＡＢＣ の町'));
});
