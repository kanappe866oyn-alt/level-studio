// (2026-12-14, ch.79) Daily AI usage counting in D1 (functions/_lib/aiUsage.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDB } from './helpers/d1Stub.mjs';
import { AI_LIMITS, pacificDay, nextResetAt, reserveUser, releaseUser, reserveModel, releaseModel, userCalls, dropOld } from '../functions/_lib/aiUsage.js';

const DAY = '2026-12-13';
// (ch.80) a user's count is only kept while the user exists: the tests' users u1 and u2
function createDB() {
  const db = createTestDB();
  for (const id of ['u1', 'u2']) db.raw.prepare("INSERT INTO users (id, google_sub, email, created_at, last_login_at) VALUES (?, ?, ?, 0, 0)").run(id, `sub-${id}`, `${id}@example.com`);
  return db;
}

test('day and reset in winter', () => {
  const now = Date.UTC(2026, 11, 14, 3, 0);
  assert.equal(pacificDay(now), '2026-12-13');
  assert.equal(nextResetAt(now), Date.UTC(2026, 11, 14, 8, 0));
});

test('day and reset in summer', () => {
  const now = Date.UTC(2026, 6, 1, 3, 0);
  assert.equal(pacificDay(now), '2026-06-30');
  assert.equal(nextResetAt(now), Date.UTC(2026, 6, 1, 7, 0));
});

test('DST change days', () => {
  for (const start of [Date.UTC(2026, 2, 8, 9, 0), Date.UTC(2026, 2, 8, 20, 0), Date.UTC(2026, 10, 1, 9, 0), Date.UTC(2026, 10, 1, 20, 0)]) {
    const reset = nextResetAt(start);
    assert.ok(reset > start && reset - start <= 25 * 3600000);
    assert.notEqual(pacificDay(reset), pacificDay(reset - 1));
  }
  assert.equal(nextResetAt(Date.UTC(2026, 2, 8, 12, 0)), Date.UTC(2026, 2, 9, 7, 0)); // 2026-03-08 noon UTC -> LA midnight in PDT
  assert.equal(nextResetAt(Date.UTC(2026, 10, 1, 12, 0)), Date.UTC(2026, 10, 2, 8, 0)); // 2026-11-01 -> PST
});

test('user limit', async () => {
  const db = createDB();
  for (let i = 1; i <= 20; i++) assert.equal(await reserveUser(db, 'u1', DAY, 20), i);
  assert.equal(await reserveUser(db, 'u1', DAY, 20), null);
  assert.equal(await userCalls(db, 'u1', DAY), 20);
  await releaseUser(db, 'u1', DAY);
  assert.equal(await reserveUser(db, 'u1', DAY, 20), 20);
  assert.equal(await userCalls(db, 'u2', DAY), 0);
});

test('parallel reserves never pass the limit', async () => {
  const db = createDB();
  const results = await Promise.all(Array.from({ length: 25 }, () => reserveUser(db, 'u1', DAY, 20)));
  assert.equal(results.filter(n => n !== null).length, 20);
  assert.equal(await userCalls(db, 'u1', DAY), 20);
});

test('release never goes below zero', async () => {
  const db = createDB();
  await releaseUser(db, 'u1', DAY);
  await releaseModel(db, 'gemini-3.5-flash-lite', DAY);
  assert.equal(await userCalls(db, 'u1', DAY), 0);
  await reserveUser(db, 'u1', DAY, 20);
  await releaseUser(db, 'u1', DAY);
  await releaseUser(db, 'u1', DAY);
  assert.equal(await userCalls(db, 'u1', DAY), 0);
  assert.equal(db.raw.prepare('SELECT COUNT(*) AS n FROM ai_model_usage').get().n, 0);
});

test('model counts are per model and per day', async () => {
  const db = createDB();
  const [a, b] = AI_LIMITS.models;
  assert.equal(await reserveModel(db, a, DAY, 2), 1);
  assert.equal(await reserveModel(db, a, DAY, 2), 2);
  assert.equal(await reserveModel(db, a, DAY, 2), null);
  assert.equal(await reserveModel(db, b, DAY, 2), 1);
  assert.equal(await reserveModel(db, a, '2026-12-14', 2), 1);
  await releaseModel(db, a, DAY);
  assert.equal(await reserveModel(db, a, DAY, 2), 2);
});

test('dropOld keeps 30 days', async () => {
  const db = createDB();
  const now = Date.UTC(2026, 11, 14, 12, 0);
  const ago = n => pacificDay(now - n * 86400000);
  for (const n of [31, 29, 0]) {
    await reserveUser(db, 'u1', ago(n), 20);
    await reserveModel(db, 'gemini-3.5-flash-lite', ago(n), 450);
  }
  await dropOld(db, now);
  for (const table of ['ai_user_usage', 'ai_model_usage']) {
    const days = db.raw.prepare(`SELECT day FROM ${table} ORDER BY day`).all().map(r => r.day);
    assert.deepEqual(days, [ago(29), ago(0)]);
  }
});

// (2026-12-15, ch.80 final fixes) an account deleted while its AI call was running leaves no usage row behind
test('no count is kept for a user that no longer exists', async () => {
  const db = createDB();
  assert.equal(await reserveUser(db, 'gone', DAY, 20), null);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS n FROM ai_user_usage WHERE user_id = 'gone'").get().n, 0);
  assert.equal(await reserveUser(db, 'u1', DAY, 20), 1);
  db.raw.prepare("DELETE FROM users WHERE id = 'u1'").run();
  db.raw.prepare("DELETE FROM ai_user_usage WHERE user_id = 'u1'").run();
  assert.equal(await reserveUser(db, 'u1', DAY, 20), null);
  assert.equal(await userCalls(db, 'u1', DAY), 0);
});
