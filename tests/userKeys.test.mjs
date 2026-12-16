import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDB } from './helpers/d1Stub.mjs';
import { base64Url } from '../functions/_lib/crypto.js';
import { encryptKey, decryptKey, saveKey, loadKey, keyInfo, deleteKey, keyShapeOk } from '../functions/_lib/userKeys.js';

const secret = base64Url(new Uint8Array(32).fill(7));
const otherSecret = base64Url(new Uint8Array(32).fill(9));
const KEY = 'AIzaSy' + 'a'.repeat(33);

async function dbWithUsers() {
  const db = createTestDB();
  const insert = db.prepare('INSERT INTO users (id, google_sub, email, created_at, last_login_at) VALUES (?, ?, ?, ?, ?)');
  await insert.bind('u1', 'g1', 'a@example.com', 1, 1).run();
  await insert.bind('u2', 'g2', 'b@example.com', 1, 1).run();
  return db;
}

test('encrypt then decrypt returns the key', async () => {
  const box = await encryptKey(secret, 'u1', KEY);
  assert.equal(await decryptKey(secret, 'u1', box), KEY);
});

test('decrypt fails (null) for another user, another secret, tampered data, bad secret', async () => {
  const box = await encryptKey(secret, 'u1', KEY);
  assert.equal(await decryptKey(secret, 'u2', box), null);
  assert.equal(await decryptKey(otherSecret, 'u1', box), null);
  const flipped = box.data.slice(0, -2) + (box.data.endsWith('AA') ? 'BB' : 'AA');
  assert.equal(await decryptKey(secret, 'u1', { iv: box.iv, data: flipped }), null);
  assert.equal(await decryptKey('short', 'u1', box), null);
  assert.equal(await decryptKey(undefined, 'u1', box), null);
  assert.equal(await decryptKey(secret, 'u1', { iv: '!!', data: '??' }), null);
  assert.equal(await decryptKey(secret, 'u1', null), null);
});

test('encrypt/save throw bad_secret when the secret is not 32 bytes', async () => {
  await assert.rejects(() => encryptKey('short', 'u1', KEY), /bad_secret/);
  await assert.rejects(() => encryptKey(undefined, 'u1', KEY), /bad_secret/);
  const db = await dbWithUsers();
  await assert.rejects(() => saveKey(db, '', 'u1', KEY, 5), /bad_secret/);
});

test('saveKey stores no plain text, keeps last4, and upserts one row', async () => {
  const db = await dbWithUsers();
  const first = await saveKey(db, secret, 'u1', KEY, 100);
  assert.deepEqual(first, { last4: KEY.slice(-4), createdAt: 100 });
  const row = db.raw.prepare('SELECT * FROM user_keys WHERE user_id = ?').get('u1');
  assert.ok(!JSON.stringify(row).includes(KEY));
  assert.ok(!row.iv.includes(KEY.slice(0, 10)) && !row.data.includes(KEY.slice(0, 10)));
  assert.equal(row.last4, KEY.slice(-4));
  const next = 'AQ.' + 'b'.repeat(47) + 'WXYZ';
  await saveKey(db, secret, 'u1', next, 200);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM user_keys').get().n, 1);
  assert.deepEqual(await keyInfo(db, 'u1'), { last4: 'WXYZ', createdAt: 200 });
  assert.deepEqual(await loadKey(db, secret, 'u1'), { key: next });
});

test('loadKey: null without a row, invalid with another secret', async () => {
  const db = await dbWithUsers();
  assert.equal(await loadKey(db, secret, 'u1'), null);
  await saveKey(db, secret, 'u1', KEY, 1);
  assert.deepEqual(await loadKey(db, secret, 'u1'), { key: KEY });
  assert.deepEqual(await loadKey(db, otherSecret, 'u1'), { invalid: true });
  assert.deepEqual(await loadKey(db, undefined, 'u1'), { invalid: true });
  assert.equal(await loadKey(db, secret, 'u2'), null);
});

test('deleteKey removes the row (and is fine when there is none)', async () => {
  const db = await dbWithUsers();
  await saveKey(db, secret, 'u1', KEY, 1);
  await deleteKey(db, 'u1');
  assert.equal(await keyInfo(db, 'u1'), null);
  await deleteKey(db, 'u1');
});

test('keyShapeOk accepts real shapes and trims; rejects the rest', () => {
  assert.equal(keyShapeOk(' ' + KEY + ' '), KEY);
  const aq = 'AQ.' + 'x'.repeat(50);
  assert.equal(keyShapeOk(aq), aq);
  assert.equal(keyShapeOk('abc'), null);
  assert.equal(keyShapeOk('a'.repeat(201)), null);
  assert.equal(keyShapeOk('a'.repeat(200)), 'a'.repeat(200));
  assert.equal(keyShapeOk('a'.repeat(19)), null);
  assert.equal(keyShapeOk('a'.repeat(10) + ' ' + 'b'.repeat(15)), null);
  assert.equal(keyShapeOk(123), null);
  assert.equal(keyShapeOk(undefined), null);
});
