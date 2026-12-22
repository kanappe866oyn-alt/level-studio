// (2026-12-22) Gallery counts (walked / tried / compared) and the research CSV rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createTestDB } from './helpers/d1Stub.mjs';
import { upsertUser, createSession } from '../functions/_lib/session.js';
import {
  handleGalleryPublish, handleGalleryThumbPut, handleProfilePut, handleGalleryWalk, handleGalleryTry, handleGalleryCompare, sentenceKey, countOnce,
} from '../functions/_lib/gallery.js';
import { statsRows, toCsv, CSV_HEADER, parseWranglerJson } from '../tools/gallery_stats.mjs';

const SITE = 'https://level-studio.pages.dev';
const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);
const DAY = 86400000;
const jpeg = '/9j/' + 'A'.repeat(1000);
const req = (method, path, { body, headers = {}, bearer } = {}) => new Request(`${SITE}${path}`, { method, headers: { ...headers, authorization: bearer, ...(method !== 'GET' ? { origin: SITE } : {}) }, body });
const ctx = (db, request, params = {}) => ({ request, env: { DB: db }, params });

async function member(db, tid, n) {
  const user = await upsertUser(db, { sub: `microsoft:${tid}:${n}`, email: `${n}@x.ac.jp`, name: 'N' }, NOW);
  const s = await createSession(db, user.id, 'desktop', NOW);
  const who = { user, bearer: `Bearer ${s.token}` };
  await handleProfilePut(ctx(db, req('PUT', '/api/gallery/profile', { bearer: who.bearer, body: JSON.stringify({ nickname: n }), headers: { 'content-type': 'application/json' } })));
  db.raw.exec(`INSERT INTO stages (id, user_id, title, bytes, chunks, created_at, updated_at) VALUES ('st-${n}','${user.id}','t',1,0,1,1)`);
  return who;
}
async function publish(db, who, n, sentence = '雪の町') {
  const headers = { 'x-gallery-stage': `st-${n}`, 'x-gallery-title': encodeURIComponent('作品'), 'x-gallery-sentence': encodeURIComponent(sentence) };
  const res = await handleGalleryPublish(ctx(db, req('POST', '/api/gallery', { bearer: who.bearer, body: gzipSync('{}').toString('base64'), headers })), { now: NOW });
  const { item } = await res.json();
  await handleGalleryThumbPut(ctx(db, req('PUT', `/api/gallery/${item.id}/thumb`, { bearer: who.bearer, body: jpeg }), { id: item.id }));
  return item.id;
}
const call = (handler, db, who, path, params, now) => handler(ctx(db, req('POST', path, { bearer: who.bearer }), params), { now });
const row = (db, sql) => db.raw.prepare(sql).get();

async function setup() {
  const db = createTestDB();
  const a = await member(db, 'tid-a', 'a');
  const b = await member(db, 'tid-a', 'b');
  const c = await member(db, 'tid-c', 'c');
  const id = await publish(db, a, 'a');
  return { db, a, b, c, id };
}

test('walk counts once per person per UTC day', async () => {
  const { db, b, id } = await setup();
  for (let n = 0; n < 3; n++) {
    const res = await call(handleGalleryWalk, db, b, `/api/gallery/${id}/walk`, { id }, NOW + n * 1000);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { counted: n === 0, walks: 1 });
  }
  const next = await call(handleGalleryWalk, db, b, `/api/gallery/${id}/walk`, { id }, NOW + DAY);
  assert.deepEqual(await next.json(), { counted: true, walks: 2 });
  assert.equal(row(db, `SELECT walks FROM gallery_items WHERE id='${id}'`).walks, 2);
});

test('try counts once per day and is separate from walk', async () => {
  const { db, b, id } = await setup();
  await call(handleGalleryWalk, db, b, `/api/gallery/${id}/walk`, { id }, NOW);
  const first = await call(handleGalleryTry, db, b, `/api/gallery/${id}/try`, { id }, NOW);
  assert.deepEqual(await first.json(), { counted: true, tries: 1 });
  const again = await call(handleGalleryTry, db, b, `/api/gallery/${id}/try`, { id }, NOW);
  assert.deepEqual(await again.json(), { counted: false, tries: 1 });
});

test('own items are not counted', async () => {
  const { db, a, id } = await setup();
  const w = await call(handleGalleryWalk, db, a, `/api/gallery/${id}/walk`, { id }, NOW);
  assert.deepEqual(await w.json(), { counted: false, walks: 0 });
  const t = await call(handleGalleryTry, db, a, `/api/gallery/${id}/try`, { id }, NOW);
  assert.deepEqual(await t.json(), { counted: false, tries: 0 });
  assert.equal(row(db, 'SELECT COUNT(*) AS n FROM gallery_daily').n, 0);
});

test('compare counts once per person per day; other school and unknown key are 404', async () => {
  const { db, a, b, c, id } = await setup();
  const key = row(db, `SELECT sentence_key AS k FROM gallery_items WHERE id='${id}'`).k;
  assert.equal(key, await sentenceKey('雪の町'));
  const path = `/api/gallery/sentence/${key}/compare`;
  assert.deepEqual(await (await call(handleGalleryCompare, db, b, path, { key }, NOW)).json(), { counted: true });
  assert.deepEqual(await (await call(handleGalleryCompare, db, b, path, { key }, NOW + 1000)).json(), { counted: false });
  assert.deepEqual(await (await call(handleGalleryCompare, db, a, path, { key }, NOW)).json(), { counted: true });
  assert.equal(row(db, `SELECT compare_opens AS n FROM gallery_sentences WHERE sentence_key='${key}'`).n, 2);
  assert.equal((await call(handleGalleryCompare, db, c, path, { key }, NOW)).status, 404);
  const none = await call(handleGalleryCompare, db, b, '/x', { key: 'nope' }, NOW);
  assert.equal(none.status, 404);
});

test('other school item and missing item are 404 for walk and try', async () => {
  const { db, c, id } = await setup();
  assert.equal((await call(handleGalleryWalk, db, c, `/api/gallery/${id}/walk`, { id }, NOW)).status, 404);
  assert.equal((await call(handleGalleryTry, db, c, `/api/gallery/${id}/try`, { id }, NOW)).status, 404);
  assert.equal((await call(handleGalleryWalk, db, c, '/x', { id: 'nope' }, NOW)).status, 404);
});

test('items without a picture count as not found', async () => {
  const { db, b, id } = await setup();
  db.raw.exec(`UPDATE gallery_items SET thumb='' WHERE id='${id}'`);
  assert.equal((await call(handleGalleryWalk, db, b, `/api/gallery/${id}/walk`, { id }, NOW)).status, 404);
});

test('gallery_daily rows older than 7 days are removed on the next write', async () => {
  const { db, b, id } = await setup();
  db.raw.exec(`INSERT INTO gallery_daily (target, kind, user_id, day) VALUES ('old','walk','u','2026-12-14'), ('edge','walk','u','2026-12-15')`);
  await call(handleGalleryWalk, db, b, `/api/gallery/${id}/walk`, { id }, NOW);
  const days = db.raw.prepare('SELECT target FROM gallery_daily ORDER BY target').all().map(r => r.target);
  assert.deepEqual(days, [id, 'edge']);
});

test('statsRows builds one row per school and sentence without personal data', () => {
  const items = [
    { school: 's1', sentence_key: 'k1', sentence: '雪の町', walks: 3, tries: 2, from_item: null },
    { school: 's1', sentence_key: 'k1', sentence: '雪の町', walks: 1, tries: 0, from_item: 'x' },
    { school: 's2', sentence_key: 'k2', sentence: 'a,b "c"', walks: 0, tries: 1, from_item: null },
  ];
  const sentences = [{ school: 's1', sentence_key: 'k1', compare_opens: 5 }, { school: 's3', sentence_key: 'k9', compare_opens: 1 }];
  const rows = statsRows(items, sentences, school => ({ s1: 'x.ac.jp', s2: 'y.ac.jp', s3: 'z.ac.jp' })[school]);
  assert.deepEqual(rows, [
    { school_label: 'x.ac.jp', sentence: '雪の町', items: 2, walks: 4, tries: 2, published_from_tries: 1, compare_opens: 5 },
    { school_label: 'y.ac.jp', sentence: 'a,b "c"', items: 1, walks: 0, tries: 1, published_from_tries: 0, compare_opens: 0 },
    { school_label: 'z.ac.jp', sentence: '', items: 0, walks: 0, tries: 0, published_from_tries: 0, compare_opens: 1 },
  ]);
  const csv = toCsv(rows);
  assert.equal(csv.split('\n')[0], 'school_label,sentence,items,walks,tries,published_from_tries,compare_opens');
  assert.equal(CSV_HEADER.join(','), csv.split('\n')[0]);
  assert.ok(csv.includes('y.ac.jp,"a,b ""c""",1,0,1,0,0'));
  assert.ok(!/nickname|email|user_id/i.test(csv));
});

test('an admin walking or trying another school\'s work is not counted; their own school still is', async () => {
  const { db, b, c, id } = await setup();
  const asAdmin = (handler, who, kind, target) => handler({ request: req('POST', `/api/gallery/${target}/${kind}`, { bearer: who.bearer }), env: { DB: db, GALLERY_ADMINS: `${c.user.id},${b.user.id}` }, params: { id: target } }, { now: NOW });
  assert.deepEqual(await (await asAdmin(handleGalleryWalk, c, 'walk', id)).json(), { counted: false, walks: 0 });
  assert.deepEqual(await (await asAdmin(handleGalleryTry, c, 'try', id)).json(), { counted: false, tries: 0 });
  assert.equal(row(db, 'SELECT COUNT(*) AS n FROM gallery_daily').n, 0);
  assert.deepEqual(await (await asAdmin(handleGalleryWalk, b, 'walk', id)).json(), { counted: true, walks: 1 });
});

test('CSV cells that a spreadsheet would read as a formula start with a quote', () => {
  const rows = ['=1+1', '+x', '-x', '@x', '\tx', '\rx', 'ok', '=a,b'].map(sentence => ({ school_label: 'x.ac.jp', sentence, items: 1, walks: 0, tries: 0, published_from_tries: 0, compare_opens: 0 }));
  const cells = toCsv(rows).split('\n').slice(1, -1).map(line => line.slice('x.ac.jp,'.length, line.indexOf(',1,0,0,0,0')));
  assert.deepEqual(cells, ["'=1+1", "'+x", "'-x", "'@x", "'\tx", "\"'\rx\"", 'ok', "\"'=a,b\""]);
});

test('countOnce tidies old daily rows only when it actually added a row', async () => {
  const db = createTestDB();
  const deletes = [];
  const spy = { ...db, prepare: sql => { if (/^DELETE FROM gallery_daily/.test(sql)) deletes.push(sql); return db.prepare(sql); } };
  assert.equal(await countOnce(spy, { target: 't', kind: 'walk', userId: 'u', day: '2026-12-22' }), true);
  assert.equal(deletes.length, 1);
  assert.equal(await countOnce(spy, { target: 't', kind: 'walk', userId: 'u', day: '2026-12-22' }), false);
  assert.equal(deletes.length, 1);
});

test('compare on the key of a title-only work is 404 (it has no group)', async () => {
  const { db, a, b } = await setup();
  const headers = { 'x-gallery-stage': 'st-a', 'x-gallery-title': encodeURIComponent('作品'), 'x-gallery-sentence': encodeURIComponent('作品'), 'x-gallery-no-sentence': '1' };
  const res = await handleGalleryPublish(ctx(db, req('POST', '/api/gallery', { bearer: a.bearer, body: gzipSync('{}').toString('base64'), headers })), { now: NOW });
  const { item } = await res.json();
  await handleGalleryThumbPut(ctx(db, req('PUT', `/api/gallery/${item.id}/thumb`, { bearer: a.bearer, body: jpeg }), { id: item.id }));
  const key = db.raw.prepare('SELECT sentence_key FROM gallery_items WHERE id = ?').get(item.id).sentence_key;
  assert.equal((await call(handleGalleryCompare, db, b, `/api/gallery/sentence/${key}/compare`, { key }, NOW)).status, 404);
});

test('parseWranglerJson skips notes before the JSON and says clearly when there is none', () => {
  const rows = [{ school: 's', n: 1 }];
  const out = `▲ [WARNING] a note [with brackets]\n{ not json\n${JSON.stringify([{ results: rows, success: true }], null, 2)}\n`;
  assert.deepEqual(parseWranglerJson(out), rows);
  assert.deepEqual(parseWranglerJson(JSON.stringify({ results: rows })), rows);
  assert.throws(() => parseWranglerJson('✘ [ERROR] You are not logged in.\n'), /wrangler printed no JSON/);
  assert.throws(() => parseWranglerJson(JSON.stringify([{ error: { text: 'no such table' } }])), /no such table/);
});
