// (2026-12-12, ch.77) Desktop sign-in without Electron, so it can be tested with node --test.
// The app opens <server>/desktop-login in the default browser with a one-time listener on 127.0.0.1
// (RFC 8252 loopback) and a PKCE-style challenge; the browser page hands back a code, which only this
// process, holding the verifier, can trade for a 90-day Bearer token. The token stays in the main
// process (encrypted on disk by the store); the page only ever receives the user.
import http from 'node:http';
import { createHash, randomBytes } from 'node:crypto';

const random = () => randomBytes(32).toString('base64url');
const challengeOf = verifier => createHash('sha256').update(verifier).digest('base64url');

const page = (lines, title = 'LEVEL STUDIO') => `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0b0b12;color:#e6e8ec;font:16px/1.8 system-ui,"Segoe UI","Yu Gothic UI",sans-serif}main{max-width:440px;padding:28px;text-align:center}</style>
</head><body><main>${lines}</main></body></html>`;
// (ch.78) The browser hears the outcome only after the app has traded the code and kept the token.
const DONE_PAGE = page('<p><strong>ログインできました。LEVEL STUDIO に戻ってください。</strong></p><p>このタブは閉じてかまいません。</p>');
const FAILED_PAGE = page('<p><strong>ログインできませんでした。</strong></p><p>LEVEL STUDIO デスクトップのボタンから、もう一度やり直してください。このタブは閉じてかまいません。</p>');

/** Settles with fallback when the work takes longer than ms (the work itself may keep running). */
export function withDeadline(work, ms, fallback) {
  let timer;
  return Promise.race([
    Promise.resolve().then(work),
    new Promise(resolve => { timer = setTimeout(() => resolve(fallback), ms); }),
  ]).finally(() => clearTimeout(timer));
}

export function isAllowedPictureUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && (parsed.hostname === 'googleusercontent.com' || parsed.hostname.endsWith('.googleusercontent.com'));
  } catch { return false; }
}

export function createAccountFlow({ server, openExternal, fetch: rawFetch, store, fetchPicture, timeoutMs = 300000, requestTimeoutMs = 15000, onSignedIn }) {
  // (ch.78) Every request has a time limit: a server that never answers must not leave the button waiting.
  const TIMED_OUT = Symbol('timed out');
  const fetch = async (url, init = {}) => {
    const result = await withDeadline(() => rawFetch(url, { ...init, signal: AbortSignal.timeout(requestTimeoutMs) }), requestTimeoutMs, TIMED_OUT);
    if (result === TIMED_OUT) throw new Error('timeout');
    return result;
  };
  let memoryToken = null;   // used when the store cannot keep the token (no OS encryption)
  let pending = null;       // the sign-in that is waiting for the browser

  const signedIn = async user => {
    let picture = null;
    if (user.picture) { try { picture = await withDeadline(() => fetchPicture(user.picture), requestTimeoutMs, null); } catch { picture = null; } }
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

  async function exchange(code, verifier, isLive) {
    let response, body = null;
    try {
      response = await fetch(`${server}/api/auth/desktop/token`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, verifier }) });
      try { body = await response.json(); } catch { body = null; }
    } catch { return { status: 'error', code: 'network' }; }
    if (!response.ok || typeof body?.token !== 'string' || !body.user) return { status: 'error', code: body?.error || `http_${response.status}` };
    // (ch.78) "やめる" or a newer sign-in while the code was being traded: keep nothing.
    if (!isLive()) return { status: 'cancelled' };
    const kept = await store.write(body.token).catch(() => false);
    memoryToken = kept ? null : body.token;
    return { status: 'signed_in', user: body.user };
  }

  function signIn() {
    pending?.finish({ status: 'cancelled' });
    const state = random(), verifier = random();
    return new Promise(resolve => {
      let done = false, finished = false, answering = false, timer = null;
      const listener = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://127.0.0.1');
        const code = url.searchParams.get('code');
        if (done || req.method !== 'GET' || url.pathname !== '/callback' || url.searchParams.get('state') !== state || !code) {
          res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('LEVEL STUDIO: このリンクは使えません。');
          return;
        }
        done = true;
        clearTimeout(timer);   // (ch.78) the right answer came back: the clock stops here
        answering = true;
        exchange(code, verifier, () => !finished).then(traded => {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'close' });
          res.end(traded.status === 'signed_in' ? DONE_PAGE : FAILED_PAGE, () => {
            answering = false;
            listener.closeAllConnections?.();
            if (traded.status !== 'signed_in') { finish(traded); return; }
            onSignedIn?.();
            signedIn(traded.user).then(finish);
          });
        });
      });
      const entry = {
        finish(result) {
          if (finished) return;
          finished = true;
          done = true;
          clearTimeout(timer);
          listener.close();
          if (!answering) listener.closeAllConnections?.();   // a browser still waiting gets its page first
          if (pending === entry) pending = null;
          // (ch.78) never wait for openExternal: a launch that never returns must not block the answer
          resolve(result);
        },
      };
      const finish = result => entry.finish(result);
      pending = entry;
      timer = setTimeout(() => finish({ status: 'cancelled' }), timeoutMs);
      listener.on('error', () => finish({ status: 'error', code: 'listener' }));
      listener.listen(0, '127.0.0.1', () => {
        if (finished) return;
        const { port } = listener.address();
        const target = `${server}/desktop-login?${new URLSearchParams({ port: String(port), state, challenge: challengeOf(verifier) })}`;
        Promise.resolve().then(() => openExternal(target)).catch(() => { if (!done) finish({ status: 'error', code: 'browser' }); });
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

  // (ch.80) The account is gone on the server: drop the token here without calling the server.
  async function forget() {
    memoryToken = null;
    await store.clear().catch(() => {});
  }

  return { me, signIn, cancel, signOut, forget, token: currentToken };
}
