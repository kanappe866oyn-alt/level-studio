// (2026-12-12, ch.77) The sign-in API (functions/_lib/handlers.js) called directly with Request objects.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDB } from './helpers/d1Stub.mjs';
import { handleConfig, handleGoogle, handleMe, handleLogout } from '../functions/_lib/handlers.js';

const SITE = 'https://level-studio.pages.dev';
const NOW = Date.UTC(2026, 11, 12, 12, 0, 0);
const b64url = value => Buffer.from(value).toString('base64url');
const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1' };
const getKeys = async () => [jwk];

async function credential(claims = {}) {
  const head = b64url(JSON.stringify({ alg: 'RS256', kid: 'k1' }));
  const body = b64url(JSON.stringify({ aud: 'cid', iss: 'https://accounts.google.com', exp: NOW / 1000 + 600, sub: 's1', email: 'a@example.com', email_verified: true, name: 'A', picture: 'https://lh3.googleusercontent.com/a', ...claims }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(new Uint8Array(sig))}`;
}
const env = (extra = {}) => ({ DB: createTestDB(), GOOGLE_CLIENT_ID: 'cid', ...extra });
const post = (path, body, headers = { origin: SITE }) => new Request(`${SITE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const get = (path, headers = {}) => new Request(`${SITE}${path}`, { headers });
const cookieOf = response => /__Host-ls_session=([^;]*)/.exec(response.headers.get('set-cookie') || '')?.[1];

test('google sign-in sets the cookie and me returns the user', async () => {
  const e = env();
  const res = await handleGoogle({ request: post('/api/auth/google', { credential: await credential() }), env: e }, { getKeys, now: NOW });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('set-cookie'), /^__Host-ls_session=[A-Za-z0-9_-]{43}; HttpOnly; Secure; SameSite=Lax; Path=\/; Max-Age=2592000$/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal((await res.json()).user.name, 'A');
  const me = await handleMe({ request: get('/api/auth/me', { cookie: `__Host-ls_session=${cookieOf(res)}` }), env: e });
  assert.equal(me.status, 200);
  assert.deepEqual(Object.keys((await me.json()).user).sort(), ['email', 'id', 'name', 'picture']);
});

test('google sign-in from another origin is 403 bad_origin', async () => {
  const res = await handleGoogle({ request: post('/api/auth/google', { credential: await credential() }, { origin: 'https://evil.example' }), env: env() }, { getKeys, now: NOW });
  assert.equal(res.status, 403);
  assert.deepEqual(await res.json(), { error: 'bad_origin' });
});

test('a rejected token is 401 with its code; keys unavailable is 503', async () => {
  const wrong = await handleGoogle({ request: post('/api/auth/google', { credential: await credential({ aud: 'other' }) }), env: env() }, { getKeys, now: NOW });
  assert.equal(wrong.status, 401);
  assert.deepEqual(await wrong.json(), { error: 'wrong_audience' });
  const down = await handleGoogle({ request: post('/api/auth/google', { credential: await credential() }), env: env() }, { getKeys: async () => { throw new Error('x'); }, now: NOW });
  assert.equal(down.status, 503);
  assert.deepEqual(await down.json(), { error: 'google_unavailable' });
});

test('bad JSON or missing credential is 400 bad_request', async () => {
  for (const body of ['{oops', {}, { credential: 5 }]) {
    const res = await handleGoogle({ request: post('/api/auth/google', body), env: env() }, { getKeys, now: NOW });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'bad_request' });
  }
});

test('google sign-in without a configured client id is 503 not_configured', async () => {
  const res = await handleGoogle({ request: post('/api/auth/google', { credential: await credential() }), env: env({ GOOGLE_CLIENT_ID: '' }) }, { getKeys, now: NOW });
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { error: 'not_configured' });
});

test('me with no session token at all is a quiet 200 { user: null } (no red line in the browser console)', async () => {
  const res = await handleMe({ request: get('/api/auth/me'), env: env() });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { user: null });
});

test('me with a token that is unknown or expired is 401 signed_out', async () => {
  const res = await handleMe({ request: get('/api/auth/me', { cookie: '__Host-ls_session=unknown' }), env: env() });
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'signed_out' });
  assert.equal((await handleMe({ request: get('/api/auth/me', { authorization: 'Bearer unknown' }), env: env() })).status, 401);
});

test('signing in again ends the web session the browser already had', async () => {
  const e = env();
  const first = cookieOf(await handleGoogle({ request: post('/api/auth/google', { credential: await credential() }), env: e }, { getKeys, now: NOW }));
  const again = await handleGoogle({ request: post('/api/auth/google', { credential: await credential() }, { origin: SITE, cookie: `__Host-ls_session=${first}` }), env: e }, { getKeys, now: NOW });
  const second = cookieOf(again);
  assert.notEqual(second, first);
  assert.equal((await handleMe({ request: get('/api/auth/me', { cookie: `__Host-ls_session=${first}` }), env: e })).status, 401);
  assert.equal((await handleMe({ request: get('/api/auth/me', { cookie: `__Host-ls_session=${second}` }), env: e })).status, 200);
  assert.equal((await e.DB.prepare('SELECT COUNT(*) AS n FROM sessions').first()).n, 1);
});

test('logout clears the cookie and the session', async () => {
  const e = env();
  const signed = await handleGoogle({ request: post('/api/auth/google', { credential: await credential() }), env: e }, { getKeys, now: NOW });
  const token = cookieOf(signed);
  const out = await handleLogout({ request: post('/api/auth/logout', '', { origin: SITE, cookie: `__Host-ls_session=${token}` }), env: e });
  assert.equal(out.status, 200);
  assert.deepEqual(await out.json(), { ok: true });
  assert.equal(out.headers.get('set-cookie'), '__Host-ls_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0');
  assert.equal((await handleMe({ request: get('/api/auth/me', { cookie: `__Host-ls_session=${token}` }), env: e })).status, 401);
});

test('cookie logout from another origin is 403; bearer logout needs no origin; no session is still ok', async () => {
  const e = env();
  const signed = await handleGoogle({ request: post('/api/auth/google', { credential: await credential() }), env: e }, { getKeys, now: NOW });
  const token = cookieOf(signed);
  assert.equal((await handleLogout({ request: post('/api/auth/logout', '', { origin: 'https://evil.example', cookie: `__Host-ls_session=${token}` }), env: e })).status, 403);
  const bearer = await handleLogout({ request: post('/api/auth/logout', '', { authorization: `Bearer ${token}` }), env: e });
  assert.equal(bearer.status, 200);
  assert.equal(bearer.headers.get('set-cookie'), null);
  assert.equal((await handleLogout({ request: post('/api/auth/logout', ''), env: e })).status, 200);
});

test('config returns the client id, or 503 not_configured', async () => {
  const ok = await handleConfig({ request: get('/api/auth/config'), env: env() });
  assert.deepEqual(await ok.json(), { googleClientId: 'cid', microsoft: false });
  // (2026-12-22) the Microsoft button shows only with both the client id and the secret
  const ms = await handleConfig({ request: get('/api/auth/config'), env: env({ MICROSOFT_CLIENT_ID: 'mid', MICROSOFT_CLIENT_SECRET: 'sec' }) });
  assert.deepEqual(await ms.json(), { googleClientId: 'cid', microsoft: true });
  const half = await handleConfig({ request: get('/api/auth/config'), env: env({ MICROSOFT_CLIENT_ID: 'mid' }) });
  assert.equal((await half.json()).microsoft, false);
  const none = await handleConfig({ request: get('/api/auth/config'), env: env({ GOOGLE_CLIENT_ID: '' }) });
  assert.equal(none.status, 503);
  assert.deepEqual(await none.json(), { error: 'not_configured' });
});
