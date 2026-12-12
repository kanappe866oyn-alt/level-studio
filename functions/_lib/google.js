// (2026-12-12, ch.77) Verifies the ID token that Google's sign-in button returns (RS256 JWT).
// Checks the signature against Google's published keys, the audience (our client id), the issuer,
// the expiry (60 s of clock skew) and that the email is verified.
import { fromBase64Url } from './crypto.js';

const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const SKEW_SECONDS = 60;

const fail = code => Object.assign(new Error(code), { code });

const KEYS_TIMEOUT_MS = 5000;

/** Google's signing keys, remembered for as long as Cache-Control: max-age allows. A slow or failing
 *  refresh gives up after 5 s and falls back to the last keys it had (Google rotates them slowly). */
export function createGoogleKeys() {
  let cached = { keys: null, until: 0 };
  return async function googleKeys(fetchImpl = fetch, now = Date.now(), timeoutMs = KEYS_TIMEOUT_MS) {
    if (cached.keys && now < cached.until) return cached.keys;
    try {
      const response = await fetchImpl(CERTS_URL, { signal: AbortSignal.timeout(timeoutMs) });
      if (!response.ok) throw new Error(`certs ${response.status}`);
      const { keys } = await response.json();
      if (!Array.isArray(keys) || !keys.length) throw new Error('certs empty');
      const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get('cache-control') || '')?.[1] || 0);
      cached = { keys, until: now + maxAge * 1000 };
      return keys;
    } catch (failure) {
      if (cached.keys) return cached.keys;
      throw failure;
    }
  };
}

/** The one shared cache the sign-in route uses. */
export const googleKeys = createGoogleKeys();

function decodePart(part) {
  try { return JSON.parse(new TextDecoder().decode(fromBase64Url(part))); } catch { throw fail('bad_token'); }
}

export async function verifyGoogleIdToken(token, { clientId, getKeys, now = Date.now() }) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3 || parts.some(part => !/^[A-Za-z0-9_-]+$/.test(part))) throw fail('bad_token');
  const header = decodePart(parts[0]);
  const claims = decodePart(parts[1]);
  if (header?.alg !== 'RS256' || typeof header.kid !== 'string') throw fail('bad_token');

  let keys;
  try { keys = await getKeys(); } catch { throw fail('google_unavailable'); }
  const jwk = keys.find(key => key.kid === header.kid);
  if (!jwk) throw fail('bad_token');

  let valid = false;
  try {
    const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromBase64Url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
  } catch { valid = false; }
  if (!valid) throw fail('bad_token');

  if (!ISSUERS.has(claims.iss)) throw fail('bad_token');
  if (claims.aud !== clientId) throw fail('wrong_audience');
  if (typeof claims.exp !== 'number' || claims.exp + SKEW_SECONDS < now / 1000) throw fail('expired');
  if (claims.email_verified !== true) throw fail('email_unverified');
  if (typeof claims.sub !== 'string' || !claims.sub || typeof claims.email !== 'string') throw fail('bad_token');
  return { sub: claims.sub, email: claims.email, name: typeof claims.name === 'string' ? claims.name : '', picture: typeof claims.picture === 'string' ? claims.picture : '' };
}
