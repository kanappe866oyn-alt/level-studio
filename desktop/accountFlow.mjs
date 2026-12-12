// (2026-12-12, ch.77) Desktop sign-in without Electron, so it can be tested with node --test.
// The app opens <server>/desktop-login in the default browser with a one-time listener on 127.0.0.1
// (RFC 8252 loopback) and a PKCE-style challenge; the browser page hands back a code, which only this
// process, holding the verifier, can trade for a 90-day Bearer token. The token stays in the main
// process (encrypted on disk by the store); the page only ever receives the user.
import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';

const random = () => randomBytes(32).toString('base64url');
const challengeOf = verifier => createHash('sha256').update(verifier).digest('base64url');

const DONE_PAGE = `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>LEVEL STUDIO</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b12;color:#e6e8ec;font:16px/1.8 system-ui,"Segoe UI","Yu Gothic UI",sans-serif}main{max-width:440px;padding:28px;text-align:center}</style>
</head><body><main><p><strong>ログインできました。LEVEL STUDIO に戻ってください。</strong></p><p>このタブは閉じてかまいません。</p></main></body></html>`;

export function isAllowedPictureUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && (parsed.hostname === 'googleusercontent.com' || parsed.hostname.endsWith('.googleusercontent.com'));
  } catch { return false; }
}

export function createAccountFlow({ server, openExternal, fetch, store, fetchPicture, timeoutMs = 300000, onSignedIn }) {
  let memoryToken = null;   // used when the store cannot keep the token (no OS encryption)
  let pending = null;       // the sign-in that is waiting for the browser

  const signedIn = async user => {
    let picture = null;
    if (user.picture) { try { picture = await fetchPicture(user.picture); } catch { picture = null; } }
    return { status: 'signed_in', user: { ...user, picture }, ...(memoryToken ? { remembered: false } : {}) };
  };
  const currentToken = async () => memoryToken ?? (await store.read().catch(() => null));

  async function me() {
    const token = await currentToken();
    if (!token) {
      // Offer "ログイン" only when the server is there and set up, as the web page does.
      try {
        const config = await fetch(`${server}/api/auth/config`);
        const body = config.ok ? await config.json().catch(() => null) : null;
        return body?.googleClientId ? { status: 'signed_out' } : { status: 'unavailable' };
      } catch { return { status: 'unavailable' }; }
    }
    let response;
    try { response = await fetch(`${server}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } }); } catch { return { status: 'unavailable' }; }
    if (response.status === 401) { memoryToken = null; await store.clear().catch(() => {}); return { status: 'signed_out' }; }
    let body = null;
    try { body = response.ok ? await response.json() : null; } catch { body = null; }
    return body?.user ? signedIn(body.user) : { status: 'unavailable' };
  }

  async function exchange(code, verifier) {
    let response, body = null;
    try {
      response = await fetch(`${server}/api/auth/desktop/token`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, verifier }) });
      try { body = await response.json(); } catch { body = null; }
    } catch { return { status: 'error', code: 'network' }; }
    if (!response.ok || typeof body?.token !== 'string' || !body.user) return { status: 'error', code: body?.error || `http_${response.status}` };
    const kept = await store.write(body.token).catch(() => false);
    memoryToken = kept ? null : body.token;
    onSignedIn?.();
    return signedIn(body.user);
  }

  function signIn() {
    pending?.finish({ status: 'cancelled' });
    const state = random(), verifier = random();
    return new Promise(resolve => {
      let done = false, timer = null, opened = Promise.resolve();
      const listener = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://127.0.0.1');
        const code = url.searchParams.get('code');
        if (done || req.method !== 'GET' || url.pathname !== '/callback' || url.searchParams.get('state') !== state || !code) {
          res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('LEVEL STUDIO: このリンクは使えません。');
          return;
        }
        done = true;
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'close' });
        res.end(DONE_PAGE, () => { exchange(code, verifier).then(finish); });
      });
      const entry = {
        finish(result) {
          clearTimeout(timer);
          listener.close();
          listener.closeAllConnections?.();
          if (pending === entry) pending = null;
          opened.finally(() => resolve(result));
        },
      };
      const finish = result => entry.finish(result);
      pending = entry;
      timer = setTimeout(() => { done = true; finish({ status: 'cancelled' }); }, timeoutMs);
      listener.on('error', () => { done = true; finish({ status: 'error', code: 'listener' }); });
      listener.listen(0, '127.0.0.1', () => {
        const { port } = listener.address();
        const target = `${server}/desktop-login?${new URLSearchParams({ port: String(port), state, challenge: challengeOf(verifier) })}`;
        opened = Promise.resolve().then(() => openExternal(target)).catch(() => { if (!done) { done = true; finish({ status: 'error', code: 'browser' }); } });
      });
    });
  }

  async function cancel() {
    pending?.finish({ status: 'cancelled' });
  }

  async function signOut() {
    const token = await currentToken();
    if (token) {
      try { await fetch(`${server}/api/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }); } catch { /* the token still expires on its own */ }
    }
    memoryToken = null;
    await store.clear().catch(() => {});
    return { status: 'signed_out' };
  }

  return { me, signIn, cancel, signOut };
}
