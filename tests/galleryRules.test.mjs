// (2026-12-22) School gallery rules: school check, sentence key, nickname, admin, tables.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDB } from './helpers/d1Stub.mjs';
import { upsertUser, createSession } from '../functions/_lib/session.js';
import { PERSONAL_TENANT, GALLERY_LIMITS, schoolOf, normalizeSentence, sentenceKey, checkNickname, schoolUser, isAdmin } from '../functions/_lib/gallery.js';
import { normalizeSentence as sharedNormalize } from '../src/core/gallerySentence.js';

const NOW = Date.UTC(2026, 11, 22);

test('schoolOf: only a non-personal Microsoft tenant with an email ending in .ac.jp', () => {
  assert.equal(schoolOf({ sub: 'microsoft:aaaa-tid:x', email: 'a@nagoya-bunri.ac.jp' }), 'aaaa-tid');
  assert.equal(schoolOf({ sub: 'microsoft:aaaa-tid:x', email: 'A@X.AC.JP' }), 'aaaa-tid');
  assert.equal(schoolOf({ sub: 'microsoft:aaaa-tid:x', email: 'a@foo.ac.jp.example.com' }), null);
  assert.equal(schoolOf({ sub: `microsoft:${PERSONAL_TENANT}:x`, email: 'a@x.ac.jp' }), null);
  assert.equal(schoolOf({ sub: 'microsoft:aaaa-tid:x', email: 'a@contoso.com' }), null);
  assert.equal(schoolOf({ sub: 'google-123', email: 'a@x.ac.jp' }), null);
  assert.equal(schoolOf({ sub: null, email: null }), null);
});

test('limits', () => {
  assert.deepEqual(GALLERY_LIMITS, { perUser: 10, siteBytes: 60 * 1024 * 1024, thumbBytes: 153600, sentence: 200, nickname: 20, page: 24 });
});

test('normalizeSentence and sentenceKey', async () => {
  assert.equal(normalizeSentence('　ＡＢＣ の町 '), 'ABC の町');
  assert.equal(normalizeSentence, sharedNormalize);
  const key = await sentenceKey('ＡＢＣ');
  assert.equal(key, await sentenceKey(' ABC'));
  assert.match(key, /^[0-9a-f]{64}$/);
  assert.notEqual(key, await sentenceKey('ABD'));
});

test('checkNickname', () => {
  assert.equal(checkNickname('ゆき'), 'ゆき');
  assert.equal(checkNickname('  ゆき '), 'ゆき');
  assert.equal(checkNickname(''), null);
  assert.equal(checkNickname('   '), null);
  assert.equal(checkNickname('あ'.repeat(20)), 'あ'.repeat(20));
  assert.equal(checkNickname('あ'.repeat(21)), null);
  assert.equal(checkNickname('a\nb'), null);
  assert.equal(checkNickname('a\u0007b'), null);
  assert.equal(checkNickname('a\u2028b'), null);
  assert.equal(checkNickname('a\u2029b'), null);
  // invisible format characters: U+202E turns the text around, U+200B is a zero-width space
  assert.equal(checkNickname('a\u202Eb'), null);
  assert.equal(checkNickname('a\u200Bb'), null);
  assert.equal(checkNickname(null), null);
  assert.equal(checkNickname(5), null);
});

test('isAdmin', () => {
  assert.equal(isAdmin({ GALLERY_ADMINS: 'u1, u2' }, 'u2'), true);
  assert.equal(isAdmin({ GALLERY_ADMINS: 'u1, u2' }, 'u3'), false);
  assert.equal(isAdmin({}, 'u1'), false);
  assert.equal(isAdmin({ GALLERY_ADMINS: '' }, ''), false);
});

async function signedIn(db, sub, email) {
  const user = await upsertUser(db, { sub, email, name: 'N' }, NOW);
  const { token } = await createSession(db, user.id, 'web', NOW);
  return { user, context: { request: new Request('https://level-studio.pages.dev/api/gallery', { headers: { authorization: `Bearer ${token}` } }), env: { DB: db } } };
}

test('schoolUser: 401 signed out, 403 not school, ok for a school account', async () => {
  const db = createTestDB();
  const out = await schoolUser({ request: new Request('https://level-studio.pages.dev/api/gallery'), env: { DB: db } });
  assert.equal(out.response.status, 401);
  assert.deepEqual(await out.response.json(), { error: 'signed_out' });

  const g = await signedIn(db, 'g-1', 'a@x.ac.jp');
  const denied = await schoolUser(g.context);
  assert.equal(denied.response.status, 403);
  assert.deepEqual(await denied.response.json(), { error: 'not_school' });

  const m = await signedIn(db, 'microsoft:aaaa-tid:s1', 'b@x.ac.jp');
  const ok = await schoolUser(m.context);
  assert.equal(ok.school, 'aaaa-tid');
  assert.deepEqual(ok.user, { id: m.user.id, email: 'b@x.ac.jp', name: 'N', sub: 'microsoft:aaaa-tid:s1' });
});

test('migration 0005 creates the gallery tables', async () => {
  const db = createTestDB();
  const user = await upsertUser(db, { sub: 'microsoft:t:1', email: 'a@x.ac.jp' }, NOW);
  await db.prepare('INSERT INTO gallery_profiles (user_id, nickname, updated_at) VALUES (?, ?, ?)').bind(user.id, 'ゆき', NOW).run();
  const item = ['i1', user.id, 't', 's1', '町', 'k', 'T', 10, 1, 'AAAA', NOW, NOW];
  const insert = () => db.prepare('INSERT INTO gallery_items (id, user_id, school, stage_id, sentence, sentence_key, title, bytes, chunks, thumb, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(...item).run();
  await insert();
  const row = await db.prepare('SELECT walks, tries, from_item FROM gallery_items WHERE id = ?').bind('i1').first();
  assert.deepEqual(row, { walks: 0, tries: 0, from_item: null });
  await assert.rejects(insert()); // one item per saved stage
  await db.prepare('INSERT INTO gallery_chunks (item_id, n, data) VALUES (?, ?, ?)').bind('i1', 0, 'x').run();
  await db.prepare('INSERT INTO gallery_sentences (school, sentence_key) VALUES (?, ?)').bind('t', 'k').run();
  await db.prepare('INSERT INTO gallery_daily (target, kind, user_id, day) VALUES (?,?,?,?)').bind('i1', 'walk', user.id, '2026-12-22').run();
  await assert.rejects(db.prepare('INSERT INTO gallery_daily (target, kind, user_id, day) VALUES (?,?,?,?)').bind('i1', 'bad', user.id, 'd').run());
});
