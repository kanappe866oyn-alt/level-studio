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
