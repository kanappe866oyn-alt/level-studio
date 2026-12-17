// (2026-12-14, ch.79) The AI proxy (functions/_lib/aiProxy.js) called directly with Request objects and a fake Google.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { build } from './helpers/buildReadable.mjs';
import { createTestDB } from './helpers/d1Stub.mjs';
import { upsertUser, createSession } from '../functions/_lib/session.js';
import { handleAsk, handleUsage, AI_LIMITS } from '../functions/_lib/aiProxy.js';
import { pacificDay, nextResetAt } from '../functions/_lib/aiUsage.js';
import { saveKey } from '../functions/_lib/userKeys.js';
import { base64Url } from '../functions/_lib/crypto.js';
import { cleanScene, cleanRationale } from '../functions/_lib/reviewClean.js';
import { blueprintFromPack, editFromPack, reviewFromPack, PACK_SCHEMAS } from '../src/diorama/aiPromptPack.js';
import { generationThinking } from '../src/core/generationThinking.js';

const SITE = 'https://level-studio.pages.dev';
const NOW = Date.UTC(2026, 11, 14, 20, 0, 0);
const DAY = pacificDay(NOW);
const M35 = 'gemini-3.5-flash-lite';
const M31 = 'gemini-3.1-flash-lite';
const ANSWER = '{"mode":"fps"}';

async function setup() {
  const db = createTestDB();
  const user = await upsertUser(db, { sub: 's1', email: 's1@example.com' }, NOW);
  const web = await createSession(db, user.id, 'web', NOW);
  const desktop = await createSession(db, user.id, 'desktop', NOW);
  return { db, user, env: { DB: db, GEMINI_PROXY_KEY: 'test-key' }, cookie: `__Host-ls_session=${web.token}`, bearer: `Bearer ${desktop.token}` };
}

const req = (body, { cookie, bearer, origin = SITE, method = 'POST', path: p = '/api/ai/ask' } = {}) => {
  const headers = {};
  if (cookie) headers.cookie = cookie;
  if (bearer) headers.authorization = bearer;
  if (origin && method !== 'GET') headers.origin = origin;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return new Request(`${SITE}${p}`, { method, headers, body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)) });
};

const answer = (text = ANSWER) => ({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] });
const reply = (status, body = answer()) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** A fake Google: `script(model, callIndex)` returns a Response (or a Promise). Records every call. */
function fakeGoogle(script = () => reply(200)) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const model = /models\/([^:]+):generateContent$/.exec(url)?.[1];
    calls.push({ url, init, model, body: JSON.parse(init.body) });
    return script(model, calls.length - 1, init);
  };
  return { calls, fetchImpl };
}

const ask = (s, body, { google = fakeGoogle(), now = NOW, via = 'cookie', timeouts, origin } = {}) => handleAsk(
  { request: req(body, via === 'cookie' ? { cookie: s.cookie, origin } : { bearer: s.bearer, origin: null }), env: s.env },
  { now, fetchImpl: google.fetchImpl, ...(timeouts ? { timeouts } : {}) },
);

const userCount = (s, day = DAY) => s.db.raw.prepare('SELECT calls FROM ai_user_usage WHERE day = ? AND user_id = ?').get(day, s.user.id)?.calls ?? 0;
const modelCount = (s, model, day = DAY) => s.db.raw.prepare('SELECT calls FROM ai_model_usage WHERE day = ? AND model = ?').get(day, model)?.calls ?? 0;
const setUser = (s, calls, day = DAY) => s.db.raw.prepare('INSERT INTO ai_user_usage (day, user_id, calls) VALUES (?, ?, ?)').run(day, s.user.id, calls);
const setModel = (s, model, calls, day = DAY) => s.db.raw.prepare('INSERT INTO ai_model_usage (day, model, calls) VALUES (?, ?, ?)').run(day, model, calls);

const BLUEPRINT = { kind: 'blueprint', text: '城のある町', mode: 'fps' };
const SCENE = JSON.stringify([{ id: 'a1', name: '床', type: 'box', pos: [0, 0, 0], size: [10, 1, 10] }]);
const RATIONALE = { intent: '撃ち合いの広場', notes: ['左右対称'] };
const REVIEW = { kind: 'review', mode: 'combat', rationale: RATIONALE, scene: SCENE };

// the proxy logs kind/model/status on Google failures; kept out of the test output
const quietWarn = console.warn;
test.before(() => { console.warn = () => {}; });
test.after(() => { console.warn = quietWarn; });

async function expectError(res, status, code) {
  assert.equal(res.status, status);
  const body = await res.json();
  assert.equal(body.error, code);
  return body;
}

test('signed out 401', async () => {
  const s = await setup();
  const google = fakeGoogle();
  const res = await handleAsk({ request: req(BLUEPRINT), env: s.env }, { now: NOW, fetchImpl: google.fetchImpl });
  const body = await expectError(res, 401, 'signed_out');
  assert.equal(body.usage, undefined);
  assert.equal(google.calls.length, 0);
});

test('cookie from another site 403', async () => {
  const s = await setup();
  const google = fakeGoogle();
  await expectError(await ask(s, BLUEPRINT, { google, origin: 'https://evil.example' }), 403, 'bad_origin');
  assert.equal(google.calls.length, 0);
  assert.equal(userCount(s), 0);
});

test('bearer needs no origin', async () => {
  const s = await setup();
  const res = await ask(s, BLUEPRINT, { via: 'bearer' });
  assert.equal(res.status, 200);
});

test('no key → 503 not_ready and Google not called', async () => {
  const s = await setup();
  delete s.env.GEMINI_PROXY_KEY;
  const google = fakeGoogle();
  const body = await expectError(await ask(s, BLUEPRINT, { google }), 503, 'not_ready');
  assert.deepEqual(body.usage, { used: 0, limit: AI_LIMITS.perUser, resetAt: nextResetAt(NOW) });
  assert.equal(google.calls.length, 0);
  assert.equal(userCount(s), 0);
});

test('bad kind / bad mode / missing text → 400', async () => {
  const s = await setup();
  const google = fakeGoogle();
  const bad = [
    { kind: 'chat', text: 'x' },
    { text: 'x', mode: 'fps' },
    { kind: 'blueprint', text: 'x', mode: 'battle' },
    { kind: 'blueprint', text: 'x' },
    { kind: 'blueprint', mode: 'fps' },
    { kind: 'blueprint', text: '', mode: 'fps' },
    { kind: 'blueprint', text: 5, mode: 'fps' },
    { kind: 'edit' },
    { kind: 'edit', text: 'x', selected: 3 },
    { kind: 'edit', text: 'x', unitHint: {} },
    { kind: 'review', mode: 'fps', rationale: RATIONALE, scene: SCENE },
    { kind: 'review', mode: 'combat', rationale: 'text', scene: SCENE },
    { kind: 'review', mode: 'combat', rationale: RATIONALE, scene: '{"not":"array"}' },
    { kind: 'review', mode: 'combat', rationale: RATIONALE, scene: 'not json' },
    { kind: 'review', mode: 'combat', rationale: RATIONALE },
    [1, 2],
    null,
  ];
  for (const body of bad) {
    const res = await ask(s, body, { google });
    const out = await expectError(res, 400, 'bad_request');
    assert.equal(out.usage.used, 0, JSON.stringify(body));
  }
  await expectError(await ask(s, '{broken', { google }), 400, 'bad_request');
  assert.equal(google.calls.length, 0);
  assert.equal(userCount(s), 0);
});

test('caps count characters', async () => {
  const s = await setup();
  const google = fakeGoogle();
  assert.equal((await ask(s, { kind: 'blueprint', text: '🏯'.repeat(1000), mode: 'auto' }, { google })).status, 200);
  await expectError(await ask(s, { kind: 'blueprint', text: '🏯'.repeat(1001), mode: 'auto' }, { google }), 413, 'too_big');
  assert.equal((await ask(s, { kind: 'edit', text: '木'.repeat(80), selected: '広'.repeat(60), unitHint: '建'.repeat(40) }, { google })).status, 200);
  await expectError(await ask(s, { kind: 'edit', text: '木'.repeat(81) }, { google }), 413, 'too_big');
  await expectError(await ask(s, { kind: 'edit', text: 'x', selected: '広'.repeat(61) }, { google }), 413, 'too_big');
  await expectError(await ask(s, { kind: 'edit', text: 'x', unitHint: '建'.repeat(41) }, { google }), 413, 'too_big');
  // rationale (as JSON) + scene: 150,000 characters at most
  const pad = 150000 - JSON.stringify(RATIONALE).length - SCENE.length;
  const fits = { ...REVIEW, scene: SCENE + ' '.repeat(pad) };
  assert.equal((await ask(s, fits, { google })).status, 200);
  await expectError(await ask(s, { ...REVIEW, scene: SCENE + ' '.repeat(pad + 1) }, { google }), 413, 'too_big');
  // scene objects over 2000
  const many = JSON.stringify(Array.from({ length: 2001 }, () => ({})));
  await expectError(await ask(s, { ...REVIEW, scene: many }, { google }), 413, 'too_big');
  assert.equal(google.calls.length, 3);
});

test('content-length 600,001 → 413 before reading', async () => {
  const s = await setup();
  let read = false;
  const request = {
    url: `${SITE}/api/ai/ask`, method: 'POST',
    headers: new Headers({ cookie: s.cookie, origin: SITE, 'content-length': '600001' }),
    text: async () => { read = true; return '{}'; },
    json: async () => { read = true; return {}; },
  };
  const google = fakeGoogle();
  await expectError(await handleAsk({ request, env: s.env }, { now: NOW, fetchImpl: google.fetchImpl }), 413, 'too_big');
  assert.equal(read, false);
  // a body over the cap without a declared length is refused after reading
  const big = JSON.stringify({ kind: 'blueprint', text: 'x', mode: 'fps', pad: ' '.repeat(600001) });
  await expectError(await ask(s, big, { google }), 413, 'too_big');
  assert.equal(google.calls.length, 0);
});

test('blueprint call', async () => {
  const s = await setup();
  const google = fakeGoogle();
  const res = await ask(s, BLUEPRINT, { google });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), { text: ANSWER, model: M35, via: 'owner', usage: { used: 1, limit: AI_LIMITS.perUser, resetAt: nextResetAt(NOW) } });
  assert.equal(google.calls.length, 1);
  const [call] = google.calls;
  assert.equal(call.url, `https://generativelanguage.googleapis.com/v1beta/models/${M35}:generateContent`);
  assert.equal(call.init.method, 'POST');
  assert.equal(new Headers(call.init.headers).get('x-goog-api-key'), 'test-key');
  assert.ok(call.init.signal, 'the call carries an abort signal');
  assert.deepEqual(call.body.contents, [{ role: 'user', parts: [{ text: blueprintFromPack(BLUEPRINT.text, 'fps') }] }]);
  assert.deepEqual(call.body.generationConfig, { temperature: 0.3, maxOutputTokens: 2048, responseMimeType: 'application/json', responseSchema: PACK_SCHEMAS.blueprint });
  assert.equal(modelCount(s, M35), 1);
});

test('blueprint auto mode and edit call', async () => {
  const s = await setup();
  const google = fakeGoogle();
  await ask(s, { kind: 'blueprint', text: '森', mode: 'auto' }, { google });
  assert.equal(google.calls[0].body.contents[0].parts[0].text, blueprintFromPack('森', 'auto'));
  await ask(s, { kind: 'edit', text: '木を増やす', selected: '広場', unitHint: 'area' }, { google });
  assert.equal(google.calls[1].body.contents[0].parts[0].text, editFromPack('木を増やす', { selected: '広場', unitHint: 'area' }));
  assert.deepEqual(google.calls[1].body.generationConfig.responseSchema, PACK_SCHEMAS.edit);
  await ask(s, { kind: 'edit', text: '消す' }, { google });
  assert.equal(google.calls[2].body.contents[0].parts[0].text, editFromPack('消す', { selected: '', unitHint: '' }));
});

test('review call', async () => {
  const s = await setup();
  const google = fakeGoogle();
  const res = await ask(s, REVIEW, { google });
  assert.equal(res.status, 200);
  const prompt = reviewFromPack({ mode: 'combat', rationaleJson: cleanRationale(RATIONALE).json, sceneJson: cleanScene(SCENE).json });
  assert.equal(google.calls[0].body.contents[0].parts[0].text, prompt);
  assert.deepEqual(google.calls[0].body.generationConfig, { ...generationThinking(M35), temperature: 0.2, responseMimeType: 'application/json', responseSchema: PACK_SCHEMAS.review });
});

test('perUser (10 since 2026-12-17) then user_limit', async () => {
  assert.equal(AI_LIMITS.perUser, 10);
  const s = await setup();
  const google = fakeGoogle();
  for (let i = 1; i <= AI_LIMITS.perUser; i++) {
    const res = await ask(s, BLUEPRINT, { google });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).usage.used, i);
  }
  const body = await expectError(await ask(s, BLUEPRINT, { google }), 429, 'user_limit');
  assert.deepEqual(body.usage, { used: AI_LIMITS.perUser, limit: AI_LIMITS.perUser, resetAt: nextResetAt(NOW) });
  assert.equal(google.calls.length, AI_LIMITS.perUser);
});

test('parallel asks stay within the limit', async () => {
  const s = await setup();
  setUser(s, AI_LIMITS.perUser - 2);
  const google = fakeGoogle();
  const results = await Promise.all(Array.from({ length: 5 }, () => ask(s, BLUEPRINT, { google })));
  assert.equal(results.filter(r => r.status === 200).length, 2);
  assert.equal(results.filter(r => r.status === 429).length, 3);
  assert.equal(google.calls.length, 2);
  assert.equal(userCount(s), AI_LIMITS.perUser);
});

test('3.5 refuses → 3.1 answers', async () => {
  for (const status of [429, 503]) {
    const s = await setup();
    const google = fakeGoogle(model => (model === M35 ? reply(status, { error: { code: status } }) : reply(200)));
    const res = await ask(s, BLUEPRINT, { google });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.model, M31);
    assert.equal(body.usage.used, 1);
    assert.deepEqual(google.calls.map(c => c.model), [M35, M31]);
    assert.equal(modelCount(s, M35), 0);
    assert.equal(modelCount(s, M31), 1);
    assert.equal(userCount(s), 1);
  }
});

test('both refuse (429/503) → 502 ai_busy', async () => {
  const s = await setup();
  const google = fakeGoogle(model => reply(model === M35 ? 429 : 503, { error: {} }));
  const body = await expectError(await ask(s, BLUEPRINT, { google }), 502, 'ai_busy');
  assert.equal(body.usage.used, 0);
  assert.equal(google.calls.length, 2);
  assert.equal(userCount(s), 0);
  assert.equal(modelCount(s, M35), 0);
  assert.equal(modelCount(s, M31), 0);
});

test('3.5 full (450) → 3.1', async () => {
  const s = await setup();
  setModel(s, M35, 450);
  const google = fakeGoogle();
  const res = await ask(s, BLUEPRINT, { google });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).model, M31);
  assert.deepEqual(google.calls.map(c => c.model), [M31]);
  assert.equal(modelCount(s, M35), 450);
  assert.equal(modelCount(s, M31), 1);
});

test('both full → 429 site_limit', async () => {
  const s = await setup();
  setUser(s, 5);
  setModel(s, M35, 450);
  setModel(s, M31, 450);
  const google = fakeGoogle();
  const body = await expectError(await ask(s, BLUEPRINT, { google }), 429, 'site_limit');
  assert.equal(body.usage.used, 5);
  assert.equal(google.calls.length, 0);
  assert.equal(userCount(s), 5);
});

test('3.5 refuses, 3.1 full → ai_busy, user count back', async () => {
  const s = await setup();
  setModel(s, M31, 450);
  const google = fakeGoogle(() => reply(429, {}));
  const body = await expectError(await ask(s, BLUEPRINT, { google }), 502, 'ai_busy');
  assert.equal(body.usage.used, 0);
  assert.equal(userCount(s), 0);
  assert.equal(modelCount(s, M35), 0);
});

const neverAnswers = () => fakeGoogle((model, n, init) => new Promise((resolve, reject) => {
  init.signal.addEventListener('abort', () => reject(new DOMException('The operation was aborted.', 'AbortError')));
}));

test('timeout not refunded', async () => {
  const s = await setup();
  const google = neverAnswers();
  const body = await expectError(await ask(s, BLUEPRINT, { google, timeouts: { blueprint: 50, edit: 50, review: 50 } }), 504, 'ai_timeout');
  assert.equal(body.usage.used, 1);
  assert.equal(google.calls.length, 1);
  assert.equal(userCount(s), 1);
  assert.equal(modelCount(s, M35), 1);
});

test('timeout covers both models', async () => {
  const s = await setup();
  // 3.5 refuses only after most of the time is gone; 3.1 then gets just what is left
  const google = fakeGoogle((model, n, init) => (model === M35
    ? new Promise(resolve => setTimeout(() => resolve(reply(503, {})), 60))
    : new Promise((resolve, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError'))))));
  const started = Date.now();
  await expectError(await ask(s, BLUEPRINT, { google, timeouts: { blueprint: 100, edit: 100, review: 100 } }), 504, 'ai_timeout');
  assert.ok(Date.now() - started < 400, 'one deadline for the whole call');
  assert.equal(userCount(s), 1);
  assert.equal(modelCount(s, M35), 0);
  assert.equal(modelCount(s, M31), 1);
});

test('400 not refunded', async () => {
  const s = await setup();
  const google = fakeGoogle(() => reply(400, { error: { message: 'bad' } }));
  const body = await expectError(await ask(s, BLUEPRINT, { google }), 502, 'ai_failed');
  assert.equal(body.usage.used, 1);
  assert.equal(google.calls.length, 1);
  assert.equal(userCount(s), 1);
  assert.equal(modelCount(s, M35), 1);
});

test('empty answer', async () => {
  const empties = [
    {},
    { candidates: [] },
    { candidates: [{ finishReason: 'SAFETY' }] },
    { candidates: [{ content: { parts: [] }, finishReason: 'STOP' }] },
    { candidates: [{ content: { parts: [{ text: '{"mode":' }] }, finishReason: 'MAX_TOKENS' }] },
  ];
  for (const answerBody of empties) {
    const s = await setup();
    const google = fakeGoogle(() => reply(200, answerBody));
    const body = await expectError(await ask(s, BLUEPRINT, { google }), 502, 'ai_failed');
    assert.equal(body.usage.used, 1, JSON.stringify(answerBody));
    assert.equal(google.calls.length, 1);
  }
  const s = await setup();
  await expectError(await ask(s, BLUEPRINT, { google: fakeGoogle(() => new Response('not json', { status: 200 })) }), 502, 'ai_failed');
  await expectError(await ask(s, BLUEPRINT, { google: fakeGoogle(() => { throw new TypeError('network'); }) }), 502, 'ai_failed');
  assert.equal(userCount(s), 2);
});

test('refund uses the start day', async () => {
  const s = await setup();
  const midnight = nextResetAt(NOW);
  const now = midnight - 1;
  const startDay = pacificDay(now);
  const nextDay = pacificDay(midnight);
  assert.notEqual(startDay, nextDay);
  setUser(s, 3, startDay);
  const google = fakeGoogle(() => reply(429, {}));
  const body = await expectError(await ask(s, BLUEPRINT, { google, now }), 502, 'ai_busy');
  assert.equal(body.usage.used, 3);
  assert.equal(body.usage.resetAt, midnight);
  assert.equal(userCount(s, startDay), 3);
  assert.equal(modelCount(s, M35, startDay), 0);
  assert.equal(modelCount(s, M31, startDay), 0);
  assert.equal(s.db.raw.prepare('SELECT COUNT(*) AS n FROM ai_user_usage WHERE day = ?').get(nextDay).n, 0);
  assert.equal(s.db.raw.prepare('SELECT COUNT(*) AS n FROM ai_model_usage WHERE day = ?').get(nextDay).n, 0);
});

test('old rows dropped on ask', async () => {
  const s = await setup();
  const old = pacificDay(NOW - 40 * 86400000);
  const recent = pacificDay(NOW - 5 * 86400000);
  setUser(s, 7, old);
  setModel(s, M35, 9, old);
  setUser(s, 2, recent);
  assert.equal((await ask(s, BLUEPRINT)).status, 200);
  assert.equal(userCount(s, old), 0);
  assert.equal(modelCount(s, M35, old), 0);
  assert.equal(userCount(s, recent), 2);
});

test('old rows dropped on usage too', async () => {
  const s = await setup();
  const old = pacificDay(NOW - 40 * 86400000);
  const recent = pacificDay(NOW - 5 * 86400000);
  setUser(s, 7, old);
  setModel(s, M35, 9, old);
  setUser(s, 2, recent);
  const res = await handleUsage({ request: req(undefined, { method: 'GET', path: '/api/ai/usage', cookie: s.cookie }), env: s.env }, { now: NOW });
  assert.equal(res.status, 200);
  assert.equal(userCount(s, old), 0);
  assert.equal(modelCount(s, M35, old), 0);
  assert.equal(userCount(s, recent), 2);
});

test('caps: a text far over the cap is refused, ASCII within it accepted', async () => {
  const s = await setup();
  const google = fakeGoogle();
  assert.equal((await ask(s, { kind: 'blueprint', text: 'a'.repeat(1000), mode: 'auto' }, { google })).status, 200);
  await expectError(await ask(s, { kind: 'blueprint', text: 'a'.repeat(1001), mode: 'auto' }, { google }), 413, 'too_big');
  await expectError(await ask(s, { kind: 'blueprint', text: 'a'.repeat(200000), mode: 'auto' }, { google }), 413, 'too_big');
  await expectError(await ask(s, { ...REVIEW, scene: SCENE + ' '.repeat(400000) }, { google }), 413, 'too_big');
  assert.equal(google.calls.length, 1);
});

test('nothing private in the console', async () => {
  const MARK = 'PRIVATE-MARKER-7f3a';
  const seen = [];
  const names = ['log', 'info', 'warn', 'error', 'debug'];
  const saved = Object.fromEntries(names.map(n => [n, console[n]]));
  for (const n of names) console[n] = (...args) => { seen.push(args); };
  try {
    const s = await setup();
    const marked = { kind: 'blueprint', text: `城 ${MARK}`, mode: 'fps' };
    const markedReview = { ...REVIEW, rationale: { intent: MARK }, scene: JSON.stringify([{ id: 'a', name: MARK }]) };
    const markedAnswer = answer(`{"title":"${MARK}"}`);
    await ask(s, marked, { google: fakeGoogle(() => reply(200, markedAnswer)) });
    await ask(s, markedReview, { google: fakeGoogle(() => reply(200, markedAnswer)) });
    await ask(s, marked, { google: fakeGoogle(() => reply(429, { error: { message: MARK } })) });
    await ask(s, marked, { google: fakeGoogle(() => reply(400, { error: { message: MARK } })) });
    await ask(s, marked, { google: fakeGoogle(() => reply(200, { candidates: [{ finishReason: 'SAFETY' }], note: MARK })) });
    await ask(s, marked, { google: neverAnswers(), timeouts: { blueprint: 20, edit: 20, review: 20 } });
    await ask(s, marked, { google: fakeGoogle(() => { throw new Error(MARK); }) });
  } finally {
    Object.assign(console, saved);
  }
  assert.ok(seen.length > 0, 'failures are logged (kind, model, status)');
  const flat = seen.flat().map(a => (a instanceof Error ? `${a.message} ${a.stack}` : typeof a === 'string' ? a : JSON.stringify(a) ?? String(a))).join('\n');
  assert.ok(!flat.includes(MARK), 'no request or answer content in the console');
  assert.ok(!flat.includes('test-key'), 'never the key');
});

test('usage endpoint', async () => {
  const s = await setup();
  const get = (who = {}) => handleUsage({ request: req(undefined, { method: 'GET', path: '/api/ai/usage', ...who }), env: s.env }, { now: NOW });
  await expectError(await get(), 401, 'signed_out');
  setUser(s, 4);
  const res = await get({ cookie: s.cookie });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await res.json(), { ready: true, used: 4, limit: AI_LIMITS.perUser, resetAt: nextResetAt(NOW), ownKey: null });
  assert.equal((await (await get({ bearer: s.bearer })).json()).used, 4);
  delete s.env.GEMINI_PROXY_KEY;
  assert.equal((await (await get({ cookie: s.cookie })).json()).ready, false);
});

test('functions bundle stays small', async () => {
  const entry = path.join(import.meta.dirname, '..', 'functions', 'api', 'ai', 'ask.js');
  const out = await build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', platform: 'neutral', minify: true, logLevel: 'silent' });
  const size = out.outputFiles[0].contents.length;
  assert.ok(size < 200 * 1024, `bundle is ${size} bytes`);
});

// (2026-12-15, ch.80) The person's registered Gemini key is tried first and not counted; the owner key is the fallback.
const SECRET = base64Url(new Uint8Array(32).fill(9));
const OWN = 'AIzaOwnRegisteredKey-1234567890abcd';
const isOwn = init => new Headers(init.headers).get('x-goog-api-key') === OWN;

async function setupOwn({ secret = SECRET } = {}) {
  const s = await setup();
  s.env.USER_KEY_SECRET = secret;
  await saveKey(s.db, SECRET, s.user.id, OWN, NOW);
  return s;
}

const noCounts = s => {
  assert.equal(userCount(s), 0);
  assert.equal(modelCount(s, M35), 0);
  assert.equal(modelCount(s, M31), 0);
};

test('registered key answers → via own, not counted', async () => {
  const s = await setupOwn();
  const google = fakeGoogle();
  const res = await ask(s, BLUEPRINT, { google });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { text: ANSWER, model: M35, via: 'own', usage: { used: 0, limit: AI_LIMITS.perUser, resetAt: nextResetAt(NOW) } });
  assert.equal(google.calls.length, 1);
  assert.equal(new Headers(google.calls[0].init.headers).get('x-goog-api-key'), OWN);
  noCounts(s);
});

test('registered key: 3.5 refuses → 3.1 answers, still own and not counted', async () => {
  const s = await setupOwn();
  const google = fakeGoogle(model => (model === M35 ? reply(429, {}) : reply(200)));
  const res = await ask(s, BLUEPRINT, { google });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.via, 'own');
  assert.equal(body.model, M31);
  assert.equal(body.ownKey, undefined);
  assert.ok(google.calls.every(c => isOwn(c.init)));
  noCounts(s);
});

test('registered key refused on both → owner key, ownKey limit', async () => {
  const s = await setupOwn();
  const google = fakeGoogle((model, n, init) => (isOwn(init) ? reply(model === M35 ? 429 : 503, {}) : reply(200)));
  const res = await ask(s, BLUEPRINT, { google });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.via, 'owner');
  assert.equal(body.ownKey, 'limit');
  assert.equal(body.model, M35);
  assert.equal(body.usage.used, 1);
  assert.deepEqual(google.calls.map(c => [c.model, isOwn(c.init)]), [[M35, true], [M31, true], [M35, false]]);
  assert.equal(new Headers(google.calls[2].init.headers).get('x-goog-api-key'), 'test-key');
  assert.equal(userCount(s), 1);
  assert.equal(modelCount(s, M35), 1);
});

test('registered key rejected (400/401/403) → owner key, ownKey invalid', async () => {
  for (const status of [400, 401, 403]) {
    const s = await setupOwn();
    const google = fakeGoogle((model, n, init) => (isOwn(init) ? reply(status, { error: {} }) : reply(200)));
    const res = await ask(s, BLUEPRINT, { google });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.via, 'owner');
    assert.equal(body.ownKey, 'invalid');
    assert.deepEqual(google.calls.map(c => isOwn(c.init)), [true, false]);
    assert.equal(userCount(s), 1);
  }
});

test('secret changed → invalid without calling Google with the registered key', async () => {
  const s = await setupOwn({ secret: base64Url(new Uint8Array(32).fill(3)) });
  const google = fakeGoogle();
  const res = await ask(s, BLUEPRINT, { google });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.via, 'owner');
  assert.equal(body.ownKey, 'invalid');
  assert.equal(google.calls.length, 1);
  assert.equal(isOwn(google.calls[0].init), false);
});

test('registered key timeout → 504, owner key not called, nothing counted', async () => {
  const s = await setupOwn();
  const google = neverAnswers();
  const body = await expectError(await ask(s, BLUEPRINT, { google, timeouts: { blueprint: 50, edit: 50, review: 50 } }), 504, 'ai_timeout');
  assert.equal(body.usage.used, 0);
  assert.equal(google.calls.length, 1);
  assert.ok(isOwn(google.calls[0].init));
  noCounts(s);
});

test('registered key 500 or empty answer → 502 ai_failed, owner key not called', async () => {
  for (const script of [() => reply(500, {}), () => reply(200, { candidates: [{ finishReason: 'SAFETY' }] })]) {
    const s = await setupOwn();
    const google = fakeGoogle(script);
    const body = await expectError(await ask(s, BLUEPRINT, { google }), 502, 'ai_failed');
    assert.equal(body.usage.used, 0);
    assert.equal(google.calls.length, 1);
    assert.ok(isOwn(google.calls[0].init));
    noCounts(s);
  }
});

test('registered key works without GEMINI_PROXY_KEY; only the fallback is not_ready', async () => {
  const s = await setupOwn();
  delete s.env.GEMINI_PROXY_KEY;
  const ok = await ask(s, BLUEPRINT);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).via, 'own');
  const google = fakeGoogle(() => reply(429, {}));
  const body = await expectError(await ask(s, BLUEPRINT, { google }), 503, 'not_ready');
  assert.equal(body.ownKey, 'limit');
  assert.equal(google.calls.length, 2);
  noCounts(s);
});

test('owner errors carry ownKey', async () => {
  const s = await setupOwn();
  setUser(s, AI_LIMITS.perUser);
  const google = fakeGoogle((model, n, init) => (isOwn(init) ? reply(403, {}) : reply(200)));
  const body = await expectError(await ask(s, BLUEPRINT, { google }), 429, 'user_limit');
  assert.equal(body.ownKey, 'invalid');
});

test('no secret but a row exists → owner path, no ownKey', async () => {
  for (const secret of [undefined, 'short']) {
    const s = await setupOwn({ secret });
    if (secret === undefined) delete s.env.USER_KEY_SECRET;
    const google = fakeGoogle();
    const res = await ask(s, BLUEPRINT, { google });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.via, 'owner');
    assert.equal('ownKey' in body, false);
    assert.equal(google.calls.length, 1);
    assert.equal(isOwn(google.calls[0].init), false);
  }
});

test('at the daily limit a working registered key still answers', async () => {
  const s = await setupOwn();
  setUser(s, AI_LIMITS.perUser);
  const res = await ask(s, BLUEPRINT);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.via, 'own');
  assert.equal(body.usage.used, AI_LIMITS.perUser);
  assert.equal(userCount(s), AI_LIMITS.perUser);
});

test('usage shows the registered key by last4 only', async () => {
  const s = await setup();
  const get = () => handleUsage({ request: req(undefined, { method: 'GET', path: '/api/ai/usage', cookie: s.cookie }), env: s.env }, { now: NOW });
  assert.equal((await (await get()).json()).ownKey, null);
  s.env.USER_KEY_SECRET = SECRET;
  await saveKey(s.db, SECRET, s.user.id, OWN, NOW);
  const text = await (await get()).text();
  assert.deepEqual(JSON.parse(text).ownKey, { last4: OWN.slice(-4) });
  assert.ok(!text.includes(OWN));
});

test('usage shows ownKey only when the registered key would be used', async () => {
  const cases = [
    [undefined, null],
    ['short', null],
    [base64Url(new Uint8Array(32).fill(3)), null],
    [SECRET, { last4: OWN.slice(-4) }],
  ];
  for (const [secret, expected] of cases) {
    const s = await setup();
    await saveKey(s.db, SECRET, s.user.id, OWN, NOW);
    if (secret !== undefined) s.env.USER_KEY_SECRET = secret;
    const text = await (await handleUsage({ request: req(undefined, { method: 'GET', path: '/api/ai/usage', cookie: s.cookie }), env: s.env }, { now: NOW })).text();
    assert.deepEqual(JSON.parse(text).ownKey, expected, String(secret));
    assert.ok(!text.includes(OWN));
  }
});

test('registered key never in the console or a response', async () => {
  const seen = [];
  const names = ['log', 'info', 'warn', 'error', 'debug'];
  const saved = Object.fromEntries(names.map(n => [n, console[n]]));
  for (const n of names) console[n] = (...args) => { seen.push(args); };
  const bodies = [];
  try {
    const scripts = [() => reply(200), () => reply(429, {}), () => reply(400, {}), () => reply(500, {}), () => { throw new Error('x'); }];
    for (const script of scripts) {
      const s = await setupOwn();
      bodies.push(await (await ask(s, BLUEPRINT, { google: fakeGoogle(script) })).text());
    }
  } finally {
    Object.assign(console, saved);
  }
  const flat = seen.flat().map(a => (typeof a === 'string' ? a : JSON.stringify(a) ?? String(a))).join('\n');
  assert.ok(!flat.includes(OWN));
  assert.ok(bodies.every(b => !b.includes(OWN)));
});

// (2026-12-15, ch.80 final fixes) errors say which key's path they came from, so the page can drop a stale registered key
test('errors carry via: own after the registered key failed, owner on the owner path, none before any key', async () => {
  let s = await setupOwn();
  let body = await expectError(await ask(s, BLUEPRINT, { google: neverAnswers(), timeouts: { blueprint: 50, edit: 50, review: 50 } }), 504, 'ai_timeout');
  assert.equal(body.via, 'own');
  s = await setupOwn();
  body = await expectError(await ask(s, BLUEPRINT, { google: fakeGoogle(() => reply(500, {})) }), 502, 'ai_failed');
  assert.equal(body.via, 'own');
  s = await setupOwn();
  setUser(s, AI_LIMITS.perUser);
  body = await expectError(await ask(s, BLUEPRINT, { google: fakeGoogle((model, n, init) => (isOwn(init) ? reply(403, {}) : reply(200))) }), 429, 'user_limit');
  assert.equal(body.via, 'owner');
  assert.equal(body.ownKey, 'invalid');
  s = await setup();
  setUser(s, AI_LIMITS.perUser);
  body = await expectError(await ask(s, BLUEPRINT), 429, 'user_limit');
  assert.equal(body.via, 'owner');
  assert.equal('ownKey' in body, false);
  body = await expectError(await ask(s, { kind: 'nope' }), 400, 'bad_request');
  assert.equal('via' in body, false);
});

// (2026-12-15, ch.80 final fixes) the 0004 migration not applied yet (no user_keys table) while the secret is set:
// the owner path as before, never a 500, and only a short fixed line in the console
test('no user_keys table with the secret set → ask and usage take the owner path', async () => {
  const s = await setup();
  s.env.USER_KEY_SECRET = SECRET;
  s.db.raw.exec('DROP TABLE user_keys');
  const seen = [];
  const saved = console.warn;
  console.warn = (...args) => seen.push(args);
  try {
    const google = fakeGoogle();
    const res = await ask(s, BLUEPRINT, { google });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.via, 'owner');
    assert.equal('ownKey' in body, false);
    assert.equal(google.calls.length, 1);
    assert.equal(userCount(s), 1);
    const usage = await handleUsage({ request: req(undefined, { method: 'GET', path: '/api/ai/usage', cookie: s.cookie }), env: s.env }, { now: NOW });
    assert.equal(usage.status, 200);
    assert.equal((await usage.json()).ownKey, null);
  } finally {
    console.warn = saved;
  }
  assert.ok(seen.length >= 2);
  assert.ok(seen.every(args => args.length === 1 && args[0] === 'ai proxy: registered key lookup failed'), JSON.stringify(seen));
});
