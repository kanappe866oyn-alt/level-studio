// (2026-12-12, ch.77) Users and sessions (functions/_lib/session.js) on the in-memory D1 stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDB } from './helpers/d1Stub.mjs';
import { sha256Hex } from '../functions/_lib/crypto.js';
import { upsertUser, createSession, getUser, deleteSession, readSessionToken, sessionCookie, clearedCookie, sameOrigin } from '../functions/_lib/session.js';

const NOW = Date.UTC(2026, 11, 12, 12, 0, 0);
const P = { sub: 'g-1', email: 'a@example.com', name: 'A', picture: 'https://lh3.googleusercontent.com/a' };
const SITE = 'https://level-studio.pages.dev';
const ctx = (db, headers = {}) => ({ request: new Request(`${SITE}/api/auth/me`, { headers }), env: { DB: db } });

test('upsert creates once, then updates name, email and picture', async () => {
  const db = createTestDB();
  const first = await upsertUser(db, P, NOW);
  const second = await upsertUser(db, { ...P, email: 'b@example.com', name: 'B', picture: '' }, NOW + 1000);
  assert.equal(second.id, first.id);
  assert.deepEqual(second, { id: first.id, email: 'b@example.com', name: 'B', picture: '' });
  const rows = (await db.prepare('SELECT * FROM users').all()).results;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].created_at, NOW);
  assert.equal(rows[0].last_login_at, NOW + 1000);
});

test('two first sign-ins of the same new person at the same moment make one user without an error', async () => {
  const db = createTestDB();
  const [a, b] = await Promise.all([upsertUser(db, P, NOW), upsertUser(db, { ...P, name: 'A2' }, NOW + 1)]);
  assert.equal(a.id, b.id);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM users').first()).n, 1);
});

test('getUser reads cookie and bearer, rejects expired and unknown', async () => {
  const db = createTestDB();
  const u = await upsertUser(db, P, NOW);
  const { token, expiresAt } = await createSession(db, u.id, 'web', NOW);
  assert.equal(expiresAt, NOW + 2592000000);
  assert.deepEqual(await getUser(ctx(db, { cookie: `a=1; __Host-ls_session=${token}` }), NOW), u);
  assert.deepEqual(await getUser(ctx(db, { authorization: `Bearer ${token}` }), NOW), u);
  assert.equal(await getUser(ctx(db, { cookie: '__Host-ls_session=unknown' }), NOW), null);
  assert.equal(await getUser(ctx(db), NOW), null);
  assert.equal(await getUser(ctx(db, { cookie: `__Host-ls_session=${token}` }), expiresAt + 1), null);
  const stored = (await db.prepare('SELECT token_hash FROM sessions').first()).token_hash;
  assert.equal(stored, await sha256Hex(token));
  assert.notEqual(stored, token);
});

test('desktop sessions last 90 days', async () => {
  const db = createTestDB();
  const u = await upsertUser(db, P, NOW);
  assert.equal((await createSession(db, u.id, 'desktop', NOW)).expiresAt, NOW + 7776000000);
});

test('logging out one session keeps the other', async () => {
  const db = createTestDB();
  const u = await upsertUser(db, P, NOW);
  const web = await createSession(db, u.id, 'web', NOW);
  const desk = await createSession(db, u.id, 'desktop', NOW);
  await deleteSession(db, web.token);
  assert.equal(await getUser(ctx(db, { cookie: `__Host-ls_session=${web.token}` }), NOW), null);
  assert.deepEqual(await getUser(ctx(db, { authorization: `Bearer ${desk.token}` }), NOW), u);
});

test('createSession sweeps expired sessions and desktop codes', async () => {
  const db = createTestDB();
  const u = await upsertUser(db, P, NOW);
  await db.prepare("INSERT INTO sessions (token_hash, user_id, kind, created_at, expires_at) VALUES ('old', ?, 'web', 1, ?)").bind(u.id, NOW - 1).run();
  await db.prepare("INSERT INTO desktop_codes (code_hash, user_id, challenge, expires_at) VALUES ('oldc', ?, 'c', ?)").bind(u.id, NOW - 1).run();
  await createSession(db, u.id, 'web', NOW);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE token_hash='old'").first()).n, 0);
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM desktop_codes').first()).n, 0);
});

test('readSessionToken prefers bearer and says where it came from', () => {
  const req = headers => new Request(SITE, { headers });
  assert.deepEqual(readSessionToken(req({ cookie: 'x=1; __Host-ls_session=abc' })), { token: 'abc', via: 'cookie' });
  assert.deepEqual(readSessionToken(req({ authorization: 'Bearer def', cookie: '__Host-ls_session=abc' })), { token: 'def', via: 'bearer' });
  assert.equal(readSessionToken(req({ authorization: 'Basic xyz' })), null);
  assert.equal(readSessionToken(req({})), null);
});

test('sameOrigin', () => {
  const req = headers => new Request(`${SITE}/api/auth/google`, { method: 'POST', headers });
  assert.equal(sameOrigin(req({ origin: SITE })), true);
  assert.equal(sameOrigin(req({ origin: 'https://evil.example' })), false);
  assert.equal(sameOrigin(req({})), false);
});

test('cookies have the exact attributes', () => {
  assert.equal(sessionCookie('t'), '__Host-ls_session=t; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000');
  assert.equal(clearedCookie(), '__Host-ls_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0');
});
