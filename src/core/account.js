// (2026-12-12, ch.77) Who is signed in, for the account button. On the web this talks to /api/auth/*
// (Cloudflare Pages Functions); in the desktop app it goes through window.levelStudioDesktop.auth, whose
// main process holds the token, so the page never sees it. Every failure reads as 'unavailable' and the
// button simply hides: signing in is optional and must never get in the way of building.
//
// AccountState = { status: 'signed_in', user: { id, name, email, picture }, remembered?: boolean }
//              | { status: 'signed_out' } | { status: 'unavailable' } | { status: 'waiting' }
//              | { status: 'cancelled' } | { status: 'error', code }

const GIS_SRC = 'https://accounts.google.com/gsi/client';

async function readJson(response) {
  try { return await response.json(); } catch { return null; }
}

function desktopClient(desktop) {
  return {
    isDesktop: true,
    me: async () => { try { return await desktop.me(); } catch { return { status: 'unavailable' }; } },
    signIn: async () => { try { return await desktop.signIn(); } catch { return { status: 'error', code: 'desktop' }; } },
    cancel: async () => { try { await desktop.cancel(); } catch { /* the window is closing or the bridge is gone */ } },
    signOut: async () => { try { return await desktop.signOut(); } catch { return { status: 'signed_out' }; } },
    signInWithCredential: async () => ({ status: 'error', code: 'desktop' }),
    config: async () => null,
  };
}

const TIMEOUT_MS = 15000;

function webClient(fetchImpl, timeoutMs) {
  // A server that never answers ends as 'unavailable' or an error instead of leaving the panel waiting.
  const call = (url, init) => fetchImpl(url, { credentials: 'same-origin', signal: AbortSignal.timeout(timeoutMs), ...init });
  return {
    isDesktop: false,
    async me() {
      try {
        const response = await call('/api/auth/me');
        if (response.status === 401) return { status: 'signed_out' };
        const body = response.ok ? await readJson(response) : null;
        if (body && body.user === null) return { status: 'signed_out' };
        return body?.user ? { status: 'signed_in', user: body.user } : { status: 'unavailable' };
      } catch { return { status: 'unavailable' }; }
    },
    async signInWithCredential(credential) {
      try {
        const response = await call('/api/auth/google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential }) });
        const body = await readJson(response);
        return response.ok && body?.user ? { status: 'signed_in', user: body.user } : { status: 'error', code: body?.error || `http_${response.status}` };
      } catch { return { status: 'error', code: 'network' }; }
    },
    async signOut() {
      try { await call('/api/auth/logout', { method: 'POST' }); } catch { /* the cookie expires on its own */ }
      return { status: 'signed_out' };
    },
    async config() {
      try {
        const response = await call('/api/auth/config');
        const body = response.ok ? await readJson(response) : null;
        return body?.googleClientId ? { googleClientId: body.googleClientId, microsoft: body.microsoft === true } : null;
      } catch { return null; }
    },
    signIn: async () => ({ status: 'error', code: 'web' }),
    cancel: async () => {},
  };
}

export function createAccountClient({ fetchImpl = globalThis.fetch?.bind(globalThis), desktop = globalThis.levelStudioDesktop?.auth, timeoutMs = TIMEOUT_MS } = {}) {
  return desktop ? desktopClient(desktop) : webClient(fetchImpl, timeoutMs);
}

/** The first character of the name (or of the email), for the round badge when there is no picture. */
export function initials(name, email) {
  const first = [...(name || '').trim()][0] || [...(email || '').trim()][0];
  return first ? first.toUpperCase() : '?';
}

// (2026-12-22) 「Microsoftでログイン」 on the web. The sign-in runs in a small window, so the editor and its unsaved
// stage stay as they are; the window ends on /signin-done, which tells this page through a BroadcastChannel.
// When the browser blocks the window, the page itself goes to Microsoft and comes back with ?signin=<flag>.
export const SIGN_IN_CHANNEL = 'level-studio-sign-in';
// (2026-12-22) linked | taken | same: how joining a personal account on my page ended
export const SIGNIN_FLAGS = ['ok', 'failed', 'admin', 'cancelled', 'linked', 'taken', 'same'];

export const microsoftStartUrl = returnPath => `/api/auth/microsoft?${new URLSearchParams({ return: returnPath })}`;

/** The ?signin= flag a same-window Microsoft sign-in came back with, and the address without it. */
export function takeSigninFlag(loc = globalThis.location) {
  const url = new URL(loc.href);
  const flag = url.searchParams.get('signin');
  if (!SIGNIN_FLAGS.includes(flag)) return null;
  url.searchParams.delete('signin');
  return { flag, rest: `${url.pathname}${url.search}${url.hash}` };
}

/**
 * Starts the Microsoft sign-in in a small window; onFlag(flag) is called once when it ends.
 * Returns a function that stops listening. Without a window, the page itself goes (onFlag is not called).
 */
export function startMicrosoftSignIn(onFlag, { win = globalThis.window, Channel = globalThis.BroadcastChannel } = {}) {
  const channel = Channel ? new Channel(SIGN_IN_CHANNEL) : null;
  let done = false;
  const stop = () => { done = true; channel?.close(); };
  if (channel) channel.onmessage = event => { const flag = event.data?.signin; if (done || !SIGNIN_FLAGS.includes(flag)) return; stop(); onFlag(flag); };
  const popup = channel ? win.open(microsoftStartUrl('/signin-done'), 'level-studio-microsoft', 'popup,width=520,height=700') : null;
  if (!popup) {
    stop();
    win.location.assign(microsoftStartUrl(`${win.location.pathname}${win.location.search}${win.location.hash}`));
  }
  return stop;
}

/**
 * (2026-12-22) 「Microsoftをつなぐ」 on my page: like startMicrosoftSignIn, but the server first checks the session and
 * answers the address (start = path => Promise<{ ok, url } | { ok: false, code }>). The small window is opened at the
 * click, before the answer, so the browser does not block it. onFlag(flag) once, also for a failed start.
 */
export function startMicrosoftLink(start, onFlag, { win = globalThis.window, Channel = globalThis.BroadcastChannel } = {}) {
  const channel = Channel ? new Channel(SIGN_IN_CHANNEL) : null;
  let done = false;
  const stop = () => { done = true; channel?.close(); };
  const finish = flag => { if (done) return; stop(); onFlag(flag); };
  if (channel) channel.onmessage = event => { const flag = event.data?.signin; if (SIGNIN_FLAGS.includes(flag)) finish(flag); };
  const popup = channel ? win.open('', 'level-studio-microsoft', 'popup,width=520,height=700') : null;
  const here = `${win.location.pathname}${win.location.search}${win.location.hash}`;
  start(popup ? '/signin-done' : here).then(result => {
    if (done) return;
    if (!result?.ok || typeof result.url !== 'string') { popup?.close(); finish(result?.code || 'failed'); return; }
    if (popup) popup.location.href = result.url;
    else { stop(); win.location.assign(result.url); }
  });
  return stop;
}

let gisPromise = null;
/** Loads Google's sign-in script once, only when someone opens the sign-in panel. */
export function loadGis(doc = globalThis.document) {
  if (globalThis.google?.accounts?.id) return Promise.resolve(globalThis.google.accounts.id);
  gisPromise ??= new Promise((resolve, reject) => {
    const script = doc.createElement('script');
    script.src = GIS_SRC;
    script.async = true;
    script.onload = () => globalThis.google?.accounts?.id ? resolve(globalThis.google.accounts.id) : reject(new Error('gis'));
    script.onerror = () => { gisPromise = null; script.remove(); reject(new Error('gis')); };
    doc.head.appendChild(script);
  });
  return gisPromise;
}
