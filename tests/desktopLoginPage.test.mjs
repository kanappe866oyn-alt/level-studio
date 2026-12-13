// (2026-12-12, ch.77) The browser page the desktop app opens (public/desktop-login.js): it only ever sends
// the one-time code back to 127.0.0.1 on the port the app gave, and only with well-formed values.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDesktopLoginParams, callbackUrl, nextStepAfterMe } from '../public/desktop-login.js';

const S = 'a'.repeat(32), C = 'b'.repeat(43);

test('params: valid', () => {
  assert.deepEqual(parseDesktopLoginParams(`?port=51234&state=${S}&challenge=${C}`), { port: 51234, state: S, challenge: C });
});

test('params: bad port, state or challenge → null', () => {
  for (const search of [
    `?port=80&state=${S}&challenge=${C}`, `?port=70000&state=${S}&challenge=${C}`, `?port=1.5&state=${S}&challenge=${C}`,
    `?port=5e4&state=${S}&challenge=${C}`, `?state=${S}&challenge=${C}`, `?port=51234&challenge=${C}`,
    `?port=51234&state=short&challenge=${C}`, `?port=51234&state=${S}&challenge=${'b'.repeat(42)}`,
    `?port=51234&state=${S}<x>&challenge=${C}`, '',
  ]) assert.equal(parseDesktopLoginParams(search), null, search);
});

test('callbackUrl always points at 127.0.0.1', () => {
  assert.equal(callbackUrl({ port: 51234, state: 's'.repeat(16) }, 'c'), `http://127.0.0.1:51234/callback?code=c&state=${'s'.repeat(16)}`);
});

test('nextStepAfterMe: signed in → confirm; no session (200 user:null or 401) → google; anything else → fail', () => {
  assert.equal(nextStepAfterMe({ ok: true, status: 200, body: { user: { id: 'u' } } }), 'confirm');
  assert.equal(nextStepAfterMe({ ok: true, status: 200, body: { user: null } }), 'google');
  assert.equal(nextStepAfterMe({ ok: false, status: 401, body: { error: 'signed_out' } }), 'google');
  assert.equal(nextStepAfterMe({ ok: true, status: 200, body: null }), 'fail');
  assert.equal(nextStepAfterMe({ ok: false, status: 500, body: {} }), 'fail');
});
