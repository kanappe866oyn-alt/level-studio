// (2026-12-12, ch.77) The sign-in API. The files under functions/api/auth/ are one-line entry points
// into these, so the behaviour can be tested with plain Request objects.
import { verifyGoogleIdToken } from './google.js';
import { microsoftConfigured } from './microsoft.js';
import { newToken, sha256Hex, sha256Base64Url } from './crypto.js';
import { signInUser } from './logins.js';
import { createSession, getUser, deleteSession, readSessionToken, sessionCookie, clearedCookie, sameOrigin } from './session.js';

export function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
}

const error = (code, status) => json({ error: code }, status);

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

// (2026-12-22) microsoft: true once the Microsoft app is registered (client id + secret), so the button shows
export function handleConfig({ env }) {
  return env.GOOGLE_CLIENT_ID ? json({ googleClientId: env.GOOGLE_CLIENT_ID, microsoft: microsoftConfigured(env) }) : error('not_configured', 503);
}

export async function handleGoogle({ request, env }, { getKeys, now = Date.now() }) {
  if (!sameOrigin(request)) return error('bad_origin', 403);
  if (!env.GOOGLE_CLIENT_ID) return error('not_configured', 503);
  const body = await readJson(request);
  if (typeof body?.credential !== 'string' || !body.credential) return error('bad_request', 400);
  let profile;
  try {
    profile = await verifyGoogleIdToken(body.credential, { clientId: env.GOOGLE_CLIENT_ID, getKeys, now });
  } catch (failure) {
    if (failure.code === 'google_unavailable') return error('google_unavailable', 503);
    if (failure.code) return error(failure.code, 401);
    throw failure;
  }
  // (2026-12-22) a linked personal account signs in as the account it was joined to
  const user = await signInUser(env.DB, profile, now);
  // (ch.78) signing in again ends the web session this browser already had
  const previous = readSessionToken(request);
  if (previous?.via === 'cookie') await deleteSession(env.DB, previous.token);
  const { token } = await createSession(env.DB, user.id, 'web', now);
  return json({ user }, 200, { 'Set-Cookie': sessionCookie(token) });
}

export async function handleMe(context) {
  // (ch.78) no token at all is the normal signed-out case: a quiet 200, not a red 401 in the console
  if (!readSessionToken(context.request)) return json({ user: null });
  const user = await getUser(context);
  return user ? json({ user }) : error('signed_out', 401);
}

export async function handleLogout({ request, env }) {
  const found = readSessionToken(request);
  if (found?.via === 'cookie' && !sameOrigin(request)) return error('bad_origin', 403);
  if (found) await deleteSession(env.DB, found.token);
  return found?.via === 'bearer' ? json({ ok: true }) : json({ ok: true }, 200, { 'Set-Cookie': clearedCookie() });
}

const CODE_MS = 5 * 60 * 1000;
const B64URL_43 = /^[A-Za-z0-9_-]{43}$/;

/** The browser page /desktop-login asks for a one-time code for the desktop app (web session required). */
export async function handleDesktopCode(context, { now = Date.now() } = {}) {
  const { request, env } = context;
  if (!sameOrigin(request)) return error('bad_origin', 403);
  if (readSessionToken(request)?.via !== 'cookie') return error('signed_out', 401);
  const user = await getUser(context, now);
  if (!user) return error('signed_out', 401);
  const body = await readJson(request);
  if (typeof body?.challenge !== 'string' || !B64URL_43.test(body.challenge)) return error('bad_request', 400);
  const code = newToken();
  await env.DB.prepare('INSERT INTO desktop_codes (code_hash, user_id, challenge, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256Hex(code), user.id, body.challenge, now + CODE_MS).run();
  return json({ code });
}

/** The desktop app trades the code and its verifier for a 90-day Bearer token. */
export async function handleDesktopToken({ request, env }, { now = Date.now() } = {}) {
  const body = await readJson(request);
  const invalid = () => error('invalid_code', 400);
  if (typeof body?.code !== 'string' || typeof body?.verifier !== 'string' || !body.code || !body.verifier) return invalid();
  const codeHash = await sha256Hex(body.code);
  const row = await env.DB.prepare('SELECT user_id, challenge, expires_at, used_at FROM desktop_codes WHERE code_hash = ?').bind(codeHash).first();
  if (!row || row.used_at !== null || row.expires_at < now || await sha256Base64Url(body.verifier) !== row.challenge) return invalid();
  const claimed = await env.DB.prepare('UPDATE desktop_codes SET used_at = ? WHERE code_hash = ? AND used_at IS NULL').bind(now, codeHash).run();
  if (claimed.meta.changes !== 1) return invalid();
  const user = await env.DB.prepare('SELECT id, email, name, picture FROM users WHERE id = ?').bind(row.user_id).first();
  if (!user) return invalid();
  const { token } = await createSession(env.DB, user.id, 'desktop', now);
  return json({ token, user: { id: user.id, email: user.email, name: user.name, picture: user.picture } });
}
