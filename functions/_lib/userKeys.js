// (2026-12-15, ch.80) Per-user Gemini key, AES-GCM encrypted with USER_KEY_SECRET (32 bytes, base64url).
// Additional data = user_id, so a ciphertext copied onto another user's row does not decrypt. WebCrypto only.
// The key itself is never logged and never leaves these functions except through loadKey() for the AI proxy.
import { base64Url, fromBase64Url } from './crypto.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function importSecret(secret) {
  let raw = null;
  try { raw = typeof secret === 'string' ? fromBase64Url(secret) : null; } catch { raw = null; }
  if (!raw || raw.length !== 32) return null;
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** True when the secret is 32 bytes of base64url (USER_KEY_SECRET is set and usable). */
export async function secretReady(secret) {
  return !!await importSecret(secret);
}

export async function encryptKey(secret, userId, key) {
  const cryptoKey = await importSecret(secret);
  if (!cryptoKey) throw new Error('bad_secret');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(userId) }, cryptoKey, encoder.encode(key));
  return { iv: base64Url(iv), data: base64Url(new Uint8Array(data)) };
}

/** The key, or null on any failure (bad secret, other user, tampered or broken data). Never throws. */
export async function decryptKey(secret, userId, box) {
  try {
    const cryptoKey = await importSecret(secret);
    if (!cryptoKey || !box) return null;
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64Url(box.iv), additionalData: encoder.encode(userId) }, cryptoKey, fromBase64Url(box.data));
    return decoder.decode(plain);
  } catch {
    return null;
  }
}

export async function saveKey(db, secret, userId, key, now) {
  const { iv, data } = await encryptKey(secret, userId, key);
  const last4 = key.slice(-4);
  await db.prepare(
    'INSERT INTO user_keys (user_id, iv, data, last4, created_at) VALUES (?, ?, ?, ?, ?) '
    + 'ON CONFLICT(user_id) DO UPDATE SET iv = excluded.iv, data = excluded.data, last4 = excluded.last4, created_at = excluded.created_at',
  ).bind(userId, iv, data, last4, now).run();
  return { last4, createdAt: now };
}

/** { key } | { invalid: true } (row exists but cannot be decrypted) | null (no row). */
export async function loadKey(db, secret, userId) {
  const row = await db.prepare('SELECT iv, data FROM user_keys WHERE user_id = ?').bind(userId).first();
  if (!row) return null;
  const key = await decryptKey(secret, userId, row);
  return key ? { key } : { invalid: true };
}

export async function keyInfo(db, userId) {
  const row = await db.prepare('SELECT last4, created_at FROM user_keys WHERE user_id = ?').bind(userId).first();
  return row ? { last4: row.last4, createdAt: row.created_at } : null;
}

export async function deleteKey(db, userId) {
  await db.prepare('DELETE FROM user_keys WHERE user_id = ?').bind(userId).run();
}

/** Trimmed key when it has a plausible shape (20-200 chars of letters, digits . _ -), otherwise null. */
export function keyShapeOk(text) {
  if (typeof text !== 'string') return null;
  const key = text.trim();
  return key.length >= 20 && key.length <= 200 && /^[A-Za-z0-9._-]+$/.test(key) ? key : null;
}
