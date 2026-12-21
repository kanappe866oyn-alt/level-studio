// (2026-12-12, ch.77) Verifies the ID token that Google's sign-in button returns (RS256 JWT).
// Checks the signature against Google's published keys, the audience (our client id), the issuer,
// the expiry (60 s of clock skew) and that the email is verified.
// (2026-12-22) The key cache and the signature check moved to jwt.js, shared with the Microsoft sign-in.
import { createKeyCache, verifyRs256, fail } from './jwt.js';

const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);
const SKEW_SECONDS = 60;

/** Google's signing keys, remembered for as long as Cache-Control: max-age allows. */
export const createGoogleKeys = () => createKeyCache(CERTS_URL);

/** The one shared cache the sign-in route uses. */
export const googleKeys = createGoogleKeys();

export async function verifyGoogleIdToken(token, { clientId, getKeys, now = Date.now() }) {
  const { claims } = await verifyRs256(token, { getKeys, unavailableCode: 'google_unavailable' });
  if (!ISSUERS.has(claims.iss)) throw fail('bad_token');
  if (claims.aud !== clientId) throw fail('wrong_audience');
  if (typeof claims.exp !== 'number' || claims.exp + SKEW_SECONDS < now / 1000) throw fail('expired');
  if (claims.email_verified !== true) throw fail('email_unverified');
  if (typeof claims.sub !== 'string' || !claims.sub || typeof claims.email !== 'string') throw fail('bad_token');
  return { sub: claims.sub, email: claims.email, name: typeof claims.name === 'string' ? claims.name : '', picture: typeof claims.picture === 'string' ? claims.picture : '' };
}
