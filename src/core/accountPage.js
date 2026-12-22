// (2026-12-15, ch.80) The page's client for the my page (/api/account). On the web it uses fetch with the session
// cookie; in the desktop app it goes through window.levelStudioDesktop.account, whose main process holds the token.
// The key is sent once, at registering, and never comes back (only last4). Nothing here throws: every call ends as
// { ok: true, ...body } or { ok: false, code }.
import { resetClock, proxyReason } from './aiUsageText.js';

/** setKey waits for Google's check (the server gives it 5 s). */
const SET_KEY_MS = 10000;

/** The fixed copy of the my page (spec 5-4). */
export const MY_PAGE_TEXT = {
  open: 'マイページ',
  keyHeading: '自分のGeminiキー',
  aiSettings: 'AI設定（ローカルAI・モデル）',
  keyExplain: '登録すると、このアカウントでログインしたどのタブ・アプリでも、回数を気にせずAIを使えます。キーは暗号化してサーバーにしまい、画面には二度と出しません。',
  keyPlaceholder: 'Gemini APIキー',
  keySubmit: '確かめて登録',
  keyGet: 'APIキーを取得する ↗',
  keyDelete: '削除',
  keyNotReady: 'キーの登録は準備中です',
  keyUnusable: '登録したキーが使えなくなりました。登録し直してください',
  notCounted: '登録したキーで使う分は数えません',
  dangerHeading: 'アカウントを消す',
  deleteButton: 'アカウントを消す',
  deleteWord: '削除',
  deleteDone: 'アカウントを削除しました',
  loading: '読み込んでいます…',
  checking: '確かめています…',
  deleting: '消しています…',
  loadFailed: '今は読み込めません。時間をおいて試してください',
  signedOut: 'ログインが切れました。もう一度ログインしてください',
  deleteFailed: '今は消せません。時間をおいて試してください',
  // (2026-12-22) linked sign-ins (school accounts get the words about graduating)
  loginsHeadingSchool: '卒業するとき',
  loginsExplainSchool: '大学のメールは卒業後に使えなくなります。個人のGoogleかMicrosoftをつなぐと、卒業後もそのアカウントで入れます。',
  loginsHeading: 'ほかのアカウントでも入る',
  loginsExplain: 'GoogleかMicrosoftをつなぐと、そのアカウントでも同じ作品を使えます。',
  linkGoogle: 'Googleをつなぐ',
  linkMicrosoft: 'Microsoftをつなぐ',
  unlink: '外す',
  linkDesktop: 'つなぐのは、ブラウザで開いたマイページからできます。',
  linking: 'つないでいます…',
};

/** 「Google（a@gmail.com）」 for one linked sign-in. */
export const loginLabel = login => `${login.provider === 'microsoft' ? 'Microsoft' : 'Google'}${login.email ? `（${login.email}）` : ''}`;

const LINK_MESSAGES = {
  taken: 'このアカウントは別のLEVEL STUDIOアカウントで使われているため、つなげません',
  same: 'いまログインしているアカウントです',
  admin: 'このアカウントを使うには、組織の管理者の承認が必要です',
};
const LINK_OTHER_MESSAGE = '今はつなげません。時間をおいて試してください';

/** What to show after linking ended with `code` ('' for success and for the person stopping). */
export const linkMessage = code => {
  if (code === 'linked' || code === 'cancelled') return '';
  if (code === 'signed_out') return MY_PAGE_TEXT.signedOut;
  return Object.hasOwn(LINK_MESSAGES, code) ? LINK_MESSAGES[code] : LINK_OTHER_MESSAGE;
};

/** 「今日のAIの呼び出し 残り14回・午後5時に戻ります」, plus 「登録したキーで使う分は数えません」 with a registered key. */
export function myPageUsageText(usage, hasKey, options = {}) {
  const extra = hasKey ? MY_PAGE_TEXT.notCounted : '';
  let line = '';
  if (usage?.ready === false) line = proxyReason('not_ready');
  else if (Number.isFinite(usage?.used) && Number.isFinite(usage?.limit)) {
    const back = Number.isFinite(usage.resetAt) ? `・${resetClock(usage.resetAt, options)}に戻ります` : '';
    line = `今日のAIの呼び出し 残り${Math.max(0, usage.limit - usage.used)}回${back}`;
  }
  return line && extra ? `${line}。${extra}` : line || extra;
}

/** What the window says when reading or deleting failed (signed out has its own words). */
export const pageMessage = (code, fallback) => (code === 'signed_out' ? MY_PAGE_TEXT.signedOut : fallback);

/** 「登録済み（末尾 …a1B2・12月15日）」 */
export const keyRegisteredText = (last4, createdAt) => {
  const d = new Date(createdAt);
  return `登録済み（末尾 …${last4}・${d.getMonth() + 1}月${d.getDate()}日）`;
};

/** 「作品○個・登録したキー・AIの記録・ログインの記録がすべて消え、…」 */
export const deleteConfirmText = stages =>
  `作品${stages}個・登録したキー・AIの記録・ログインの記録がすべて消え、元に戻せません。消すには『${MY_PAGE_TEXT.deleteWord}』と入力してください。`;

const KEY_MESSAGES = {
  key_rejected: 'このキーは使えませんでした',
  check_failed: '確かめられませんでした。少したってからもう一度',
  not_ready: 'キーの登録は準備中です',
  bad_key: 'キーの形が違います',
};
const KEY_OTHER_MESSAGE = '今は登録できません。時間をおいて試してください';

/** What to show under the key box for a failed setKey code. */
export const keyMessage = code => (Object.hasOwn(KEY_MESSAGES, code) ? KEY_MESSAGES[code] : KEY_OTHER_MESSAGE);

const failure = code => ({ ok: false, code });
const errorCode = error => (error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network');

function desktopClient(desktop) {
  const run = async fn => {
    try {
      const result = await fn();
      return result && typeof result === 'object' && typeof result.ok === 'boolean' ? result : failure('bad_response');
    } catch { return failure('network'); }
  };
  return {
    get: () => run(() => desktop.get()),
    setKey: key => run(() => desktop.setKey(key)),
    deleteKey: () => run(() => desktop.deleteKey()),
    deleteAccount: confirm => run(() => desktop.deleteAccount(confirm)),
    // (2026-12-22) joining needs the browser's own sign-in (the page says so); removing works here too
    canLink: false,
    linkGoogle: async () => failure('desktop'),
    startMicrosoftLink: async () => failure('desktop'),
    unlink: sub => run(() => desktop.unlink(sub)),
  };
}

function webClient(fetchImpl, timeoutMs) {
  async function call(url, init, ms) {
    try {
      const response = await fetchImpl(url, { credentials: 'same-origin', signal: AbortSignal.timeout(ms), ...init });
      if (response.status === 401) return failure('signed_out');
      let body = null;
      try { body = await response.json(); } catch { /* not JSON */ }
      if (!response.ok) return failure(typeof body?.error === 'string' ? body.error : `http_${response.status}`);
      return body && typeof body === 'object' ? { ok: true, ...body } : failure('bad_response');
    } catch (error) { return failure(errorCode(error)); }
  }
  const json = body => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return {
    get: () => call('/api/account', { method: 'GET' }, timeoutMs),
    setKey: key => call('/api/account/key', { method: 'POST', ...json({ key }) }, SET_KEY_MS),
    deleteKey: () => call('/api/account/key', { method: 'DELETE' }, timeoutMs),
    deleteAccount: confirm => call('/api/account', { method: 'DELETE', ...json({ confirm }) }, timeoutMs),
    canLink: true,
    linkGoogle: credential => call('/api/account/logins/google', { method: 'POST', ...json({ credential }) }, timeoutMs),
    startMicrosoftLink: returnPath => call('/api/account/logins/microsoft', { method: 'POST', ...json({ return: returnPath }) }, timeoutMs),
    unlink: sub => call('/api/account/logins', { method: 'DELETE', ...json({ sub }) }, timeoutMs),
  };
}

export function createAccountPage({ fetchImpl = globalThis.fetch?.bind(globalThis), desktop = globalThis.levelStudioDesktop?.account, timeoutMs = 15000 } = {}) {
  return desktop ? desktopClient(desktop) : webClient(fetchImpl, timeoutMs);
}
