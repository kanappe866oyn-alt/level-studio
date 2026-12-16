// (2026-12-14, ch.79) the proxy's one-line texts: calls left, when they come back, why a build was local
import test from 'node:test';
import assert from 'node:assert/strict';
import { AI_CALLS_PER_DAY, resetClock, usageLine, failureNote, signInHint, reviewFailureNote, proxyReason } from '../src/core/aiUsageText.js';

const winter = Date.UTC(2026, 11, 14, 8, 0); // LA midnight in winter = 17:00 in Tokyo
const summer = Date.UTC(2026, 6, 15, 7, 0); // LA midnight in summer = 16:00 in Tokyo
const tz = { timeZone: 'Asia/Tokyo', now: Date.UTC(2026, 11, 14, 1, 0) }; // 10:00 in Tokyo, before the reset

test('reset clock in the person own time', () => {
  assert.equal(resetClock(winter, tz), '午後5時');
  assert.equal(resetClock(summer, tz), '午後4時');
});

test('calls left line', () => {
  assert.equal(usageLine({ ready: true, used: 6, limit: 20, resetAt: winter }, tz), 'AIの呼び出し 残り14回（ステージならあと約7個）・午後5時に戻ります');
});

test('the numbers come from the data', () => {
  const line = usageLine({ ready: true, used: 0, limit: 30, resetAt: winter }, tz);
  assert.match(line, /残り30回/);
  assert.match(line, /約15個/);
});

test('used-up line', () => {
  const line = '今日のAIの呼び出しを使い切りました・午後5時に戻ります（手元の読み取りで作ります）';
  assert.equal(usageLine({ ready: true, used: 20, limit: 20, resetAt: winter }, tz), line);
  assert.equal(usageLine({ ready: true, used: 21, limit: 20, resetAt: winter }, tz), line);
  assert.equal(failureNote('limit', { used: 20, limit: 20, resetAt: winter }, tz), line);
});

test('not ready line', () => {
  assert.equal(usageLine({ ready: false }), 'AIの中継は準備中です（手元の読み取りで作ります）');
  assert.equal(failureNote('not_ready', { used: 0, limit: 20, resetAt: winter }, tz), 'AIの中継は準備中です（手元の読み取りで作ります）');
});

test('signed out and sign-in hint', () => {
  assert.equal(failureNote('signed_out'), 'ログインが切れたため、手元の読み取りで作ります');
  assert.equal(signInHint(), 'ログインすると、キーが無くてもAIで作れます');
});

test('no usage yet or another failure gives no line', () => {
  assert.equal(usageLine(null), '');
  assert.equal(failureNote('busy'), '');
  assert.equal(failureNote('other'), '');
});

test('used up with no reset time still says it plainly', () => {
  assert.equal(failureNote('limit', undefined), '今日のAIの呼び出しを使い切りました（手元の読み取りで作ります）');
});

test('the site limit has its own words', () => {
  assert.equal(failureNote('site_limit', { used: 3, limit: 20, resetAt: winter }, tz), '今日はサイト全体のAIの枠がいっぱいです・午後5時に戻ります（手元の読み取りで作ります）');
});

test('scoring failures never say the stage is built locally', () => {
  const usage = { used: 20, limit: 20, resetAt: winter };
  assert.equal(reviewFailureNote('limit', usage, tz), '今日のAIの呼び出しを使い切りました・午後5時に戻ります（採点できませんでした）');
  assert.equal(reviewFailureNote('site_limit', usage, tz), '今日はサイト全体のAIの枠がいっぱいです・午後5時に戻ります（採点できませんでした）');
  assert.equal(reviewFailureNote('not_ready', usage, tz), 'AIの中継は準備中です（採点できませんでした）');
  assert.equal(reviewFailureNote('too_big', usage, tz), 'ステージが大きすぎて採点できませんでした');
  for (const kind of ['limit', 'site_limit', 'signed_out', 'not_ready', 'busy', 'timeout', 'too_big', 'other']) {
    assert.match(reviewFailureNote(kind, usage, tz), /採点できませんでした/);
    assert.doesNotMatch(reviewFailureNote(kind, usage, tz), /手元/);
  }
});

test('usage whose reset time has passed is not shown (no stale 「戻ります」)', () => {
  const after = { timeZone: 'Asia/Tokyo', now: winter + 1 };
  assert.equal(usageLine({ ready: true, used: 20, limit: 20, resetAt: winter }, after), '');
  assert.equal(usageLine({ ready: false, used: 0, limit: 20, resetAt: winter }, after), '');
  assert.equal(usageLine({ ready: true, used: 20, limit: 20, resetAt: winter }, { ...after, now: winter }), '');
});

test('short reasons for the rebuild note', () => {
  assert.equal(proxyReason('limit', { resetAt: winter }, tz), '今日のAIの呼び出しを使い切りました・午後5時に戻ります');
  assert.equal(proxyReason('not_ready'), 'AIの中継は準備中です');
  assert.equal(proxyReason('signed_out'), 'ログインが切れました');
  assert.equal(proxyReason('busy'), 'AIが混み合っていました');
  assert.equal(proxyReason('timeout'), 'AIが答えませんでした');
});

test('a sentence too long for the proxy says so', () => {
  assert.equal(failureNote('too_big'), '文が長すぎるため、手元の読み取りで作ります');
  assert.equal(proxyReason('too_big'), '文が長すぎました');
});

test('the top page number is the server limit', async () => {
  const { AI_LIMITS } = await import('../functions/_lib/aiUsage.js');
  assert.equal(AI_CALLS_PER_DAY, AI_LIMITS.perUser);
});

test('ownKeyNote: limit and invalid, numbers from usage', async () => {
  const { ownKeyNote } = await import('../src/core/aiUsageText.js');
  const limit = ownKeyNote('limit', { used: 6, limit: 20 });
  assert.match(limit, /登録したキーが今日の上限に来たので、持ち主のキーで作りました/);
  assert.match(limit, /1日20回/);
  assert.match(limit, /残り14回/);
  const invalid = ownKeyNote('invalid', { used: 6, limit: 20 });
  assert.match(invalid, /登録したキーが使えなかったので/);
  assert.match(invalid, /マイページでキーを確かめてください$/);
  assert.match(ownKeyNote('limit', { used: 6, limit: 30 }), /1日30回/);
  assert.match(ownKeyNote('limit', { used: 6, limit: 30 }), /残り24回/);
});

test('ownKeyNote: empty without usage numbers or for other values; the limit is never written in the source text', async () => {
  const { ownKeyNote } = await import('../src/core/aiUsageText.js');
  assert.equal(ownKeyNote('limit', undefined), '');
  assert.equal(ownKeyNote('limit', { ready: true }), '');
  assert.equal(ownKeyNote(undefined, { used: 1, limit: 20 }), '');
  assert.equal(ownKeyNote('other', { used: 1, limit: 20 }), '');
  assert.match(ownKeyNote('limit', { used: 25, limit: 20 }), /残り0回/);
});

test('ownKeyFailNote', async () => {
  const { ownKeyFailNote } = await import('../src/core/aiUsageText.js');
  assert.equal(ownKeyFailNote('limit'), '（登録したキーも使えませんでした）');
  assert.equal(ownKeyFailNote('invalid'), '（登録したキーも使えませんでした）');
  assert.equal(ownKeyFailNote(undefined), '');
});

// (2026-12-15, ch.80 final fixes) the registered key was gone (deleted elsewhere, secret changed): the owner key made it
test('ownKeyNote: missing, numbers from usage', async () => {
  const { ownKeyNote } = await import('../src/core/aiUsageText.js');
  assert.equal(ownKeyNote('missing', { used: 6, limit: 20 }), '登録したキーが見つからないので、持ち主のキーで作りました（1日20回の中から使います。今日は残り14回まで）');
  assert.match(ownKeyNote('missing', { used: 1, limit: 30 }), /1日30回.*残り29回/);
  assert.equal(ownKeyNote('missing', undefined), '');
});
