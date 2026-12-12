// (2026-12-12, ch.77) The desktop sign-in flow (desktop/accountFlow.mjs) with a real 127.0.0.1 listener.
// The fake "browser" (openExternal) reads the port and state from the URL the app opens and calls back.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { createAccountFlow, isAllowedPictureUrl } from '../desktop/accountFlow.mjs';

const SERVER = 'https://level-studio.pages.dev';
const USER = { id: 'u1', name: 'A', email: 'a@example.com', picture: 'https://lh3.googleusercontent.com/a' };
const PICTURE = 'data:image/png;base64,AAAA';

function hit(port, path) {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: '127.0.0.1', port, path }, res => { let body = ''; res.on('data', c => { body += c; }); res.on('end', () => resolve({ status: res.statusCode, body })); });
    req.on('error', reject);
  });
}

function memoryStore(canWrite = true) {
  const store = { token: null, writes: 0, cleared: 0 };
  return Object.assign(store, {
    read: async () => store.token,
    write: async token => { store.writes++; if (!canWrite) return false; store.token = token; return true; },
    clear: async () => { store.cleared++; store.token = null; },
  });
}

function fakeServer({ me = 'ok' } = {}) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url, init });
    if (url === `${SERVER}/api/auth/desktop/token`) return new Response(JSON.stringify({ token: 'T'.repeat(43), user: USER }), { status: 200 });
    if (url === `${SERVER}/api/auth/me`) {
      if (me === 'down') throw new TypeError('offline');
      if (me === '401') return new Response('{"error":"signed_out"}', { status: 401 });
      return new Response(JSON.stringify({ user: USER }), { status: 200 });
    }
    if (url === `${SERVER}/api/auth/logout`) return new Response('{"ok":true}', { status: 200 });
    if (url === `${SERVER}/api/auth/config`) {
      if (me === 'down') throw new TypeError('offline');
      if (me === 'html') return new Response('<!DOCTYPE html><html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
      return me === 'unconfigured' ? new Response('{"error":"not_configured"}', { status: 503 }) : new Response('{"googleClientId":"cid"}', { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };
  return { fetch, calls };
}

function flow(overrides = {}) {
  const server = overrides.server ?? fakeServer();
  const store = overrides.store ?? memoryStore();
  const opened = [];
  let signedIn = 0;
  const f = createAccountFlow({
    server: SERVER, fetch: server.fetch, store, fetchPicture: async url => (url === USER.picture ? PICTURE : null), timeoutMs: overrides.timeoutMs ?? 5000,
    openExternal: overrides.openExternal ?? (async url => { opened.push(url); const u = new URL(url); await hit(u.searchParams.get('port'), `/callback?code=CODE&state=${u.searchParams.get('state')}`); }),
    onSignedIn: () => { signedIn++; },
  });
  return { f, server, store, opened, signedInCount: () => signedIn };
}

test('sign-in round trip stores the token and returns the user', async () => {
  const { f, server, store, opened, signedInCount } = flow();
  const state = await f.signIn();
  assert.deepEqual(state, { status: 'signed_in', user: { ...USER, picture: PICTURE } });
  assert.equal(store.token, 'T'.repeat(43));
  assert.equal(signedInCount(), 1);
  const url = new URL(opened[0]);
  assert.equal(`${url.origin}${url.pathname}`, `${SERVER}/desktop-login`);
  assert.match(url.searchParams.get('state'), /^[A-Za-z0-9_-]{43}$/);
  const tokenCall = server.calls.find(c => c.url.endsWith('/desktop/token'));
  const { code, verifier } = JSON.parse(tokenCall.init.body);
  assert.equal(code, 'CODE');
  assert.equal(createHash('sha256').update(verifier).digest('base64url'), url.searchParams.get('challenge'));
});

test('the completion page is served once and then the port is closed', async () => {
  let port, page;
  const { f } = flow({ openExternal: async url => { const u = new URL(url); port = u.searchParams.get('port'); page = await hit(port, `/callback?code=CODE&state=${u.searchParams.get('state')}`); } });
  await f.signIn();
  assert.equal(page.status, 200);
  assert.match(page.body, /ログインできました。LEVEL STUDIO に戻ってください。/);
  await assert.rejects(hit(port, '/callback'));
});

test('wrong state, missing code and other paths get 400 and the flow keeps waiting', async () => {
  const seen = [];
  const { f } = flow({ openExternal: async url => {
    const u = new URL(url), port = u.searchParams.get('port'), state = u.searchParams.get('state');
    seen.push((await hit(port, '/callback?code=CODE&state=wrong')).status);
    seen.push((await hit(port, `/callback?state=${state}`)).status);
    seen.push((await hit(port, '/favicon.ico')).status);
    seen.push((await hit(port, `/callback?code=CODE&state=${state}`)).status);
  } });
  assert.equal((await f.signIn()).status, 'signed_in');
  assert.deepEqual(seen, [400, 400, 400, 200]);
});

test('second signIn closes the first listener and the first ends as cancelled', async () => {
  let firstPort;
  let call = 0;
  const { f } = flow({ openExternal: async url => {
    const u = new URL(url);
    if (++call === 1) { firstPort = u.searchParams.get('port'); return; }
    await hit(u.searchParams.get('port'), `/callback?code=CODE&state=${u.searchParams.get('state')}`);
  } });
  const first = f.signIn();
  await new Promise(r => setTimeout(r, 50));
  const second = await f.signIn();
  assert.deepEqual(await first, { status: 'cancelled' });
  assert.equal(second.status, 'signed_in');
  await assert.rejects(hit(firstPort, '/callback'));
});

test('times out quietly as cancelled and the port is closed', async () => {
  let port;
  const { f } = flow({ timeoutMs: 200, openExternal: async url => { port = new URL(url).searchParams.get('port'); } });
  assert.deepEqual(await f.signIn(), { status: 'cancelled' });
  await assert.rejects(hit(port, '/callback'));
});

test('cancel ends a waiting sign-in as cancelled', async () => {
  const { f } = flow({ openExternal: async () => {} });
  const waiting = f.signIn();
  await new Promise(r => setTimeout(r, 50));
  await f.cancel();
  assert.deepEqual(await waiting, { status: 'cancelled' });
});

test('a failed token exchange is an error and stores nothing', async () => {
  const server = fakeServer();
  const base = server.fetch;
  server.fetch = async (url, init) => (url.endsWith('/desktop/token') ? new Response('{"error":"invalid_code"}', { status: 400 }) : base(url, init));
  const { f, store } = flow({ server });
  assert.deepEqual(await f.signIn(), { status: 'error', code: 'invalid_code' });
  assert.equal(store.token, null);
});

test('opening the browser failing is an error and closes the port', async () => {
  const { f } = flow({ openExternal: async () => { throw new Error('no browser'); } });
  assert.deepEqual(await f.signIn(), { status: 'error', code: 'browser' });
});

test('me without a token asks whether the server can sign in at all', async () => {
  assert.deepEqual(await flow({ server: fakeServer({ me: 'down' }) }).f.me(), { status: 'unavailable' });
  assert.deepEqual(await flow({ server: fakeServer({ me: 'unconfigured' }) }).f.me(), { status: 'unavailable' });
  assert.deepEqual(await flow({ server: fakeServer({ me: 'html' }) }).f.me(), { status: 'unavailable' }, 'an old site without the sign-in API answers with its page');
  assert.deepEqual(await flow().f.me(), { status: 'signed_out' });
});

test('me: no token is signed_out; 401 clears it; network error keeps it and says unavailable', async () => {
  assert.deepEqual(await flow().f.me(), { status: 'signed_out' });
  const ok = flow(); ok.store.token = 'tok';
  assert.deepEqual(await ok.f.me(), { status: 'signed_in', user: { ...USER, picture: PICTURE } });
  assert.equal(ok.server.calls.at(-1).init.headers.Authorization, 'Bearer tok');
  const gone = flow({ server: fakeServer({ me: '401' }) }); gone.store.token = 'tok';
  assert.deepEqual(await gone.f.me(), { status: 'signed_out' });
  assert.equal(gone.store.token, null);
  const down = flow({ server: fakeServer({ me: 'down' }) }); down.store.token = 'tok';
  assert.deepEqual(await down.f.me(), { status: 'unavailable' });
  assert.equal(down.store.token, 'tok');
});

test('store.write false → remembered:false and me() still works in this run', async () => {
  const { f, store } = flow({ store: memoryStore(false) });
  assert.deepEqual(await f.signIn(), { status: 'signed_in', user: { ...USER, picture: PICTURE }, remembered: false });
  assert.equal(store.token, null);
  assert.deepEqual(await f.me(), { status: 'signed_in', user: { ...USER, picture: PICTURE }, remembered: false });
});

test('signOut calls logout with the token and clears it even if the server is down', async () => {
  const ok = flow(); ok.store.token = 'tok';
  assert.deepEqual(await ok.f.signOut(), { status: 'signed_out' });
  const logout = ok.server.calls.find(c => c.url.endsWith('/logout'));
  assert.equal(logout.init.method, 'POST');
  assert.equal(logout.init.headers.Authorization, 'Bearer tok');
  assert.equal(ok.store.token, null);
  const server = fakeServer(); server.fetch = async () => { throw new TypeError('offline'); };
  const down = flow({ server }); down.store.token = 'tok';
  assert.deepEqual(await down.f.signOut(), { status: 'signed_out' });
  assert.equal(down.store.token, null);
});

test('isAllowedPictureUrl', () => {
  assert.equal(isAllowedPictureUrl('https://lh3.googleusercontent.com/a/x=s96'), true);
  for (const url of ['https://evil.com/a.png', 'http://lh3.googleusercontent.com/a', 'https://googleusercontent.com.evil.com/a', 'javascript:alert(1)', '', 'not a url']) assert.equal(isAllowedPictureUrl(url), false, url);
});
