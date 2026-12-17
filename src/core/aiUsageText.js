// (2026-12-14, ch.79) The proxy's one-line texts (spec 5-6). The numbers always come from the server's usage
// ({ ready, used, limit, resetAt }); no limit is written here. The clock is the person's own time.
import { currentUsage } from './aiRoute.js';

/** For the top page only (before any usage is fetched). Same number as AI_LIMITS.perUser in functions/_lib/aiUsage.js
 *  (the browser bundle cannot import functions/); tests/aiUsageText.test.mjs keeps the two equal. */
export const AI_CALLS_PER_DAY = 10;

/** resetAt (ms) → '午後5時' in the given (or the page's) time zone. */
export function resetClock(resetAt, { timeZone } = {}) {
  return new Intl.DateTimeFormat('ja-JP', { hour: 'numeric', hour12: true, ...(timeZone ? { timeZone } : {}) }).format(resetAt);
}

const back = (usage, options) => (Number.isFinite(usage?.resetAt) ? `・${resetClock(usage.resetAt, options)}に戻ります` : '');

/** Why the proxy did not read, in a few words (no ending): the notices below add what was done instead. */
export function proxyReason(kind, usage, options = {}) {
  if (kind === 'limit') return `今日のAIの呼び出しを使い切りました${back(usage, options)}`;
  if (kind === 'site_limit') return `今日はサイト全体のAIの枠がいっぱいです${back(usage, options)}`;
  if (kind === 'not_ready') return 'AIの中継は準備中です';
  if (kind === 'signed_out') return 'ログインが切れました';
  if (kind === 'busy') return 'AIが混み合っていました';
  if (kind === 'timeout') return 'AIが答えませんでした';
  if (kind === 'too_big') return '文が長すぎました';
  return 'AIの読み取りに失敗しました';
}

/** The line under the sentence box / in AI settings for a signed-in person without a key ('' when not known or stale). */
export function usageLine(usage, options = {}) {
  const u = currentUsage(usage, options.now);
  if (!u) return '';
  if (u.ready === false) return failureNote('not_ready', u, options);
  if (!Number.isFinite(u.used) || !Number.isFinite(u.limit)) return '';
  const left = u.limit - u.used;
  if (left <= 0) return failureNote('limit', u, options);
  return `AIの呼び出し 残り${left}回（ステージならあと約${Math.floor(left / 2)}個）${back(u, options)}`;
}

/** Why a proxy reading was built locally: limit / site_limit / not_ready / signed_out / too_big ('' for other kinds, which keep today's texts). */
export function failureNote(kind, usage, options = {}) {
  if (['limit', 'site_limit', 'not_ready'].includes(kind)) return `${proxyReason(kind, usage, options)}（手元の読み取りで作ります）`;
  if (kind === 'signed_out') return 'ログインが切れたため、手元の読み取りで作ります';
  if (kind === 'too_big') return '文が長すぎるため、手元の読み取りで作ります';
  return '';
}

export function signInHint() {
  return 'ログインすると、キーが無くてもAIで作れます';
}

/** Scoring through the proxy could not score: the alert's text. */
export function reviewFailureNote(kind, usage, options = {}) {
  if (['limit', 'site_limit', 'not_ready'].includes(kind)) return `${proxyReason(kind, usage, options)}（採点できませんでした）`;
  if (kind === 'signed_out') return 'ログインが切れたため、採点できませんでした。もう一度ログインしてください。';
  if (kind === 'too_big') return 'ステージが大きすぎて採点できませんでした';
  if (kind === 'busy' || kind === 'timeout') return 'AIが混み合っているか答えなかったため、採点できませんでした。時間をおいて試してください。';
  return 'AIで採点できませんでした。時間をおいて試してください。';
}

const leftSentence = usage => (Number.isFinite(usage?.used) && Number.isFinite(usage?.limit)
  ? `（1日${usage.limit}回の中から使います。今日は残り${Math.max(0, usage.limit - usage.used)}回まで）`
  : '');

/** The notice when the registered key was skipped and the owner's key made the answer (ch.80; 'limit' | 'invalid' | 'missing';
 *  '' without usage numbers or for other values). */
export function ownKeyNote(ownKey, usage) {
  const left = leftSentence(usage);
  if (!left) return '';
  if (ownKey === 'limit') return `登録したキーが今日の上限に来たので、持ち主のキーで作りました${left}`;
  if (ownKey === 'invalid') return `登録したキーが使えなかったので、持ち主のキーで作りました${left}。マイページでキーを確かめてください`;
  // (ch.80 final fixes) the page showed a registered key but the server had none it could use (deleted elsewhere, ...)
  if (ownKey === 'missing') return `登録したキーが見つからないので、持ち主のキーで作りました${left}`;
  return '';
}

/** Added to a failure notice when the registered key was tried first and the owner's key failed too. */
export function ownKeyFailNote(ownKey) {
  return ownKey ? '（登録したキーも使えませんでした）' : '';
}

/** A notice with 「（登録したキーも使えませんでした）」 put before its closing 。 when the registered key was tried first. */
export function withOwnKeyFailNote(text, ownKey) {
  const note = ownKeyFailNote(ownKey);
  if (!text || !note) return text;
  return text.endsWith('。') ? `${text.slice(0, -1)}${note}。` : `${text}${note}`;
}

/** (ch.80, spec 5-4) AI settings and the sentence box around the key registered on the my page. */
export const AI_SETTINGS_TEXT = {
  pastedHeading: 'このタブの中だけで使うキー（見た目の確認にはこちらが必要）',
  pastedFirst: '貼ると、マイページで登録したキーより先にこちらを使います',
  registerHint: 'マイページでキーを登録すると、回数を気にせず使えます',
  // (ch.80 final fixes) true for everyone, and no contradiction with the my page (signing in is not needed for AI)
  header: '利用するAIと接続方法を設定します。AIはログインしなくても、キーを貼れば使えます。',
  // the status at the bottom when the registered key will be used (nothing to type)
  ownKeyStatus: 'マイページで登録したキーで読み取ります（キーの入力は不要です）',
};

/** The sentence box's AI line when the registered key will be used. */
export const OWN_KEY_SUMMARY = 'マイページで登録したキーで作ります';

/** 「マイページで登録したキーを使っています（末尾 …a1B2）」 */
export const ownKeyInUseLine = last4 => `マイページで登録したキーを使っています（末尾 …${last4}）`;

/** The calls-left line in AI settings for a signed-in person without a registered key. */
export const withRegisterHint = line => (line ? `${line}。${AI_SETTINGS_TEXT.registerHint}` : AI_SETTINGS_TEXT.registerHint);
