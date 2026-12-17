// (2026-12-14, ch.79) Daily AI-proxy usage counting in D1. Each function is one statement (free plan: ~10 ms CPU).
// A reserve is a single upsert that only counts while below the limit, so parallel calls can never pass it.

/** The one place for the limits. UI text uses the `limit` the server sends, never a number of its own. */
export const AI_LIMITS = {
  perUser: 10,
  perModel: { 'gemini-3.5-flash-lite': 450, 'gemini-3.1-flash-lite': 450 },
  models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
  keepDays: 30,
};

const DAY_MS = 86400000;
const LA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });

/** The America/Los_Angeles date of a time (ms), as YYYY-MM-DD. */
export const pacificDay = now => LA.format(new Date(now));

/** ms of the next America/Los_Angeles midnight after `now`. */
export function nextResetAt(now) {
  const [y, m, d] = pacificDay(now).split('-').map(Number);
  const next = pacificDay(Date.UTC(y, m - 1, d + 1, 12));
  const base = Date.UTC(y, m - 1, d + 1);
  // LA is UTC-7 (summer) or UTC-8 (winter); the changeover happens at 2 am, never at midnight.
  for (const hours of [7, 8]) {
    const t = base + hours * 3600000;
    if (pacificDay(t) === next && pacificDay(t - 1) !== next) return t;
  }
  return base + 8 * 3600000;
}

const reserve = (db, table, key, name, day, limit) => db
  .prepare(`INSERT INTO ${table} (day, ${key}, calls) VALUES (?, ?, 1) ON CONFLICT(day, ${key}) DO UPDATE SET calls = calls + 1 WHERE calls < ? RETURNING calls`)
  .bind(day, name, limit).first().then(row => (row ? row.calls : null));
const release = (db, table, key, name, day) => db
  .prepare(`UPDATE ${table} SET calls = calls - 1 WHERE day = ? AND ${key} = ? AND calls > 0`)
  .bind(day, name).run().then(() => undefined);

/** New count for the user on `day`, or null when the limit is already reached (or the user no longer exists).
 *  (2026-12-15, ch.80) only while the user still exists, so a call running across an account delete leaves no row. */
export const reserveUser = (db, userId, day, limit) => db
  .prepare('INSERT INTO ai_user_usage (day, user_id, calls) SELECT ?, ?, 1 WHERE EXISTS (SELECT 1 FROM users WHERE id = ?) ON CONFLICT(day, user_id) DO UPDATE SET calls = calls + 1 WHERE calls < ? RETURNING calls')
  .bind(day, userId, userId, limit).first().then(row => (row ? row.calls : null));
export const releaseUser = (db, userId, day) => release(db, 'ai_user_usage', 'user_id', userId, day);
/** New count for the model on `day`, or null when the limit is already reached. */
export const reserveModel = (db, model, day, limit) => reserve(db, 'ai_model_usage', 'model', model, day, limit);
export const releaseModel = (db, model, day) => release(db, 'ai_model_usage', 'model', model, day);

/** Calls the user has used on `day` (0 when none). */
export const userCalls = (db, userId, day) => db
  .prepare('SELECT calls FROM ai_user_usage WHERE day = ? AND user_id = ?').bind(day, userId).first()
  .then(row => (row ? row.calls : 0));

/** Deletes usage rows older than keepDays (both tables, one batch). */
export async function dropOld(db, now) {
  const cutoff = pacificDay(now - AI_LIMITS.keepDays * DAY_MS);
  await db.batch([
    db.prepare('DELETE FROM ai_user_usage WHERE day < ?').bind(cutoff),
    db.prepare('DELETE FROM ai_model_usage WHERE day < ?').bind(cutoff),
  ]);
}
