// (2026-12-12, ch.77) The page's account client (src/core/account.js): web calls go to /api/auth/*, the
// desktop app goes through window.levelStudioDesktop.auth and never fetches.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAccountClient, initials } from '../src/core/account.js';

const USER = { id: 'u1', name: 'A', email: 'a@example.com', picture: '' };
const reply = (status, body) => async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

test('me maps 200/401/500/throw to signed_in/signed_out/unavailable/unavailable', async () => {
  assert.deepEqual(await createAccountClient({ fetchImpl: reply(200, { user: USER }), desktop: null }).me(), { status: 'signed_in', user: USER });
  assert.deepEqual(await createAccountClient({ fetchImpl: reply(401, { error: 'signed_out' }), desktop: null }).me(), { status: 'signed_out' });
  assert.deepEqual(await createAccountClient({ fetchImpl: reply(200, { user: null }), desktop: null }).me(), { status: 'signed_out' }, 'no cookie at all answers 200 { user: null }');
  assert.deepEqual(await createAccountClient({ fetchImpl: reply(500, {}), desktop: null }).me(), { status: 'unavailable' });
  assert.deepEqual(await createAccountClient({ fetchImpl: async () => { throw new TypeError('offline'); }, desktop: null }).me(), { status: 'unavailable' });
  assert.deepEqual(await createAccountClient({ fetchImpl: async () => new Response('<html>', { status: 200 }), desktop: null }).me(), { status: 'unavailable' });
});

test('signInWithCredential posts JSON and returns signed_in; a failure returns error', async () => {
  let seen;
  const client = createAccountClient({ desktop: null, fetchImpl: async (url, init) => { seen = { url, init }; return new Response(JSON.stringify({ user: USER }), { status: 200 }); } });
  assert.deepEqual(await client.signInWithCredential('tok'), { status: 'signed_in', user: USER });
  assert.equal(seen.url, '/api/auth/google');
  assert.equal(seen.init.method, 'POST');
  assert.equal(seen.init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.init.body), { credential: 'tok' });
  assert.deepEqual(await createAccountClient({ fetchImpl: reply(503, { error: 'google_unavailable' }), desktop: null }).signInWithCredential('tok'), { status: 'error', code: 'google_unavailable' });
  assert.deepEqual(await createAccountClient({ fetchImpl: async () => { throw new TypeError('offline'); }, desktop: null }).signInWithCredential('tok'), { status: 'error', code: 'network' });
});

test('signOut posts to logout and reports signed_out even when the server is down', async () => {
  let url;
  assert.deepEqual(await createAccountClient({ desktop: null, fetchImpl: async u => { url = u; return new Response('{"ok":true}'); } }).signOut(), { status: 'signed_out' });
  assert.equal(url, '/api/auth/logout');
  assert.deepEqual(await createAccountClient({ desktop: null, fetchImpl: async () => { throw new TypeError('x'); } }).signOut(), { status: 'signed_out' });
});

test('config returns the client id or null', async () => {
  assert.deepEqual(await createAccountClient({ fetchImpl: reply(200, { googleClientId: 'cid' }), desktop: null }).config(), { googleClientId: 'cid' });
  assert.equal(await createAccountClient({ fetchImpl: reply(503, { error: 'not_configured' }), desktop: null }).config(), null);
});

test('desktop client never calls fetch', async () => {
  const calls = [];
  const desktop = {
    me: async () => { calls.push('me'); return { status: 'signed_in', user: USER, remembered: false }; },
    signIn: async () => { calls.push('signIn'); return { status: 'cancelled' }; },
    cancel: async () => { calls.push('cancel'); },
    signOut: async () => { calls.push('signOut'); return { status: 'signed_out' }; },
  };
  const client = createAccountClient({ desktop, fetchImpl: async () => { throw new Error('fetch must not be used'); } });
  assert.equal(client.isDesktop, true);
  assert.deepEqual(await client.me(), { status: 'signed_in', user: USER, remembered: false });
  assert.deepEqual(await client.signIn(), { status: 'cancelled' });
  await client.cancel();
  assert.deepEqual(await client.signOut(), { status: 'signed_out' });
  assert.deepEqual(calls, ['me', 'signIn', 'cancel', 'signOut']);
});

test('desktop bridge that throws reads as unavailable or error', async () => {
  const desktop = { me: async () => { throw new Error('ipc'); }, signIn: async () => { throw new Error('ipc'); }, cancel: async () => {}, signOut: async () => { throw new Error('ipc'); } };
  const client = createAccountClient({ desktop, fetchImpl: null });
  assert.deepEqual(await client.me(), { status: 'unavailable' });
  assert.deepEqual(await client.signIn(), { status: 'error', code: 'desktop' });
  assert.deepEqual(await client.signOut(), { status: 'signed_out' });
});

test('initials', () => {
  assert.equal(initials('かな', 'x@example.com'), 'か');
  assert.equal(initials('', 'kana@example.com'), 'K');
  assert.equal(initials('  ', ''), '?');
  assert.equal(initials('😀smile', ''), '😀');
});

test('a server that never answers ends as unavailable or error after the deadline', { timeout: 3000 }, async () => {
  const hang = async (_url, init) => new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal.reason)));
  const client = createAccountClient({ fetchImpl: hang, desktop: null, timeoutMs: 50 });
  assert.deepEqual(await client.me(), { status: 'unavailable' });
  assert.deepEqual(await client.signInWithCredential('tok'), { status: 'error', code: 'network' });
  assert.equal(await client.config(), null);
  assert.deepEqual(await client.signOut(), { status: 'signed_out' });
});
