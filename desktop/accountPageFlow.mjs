// (2026-12-15, ch.80) My page: the page asks the main process, which holds the sign-in token and talks to
// <server>/api/account. The token never reaches the page. Every call ends as { ok: true, ...body } or { ok: false, code }.
// Only the known fields go to the server: the key text (setKey), the confirm word (deleteAccount) and the sub (unlink).
import { withDeadline } from './accountFlow.mjs';

const TIMED_OUT = Symbol('timed out');

export function createAccountPageFlow({ server, fetch: rawFetch, token, onDeleted, waitMs = 15000, keyWaitMs = 10000 }) {
  /** One request. `ms` is the time limit for the whole call, body included. */
  async function call(path, init, ms, after) {
    const bearer = await token();
    if (!bearer) return { ok: false, code: 'signed_out' };
    const run = async () => {
      const response = await rawFetch(`${server}/api/account${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(ms) });
      if (response.status === 401) return { ok: false, code: 'signed_out' };
      const body = await response.json().catch(() => null);
      if (!response.ok) return { ok: false, code: typeof body?.error === 'string' ? body.error : `http_${response.status}` };
      if (!body || typeof body !== 'object') return { ok: false, code: 'bad_response' };
      await after?.();
      return { ok: true, ...body };
    };
    try {
      const result = await withDeadline(run, ms, TIMED_OUT);
      return result === TIMED_OUT ? { ok: false, code: 'timeout' } : result;
    } catch (error) {
      return { ok: false, code: error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network' };
    }
  }
  const json = body => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  // The account is already gone on the server: a failure to forget the local token must not look like a failed delete.
  const forgetLocally = async () => { try { await onDeleted?.(); } catch { /* the token no longer works anyway */ } };

  return {
    get: () => call('', { method: 'GET' }, waitMs),
    setKey: key => typeof key !== 'string' ? { ok: false, code: 'bad_request' } : call('/key', { method: 'POST', ...json({ key }) }, keyWaitMs),
    deleteKey: () => call('/key', { method: 'DELETE' }, waitMs),
    deleteAccount: confirm => typeof confirm !== 'string' ? { ok: false, code: 'bad_request' } : call('', { method: 'DELETE', ...json({ confirm }) }, waitMs, forgetLocally),
    // (2026-12-22) 「外す」 for a linked sign-in: only the sub goes to the server
    unlink: sub => typeof sub !== 'string' || !sub ? { ok: false, code: 'bad_request' } : call('/logins', { method: 'DELETE', ...json({ sub }) }, waitMs),
  };
}
