// (2026-12-22, ch.94) Share links. The owner (signed in, on the web) makes a link to a copy of a saved stage; anyone with
// the link walks it without signing in (?share=<id> on the top page). The copy leaves out what a gallery copy leaves out
// (publishableProject). Nothing here throws: every call ends as { ok: true, ... } or { ok: false, code }.
// The desktop app has no share client (its account token lives in the main process): links are made on the web site.
import { pack, unpack, toBase64, fromBase64 } from './stageCloud.js';
import { publishableProject } from './galleryCloud.js';

export const SHARE_TEXT = {
  make: '共有リンクを作る',
  copy: 'リンクをコピー',
  copied: 'コピーしました',
  stop: 'リンクを止める',
  sharing: '共有中',
  confirm: 'リンクを知っている人なら誰でも、ログインせずにこの作品を歩けます（一覧には出ません）。保存した今の中身で作ります。',
  stopConfirm: title => `「${title}」の共有リンクを止めます。もうリンクから開けなくなります。`,
  making: 'リンクを作っています…',
  label: '共有された作品',
  backButton: 'トップへ',
  back: 'Esc でトップへ',
  backLocked: 'Esc 2回でトップへ',
};

export const SHARE_MESSAGES = {
  not_found: 'このリンクは止められたか、消されました。',
  too_many: '共有リンクは10個までです。使わないリンクを止めてください。',
  too_big: 'この作品は大きすぎて共有できません。',
  server_full: '共有の置き場がいっぱいです。しばらくしてから試してください。',
  signed_out: 'ログインが切れました。もう一度ログインしてください。',
  bad_stage: 'この作品は開けませんでした。',
  network: 'つながりませんでした。もう一度試してください。',
  timeout: 'つながりませんでした。もう一度試してください。',
  other: 'うまくいきませんでした。もう一度試してください。',
};
export const shareMessageFor = code => (Object.hasOwn(SHARE_MESSAGES, code) ? SHARE_MESSAGES[code] : SHARE_MESSAGES.other);

/** The link people open: the top page with ?share=<id>. */
export const shareUrl = (id, origin = globalThis.location?.origin ?? '') => `${origin}/?share=${encodeURIComponent(id)}`;
/** The id in ?share=, or null. */
export function shareIdFrom(search) {
  try { const id = new URLSearchParams(search ?? '').get('share'); return id && /^[0-9a-f-]{36}$/.test(id) ? id : null; } catch { return null; }
}

const failure = code => ({ ok: false, code });
const errorCode = error => (error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network');

export function createShareCloud({ fetchImpl = globalThis.fetch?.bind(globalThis), desktop = globalThis.levelStudioDesktop, timeoutMs = 15000, longMs = 120000 } = {}) {
  const path = id => `/api/share/${encodeURIComponent(String(id))}`;
  async function call(url, init, ms, read) {
    try {
      const response = await fetchImpl(url, { credentials: 'same-origin', signal: AbortSignal.timeout(ms), ...init });
      if (response.status === 401) return failure('signed_out');
      if (!response.ok) {
        let body = null;
        try { body = await response.json(); } catch { /* not JSON */ }
        return failure(typeof body?.error === 'string' ? body.error : `http_${response.status}`);
      }
      return await read(response);
    } catch (error) { return failure(errorCode(error)); }
  }
  const asJson = async response => { try { return { ok: true, ...(await response.json()) }; } catch { return failure('bad_response'); } };
  return {
    // making links needs the web site's sign-in; opening one works anywhere the page runs
    canMake: !desktop,
    list: () => call('/api/share', { method: 'GET' }, timeoutMs, asJson),
    async make({ stageId, title, project }) {
      const packed = await pack(publishableProject(project));
      if (packed.fail) return packed.fail;
      return call('/api/share', { method: 'POST', headers: { 'Content-Type': 'text/plain; charset=us-ascii', 'X-Share-Stage': String(stageId), 'X-Share-Title': encodeURIComponent(title) },
        body: toBase64(packed.bytes) }, longMs, asJson);
    },
    stop: id => call(path(id), { method: 'DELETE' }, timeoutMs, async () => ({ ok: true })),
    open: id => call(path(id), { method: 'GET', credentials: 'omit' }, longMs, async response => {
      let bytes = null;
      try { bytes = fromBase64(await response.text()); } catch { /* bad_stage */ }
      const project = bytes && await unpack(bytes);
      if (!project) return failure('bad_stage');
      let title = null;
      try { title = decodeURIComponent(response.headers.get('X-Share-Title') ?? '') || null; } catch { /* no title */ }
      return { ok: true, project, title };
    }),
  };
}
