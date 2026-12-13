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
        return body?.googleClientId ? { googleClientId: body.googleClientId } : null;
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
