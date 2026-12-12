// (2026-12-12, ch.77) An in-memory stand-in for Cloudflare D1, built on node:sqlite, with every migration applied.
// Only the calls functions/ uses: prepare().bind().first()/run()/all() and batch().
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATIONS = path.join(import.meta.dirname, '..', '..', 'migrations');

function statement(raw, sql, args = []) {
  const prepared = () => raw.prepare(sql);
  return {
    bind: (...next) => statement(raw, sql, next),
    first: async () => prepared().get(...args) ?? null,
    all: async () => ({ results: prepared().all(...args) }),
    run: async () => ({ meta: { changes: Number(prepared().run(...args).changes) } }),
  };
}

export function createTestDB() {
  const raw = new DatabaseSync(':memory:');
  raw.exec('PRAGMA foreign_keys = ON');
  for (const file of fs.readdirSync(MIGRATIONS).filter(name => name.endsWith('.sql')).sort()) raw.exec(fs.readFileSync(path.join(MIGRATIONS, file), 'utf8'));
  return {
    prepare: sql => statement(raw, sql),
    batch: async statements => Promise.all(statements.map(s => s.run())),
    raw,
  };
}
