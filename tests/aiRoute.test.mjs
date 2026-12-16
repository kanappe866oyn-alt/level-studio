// (2026-12-14, ch.79) which way a reading goes: own key, the proxy (signed in, no key) or the local reading
import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseAIRoute, proxyCanRead, proxyBlockKind, currentUsage, expireUsageAtReset, usageAfterAsk, ownKeyOutcome } from '../src/core/aiRoute.js';

test('own key wins even when signed in', () => {
  assert.equal(chooseAIRoute({ aiMode: 'gemini', apiKey: 'k', signedIn: true }), 'own');
  assert.equal(chooseAIRoute({ aiMode: 'gemini', apiKey: ' k ', signedIn: false }), 'own');
});

test('signed in without a key goes through the proxy', () => {
  assert.equal(chooseAIRoute({ aiMode: 'gemini', apiKey: '', signedIn: true }), 'proxy');
  assert.equal(chooseAIRoute({ aiMode: 'gemini', apiKey: '   ', signedIn: true }), 'proxy');
});

test('local mode never proxies', () => {
  assert.equal(chooseAIRoute({ aiMode: 'local', apiKey: '', signedIn: true }), 'local');
  assert.equal(chooseAIRoute({ aiMode: 'local', apiKey: 'k', signedIn: true }), 'local');
});

test('signed out without a key reads locally', () => {
  assert.equal(chooseAIRoute({ aiMode: 'gemini', apiKey: '', signedIn: false }), 'local');
  assert.equal(chooseAIRoute({ aiMode: 'gemini', apiKey: undefined, signedIn: false }), 'local');
});

test('useAI false or the tools local reading → local', () => {
  assert.equal(chooseAIRoute({ aiMode: 'gemini', apiKey: 'k', signedIn: true, useAI: false }), 'local');
  assert.equal(chooseAIRoute({ aiMode: 'gemini', apiKey: '', signedIn: true, useAI: false }), 'local');
  assert.equal(chooseAIRoute({ aiMode: 'gemini', apiKey: 'k', signedIn: true, localReading: true }), 'local');
  assert.equal(chooseAIRoute({ aiMode: 'gemini', apiKey: '', signedIn: true, localReading: true }), 'local');
});

test('the proxy reads unless it is known to be not ready or used up', () => {
  assert.equal(proxyCanRead(null), true);
  assert.equal(proxyCanRead({ ready: true, used: 6, limit: 20 }), true);
  assert.equal(proxyCanRead({ ready: false, used: 0, limit: 20 }), false);
  assert.equal(proxyCanRead({ ready: true, used: 20, limit: 20 }), false);
  assert.equal(proxyCanRead({ used: 3, limit: 20 }), true);
});

test('used up or not ready expires when resetAt passes', () => {
  const resetAt = Date.UTC(2026, 11, 14, 8, 0);
  const usedUp = { ready: true, used: 20, limit: 20, resetAt };
  const notReady = { ready: false, used: 0, limit: 20, resetAt };
  assert.equal(proxyBlockKind(usedUp, resetAt - 1), 'limit');
  assert.equal(proxyBlockKind(notReady, resetAt - 1), 'not_ready');
  assert.equal(proxyCanRead(usedUp, resetAt - 1), false);
  assert.equal(proxyCanRead(usedUp, resetAt), true);
  assert.equal(proxyCanRead(notReady, resetAt + 1), true);
  assert.equal(proxyBlockKind(usedUp, resetAt), null);
  assert.equal(currentUsage(usedUp, resetAt), null);
  assert.equal(currentUsage(usedUp, resetAt - 1), usedUp);
});

test('kept usage is dropped when its day ends (a timer at resetAt, cleared on change)', () => {
  const now = Date.UTC(2026, 11, 14, 1, 0);
  const usage = { ready: true, used: 20, limit: 20, resetAt: now + 5000 };
  let state = usage;
  const setUsage = f => { state = f(state); };
  const timers = [];
  const cleared = [];
  const clock = { now, setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimer: id => cleared.push(id) };
  const cleanup = expireUsageAtReset(usage, setUsage, clock);
  assert.equal(timers[0].ms, 5000);
  assert.equal(state, usage);
  timers[0].fn();
  assert.equal(state, null);
  cleanup();
  assert.deepEqual(cleared, [1]);
  // a usage replaced meanwhile is kept
  const newer = { ...usage, used: 0 };
  state = newer;
  timers[0].fn();
  assert.equal(state, newer);
  // already past: dropped at once, no timer
  const over = { ...usage, resetAt: now - 1 };
  state = over;
  assert.equal(expireUsageAtReset(over, setUsage, clock), undefined);
  assert.equal(state, null);
  assert.equal(timers.length, 1);
  // no usage or no reset time: nothing
  assert.equal(expireUsageAtReset(null, setUsage, clock), undefined);
  assert.equal(expireUsageAtReset({ used: 1 }, setUsage, clock), undefined);
  assert.equal(timers.length, 1);
});

test('a pasted tab key still wins over the registered key (signed in stays on the own route)', () => {
  assert.equal(chooseAIRoute({ aiMode: 'gemini', apiKey: 'x', signedIn: true }), 'own');
});

// (2026-12-15, ch.80 final fixes) a registered key the server no longer uses is dropped from the kept usage
test('usageAfterAsk: the numbers merged; the registered key kept only while answers come via own', () => {
  const kept = { ready: true, used: 3, limit: 20, resetAt: 9, ownKey: { last4: 'a1B2' } };
  const usage = { used: 4, limit: 20, resetAt: 9 };
  assert.deepEqual(usageAfterAsk(kept, usage, 'own'), { ...kept, used: 4 });
  assert.deepEqual(usageAfterAsk(kept, usage, 'owner'), { ...kept, used: 4, ownKey: null });
  assert.deepEqual(usageAfterAsk(kept, usage, undefined), { ...kept, used: 4 }, 'no via (a bad request, the network): nothing known');
  assert.deepEqual(usageAfterAsk(null, usage, 'owner'), { ...usage, ownKey: null });
  assert.equal(proxyBlockKind(usageAfterAsk({ ...kept, used: 20 }, { used: 20, limit: 20, resetAt: Date.now() + 1e6 }, 'owner')), 'limit');
});

test('ownKeyOutcome: the server\'s reason, or missing when a kept registered key was not used', () => {
  assert.equal(ownKeyOutcome({ ok: true, via: 'owner', ownKey: 'limit' }, true), 'limit');
  assert.equal(ownKeyOutcome({ ok: false, via: 'owner', ownKey: 'invalid' }, false), 'invalid');
  assert.equal(ownKeyOutcome({ ok: true, via: 'owner' }, true), 'missing');
  assert.equal(ownKeyOutcome({ ok: false, code: 'ai_busy', via: 'owner' }, true), 'missing');
  assert.equal(ownKeyOutcome({ ok: true, via: 'owner' }, false), null);
  assert.equal(ownKeyOutcome({ ok: true, via: 'own' }, true), null);
  assert.equal(ownKeyOutcome({ ok: false, code: 'bad_request' }, true), null);
  assert.equal(ownKeyOutcome(null, true), null);
});

test('the kept usage asks again when its day ends on the timer (not when it is already stale: no loop on a wrong clock)', () => {
  const now = Date.UTC(2026, 11, 14, 1, 0);
  const usage = { ready: true, used: 20, limit: 20, resetAt: now + 5000 };
  let state = usage, asked = 0;
  const setUsage = f => { state = f(state); };
  const timers = [];
  const clock = { now, setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }, clearTimer: () => {}, onExpire: () => asked++ };
  expireUsageAtReset(usage, setUsage, clock);
  assert.equal(asked, 0);
  timers[0].fn();
  assert.equal(state, null);
  assert.equal(asked, 1);
  state = { ...usage, resetAt: now - 1 };
  expireUsageAtReset(state, setUsage, clock);
  assert.equal(state, null);
  assert.equal(asked, 1);
});
