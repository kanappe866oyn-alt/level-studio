// (2026-12-14, ch.79) The proxy's one-line texts (spec 5-6). The numbers always come from the server's usage
// ({ ready, used, limit, resetAt }); no limit is written here. The clock is the person's own time.
import { currentUsage } from './aiRoute.js';

/** For the top page only (before any usage is fetched). Same number as AI_LIMITS.perUser in functions/_lib/aiUsage.js
 *  (the browser bundle cannot import functions/); tests/aiUsageText.test.mjs keeps the two equal. */
export const AI_CALLS_PER_DAY = 20;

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
