// (2026-12-14, ch.79) AI proxy calls from the desktop main process: the page asks, this holds the sign-in token and
// talks to <server>/api/ai. The token never reaches the page. Only the known request fields are passed on, and every
// call ends as plain data { ok: true, ... } or { ok: false, code, usage? }. The deadline lives here, since an
// AbortSignal cannot cross the IPC bridge.
import { withDeadline } from './accountFlow.mjs';

const TIMED_OUT = Symbol('timed out');
const FIELDS = ['kind', 'text', 'mode', 'selected', 'unitHint', 'rationale', 'scene'];

export function createAIFlow({ server, fetch: rawFetch, token, waitMs = { blueprint: 9000, edit: 7000, review: 31000, usage: 15000 } }) {
  async function call(path, init, ms, read) {
    const bearer = await token();
    if (!bearer) return { ok: false, code: 'signed_out' };
    const run = async () => {
      const response = await rawFetch(`${server}/api/ai${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(ms) });
      if (response.status === 401) return { ok: false, code: 'signed_out' };
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        const code = typeof body?.error === 'string' ? body.error : `http_${response.status}`;
        return {
          ok: false, code,
          ...(body?.usage && typeof body.usage === 'object' ? { usage: body.usage } : {}),
          // (ch.80) which key's path the error came from, and why the registered key was skipped
          ...(typeof body?.via === 'string' ? { via: body.via } : {}),
          ...(typeof body?.ownKey === 'string' ? { ownKey: body.ownKey } : {}),
        };
      }
      return body ? read(body) : { ok: false, code: 'bad_response' };
    };
    try {
      const result = await withDeadline(run, ms, TIMED_OUT);
      return result === TIMED_OUT ? { ok: false, code: 'timeout' } : result;
    } catch (error) {
      return { ok: false, code: error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network' };
    }
  }

  return {
    ask(request) {
      const kind = request?.kind;
      if (!Object.hasOwn(waitMs, kind) || kind === 'usage') return { ok: false, code: 'bad_request' };
      const clean = {};
      for (const field of FIELDS) if (request[field] !== undefined) clean[field] = request[field];
      return call('/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(clean) }, waitMs[kind],
        body => (typeof body.text === 'string'
          ? { ok: true, text: body.text, model: body.model, usage: body.usage, ...(typeof body.via === 'string' ? { via: body.via } : {}), ...(typeof body.ownKey === 'string' ? { ownKey: body.ownKey } : {}) }
          : { ok: false, code: 'bad_response' }));
    },
    usage: () => call('/usage', { method: 'GET', headers: {} }, waitMs.usage,
      body => ({ ok: true, ready: body.ready, used: body.used, limit: body.limit, resetAt: body.resetAt, ...(body.ownKey !== undefined ? { ownKey: body.ownKey } : {}) })),
  };
}
