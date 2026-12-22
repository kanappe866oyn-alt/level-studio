// (2026-12-15, ch.80) My page endpoints: account info, Gemini key register/delete, account delete.
// The files under functions/api/account/ are one-line entry points into these. The key itself is never
// returned and never logged (only the status of the check); responses carry last4 only.
import { json } from './handlers.js';
import { getUser, readSessionToken, sameOrigin, clearedCookie } from './session.js';
import { secretReady, saveKey, keyInfo, loadKey, deleteKey, keyShapeOk } from './userKeys.js';

const CHECK_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite';
const READ_BYTES = 2000;
const CONFIRM = '削除';

const error = (code, status) => json({ error: code }, status);

/** Signed-in user, or a ready 401 / 403 response. Cookie writes must come from this site itself. */
async function authorize(context, now, write) {
  const user = await getUser(context, now);
  if (!user) return { response: error('signed_out', 401) };
  if (write && readSessionToken(context.request)?.via === 'cookie' && !sameOrigin(context.request)) return { response: error('bad_origin', 403) };
  return { user };
}

/** The JSON body, or null when it is missing, too big or not JSON. */
async function readBody(request) {
  try {
    const text = await request.text();
    return text.length > READ_BYTES ? null : JSON.parse(text);
  } catch { return null; }
}

export async function handleAccount(context, { now = Date.now() } = {}) {
  const auth = await authorize(context, now, false);
  if (auth.response) return auth.response;
  const { user } = auth;
  const db = context.env.DB;
  const stages = await db.prepare('SELECT COUNT(*) AS n FROM stages WHERE user_id = ?').bind(user.id).first();
  const keyReady = await secretReady(context.env.USER_KEY_SECRET);
  const info = await keyInfo(db, user.id);
  // usable: the stored key still decrypts with the present secret (false after the secret was changed)
  const usable = !!info && keyReady && !!(await loadKey(db, context.env.USER_KEY_SECRET, user.id))?.key;
  return json({
    user: { name: user.name, email: user.email, picture: user.picture },
    key: info ? { ...info, usable } : null,
    keyReady,
    stages: stages?.n ?? 0,
  });
}

/** Asks Google about the key: 'ok' | 'rejected' | 'failed'. Only the status is logged. */
async function checkKey(key, fetchImpl, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(CHECK_URL, { method: 'GET', headers: { 'x-goog-api-key': key }, signal: controller.signal });
    console.warn('account key check', res.status);
    if (res.ok) return 'ok';
    return [400, 401, 403].includes(res.status) ? 'rejected' : 'failed';
  } catch {
    console.warn('account key check', controller.signal.aborted ? 'timeout' : 'no response');
    return 'failed';
  } finally {
    clearTimeout(timer);
  }
}

export async function handleSetKey(context, { now = Date.now(), fetchImpl = fetch, timeoutMs = 5000 } = {}) {
  const auth = await authorize(context, now, true);
  if (auth.response) return auth.response;
  const body = await readBody(context.request);
  const key = keyShapeOk(body?.key);
  if (!key) return error('bad_key', 400);
  const secret = context.env.USER_KEY_SECRET;
  if (!await secretReady(secret)) return error('not_ready', 503);
  const checked = await checkKey(key, fetchImpl, timeoutMs);
  if (checked === 'rejected') return error('key_rejected', 400);
  if (checked === 'failed') return error('check_failed', 502);
  return json({ key: await saveKey(context.env.DB, secret, auth.user.id, key, now) });
}

export async function handleDeleteKey(context, { now = Date.now() } = {}) {
  const auth = await authorize(context, now, true);
  if (auth.response) return auth.response;
  await deleteKey(context.env.DB, auth.user.id);
  return json({ key: null });
}

export async function handleDeleteAccount(context, { now = Date.now() } = {}) {
  const auth = await authorize(context, now, true);
  if (auth.response) return auth.response;
  const body = await readBody(context.request);
  if (body?.confirm !== CONFIRM) return error('bad_request', 400);
  const db = context.env.DB;
  const id = auth.user.id;
  // ai_model_usage is site-wide counts with no user in it, so it stays
  await db.batch([
    db.prepare('DELETE FROM user_keys WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM ai_user_usage WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM stage_chunks WHERE stage_id IN (SELECT id FROM stages WHERE user_id = ?)').bind(id),
    db.prepare('DELETE FROM stages WHERE user_id = ?').bind(id),
    // school gallery: chunks before items; gallery_daily has no FK, so it is deleted by hand
    db.prepare('DELETE FROM gallery_chunks WHERE item_id IN (SELECT id FROM gallery_items WHERE user_id = ?)').bind(id),
    db.prepare('DELETE FROM gallery_items WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM gallery_profiles WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM gallery_daily WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM desktop_codes WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
    db.prepare('DELETE FROM users WHERE id = ?').bind(id),
  ]);
  return json({ deleted: true }, 200, { 'Set-Cookie': clearedCookie() });
}
