// (2026-12-12, ch.77) Desktop account wiring: the encrypted token store, the preload bridge, packaging,
// and the content policy staying as strict as before (the picture comes in as a data: URL instead).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAccountStore } from '../desktop/accountStore.mjs';
import { CONTENT_POLICY } from '../desktop/bundlePaths.mjs';

const fakeSafeStorage = available => ({
  isEncryptionAvailable: () => available,
  encryptString: text => Buffer.from(`enc:${text}`),
  decryptString: buffer => { const text = buffer.toString(); if (!text.startsWith('enc:')) throw new Error('bad'); return text.slice(4); },
});
const tempFile = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ls-account-')), 'account.bin');

test('store encrypts when available, reads back, and clears', async () => {
  const file = tempFile();
  const store = createAccountStore({ file, safeStorage: fakeSafeStorage(true) });
  assert.equal(await store.read(), null);
  assert.equal(await store.write('tok'), true);
  assert.equal(fs.readFileSync(file).toString(), 'enc:tok');
  assert.equal(await store.read(), 'tok');
  await store.clear();
  assert.equal(fs.existsSync(file), false);
  await store.clear();
});

test('store refuses to write without OS encryption and ignores a damaged file', async () => {
  const file = tempFile();
  assert.equal(await createAccountStore({ file, safeStorage: fakeSafeStorage(false) }).write('tok'), false);
  assert.equal(fs.existsSync(file), false);
  fs.writeFileSync(file, 'garbage');
  assert.equal(await createAccountStore({ file, safeStorage: fakeSafeStorage(true) }).read(), null);
});

test('preload exposes only the four account calls, the five stage calls, the two AI calls and the my page calls', () => {
  const text = fs.readFileSync('desktop/preload.cjs', 'utf8');
  assert.match(text, /contextBridge\.exposeInMainWorld\('levelStudioDesktop'/);
  for (const channel of ['account:me', 'account:sign-in', 'account:cancel', 'account:sign-out']) assert.ok(text.includes(`'${channel}'`), channel);
  assert.deepEqual([...text.matchAll(/require\('([^']+)'\)/g)].map(m => m[1]), ['electron']);
  for (const channel of ['stages:list', 'stages:save', 'stages:open', 'stages:rename', 'stages:remove']) assert.ok(text.includes(`'${channel}'`), channel);
  for (const channel of ['gallery:list', 'gallery:open', 'gallery:thumb', 'gallery:publish', 'gallery:remove', 'gallery:profile', 'gallery:set-profile', 'gallery:count', 'gallery:schools']) assert.ok(text.includes(`'${channel}'`), channel);
  // (ch.79) plus the two AI calls
  for (const channel of ['ai:ask', 'ai:usage']) assert.ok(text.includes(`'${channel}'`), channel);
  // (ch.80) plus the four my page calls
  for (const channel of ['account-page:get', 'account-page:set-key', 'account-page:delete-key', 'account-page:delete-account']) assert.ok(text.includes(`'${channel}'`), channel);
  assert.match(text, /account: \{\s*get:[^]*setKey:[^]*deleteKey:[^]*deleteAccount:[^]*unlink:/);
  // (2026-12-22) plus 「外す」 for a linked sign-in
  assert.ok(text.includes("'account-page:unlink'"));
  assert.equal([...text.matchAll(/ipcRenderer\.invoke\('/g)].length, 25);
  assert.doesNotMatch(text, /ipcRenderer\.(send|on)\b/);
});

test('package script ships the new desktop files', () => {
  const text = fs.readFileSync('tools/package_desktop.mjs', 'utf8');
  for (const name of ['preload.cjs', 'accountFlow.mjs', 'accountStore.mjs', 'stageFlow.mjs', 'galleryFlow.mjs', 'aiFlow.mjs', 'accountPageFlow.mjs']) assert.ok(text.includes(`'${name}'`), name);
});

test('application wires the preload, the IPC handlers and the server override', () => {
  const text = fs.readFileSync('desktop/application.mjs', 'utf8');
  assert.match(text, /preload: path\.join\(import\.meta\.dirname, 'preload\.cjs'\)/);
  assert.match(text, /sandbox: true/);
  assert.match(text, /LEVEL_STUDIO_SERVER/);
  for (const channel of ['account:me', 'account:sign-in', 'account:cancel', 'account:sign-out']) assert.ok(text.includes(`'${channel}'`), channel);
  // (ch.78) the stage channels go through the same isAppURL guard, with their arguments passed along
  for (const channel of ['stages:list', 'stages:save', 'stages:open', 'stages:rename', 'stages:remove']) assert.ok(text.includes(`'${channel}'`), channel);
  for (const channel of ['gallery:list', 'gallery:open', 'gallery:thumb', 'gallery:publish', 'gallery:remove', 'gallery:profile', 'gallery:set-profile', 'gallery:count', 'gallery:schools']) assert.ok(text.includes(`'${channel}'`), channel);
  for (const channel of ['ai:ask', 'ai:usage']) assert.ok(text.includes(`'${channel}'`), channel);
  for (const channel of ['account-page:get', 'account-page:set-key', 'account-page:delete-key', 'account-page:delete-account']) assert.ok(text.includes(`'${channel}'`), channel);
  assert.match(text, /onDeleted: \(\) => flow\.forget\(\)/);
  assert.match(text, /ipcMain\.handle\(channel, \(event, \.\.\.args\) => \(isAppURL\(event\.senderFrame\?\.url \|\| ''\) \? run\(\.\.\.args\) : null\)\)/);
});

test('content policy unchanged', () => {
  assert.match(CONTENT_POLICY, /img-src 'self' data: blob:;/);
  assert.match(CONTENT_POLICY, /script-src 'self' 'wasm-unsafe-eval';/);
});
