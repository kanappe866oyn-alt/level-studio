// (2026-12-22) Linked sign-ins (migrations/0007_user_logins.sql). A university account stops about three months after
// graduation, so while signed in the user may join a personal Google or Microsoft account to the SAME LEVEL STUDIO
// account, by their own action on my page only. Never by matching emails: Google and Microsoft with the same address
// stay separate accounts unless the user links them.
//
// Sign-in looks in user_logins first: a linked sub signs in as the main account (whose row is left as it is, so the
// school sub + .ac.jp email keep the school gallery working, and GALLERY_ADMINS still names the same users.id).
//
// When the personal account already is its own LEVEL STUDIO account:
//   - it has something saved (works, school gallery works or nickname, a Gemini key, linked sign-ins) → refused
//     ('taken'); accounts are never merged
//   - it has nothing saved → that empty account is removed and the sub is linked. The removal and the link are one
//     batch, each step guarded by "still nothing saved", so a work saved at the same moment is never lost (the link
//     then simply does not happen and reads as 'taken').
import { upsertUser } from './session.js';

export const PROVIDERS = ['google', 'microsoft'];
export const providerOf = sub => (typeof sub === 'string' && sub.startsWith('microsoft:') ? 'microsoft' : 'google');

const publicUser = row => ({ id: row.id, email: row.email, name: row.name, picture: row.picture });

/** Signs in with a verified profile: the linked account when the sub is linked, else the sub's own account. */
export async function signInUser(db, profile, now) {
  const linked = await db.prepare('SELECT u.id, u.email, u.name, u.picture FROM user_logins l JOIN users u ON u.id = l.user_id WHERE l.sub = ?').bind(profile.sub).first();
  if (!linked) return upsertUser(db, profile, now);
  await db.batch([
    db.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(now, linked.id),
    db.prepare('UPDATE user_logins SET email = ? WHERE sub = ?').bind(profile.email || '', profile.sub),
  ]);
  return publicUser(linked);
}

// "nothing saved" for user ?: five binds of the same id
const NOTHING_SAVED = ['stages', 'gallery_items', 'gallery_profiles', 'user_keys', 'user_logins']
  .map(table => `NOT EXISTS (SELECT 1 FROM ${table} WHERE user_id = ?)`).join(' AND ');
const guarded = id => [id, id, id, id, id];

/** True when the account has nothing the user saved (sessions, codes and counts do not count). */
export async function nothingSaved(db, userId) {
  const row = await db.prepare(`SELECT ${NOTHING_SAVED} AS empty`).bind(...guarded(userId)).first();
  return !!row?.empty;
}

/**
 * Joins a verified profile's sub to userId. Returns 'linked' (new or already this account's), 'main' (it is this
 * account's own main sign-in) or 'taken' (another account that has something saved, or linked to another account).
 */
export async function linkLogin(db, userId, profile, now) {
  const sub = profile.sub;
  const owner = await db.prepare('SELECT id FROM users WHERE google_sub = ?').bind(sub).first();
  if (owner?.id === userId) return 'main';
  const existing = await db.prepare('SELECT user_id FROM user_logins WHERE sub = ?').bind(sub).first();
  if (existing) return existing.user_id === userId ? 'linked' : 'taken';
  if (owner && !(await nothingSaved(db, owner.id))) return 'taken';
  const statements = [];
  if (owner) {
    const id = owner.id;
    // the empty account's leftovers first (explicitly, not by FK cascade), then its row; all only while still empty
    for (const table of ['sessions', 'desktop_codes', 'ai_user_usage', 'gallery_daily']) {
      statements.push(db.prepare(`DELETE FROM ${table} WHERE user_id = ? AND ${NOTHING_SAVED}`).bind(id, ...guarded(id)));
    }
    statements.push(db.prepare(`DELETE FROM users WHERE id = ? AND ${NOTHING_SAVED}`).bind(id, ...guarded(id)));
  }
  // only when no account has the sub as its main sign-in (else the sub would lead two ways)
  statements.push(db.prepare(`INSERT INTO user_logins (sub, user_id, provider, email, linked_at)
    SELECT ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM users WHERE google_sub = ?) ON CONFLICT(sub) DO NOTHING`)
    .bind(sub, userId, providerOf(sub), profile.email || '', now, sub));
  await db.batch(statements);
  const row = await db.prepare('SELECT user_id FROM user_logins WHERE sub = ?').bind(sub).first();
  return row?.user_id === userId ? 'linked' : 'taken';
}

/** The account's linked sign-ins, oldest first: [{ sub, provider, email, linkedAt }]. */
export async function listLogins(db, userId) {
  const { results } = await db.prepare('SELECT sub, provider, email, linked_at FROM user_logins WHERE user_id = ? ORDER BY linked_at, sub').bind(userId).all();
  return results.map(row => ({ sub: row.sub, provider: row.provider, email: row.email, linkedAt: row.linked_at }));
}

/** Removes one linked sign-in of this account (the main sign-in is not in user_logins, so it cannot be removed). */
export async function unlinkLogin(db, userId, sub) {
  const result = await db.prepare('DELETE FROM user_logins WHERE sub = ? AND user_id = ?').bind(sub, userId).run();
  return result.meta.changes === 1;
}
