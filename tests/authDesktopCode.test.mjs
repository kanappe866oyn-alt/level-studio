// (2026-12-12, ch.77) Desktop one-time code → Bearer token exchange (PKCE-like) in functions/_lib/handlers.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDB } from './helpers/d1Stub.mjs';
import { upsertUser, createSession } from '../functions/_lib/session.js';
import { sha256Base64Url } from '../functions/_lib/crypto.js';
import { handleDesktopCode, handleDesktopToken, handleMe } from '../functions/_lib/handlers.js';

const SITE = 'https://level-studio.pages.dev';
const NOW = Date.UTC(2026, 11, 12, 12, 0, 0);
const VERIFIER = 'v'.repeat(43);
const CHALLENGE = await sha256Base64Url(VERIFIER);
const post = (path, body, headers = {}) => new Request(`${SITE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

async function signedIn() {
  const db = createTestDB();
  const user = await upsertUser(db, { sub: 's1', email: 'a@example.com', name: 'A', picture: '' }, NOW);
  const { token } = await createSession(db, user.id, 'web', NOW);
  return { env: { DB: db }, user, cookie: `__Host-ls_session=${token}` };
}
const askCode = (s, challenge = CHALLENGE, headers = { origin: SITE, cookie: s.cookie }) => handleDesktopCode({ request: post('/api/auth/desktop/code', { challenge }, headers), env: s.env }, { now: NOW });
const trade = (s, code, verifier = VERIFIER, now = NOW + 1000) => handleDesktopToken({ request: post('/api/auth/desktop/token', { code, verifier }), env: s.env }, { now });

test('code → token round trip gives a desktop session', async () => {
  const s = await signedIn();
  const res = await askCode(s);
  assert.equal(res.status, 200);
  const { code } = await res.json();
  assert.match(code, /^[A-Za-z0-9_-]{43}$/);
  const out = await trade(s, code);
  assert.equal(out.status, 200);
  const { token, user } = await out.json();
  assert.equal(user.id, s.user.id);
  const me = await handleMe({ request: new Request(`${SITE}/api/auth/me`, { headers: { authorization: `Bearer ${token}` } }), env: s.env });
  assert.equal(me.status, 200);
  assert.equal((await s.env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE kind='desktop'").first()).n, 1);
  assert.equal((await s.env.DB.prepare('SELECT code_hash FROM desktop_codes').first()).code_hash === code, false);
});

test('wrong verifier, reused code and expired code are all invalid_code', async () => {
  const s = await signedIn();
  const { code } = await (await askCode(s)).json();
  const wrong = await trade(s, code, 'w'.repeat(43));
  assert.equal(wrong.status, 400);
  assert.deepEqual(await wrong.json(), { error: 'invalid_code' });
  assert.equal((await trade(s, code)).status, 200);
  assert.deepEqual(await (await trade(s, code)).json(), { error: 'invalid_code' });
  const { code: late } = await (await askCode(s)).json();
  assert.deepEqual(await (await trade(s, late, VERIFIER, NOW + 300001)).json(), { error: 'invalid_code' });
  assert.deepEqual(await (await trade(s, 'not-a-code')).json(), { error: 'invalid_code' });
});

test('code needs a web session from this site and a well-formed challenge', async () => {
  const s = await signedIn();
  const none = await askCode(s, CHALLENGE, { origin: SITE });
  assert.equal(none.status, 401);
  assert.deepEqual(await none.json(), { error: 'signed_out' });
  assert.equal((await askCode(s, CHALLENGE, { origin: 'https://evil.example', cookie: s.cookie })).status, 403);
  for (const challenge of ['short', 'x'.repeat(44), `${'x'.repeat(42)}!`, 5]) {
    const bad = await askCode(s, challenge);
    assert.equal(bad.status, 400);
    assert.deepEqual(await bad.json(), { error: 'bad_request' });
  }
});

test('a desktop bearer token cannot mint more codes', async () => {
  const s = await signedIn();
  const { code } = await (await askCode(s)).json();
  const { token } = await (await trade(s, code)).json();
  assert.equal((await askCode(s, CHALLENGE, { origin: SITE, authorization: `Bearer ${token}` })).status, 401);
});
