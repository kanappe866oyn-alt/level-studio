// (2026-12-12, ch.77) Google ID token verification and token helpers (functions/_lib).
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyGoogleIdToken } from '../functions/_lib/google.js';
import { newToken, sha256Hex, sha256Base64Url } from '../functions/_lib/crypto.js';

const NOW = Date.UTC(2026, 11, 12, 12, 0, 0);
const b64url = bytes => Buffer.from(bytes).toString('base64url');
const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const publicJwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
const getKeys = async () => [publicJwk];
const GOOD = { aud: 'cid', iss: 'https://accounts.google.com', exp: NOW / 1000 + 600, sub: 's1', email: 'a@example.com', email_verified: true, name: 'A', picture: 'https://lh3.googleusercontent.com/x' };

async function sign(claims, kid = 'k1') {
  const head = b64url(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' }));
  const body = b64url(JSON.stringify(claims));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(new Uint8Array(sig))}`;
}
const verify = (token, extra = {}) => verifyGoogleIdToken(token, { clientId: 'cid', getKeys, now: NOW, ...extra });
const rejectsWith = (promise, code) => assert.rejects(promise, error => error.code === code);

test('accepts a valid token', async () => {
  assert.deepEqual(await verify(await sign(GOOD)), { sub: 's1', email: 'a@example.com', name: 'A', picture: 'https://lh3.googleusercontent.com/x' });
});
test('accepts the short issuer and a missing name or picture', async () => {
  assert.deepEqual(await verify(await sign({ ...GOOD, iss: 'accounts.google.com', name: undefined, picture: undefined })), { sub: 's1', email: 'a@example.com', name: '', picture: '' });
});
test('wrong audience', async () => rejectsWith(verify(await sign({ ...GOOD, aud: 'other' })), 'wrong_audience'));
test('wrong issuer', async () => rejectsWith(verify(await sign({ ...GOOD, iss: 'evil.example' })), 'bad_token'));
test('expired beyond 60 s of clock skew, accepted within it', async () => {
  await rejectsWith(verify(await sign({ ...GOOD, exp: NOW / 1000 - 61 })), 'expired');
  assert.equal((await verify(await sign({ ...GOOD, exp: NOW / 1000 - 59 }))).sub, 's1');
});
test('unverified email', async () => rejectsWith(verify(await sign({ ...GOOD, email_verified: false })), 'email_unverified'));
test('tampered signature', async () => {
  const token = await sign(GOOD);
  const last = token.at(-2) === 'A' ? 'B' : 'A';
  await rejectsWith(verify(`${token.slice(0, -2)}${last}${token.at(-1)}`), 'bad_token');
});
test('tampered body', async () => {
  const [head, , sig] = (await sign(GOOD)).split('.');
  await rejectsWith(verify(`${head}.${b64url(JSON.stringify({ ...GOOD, sub: 'someone-else' }))}.${sig}`), 'bad_token');
});
test('unknown key id', async () => rejectsWith(verify(await sign(GOOD, 'k9')), 'bad_token'));
test('keys unavailable', async () => rejectsWith(verify(await sign(GOOD), { getKeys: async () => { throw new Error('offline'); } }), 'google_unavailable'));
test('not a JWT', async () => {
  await rejectsWith(verify('abc'), 'bad_token');
  await rejectsWith(verify(''), 'bad_token');
  await rejectsWith(verify(undefined), 'bad_token');
});
test('newToken is 43 url-safe chars and differs each call', () => {
  const a = newToken();
  assert.match(a, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(a, newToken());
});
test('sha256Base64Url matches RFC 7636 example', async () => {
  assert.equal(await sha256Base64Url('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});
test('sha256Hex', async () => {
  assert.equal(await sha256Hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('googleKeys remembers keys for max-age and fails on a bad response', async () => {
  const { createGoogleKeys } = await import('../functions/_lib/google.js');
  const googleKeys = createGoogleKeys();
  let calls = 0;
  const ok = async () => { calls++; return new Response(JSON.stringify({ keys: [publicJwk] }), { headers: { 'cache-control': 'public, max-age=100' } }); };
  assert.equal((await googleKeys(ok, NOW + 1e9)).length, 1);
  await googleKeys(ok, NOW + 1e9 + 99_000);
  assert.equal(calls, 1);
  assert.equal((await googleKeys(async () => new Response('no', { status: 500 }), NOW + 1e9 + 101_000)).length, 1, 'falls back to the last keys');
  await assert.rejects(createGoogleKeys()(async () => new Response('no', { status: 500 }), NOW));
});

test('googleKeys gives up on a slow Google after the deadline, and reuses the last keys if it has them', { timeout: 3000 }, async () => {
  const { createGoogleKeys } = await import('../functions/_lib/google.js');
  const googleKeys = createGoogleKeys();
  const hang = async (_url, init) => new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal.reason)));
  const fresh = NOW + 5e9;
  await assert.rejects(googleKeys(hang, fresh, 50));
  const ok = async () => new Response(JSON.stringify({ keys: [publicJwk] }), { headers: { 'cache-control': 'max-age=10' } });
  await googleKeys(ok, fresh + 1000, 50);
  assert.equal((await googleKeys(hang, fresh + 60_000, 50)).length, 1);
});
