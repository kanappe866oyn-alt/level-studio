// (2026-12-12, ch.77) The page the desktop app opens in the default browser: sign in with Google here,
// then hand a one-time code back to the app's listener on 127.0.0.1. Nothing else is ever redirected to.
const STATE = /^[A-Za-z0-9_-]{16,128}$/;
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;

export function parseDesktopLoginParams(search) {
  const params = new URLSearchParams(search);
  const portText = params.get('port') || '';
  const state = params.get('state') || '';
  const challenge = params.get('challenge') || '';
  if (!/^\d{4,5}$/.test(portText)) return null;
  const port = Number(portText);
  if (port < 1024 || port > 65535 || !STATE.test(state) || !CHALLENGE.test(challenge)) return null;
  return { port, state, challenge };
}

export function callbackUrl({ port, state }, code) {
  return `http://127.0.0.1:${port}/callback?${new URLSearchParams({ code, state })}`;
}

/** What to show after /api/auth/me: the signed-in account, Google's button, or "try again". */
export function nextStepAfterMe(me) {
  if (me?.ok && me.body?.user) return 'confirm';
  if ((me?.ok && me.body && me.body.user === null) || me?.status === 401) return 'google';
  return 'fail';
}

const TRY_AGAIN = '今はログインできません。時間をおいて、LEVEL STUDIO デスクトップのボタンからやり直してください。';

async function api(path, init) {
  const response = await fetch(path, { credentials: 'same-origin', signal: AbortSignal.timeout(15000), ...init });
  let body = null;
  try { body = await response.json(); } catch { /* not JSON */ }
  return { ok: response.ok, status: response.status, body };
}
const post = (path, body) => api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) });

function loadGis() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => (globalThis.google?.accounts?.id ? resolve(globalThis.google.accounts.id) : reject(new Error('gis')));
    script.onerror = () => reject(new Error('gis'));
    document.head.appendChild(script);
  });
}

function main() {
  const root = document.getElementById('desktop-login');
  const show = (...nodes) => root.replaceChildren(...nodes);
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) key === 'role' ? node.setAttribute('role', value) : (node[key] = value);
    node.append(...children);
    return node;
  };
  const fail = () => show(el('p', { className: 'note', role: 'alert' }, TRY_AGAIN));

  const params = parseDesktopLoginParams(location.search);
  if (!params) { show(el('p', {}, 'このページはLEVEL STUDIO デスクトップから開いてください。')); return; }

  const handBack = async () => {
    show(el('p', { role: 'status' }, 'LEVEL STUDIO デスクトップに戻っています…'));
    const { ok, body } = await post('/api/auth/desktop/code', { challenge: params.challenge }).catch(() => ({}));
    if (!ok || !body?.code) { fail(); return; }
    location.replace(callbackUrl(params, body.code));
  };

  const askGoogle = async () => {
    const slot = el('div', { className: 'google' });
    show(el('h1', {}, 'LEVEL STUDIO デスクトップにログインします'), el('p', {}, 'Googleアカウントを選んでください。'), slot);
    try {
      const config = await api('/api/auth/config');
      if (!config.ok || !config.body?.googleClientId) { fail(); return; }
      const gis = await loadGis();
      gis.initialize({ client_id: config.body.googleClientId, callback: async ({ credential }) => {
        const signed = await post('/api/auth/google', { credential }).catch(() => ({}));
        if (signed.ok) await handBack(); else fail();
      } });
      gis.renderButton(slot, { theme: 'outline', size: 'large', text: 'signin_with', locale: 'ja', shape: 'pill' });
    } catch { fail(); }
  };

  const confirm = user => {
    const go = el('button', { type: 'button', className: 'primary' }, 'このアカウントで続ける');
    const other = el('button', { type: 'button' }, '別のアカウントにする');
    go.addEventListener('click', handBack);
    other.addEventListener('click', async () => { await post('/api/auth/logout').catch(() => {}); await askGoogle(); });
    show(el('h1', {}, 'LEVEL STUDIO デスクトップにログインします'), el('p', {}, `${user.name || user.email}（${user.email}）でログインします。`), el('div', { className: 'actions' }, go, other));
  };

  api('/api/auth/me').then(me => {
    const step = nextStepAfterMe(me);
    if (step === 'confirm') confirm(me.body.user);
    else if (step === 'google') askGoogle();
    else fail();
  }).catch(fail);
}

if (typeof document !== 'undefined') main();
