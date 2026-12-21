// (2026-12-22) 「Microsoftでログイン」 (functions/_lib/microsoft.js): the ID token checks for the `common` endpoint,
// the start redirect and its cookie, and the callback, with Microsoft's token endpoint stood in by a fake fetch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDB } from './helpers/d1Stub.mjs';
import { sha256Base64Url } from '../functions/_lib/crypto.js';
import { createKeyCache } from '../functions/_lib/jwt.js';
import { verifyMicrosoftIdToken, safeReturn, withSigninFlag, handleMicrosoftStart, handleMicrosoftCallback } from '../functions/_lib/microsoft.js';
import { handleMe } from '../functions/_lib/handlers.js';
import { upsertUser } from '../functions/_lib/session.js';

const SITE = 'https://level-studio.pages.dev';
const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);
const TID = '0a1b2c3d-1111-4222-8333-444455556666';      // a university's tenant
const MSA = '9188040d-6c67-4c5b-b112-36a304b66dad';      // personal Microsoft accounts
const CID = '11112222-3333-4444-5555-666677778888';
const b64url = value => Buffer.from(value).toString('base64url');
const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const other = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'm1', issuer: 'https://login.microsoftonline.com/{tenantid}/v2.0' };
const getKeys = async () => [jwk];

async function idToken(claims = {}, { key = pair.privateKey, kid = 'm1', alg = 'RS256' } = {}) {
  const head = b64url(JSON.stringify({ alg, kid, typ: 'JWT' }));
  const tid = claims.tid ?? TID;
  const body = b64url(JSON.stringify({ aud: CID, iss: `https://login.microsoftonline.com/${tid}/v2.0`, tid, sub: 'pairwise-sub', oid: 'oid-1', nonce: 'N', exp: NOW / 1000 + 600, nbf: NOW / 1000 - 10, name: '名大 太郎', preferred_username: 'taro@nagoya-bunri.ac.jp', ...claims }));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(new Uint8Array(sig))}`;
}
const verify = (token, extra = {}) => verifyMicrosoftIdToken(token, { clientId: CID, nonce: 'N', getKeys, now: NOW, ...extra });
const rejects = async (token, code, extra) => assert.rejects(verify(token, extra), error => error.code === code);

test('a university (work/school) account: the issuer is its own tenant, the account key holds tid + sub', async () => {
  assert.deepEqual(await verify(await idToken()), { sub: `microsoft:${TID}:pairwise-sub`, email: 'taro@nagoya-bunri.ac.jp', name: '名大 太郎', picture: '' });
});

test('a personal Microsoft account (Outlook.com) signs in through the same common endpoint', async () => {
  const profile = await verify(await idToken({ tid: MSA, preferred_username: 'someone@outlook.com', email: 'someone@outlook.com' }));
  assert.equal(profile.sub, `microsoft:${MSA}:pairwise-sub`);
  assert.equal(profile.email, 'someone@outlook.com');
});

test('the email claim is preferred when present; no address at all leaves the email empty', async () => {
  assert.equal((await verify(await idToken({ email: 'mail@nagoya-bunri.ac.jp' }))).email, 'mail@nagoya-bunri.ac.jp');
  assert.equal((await verify(await idToken({ preferred_username: 'no-at-sign' }))).email, '');
});

test('issuer: must be exactly the token\'s own tenant, and match the key\'s published issuer', async () => {
  await rejects(await idToken({ iss: 'https://login.microsoftonline.com/common/v2.0' }), 'wrong_issuer');
  await rejects(await idToken({ iss: `https://login.microsoftonline.com/${MSA}/v2.0` }), 'wrong_issuer'); // another tenant's issuer
  await rejects(await idToken({ iss: `https://sts.windows.net/${TID}/` }), 'wrong_issuer');                 // v1.0 issuer
  await rejects(await idToken({ tid: 'common' }), 'bad_token');
  const pinned = async () => [{ ...jwk, issuer: `https://login.microsoftonline.com/${MSA}/v2.0` }];
  await rejects(await idToken(), 'wrong_issuer', { getKeys: pinned });
});

test('audience, expiry, not-before and nonce', async () => {
  await rejects(await idToken({ aud: 'someone-else' }), 'wrong_audience');
  await rejects(await idToken({ exp: NOW / 1000 - 61 }), 'expired');
  assert.ok(await verify(await idToken({ exp: NOW / 1000 - 30 })), '30 s of clock skew is allowed');
  await rejects(await idToken({ nbf: NOW / 1000 + 120 }), 'not_yet_valid');
  await rejects(await idToken({ nonce: 'other' }), 'wrong_nonce');
  await rejects(await idToken({ nonce: undefined }), 'wrong_nonce');
  await rejects(await idToken(), 'wrong_nonce', { nonce: '' });
});

test('signature: another key, unknown kid, alg none / HS256, broken token', async () => {
  await rejects(await idToken({}, { key: other.privateKey }), 'bad_token');
  await rejects(await idToken({}, { kid: 'nope' }), 'bad_token');
  const good = await idToken();
  const [, body] = good.split('.');
  await rejects(`${b64url(JSON.stringify({ alg: 'none', kid: 'm1' }))}.${body}.`, 'bad_token');
  await rejects(`${b64url(JSON.stringify({ alg: 'HS256', kid: 'm1' }))}.${body}.${good.split('.')[2]}`, 'bad_token');
  await rejects('a.b', 'bad_token');
  await rejects(await idToken({ sub: '' }), 'bad_token');
});

test('keys that cannot be fetched → microsoft_unavailable', async () => {
  await rejects(await idToken(), 'microsoft_unavailable', { getKeys: async () => { throw new Error('down'); } });
});

test('key cache: an endpoint without max-age is kept for the default time, and the old keys stand in when it fails', async () => {
  let calls = 0;
  const ok = async () => { calls++; return new Response(JSON.stringify({ keys: [jwk] }), { headers: {} }); };
  const keys = createKeyCache('https://keys.example', { defaultMaxAge: 3600 });
  await keys(ok, NOW); await keys(ok, NOW + 3599_000);
  assert.equal(calls, 1);
  assert.deepEqual(await keys(async () => new Response('', { status: 500 }), NOW + 3601_000), [jwk]);
});

test('safeReturn keeps only paths on this site', () => {
  assert.equal(safeReturn('/desktop-login?port=5000&state=s', SITE), '/desktop-login?port=5000&state=s');
  for (const bad of ['https://evil.example/', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '', null, `/${'a'.repeat(2001)}`]) assert.equal(safeReturn(bad, SITE), '/', String(bad));
  assert.equal(withSigninFlag('/signin-done', 'ok', SITE), '/signin-done?signin=ok');
  assert.equal(withSigninFlag('/?signin=failed#x', 'ok', SITE), '/?signin=ok#x');
});

const env = (extra = {}) => ({ DB: createTestDB(), GOOGLE_CLIENT_ID: 'gid', MICROSOFT_CLIENT_ID: CID, MICROSOFT_CLIENT_SECRET: 'the-secret', ...extra });
const get = (path, headers = {}) => new Request(`${SITE}${path}`, { headers });
const flowCookieOf = response => /__Host-ls_ms=([^;]*)/.exec(response.headers.get('set-cookie') || '')?.[1];
const setCookies = response => response.headers.getSetCookie();

async function start(e, ret = '/signin-done') {
  const res = await handleMicrosoftStart({ request: get(`/api/auth/microsoft?return=${encodeURIComponent(ret)}`), env: e }, { now: NOW });
  const location = new URL(res.headers.get('location'));
  const flow = JSON.parse(Buffer.from(flowCookieOf(res), 'base64url').toString());
  return { res, location, flow, cookie: `__Host-ls_ms=${flowCookieOf(res)}` };
}

test('start: off to the common endpoint with only openid email profile, PKCE S256, state and nonce in a __Host- cookie', async () => {
  const { res, location, flow } = await start(env());
  assert.equal(res.status, 302);
  assert.equal(`${location.origin}${location.pathname}`, 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize');
  const q = location.searchParams;
  assert.equal(q.get('client_id'), CID);
  assert.equal(q.get('scope'), 'openid email profile');
  assert.equal(q.get('response_type'), 'code');
  assert.equal(q.get('response_mode'), 'query');
  assert.equal(q.get('redirect_uri'), `${SITE}/api/auth/microsoft/callback`);
  assert.equal(q.get('state'), flow.state);
  assert.equal(q.get('nonce'), flow.nonce);
  assert.equal(q.get('code_challenge_method'), 'S256');
  assert.equal(q.get('code_challenge'), await sha256Base64Url(flow.verifier));
  assert.equal(flow.ret, '/signin-done');
  assert.match(res.headers.get('set-cookie'), /^__Host-ls_ms=[A-Za-z0-9_-]+; HttpOnly; Secure; SameSite=Lax; Path=\/; Max-Age=600$/);
  assert.ok(!res.headers.get('location').includes('the-secret'));
});

test('start without the Microsoft settings goes straight back with signin=failed; a foreign return becomes /', async () => {
  const res = await handleMicrosoftStart({ request: get('/api/auth/microsoft?return=/x'), env: env({ MICROSOFT_CLIENT_SECRET: '' }) }, { now: NOW });
  assert.equal(res.headers.get('location'), `${SITE}/x?signin=failed`);
  assert.equal((await start(env(), 'https://evil.example/')).flow.ret, '/');
});

function tokenEndpoint(answer, seen = []) {
  return async (url, init) => {
    seen.push({ url, body: Object.fromEntries(new URLSearchParams(init.body.toString())) });
    return typeof answer === 'function' ? answer() : new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 });
  };
}

test('callback: trades the code with the secret and verifier, signs in, sets the session, and returns with signin=ok', async () => {
  const e = env();
  const { flow, cookie } = await start(e);
  const seen = [];
  const fetchImpl = tokenEndpoint({ body: { id_token: await idToken({ nonce: flow.nonce }), access_token: 'unused' } }, seen);
  const res = await handleMicrosoftCallback({ request: get(`/api/auth/microsoft/callback?code=C0DE&state=${flow.state}`, { cookie }), env: e }, { getKeys, fetchImpl, now: NOW });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), `${SITE}/signin-done?signin=ok`);
  assert.equal(seen[0].url, 'https://login.microsoftonline.com/common/oauth2/v2.0/token');
  assert.deepEqual(seen[0].body, { client_id: CID, client_secret: 'the-secret', grant_type: 'authorization_code', code: 'C0DE', redirect_uri: `${SITE}/api/auth/microsoft/callback`, code_verifier: flow.verifier, scope: 'openid email profile' });
  const cookies = setCookies(res);
  assert.ok(cookies.some(c => /^__Host-ls_ms=; .*Max-Age=0$/.test(c)), 'the flow cookie is cleared');
  const session = cookies.map(c => /^__Host-ls_session=([A-Za-z0-9_-]{43});/.exec(c)?.[1]).find(Boolean);
  const me = await (await handleMe({ request: get('/api/auth/me', { cookie: `__Host-ls_session=${session}` }), env: e })).json();
  assert.equal(me.user.email, 'taro@nagoya-bunri.ac.jp');
  assert.equal(me.user.picture, '');
});

test('the same email from Google and from Microsoft are two separate accounts (the user\'s choice)', async () => {
  const e = env();
  const google = await upsertUser(e.DB, { sub: '1234567890', email: 'taro@nagoya-bunri.ac.jp', name: 'G' }, NOW);
  const { flow, cookie } = await start(e);
  await handleMicrosoftCallback({ request: get(`/api/auth/microsoft/callback?code=c&state=${flow.state}`, { cookie }), env: e }, { getKeys, fetchImpl: tokenEndpoint({ body: { id_token: await idToken({ nonce: flow.nonce }) } }), now: NOW });
  const rows = (await e.DB.prepare('SELECT id, google_sub FROM users ORDER BY created_at, google_sub').all()).results;
  assert.equal(rows.length, 2);
  assert.ok(rows.some(r => r.id === google.id && r.google_sub === '1234567890'));
  assert.ok(rows.some(r => r.id !== google.id && r.google_sub === `microsoft:${TID}:pairwise-sub`));
});

test('signing in with Microsoft again finds the same account', async () => {
  const e = env();
  for (let i = 0; i < 2; i++) {
    const { flow, cookie } = await start(e);
    await handleMicrosoftCallback({ request: get(`/api/auth/microsoft/callback?code=c&state=${flow.state}`, { cookie }), env: e }, { getKeys, fetchImpl: tokenEndpoint({ body: { id_token: await idToken({ nonce: flow.nonce }) } }), now: NOW + i });
  }
  assert.equal((await e.DB.prepare('SELECT COUNT(*) AS n FROM users').first()).n, 1);
});

test('callback refuses: no flow cookie, wrong state, an old flow, a token for another nonce, a failed trade', async () => {
  const e = env();
  const { flow, cookie } = await start(e, '/editor');
  const goodToken = { body: { id_token: await idToken({ nonce: flow.nonce }) } };
  const call = (query, headers, fetchImpl = tokenEndpoint(goodToken), now = NOW) => handleMicrosoftCallback({ request: get(`/api/auth/microsoft/callback?${query}`, headers), env: e }, { getKeys, fetchImpl, now });
  const loc = res => res.headers.get('location');
  assert.equal(loc(await call(`code=c&state=${flow.state}`, {})), `${SITE}/?signin=failed`);
  assert.equal(loc(await call('code=c&state=other', { cookie })), `${SITE}/editor?signin=failed`);
  assert.equal(loc(await call(`code=c&state=${flow.state}`, { cookie }, undefined, NOW + 601_000)), `${SITE}/editor?signin=failed`);
  assert.equal(loc(await call(`code=c&state=${flow.state}`, { cookie }, tokenEndpoint({ body: { id_token: await idToken({ nonce: 'stolen' }) } }))), `${SITE}/editor?signin=failed`);
  assert.equal(loc(await call(`code=c&state=${flow.state}`, { cookie }, tokenEndpoint({ status: 400, body: { error: 'invalid_grant', error_codes: [70008] } }))), `${SITE}/editor?signin=failed`);
  assert.equal(loc(await call(`code=c&state=${flow.state}`, { cookie }, async () => { throw new Error('down'); })), `${SITE}/editor?signin=failed`);
  assert.equal(loc(await call(`state=${flow.state}`, { cookie })), `${SITE}/editor?signin=failed`);
  assert.equal((await e.DB.prepare('SELECT COUNT(*) AS n FROM users').first()).n, 0);
});

test('callback: Microsoft\'s own errors — admin approval needed, the person stopped, anything else', async () => {
  const e = env();
  const { flow, cookie } = await start(e);
  const call = query => handleMicrosoftCallback({ request: get(`/api/auth/microsoft/callback?state=${flow.state}&${query}`, { cookie }), env: e }, { getKeys, fetchImpl: () => assert.fail('no trade'), now: NOW });
  const flag = async query => new URL((await call(query)).headers.get('location')).searchParams.get('signin');
  assert.equal(await flag(`error=access_denied&error_description=${encodeURIComponent('AADSTS90094: The grant requires admin permission.')}`), 'admin');
  assert.equal(await flag(`error=invalid_client&error_description=${encodeURIComponent('AADSTS65001: The user or administrator has not consented')}`), 'admin');
  assert.equal(await flag(`error=access_denied&error_description=${encodeURIComponent('AADSTS65004: User declined to consent')}`), 'cancelled');
  assert.equal(await flag('error=server_error'), 'failed');
});
