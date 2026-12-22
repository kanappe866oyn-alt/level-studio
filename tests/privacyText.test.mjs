// (2026-12-15, ch.80) The privacy page must describe the my page: encrypted key, delete buttons, instant account deletion.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const page = fs.readFileSync(new URL('../public/privacy.html', import.meta.url), 'utf8');

test('the privacy page explains the registered key on the my page', () => {
  assert.ok(page.includes('マイページ'));
  assert.ok(page.includes('暗号化'));
  assert.ok(page.includes('画面には返しません'), 'the key is never shown again');
  assert.ok(page.includes('登録したキーでの呼び出しは数えません'));
});

test('the privacy page says deleting the account on the my page removes everything at once', () => {
  assert.ok(page.includes('アカウントを消す'));
  assert.ok(page.includes('すぐに全部消え'));
  for (const item of ['作品', '登録したキー', 'ログイン状態']) assert.ok(page.includes(item), item);
});

test('contact is not the only way to delete, and the old "after this is built" note is gone', () => {
  assert.ok(!page.includes('アカウントを消す画面は、あとで作ります'));
  assert.ok(page.includes('levelstudioai@gmail.com'), 'the contact address stays');
});

test('the 30 day line is not stronger than the delete-count sentence above it', () => {
  assert.ok(!page.includes('回数の記録は30日で消えます'), 'old absolute wording');
  assert.ok(page.includes('30日より古い回数の記録は、順に消します'));
  assert.ok(page.includes('アカウントを消した時はすぐに消えます'));
});

// (2026-12-22, ch.93) The school gallery: what others see, what stays hidden, how to remove, what is counted.
test('the privacy page explains the school gallery', () => {
  assert.ok(page.includes('学内に公開'));
  assert.ok(page.includes('ニックネーム'));
  assert.ok(page.includes('7日'));
  assert.ok(page.includes('メールアドレス・本名・学籍番号は見えません'));
  assert.ok(page.includes('公開をやめる'));
});

test('the privacy page says admins can see and remove works of every school, and that a withdrawn copy leaves the server', () => {
  assert.ok(page.includes('管理者（運営者が決めた人）は、どの大学の作品も見たり消したりできます。'));
  assert.ok(page.includes('公開をやめると、写しはサーバーから消えます。'));
  assert.ok(!page.includes('作品は一覧から消えます'));
});

test('the gallery counting lines are soft and the 使い道 line names the research counts', () => {
  assert.ok(!page.includes('7日より古い記録は消えます'));
  assert.ok(page.includes('数えるための記録は7日ほどで消えます'));
  assert.ok(page.includes('学内ギャラリーの数'));
  assert.ok(page.includes('卒業研究に使います'));
});
