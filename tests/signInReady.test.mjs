// (2026-12-13, ch.77) tools/check_sign_in_ready.mjs must refuse to let placeholder settings be published.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readinessProblems, SECRET_REMINDER } from '../tools/check_sign_in_ready.mjs';

const TOML = id => `[[d1_databases]]\nbinding = "DB"\ndatabase_id = "${id}"\n\n[vars]\nGOOGLE_CLIENT_ID = "CID"\n`;
const PAGE = mail => `<a id="contact" data-contact="${mail}" href="mailto:${mail}">${mail}</a>`;
const ok = { toml: TOML('1b2c3d4e-0000-4000-8000-123456789abc').replace('CID', 'x.apps.googleusercontent.com'), code: "export const CONTACT_EMAIL = 'studio@example.com';", page: `${PAGE('studio@example.com')}マイページ`, personal: ['me@example.com'] };

test('ready when every value is real', () => assert.deepEqual(readinessProblems(ok), []));
test('placeholder D1 id', () => assert.ok(readinessProblems({ ...ok, toml: ok.toml.replace(/database_id = "[^"]*"/, 'database_id = "00000000-0000-0000-0000-000000000000"') }).some(p => p.includes('database_id'))));
test('empty or odd client id', () => {
  assert.ok(readinessProblems({ ...ok, toml: ok.toml.replace(/GOOGLE_CLIENT_ID = "[^"]*"/, 'GOOGLE_CLIENT_ID = ""') }).some(p => p.includes('GOOGLE_CLIENT_ID')));
  assert.ok(readinessProblems({ ...ok, toml: ok.toml.replace(/GOOGLE_CLIENT_ID = "[^"]*"/, 'GOOGLE_CLIENT_ID = "dummy"') }).some(p => p.includes('GOOGLE_CLIENT_ID')));
});
test('missing stages migration (ch.78)', () => {
  assert.ok(readinessProblems({ ...ok, stagesMigration: false }).some(p => p.includes('0002_stages.sql')));
  assert.deepEqual(readinessProblems({ ...ok, stagesMigration: true }), []);
});
test('contact empty, mismatched, still 準備中, or the personal address', () => {
  assert.ok(readinessProblems({ ...ok, code: "export const CONTACT_EMAIL = '';" }).length > 0);
  assert.ok(readinessProblems({ ...ok, page: PAGE('other@example.com') }).length > 0);
  assert.ok(readinessProblems({ ...ok, page: `${ok.page}>準備中</a>` }).length > 0);
  assert.ok(readinessProblems({ ...ok, code: "export const CONTACT_EMAIL = 'me@example.com';", page: PAGE('me@example.com') }).length > 0);
});
test('missing ai usage migration (ch.79)', () => {
  assert.ok(readinessProblems({ ...ok, aiMigration: false }).some(p => p.includes('0003_ai_usage.sql')));
  assert.deepEqual(readinessProblems({ ...ok, aiMigration: true }), []);
});
test('the proxy key must never be in wrangler.toml (ch.79)', () => {
  assert.ok(readinessProblems({ ...ok, toml: `${ok.toml}GEMINI_PROXY_KEY = "x"
` }).some(p => p.includes('GEMINI_PROXY_KEY')));
});
test('the privacy page must not still say the key is never sent (ch.79)', () => {
  assert.ok(readinessProblems({ ...ok, page: `${ok.page}AIのキーは、今もサーバーに送っていません` }).some(p => p.includes('never sent')));
});
test('the my page secret must never be in wrangler.toml (ch.80)', () => {
  assert.ok(readinessProblems({ ...ok, toml: `${ok.toml}USER_KEY_SECRET = "x"
` }).some(p => p.includes('USER_KEY_SECRET')));
  assert.deepEqual(readinessProblems(ok), []);
});
test('missing user keys migration (ch.80)', () => {
  assert.ok(readinessProblems({ ...ok, userKeysMigration: false }).some(p => p.includes('0004_user_keys.sql')));
  assert.deepEqual(readinessProblems({ ...ok, userKeysMigration: true }), []);
});
test('the privacy page must tell about the my page (ch.80)', () => {
  assert.ok(readinessProblems({ ...ok, page: PAGE('studio@example.com') }).some(p => p.includes('my page')));
});
test('a reminder to set the secret is printed (ch.80)', () => {
  assert.ok(SECRET_REMINDER.includes('USER_KEY_SECRET') && SECRET_REMINDER.includes('wrangler pages secret list'));
});

// (2026-12-22) Microsoft sign-in
test('Microsoft: the secret never in wrangler.toml, the id a GUID, the privacy page names Microsoft', () => {
  assert.deepEqual(readinessProblems({ ...ok, toml: `${ok.toml}MICROSOFT_CLIENT_ID = ""\n` }), []);
  const id = `${ok.toml}MICROSOFT_CLIENT_ID = "1b2c3d4e-0000-4000-8000-123456789abc"\n`;
  assert.deepEqual(readinessProblems({ ...ok, toml: id, page: `${ok.page}Microsoft` }), []);
  assert.ok(readinessProblems({ ...ok, toml: id }).some(p => p.includes('Microsoft sign-in')));
  assert.ok(readinessProblems({ ...ok, toml: `${ok.toml}MICROSOFT_CLIENT_ID = "abc"\n`, page: `${ok.page}Microsoft` }).some(p => p.includes('MICROSOFT_CLIENT_ID')));
  assert.ok(readinessProblems({ ...ok, toml: `${ok.toml}MICROSOFT_CLIENT_SECRET = "x"\n` }).some(p => p.includes('MICROSOFT_CLIENT_SECRET')));
});

// (2026-12-22) School gallery admins: GALLERY_ADMINS holds users.id values (UUIDs), comma separated; empty = nobody
test('GALLERY_ADMINS: empty or user ids are fine, anything else is a problem', () => {
  const id = '1b2c3d4e-0000-4000-8000-123456789abc';
  assert.deepEqual(readinessProblems({ ...ok, toml: `${ok.toml}GALLERY_ADMINS = ""\n` }), []);
  assert.deepEqual(readinessProblems({ ...ok, toml: `${ok.toml}GALLERY_ADMINS = "${id}, ${id}"\n` }), []);
  assert.ok(readinessProblems({ ...ok, toml: `${ok.toml}GALLERY_ADMINS = "not an id"\n` }).some(p => p.includes('GALLERY_ADMINS')));
  assert.ok(readinessProblems({ ...ok, toml: `${ok.toml}GALLERY_ADMINS = "${id},me@example.com"\n` }).some(p => p.includes('GALLERY_ADMINS')));
});
