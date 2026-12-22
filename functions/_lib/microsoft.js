// (2026-12-22) 「Microsoftでログイン」: the OpenID Connect authorization-code flow with PKCE against the `common`
// endpoint, so work/school accounts of any organization (Microsoft 365, e.g. a university) and personal Microsoft
// accounts (Outlook.com …) can both sign in. Asks only for openid, email and profile.
//
//   GET /api/auth/microsoft?return=/path   → state, nonce and PKCE verifier into a 10-minute __Host- cookie, then
//                                            off to Microsoft's sign-in page
//   GET /api/auth/microsoft/callback       → state must match the cookie; the code is traded (with the client
//                                            secret and the verifier) for an ID token, which is verified here; then
//                                            the same users / sessions as the Google sign-in, and back to /path
//
// A Microsoft account is its own LEVEL STUDIO account, never joined to a Google one by email (the user's choice,
// 2026-12-22): Microsoft does not promise the email is checked, so joining by it would let someone take over
// another person's account. users.google_sub holds 'microsoft:<tid>:<sub>' for these (Google's subs are digits).
// (2026-12-22, later) The person can join one to their account themselves on my page (logins.js): the flow cookie
// then also carries { link: { user, session } } and the callback links instead of signing in.
import { createKeyCache, verifyRs256, fail } from './jwt.js';
import { base64Url, fromBase64Url, newToken, sha256Base64Url, sha256Hex } from './crypto.js';
import { createSession, deleteSession, readSessionToken, sessionCookie, getUser, sameOrigin } from './session.js';
import { signInUser, linkLogin } from './logins.js';

const AUTHORITY = 'https://login.microsoftonline.com/common/oauth2/v2.0';
const KEYS_URL = 'https://login.microsoftonline.com/common/discovery/v2.0/keys';
const SCOPE = 'openid email profile';
const SKEW_SECONDS = 60;
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FLOW_COOKIE = '__Host-ls_ms';
const FLOW_SECONDS = 600;
const TOKEN_TIMEOUT_MS = 10000;
const CALLBACK_PATH = '/api/auth/microsoft/callback';

/** Microsoft's signing keys (the `common` set covers every tenant and personal accounts). The endpoint sends no
 *  max-age, so they are kept an hour; Microsoft announces new keys weeks before signing with them. */
export const microsoftKeys = createKeyCache(KEYS_URL, { defaultMaxAge: 3600 });

export const microsoftConfigured = env => !!(env.MICROSOFT_CLIENT_ID && env.MICROSOFT_CLIENT_SECRET);

/**
 * Verifies a Microsoft identity platform v2.0 ID token. With `common` every organization signs as itself, so the
 * issuer differs per tenant: it must be exactly https://login.microsoftonline.com/<tid>/v2.0 for the token's own
 * tid, and must also match the issuer the signing key was published for.
 */
export async function verifyMicrosoftIdToken(token, { clientId, nonce, getKeys, now = Date.now() }) {
  const { claims, jwk } = await verifyRs256(token, { getKeys, unavailableCode: 'microsoft_unavailable' });
  const tid = claims.tid;
  if (typeof tid !== 'string' || !GUID.test(tid)) throw fail('bad_token');
  const issuer = `https://login.microsoftonline.com/${tid}/v2.0`;
  if (claims.iss !== issuer) throw fail('wrong_issuer');
  if (typeof jwk.issuer === 'string' && jwk.issuer.replace('{tenantid}', tid) !== issuer) throw fail('wrong_issuer');
  if (claims.aud !== clientId) throw fail('wrong_audience');
  const seconds = now / 1000;
  if (typeof claims.exp !== 'number' || claims.exp + SKEW_SECONDS < seconds) throw fail('expired');
  if (typeof claims.nbf === 'number' && claims.nbf - SKEW_SECONDS > seconds) throw fail('not_yet_valid');
  if (typeof nonce !== 'string' || !nonce || claims.nonce !== nonce) throw fail('wrong_nonce');
  if (typeof claims.sub !== 'string' || !claims.sub) throw fail('bad_token');
  // shown only, never used to find the account: `email` when the organization has one, else the sign-in name
  const email = typeof claims.email === 'string' && claims.email.includes('@') ? claims.email
    : typeof claims.preferred_username === 'string' && claims.preferred_username.includes('@') ? claims.preferred_username : '';
  return { sub: `microsoft:${tid}:${claims.sub}`, email, name: typeof claims.name === 'string' ? claims.name : '', picture: '' };
}

/** Only a path on this site: no other host, no //host, no backslashes. Anything else becomes '/'. */
export function safeReturn(value, origin) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || value.length > 2000) return '/';
  try {
    const url = new URL(value, origin);
    return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : '/';
  } catch { return '/'; }
}

/** The return path with ?signin=<flag> added (ok | failed | admin | cancelled, and for linking linked | taken | same),
 *  for the page to read. */
export function withSigninFlag(path, flag, origin) {
  const url = new URL(path, origin);
  url.searchParams.set('signin', flag);
  return `${url.pathname}${url.search}${url.hash}`;
}

const flowCookie = value => `${FLOW_COOKIE}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${FLOW_SECONDS}`;
const clearedFlowCookie = () => `${FLOW_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`;

function readFlow(request) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name !== FLOW_COOKIE) continue;
    try {
      const flow = JSON.parse(new TextDecoder().decode(fromBase64Url(rest.join('='))));
      if (!['state', 'nonce', 'verifier', 'ret', 'until'].every(key => key in flow)) return null;
      if ('link' in flow && (typeof flow.link?.user !== 'string' || typeof flow.link?.session !== 'string')) return null;
      return flow;
    } catch { return null; }
  }
  return null;
}

function redirect(location, origin, cookies = []) {
  const headers = new Headers({ Location: new URL(location, origin).href, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status: 302, headers });
}

/** The flow cookie and Microsoft's sign-in address. `link`: { user, session } when joining to a signed-in account. */
async function beginFlow(env, origin, ret, now, link = null) {
  const flow = { state: newToken(), nonce: newToken(), verifier: newToken(), ret, until: now + FLOW_SECONDS * 1000, ...(link ? { link } : {}) };
  const params = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID,
    response_type: 'code',
    redirect_uri: `${origin}${CALLBACK_PATH}`,
    response_mode: 'query',
    scope: SCOPE,
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: await sha256Base64Url(flow.verifier),
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return { url: `${AUTHORITY}/authorize?${params}`, cookie: flowCookie(base64Url(new TextEncoder().encode(JSON.stringify(flow)))) };
}

export async function handleMicrosoftStart({ request, env }, { now = Date.now() } = {}) {
  const url = new URL(request.url);
  const ret = safeReturn(url.searchParams.get('return'), url.origin);
  if (!microsoftConfigured(env)) return redirect(withSigninFlag(ret, 'failed', url.origin), url.origin);
  const { url: to, cookie } = await beginFlow(env, url.origin, ret, now);
  return redirect(to, url.origin, [cookie]);
}

const linkError = (code, status) => new Response(JSON.stringify({ error: code }), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

/**
 * (2026-12-22) POST /api/account/logins/microsoft {return} — my page's 「Microsoftをつなぐ」. Only from this site
 * (Origin), only with a signed-in web session: the flow cookie carries that user id and the session's hash, and the
 * callback joins the Microsoft account only when the same session is still the one signed in. Answers { url } for
 * the page to open (a POST, so another site cannot start a link by sending the person to a link).
 */
export async function handleMicrosoftLinkStart(context, { now = Date.now() } = {}) {
  const { request, env } = context;
  if (!sameOrigin(request)) return linkError('bad_origin', 403);
  const found = readSessionToken(request);
  if (found?.via !== 'cookie') return linkError('signed_out', 401);
  const user = await getUser(context, now);
  if (!user) return linkError('signed_out', 401);
  if (!microsoftConfigured(env)) return linkError('not_configured', 503);
  let body = null;
  try { body = await request.json(); } catch { /* no body: back to / */ }
  const origin = new URL(request.url).origin;
  const ret = safeReturn(body?.return, origin);
  const { url, cookie } = await beginFlow(env, origin, ret, now, { user: user.id, session: await sha256Hex(found.token) });
  return new Response(JSON.stringify({ url }), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Set-Cookie': cookie } });
}

/** Microsoft's own error in the callback → the flag the page shows. */
function errorFlag(error, description) {
  // AADSTS65001 / 90094 / 90095: the organization lets only an administrator approve this app
  if (/AADSTS(65001|90094|90095)\b/.test(description || '')) return 'admin';
  return error === 'access_denied' ? 'cancelled' : 'failed';
}

async function tradeCode({ env, origin, code, verifier, fetchImpl }) {
  const body = new URLSearchParams({
    client_id: env.MICROSOFT_CLIENT_ID,
    client_secret: env.MICROSOFT_CLIENT_SECRET,
    grant_type: 'authorization_code',
    code,
    redirect_uri: `${origin}${CALLBACK_PATH}`,
    code_verifier: verifier,
    scope: SCOPE,
  });
  let response;
  try {
    response = await fetchImpl(`${AUTHORITY}/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS) });
  } catch {
    console.warn('microsoft token', 'no response');
    return null;
  }
  const answer = await response.json().catch(() => null);
  if (!response.ok || typeof answer?.id_token !== 'string') {
    // only Microsoft's error name and AADSTS number: never the code, the secret or a token
    console.warn('microsoft token', response.status, typeof answer?.error === 'string' ? answer.error : '', Array.isArray(answer?.error_codes) ? answer.error_codes.join(',') : '');
    return null;
  }
  return answer.id_token;
}

export async function handleMicrosoftCallback({ request, env }, { getKeys, fetchImpl = fetch, now = Date.now() }) {
  const url = new URL(request.url);
  const origin = url.origin;
  const flow = readFlow(request);
  const ret = flow ? safeReturn(flow.ret, origin) : '/';
  const back = (flag, cookies = []) => redirect(withSigninFlag(ret, flag, origin), origin, [clearedFlowCookie(), ...cookies]);

  if (!flow || flow.until < now || url.searchParams.get('state') !== flow.state) return back('failed');
  const error = url.searchParams.get('error');
  if (error) return back(errorFlag(error, url.searchParams.get('error_description')));
  const code = url.searchParams.get('code');
  if (!code || !microsoftConfigured(env)) return back('failed');

  const idToken = await tradeCode({ env, origin, code, verifier: flow.verifier, fetchImpl });
  if (!idToken) return back('failed');
  let profile;
  try {
    profile = await verifyMicrosoftIdToken(idToken, { clientId: env.MICROSOFT_CLIENT_ID, nonce: flow.nonce, getKeys, now });
  } catch (failure) {
    if (!failure.code) throw failure;
    console.warn('microsoft id token', failure.code);
    return back('failed');
  }
  if (flow.link) {
    // joining: the very session that started it must still be the one signed in here
    const found = readSessionToken(request);
    const user = found?.via === 'cookie' ? await getUser({ request, env }, now) : null;
    if (!user || user.id !== flow.link.user || await sha256Hex(found.token) !== flow.link.session) return back('failed');
    const result = await linkLogin(env.DB, user.id, profile, now);
    return back(result === 'main' ? 'same' : result);
  }
  const user = await signInUser(env.DB, profile, now);
  // as with Google: signing in again ends the web session this browser already had
  const previous = readSessionToken(request);
  if (previous?.via === 'cookie') await deleteSession(env.DB, previous.token);
  const { token } = await createSession(env.DB, user.id, 'web', now);
  return back('ok', [sessionCookie(token)]);
}
