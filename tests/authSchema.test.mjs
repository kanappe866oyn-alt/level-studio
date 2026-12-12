// (2026-12-12, ch.77) Sign-in tables in migrations/0001_auth.sql, run on an in-memory SQLite stand-in for D1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDB } from './helpers/d1Stub.mjs';

test('auth tables exist and cascade on user delete', async () => {
  const db = createTestDB();
  await db.prepare("INSERT INTO users (id, google_sub, email, created_at, last_login_at) VALUES ('u1','g1','a@example.com',1,1)").run();
  await db.prepare("INSERT INTO sessions (token_hash, user_id, kind, created_at, expires_at) VALUES ('h','u1','web',1,2)").run();
  await assert.rejects(db.prepare("INSERT INTO sessions (token_hash, user_id, kind, created_at, expires_at) VALUES ('h2','u1','phone',1,2)").run());
  await db.prepare("DELETE FROM users WHERE id='u1'").run();
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM sessions').first()).n, 0);
});

test('bind, first, all and run behave like D1', async () => {
  const db = createTestDB();
  const insert = db.prepare('INSERT INTO users (id, google_sub, email, created_at, last_login_at) VALUES (?, ?, ?, ?, ?)');
  assert.equal((await insert.bind('u1', 'g1', 'a@example.com', 1, 1).run()).meta.changes, 1);
  await insert.bind('u2', 'g2', 'b@example.com', 1, 1).run();
  assert.equal((await db.prepare('SELECT email FROM users WHERE id = ?').bind('u2').first()).email, 'b@example.com');
  assert.equal(await db.prepare('SELECT email FROM users WHERE id = ?').bind('none').first(), null);
  assert.equal((await db.prepare('SELECT id FROM users ORDER BY id').all()).results.length, 2);
});
