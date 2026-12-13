// (2026-12-13, ch.78) Saved stages: the page asks the main process, which holds the sign-in token and talks to
// <server>/api/stages. The token never reaches the page. Every call ends as { ok: true, ... } or { ok: false, code }.
// The page hands and gets gzip bytes; on the wire they are base64 text, made and read here with Buffer.
import { withDeadline } from './accountFlow.mjs';

const TIMED_OUT = Symbol('timed out');

export function createStageFlow({ server, fetch: rawFetch, token, shortMs = 15000, longMs = 120000 }) {
  /** One request. Returns { response } or { fail }. `ms` is the time limit for the whole call, body included. */
  async function call(path, init, ms, read) {
    const bearer = await token();
    if (!bearer) return { ok: false, code: 'signed_out' };
    const run = async () => {
      const response = await rawFetch(`${server}/api/stages${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(ms) });
      if (response.status === 401) return { ok: false, code: 'signed_out' };
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        return { ok: false, code: typeof body?.error === 'string' ? body.error : `http_${response.status}` };
      }
      return read(response);
    };
    try {
      const result = await withDeadline(run, ms, TIMED_OUT);
      return result === TIMED_OUT ? { ok: false, code: 'timeout' } : result;
    } catch (error) {
      return { ok: false, code: error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'network' };
    }
  }
  const asJson = pick => async response => {
    const body = await response.json().catch(() => null);
    return body ? { ok: true, ...pick(body) } : { ok: false, code: 'bad_response' };
  };
  const id = value => encodeURIComponent(String(value));

  return {
    list: () => call('', { method: 'GET' }, shortMs, asJson(b => ({ stages: b.stages, usage: b.usage, limits: b.limits }))),
    save: ({ id: stageId, title, base, bytes } = {}) => typeof title !== 'string' || !(bytes instanceof Uint8Array) ? { ok: false, code: 'bad_request' } : call(stageId ? `/${id(stageId)}` : '', {
      method: stageId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'text/plain; charset=us-ascii', 'X-Stage-Title': encodeURIComponent(title), ...(stageId && base !== undefined ? { 'X-Stage-Base': String(base) } : {}) },
      body: Buffer.from(bytes).toString('base64'),
    }, longMs, asJson(b => ({ stage: b.stage }))),
    open: stageId => call(`/${id(stageId)}`, { method: 'GET' }, longMs, async response => {
      const bytes = new Uint8Array(Buffer.from(await response.text(), 'base64'));
      let title = null;
      try { title = decodeURIComponent(response.headers.get('X-Stage-Title') ?? ''); } catch { title = null; }
      const updatedAt = Number(response.headers.get('X-Stage-Updated'));
      return { ok: true, bytes, title: title || null, updatedAt: Number.isFinite(updatedAt) ? updatedAt : null };
    }),
    rename: (stageId, title) => call(`/${id(stageId)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }) }, shortMs, asJson(b => ({ stage: b.stage }))),
    remove: stageId => call(`/${id(stageId)}`, { method: 'DELETE' }, shortMs, async () => ({ ok: true })),
  };
}
