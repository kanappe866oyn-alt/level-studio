// (2026-12-12, ch.77) The page the desktop app opens in the default browser: sign in with Google here,
// then hand a one-time code back to the app's listener on 127.0.0.1. Nothing else is ever redirected to.
// (2026-12-22) Or with Microsoft: this tab goes to /api/auth/microsoft and comes back here with ?signin=<flag>.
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

/** The ?signin= flag the Microsoft sign-in came back with (ok | failed | admin | cancelled), or ''. */
export function signinFlag(search) {
  const flag = new URLSearchParams(search).get('signin');
  return ['ok', 'failed', 'admin', 'cancelled'].includes(flag) ? flag : '';
}

/** Where the Microsoft sign-in comes back to: this page with the app's port/state/challenge, without an old flag. */
export function microsoftStartPath(pathname, search) {
  const params = new URLSearchParams(search);
  params.delete('signin');
  return `/api/auth/microsoft?${new URLSearchParams({ return: `${pathname}?${params}` })}`;
}

/** What to show after /api/auth/me: the signed-in account, the sign-in buttons, or "try again".
 *  Just back from a Microsoft sign-in that worked, the code goes straight back to the app ('handback'). */
export function nextStepAfterMe(me, flag = '') {
  if (me?.ok && me.body?.user) return flag === 'ok' ? 'handback' : 'confirm';
  if ((me?.ok && me.body && me.body.user === null) || me?.status === 401) return 'google';
  return 'fail';
}

const TRY_AGAIN = '今はログインできません。時間をおいて、LEVEL STUDIO デスクトップのボタンからやり直してください。';
const FLAG_NOTES = {
  failed: 'Microsoftでログインできませんでした。もう一度試してください。',
  admin: 'このアカウントでログインするには、組織の管理者の承認が必要です。',
};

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

/** Microsoft's four-square mark for the 「Microsoftでログイン」 link. */
function microsoftMark() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 21 21'); svg.setAttribute('width', '18'); svg.setAttribute('height', '18'); svg.setAttribute('aria-hidden', 'true');
  for (const [x, y, fill] of [[1, 1, '#f25022'], [11, 1, '#7fba00'], [1, 11, '#00a4ef'], [11, 11, '#ffb900']]) {
    const rect = document.createElementNS(ns, 'rect');
    for (const [key, value] of Object.entries({ x, y, width: 9, height: 9, fill })) rect.setAttribute(key, String(value));
    svg.appendChild(rect);
  }
  return svg;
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

  const flag = signinFlag(location.search);
  const askGoogle = async () => {
    const slot = el('div', { className: 'google' });
    const note = FLAG_NOTES[flag] ? [el('p', { className: 'note', role: 'alert' }, FLAG_NOTES[flag])] : [];
    try {
      const config = await api('/api/auth/config');
      if (!config.ok || !config.body?.googleClientId) { fail(); return; }
      const microsoft = config.body.microsoft === true
        ? [el('a', { className: 'microsoft', href: microsoftStartPath(location.pathname, location.search) }, microsoftMark(), 'Microsoftでログイン')]
        : [];
      show(el('h1', {}, 'LEVEL STUDIO デスクトップにログインします'), ...note, el('p', {}, 'ログインに使うアカウントを選んでください。'), slot, ...microsoft);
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
    const step = nextStepAfterMe(me, flag);
    if (step === 'handback') handBack();
    else if (step === 'confirm') confirm(me.body.user);
    else if (step === 'google') askGoogle();
    else fail();
  }).catch(fail);
}

if (typeof document !== 'undefined') main();
