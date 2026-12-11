import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abortable, abortableDelay } from '../src/core/abortable.js';

test('cancel rejects immediately and ignores an eventual successful response', async () => {
  const controller = new AbortController();
  let finish;
  const promise = abortable(() => new Promise(resolve => { finish = resolve; }), controller.signal);
  await Promise.resolve();
  controller.abort();
  await assert.rejects(promise, { name: 'AbortError' });
  finish('late result');
});

test('timeout keeps its reason, pre-cancelled work never starts', async () => {
  const controller = new AbortController();
  const promise = abortable(() => new Promise(() => {}), controller.signal);
  controller.abort(new DOMException('timeout', 'TimeoutError'));
  await assert.rejects(promise, { name: 'TimeoutError' });
  assert.throws(() => abortable(() => assert.fail('must not start'), controller.signal), { name: 'TimeoutError' });
});

test('retry delay is interruptible and successful operations still resolve', async () => {
  const controller = new AbortController();
  const delay = abortableDelay(3000, controller.signal);
  controller.abort();
  await assert.rejects(delay, { name: 'AbortError' });
  assert.equal(await abortable(() => 42, new AbortController().signal), 42);
  await assert.rejects(abortable(() => Promise.reject(new Error('failure')), new AbortController().signal), /failure/);
});
