// (2026-12-15, ch.80) The my page window (src/components/MyPage.jsx) rendered in each state with react-dom/server,
// its texts (src/core/accountPage.js), and the wiring in AccountButton / App (static checks, as cloudStagesUi does).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadComponents } from './helpers/renderJsx.mjs';
import { MY_PAGE_TEXT, myPageUsageText, deleteConfirmText } from '../src/core/accountPage.js';

const read = file => fs.readFileSync(file, 'utf8');
const render = await loadComponents('src/components/MyPage.jsx');
const noop = () => {};
const USER = { name: '山田', email: 'yamada@example.com', picture: 'https://example.com/p.png' };
const KEY = { last4: 'a1B2', createdAt: new Date(2026, 11, 15, 10).getTime(), usable: true };
const page = (over = {}) => ({ user: USER, key: null, keyReady: true, stages: 3, ...over });
const view = (over = {}) => render('MyPageView', {
  page: page(), usage: null, busy: '', message: '', keyDraft: '', onKeyDraft: noop, keyNote: '', onRegister: noop, onDeleteKey: noop,
  dangerOpen: false, onOpenDanger: noop, confirm: '', onConfirm: noop, onDeleteAccount: noop, ...over,
});
const deleteButton = html => /<button[^>]*class="[^"]*my-page-delete[^"]*"[^>]*>/.exec(html)?.[0];
const passwordInput = /<input[^>]*type="password"/;

test('the person: picture, name and email', () => {
  const html = view();
  assert.ok(html.includes('山田'));
  assert.ok(html.includes('yamada@example.com'));
  assert.ok(html.includes('src="https://example.com/p.png"'));
});

test('no key: the explanation, a password box, 「確かめて登録」 and the key link', () => {
  const html = view();
  assert.ok(html.includes(MY_PAGE_TEXT.keyHeading));
  assert.ok(html.includes(MY_PAGE_TEXT.keyExplain));
  assert.match(html, passwordInput);
  assert.ok(html.includes('確かめて登録'));
  assert.ok(html.includes('APIキーを取得する ↗'));
  assert.ok(html.includes('href="https://aistudio.google.com/apikey"'));
  assert.ok(!html.includes('登録済み'));
});

test('a key: 「登録済み（末尾 …a1B2・12月15日）」 and 「削除」, no box', () => {
  const html = view({ page: page({ key: KEY }) });
  assert.ok(html.includes('登録済み（末尾 …a1B2・12月15日）'));
  assert.match(html, /<button[^>]*>削除<\/button>/);
  assert.doesNotMatch(html, passwordInput);
  assert.ok(!html.includes('確かめて登録'));
});

test('a key the server can no longer use: says so and asks for it again', () => {
  const html = view({ page: page({ key: { ...KEY, usable: false } }) });
  assert.ok(html.includes(MY_PAGE_TEXT.keyUnusable));
  assert.ok(html.includes('登録済み（末尾 …a1B2・12月15日）'));
  assert.match(html, passwordInput);
  assert.ok(html.includes('確かめて登録'));
});

test('not ready: 「キーの登録は準備中です」 and no box', () => {
  const html = view({ page: page({ keyReady: false }) });
  assert.ok(html.includes('キーの登録は準備中です'));
  assert.doesNotMatch(html, passwordInput);
  assert.ok(!html.includes('確かめて登録'));
});

test('the check result is shown under the key box', () => {
  for (const note of ['このキーは使えませんでした', '確かめられませんでした。少したってからもう一度']) {
    const html = view({ keyNote: note });
    assert.match(html, new RegExp(`role="alert"[^>]*>${note}<`));
  }
});

test('delete: closed shows only the red button; open shows the stage count and a box, the button works only for 「削除」', () => {
  const closed = view();
  assert.ok(closed.includes(MY_PAGE_TEXT.dangerHeading));
  assert.ok(!closed.includes(deleteConfirmText(3)));
  assert.equal(deleteButton(closed), undefined);
  const open = confirm => view({ dangerOpen: true, confirm });
  assert.ok(open('').includes(deleteConfirmText(3)));
  assert.ok(open('').includes('作品3個'));
  for (const typed of ['', '削', ' 削除', '削除 ', 'さくじょ']) assert.match(deleteButton(open(typed)), /disabled=""/, `「${typed}」`);
  assert.doesNotMatch(deleteButton(open('削除')), /disabled/);
});

test('the calls-left line, with 「登録したキーで使う分は数えません」 when a key is registered', () => {
  const usage = { ready: true, used: 6, limit: 20, resetAt: Date.UTC(2026, 11, 16, 8) };
  const plain = myPageUsageText(usage, false, { timeZone: 'America/Los_Angeles' });
  assert.equal(plain, '今日のAIの呼び出し 残り14回・午前0時に戻ります');
  assert.equal(myPageUsageText(usage, true, { timeZone: 'America/Los_Angeles' }), `${plain}。${MY_PAGE_TEXT.notCounted}`);
  assert.equal(myPageUsageText({ ...usage, limit: 30 }, false, { timeZone: 'America/Los_Angeles' }).includes('残り24回'), true);
  assert.equal(myPageUsageText(null, false), '');
  assert.equal(myPageUsageText(null, true), MY_PAGE_TEXT.notCounted);
  assert.ok(view({ usage }).includes('今日のAIの呼び出し 残り14回'));
  assert.ok(view({ usage, page: page({ key: KEY }) }).includes(MY_PAGE_TEXT.notCounted));
});

test('loading and failure lines', () => {
  const loading = view({ page: null, busy: '読み込んでいます…' });
  assert.ok(loading.includes('読み込んでいます…'));
  assert.ok(!loading.includes(MY_PAGE_TEXT.keyHeading));
  assert.match(view({ page: null, message: '今は読み込めません' }), /role="alert"[^>]*>今は読み込めません</);
});

test('AccountButton: 「マイページ」 above ログアウト opens the window; deletion reports signed out and says so', () => {
  const text = read('src/components/AccountButton.jsx');
  const item = text.indexOf('{MY_PAGE_TEXT.open}');
  assert.ok(item > 0 && item < text.indexOf('>ログアウト<'), 'the item sits above ログアウト');
  assert.match(text, /<MyPageDialog/);
  assert.match(text, /onDeleted=\{[^}]*setAccount\(\{ status: 'signed_out' \}\)/);
  assert.match(text, /MY_PAGE_TEXT\.deleteDone/);
  assert.match(text, /onKeyChange=\{onAIKeyChange\}/);
});

test('MyPage sends exactly 「削除」 and refreshes after a key change', () => {
  const text = read('src/components/MyPage.jsx');
  assert.match(text, /deleteAccount\(MY_PAGE_TEXT\.deleteWord\)/);
  assert.match(text, /confirm !== MY_PAGE_TEXT\.deleteWord/);
  assert.equal(text.match(/onKeyChange\?\.\(\)/g)?.length, 2, 'after register and after delete');
  assert.match(text, /import '\.\.\/cloudStages\.css'/);
});

test('the editor and the top page both pass the key-change refresh', () => {
  assert.match(read('src/components/TopToolbar.jsx'), /<AccountButton variant="editor" cloud=\{cloud\}[^>]*onAIKeyChange=\{onAIKeyChange\}/);
  assert.match(read('src/LandingPage.jsx'), /<AccountButton variant="landing" onAccountChange=\{onAccountChange\}[^>]*onAIKeyChange=\{onAIKeyChange\}/);
  const app = read('src/App.jsx');
  assert.equal(app.match(/onAIKeyChange=\{refreshAIUsage\}/g)?.length, 2);
  assert.match(app, /\[aiProxy, proxyUserId, aiUsageRefreshKey\]/);
});

// (2026-12-15, ch.80 final fixes) the exe's page may not load a remote picture (CSP img-src 'self' data: blob:): the
// picture the account button already holds (a data URL there) is passed into the window and used first
test('the picture the account button holds is shown first (the exe gives a data URL)', () => {
  const data = 'data:image/png;base64,AAAA';
  assert.ok(view({ picture: data }).includes(`src="${data}"`));
  assert.ok(!view({ picture: data }).includes('https://example.com/p.png'));
  assert.ok(view({ picture: '' }).includes('src="https://example.com/p.png"'), 'none held: the page\'s own');
  assert.match(read('src/components/AccountButton.jsx'), /<MyPageDialog picture=\{account\.user\.picture\}/);
  assert.match(read('src/components/MyPage.jsx'), /export function MyPageDialog\(\{ picture, /);
  assert.match(read('src/components/MyPage.jsx'), /<MyPageView picture=\{picture\} /);
});
