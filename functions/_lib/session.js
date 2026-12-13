// (2026-12-12, ch.77) Users and sign-in sessions. The token lives only with the client (an HttpOnly
// cookie on the web, a Bearer token kept encrypted by the desktop app); D1 keeps its SHA-256.
// getUser(context) is the one call later features (saving, AI proxy, my page) use to know who is asking.
import { newToken, sha256Hex } from './crypto.js';

// (ch.78) __Host-: only this exact site over https may set it (no Domain, Path=/, Secure)
const COOKIE = '__Host-ls_session';
const WEB_MS = 30 * 24 * 60 * 60 * 1000;
const DESKTOP_MS = 90 * 24 * 60 * 60 * 1000;
const COOKIE_ATTRS = 'HttpOnly; Secure; SameSite=Lax; Path=/';

const publicUser = row => ({ id: row.id, email: row.email, name: row.name, picture: row.picture });

export async function upsertUser(db, { sub, email, name = '', picture = '' }, now) {
  // (ch.78) one statement, so two first sign-ins at the same moment cannot both insert
  const row = await db.prepare(`INSERT INTO users (id, google_sub, email, name, picture, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(google_sub) DO UPDATE SET email = excluded.email, name = excluded.name, picture = excluded.picture, last_login_at = excluded.last_login_at
    RETURNING id`).bind(crypto.randomUUID(), sub, email, name, picture, now, now).first();
  return { id: row.id, email, name, picture };
}

export async function createSession(db, userId, kind, now) {
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now),
    db.prepare('DELETE FROM desktop_codes WHERE expires_at < ?').bind(now),
  ]);
  const token = newToken();
  const expiresAt = now + (kind === 'desktop' ? DESKTOP_MS : WEB_MS);
  await db.prepare('INSERT INTO sessions (token_hash, user_id, kind, created_at, expires_at) VALUES (?, ?, ?, ?, ?)').bind(await sha256Hex(token), userId, kind, now, expiresAt).run();
  return { token, expiresAt };
}

export function readSessionToken(request) {
  const bearer = /^Bearer\s+([A-Za-z0-9_-]+)$/.exec(request.headers.get('authorization') || '');
  if (bearer) return { token: bearer[1], via: 'bearer' };
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === COOKIE && rest.join('=')) return { token: rest.join('='), via: 'cookie' };
  }
  return null;
}

export async function getUser(context, now = Date.now()) {
  const found = readSessionToken(context.request);
  if (!found) return null;
  const row = await context.env.DB.prepare('SELECT u.id, u.email, u.name, u.picture FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?')
    .bind(await sha256Hex(found.token), now).first();
  return row ? publicUser(row) : null;
}

export async function deleteSession(db, token) {
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
}

export const sessionCookie = token => `${COOKIE}=${token}; ${COOKIE_ATTRS}; Max-Age=${WEB_MS / 1000}`;
export const clearedCookie = () => `${COOKIE}=; ${COOKIE_ATTRS}; Max-Age=0`;

/** Cookie-carrying POSTs must come from this site itself. */
export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  return !!origin && origin === new URL(request.url).origin;
}
