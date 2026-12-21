// (2026-12-22) Shared by the Google and Microsoft sign-ins: a cache for a provider's published signing keys,
// and the RS256 signature check of an ID token. What the claims must say is up to each provider's file.
import { fromBase64Url } from './crypto.js';

const fail = code => Object.assign(new Error(code), { code });

const KEYS_TIMEOUT_MS = 5000;

/** A provider's signing keys, remembered for as long as Cache-Control: max-age allows (or `defaultMaxAge`
 *  seconds when it says nothing). A slow or failing refresh gives up after 5 s and falls back to the last keys
 *  it had (providers rotate them slowly, with weeks of overlap). */
export function createKeyCache(url, { defaultMaxAge = 0 } = {}) {
  let cached = { keys: null, until: 0 };
  return async function keys(fetchImpl = fetch, now = Date.now(), timeoutMs = KEYS_TIMEOUT_MS) {
    if (cached.keys && now < cached.until) return cached.keys;
    try {
      const response = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) throw new Error(`keys ${response.status}`);
      const { keys: list } = await response.json();
      if (!Array.isArray(list) || !list.length) throw new Error('keys empty');
      const said = /max-age=(\d+)/.exec(response.headers.get('cache-control') || '')?.[1];
      const maxAge = said === undefined ? defaultMaxAge : Number(said);
      cached = { keys: list, until: now + maxAge * 1000 };
      return list;
    } catch (failure) {
      if (cached.keys) return cached.keys;
      throw failure;
    }
  };
}

function decodePart(part) {
  try { return JSON.parse(new TextDecoder().decode(fromBase64Url(part))); } catch { throw fail('bad_token'); }
}

/**
 * Checks the token's RS256 signature against the provider's keys. Returns { claims, jwk } (jwk = the key that
 * signed it). Errors carry .code: 'bad_token', or `unavailableCode` when the keys could not be fetched.
 */
export async function verifyRs256(token, { getKeys, unavailableCode }) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) throw fail('bad_token');
  const header = decodePart(parts[0]);
  const claims = decodePart(parts[1]);
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string' || !claims || typeof claims !== 'object') throw fail('bad_token');

  let keys;
  try { keys = await getKeys(); } catch { throw fail(unavailableCode); }
  const jwk = keys.find(key => key.kid === header.kid);
  if (!jwk || jwk.kty !== 'RSA') throw fail('bad_token');

  let valid = false;
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromBase64Url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  } catch { valid = false; }
  if (!valid) throw fail('bad_token');
  return { claims, jwk };
}

export { fail };
